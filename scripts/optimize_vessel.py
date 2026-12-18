#!/usr/bin/env python3
"""
Оптимизация примера «безэкипажное судно» (v0.03.02c, третий пример).

Применяет рекомендации советника (skib advice) точными конструкциями
движка (src/engine/advisor.ts):
  - filterCandidate  — дешёвый посредник: {id}-filter, cost 1, forceTrusted,
    красные входы перенаправляются посреднику, к каждому — ребро {-via};
  - partitionCandidate(downstream) — trusted-split «валидатор + исполнитель»:
    {id}-exec, стоимость части пропорциональна переносимым функциям
    (round(C_блока * S_переносимых / S_всех)), все стрелки остаются у
    валидатора, между частями — новое ребро {-link}, назначение функции
    переезжает в исполнитель.

Раунды (каждый подтверждается пересчётом через CLI):
  1. filter blk-nav (ΔC 230) + trusted-split blk-radio → fn-cmd-auth (ΔC 175)
  2. filter blk-radio (после разбиения) + filter blk-avoid
  3. контроль: advice на итоговой модели не даёт кандидатов с ΔC > 0.
  4. (v0.03.02d) завершение размещения обязательных механизмов по советам
     goal-coverage — без него пример 3 не проходит проверку «Проверить»
     (7 × E-502: безусловные цели ПЛО с неразмещёнными обязательными
     функциями): fn-thruster-power и fn-brake → blk-avoid (исполнительный
     контур движения), fn-mission-auth → blk-radio-exec (миссия доставляется
     критичными командами — подлинность контролирует исполнитель с зелёным
     входом), fn-sign → blk-radio (подпись исходящих данных канала связи).
     В state.yaml встраиваются ДП из sequences.yaml — skib check выполняет
     кросс-проверку ДП↔ДАП (E-601). Итог: C_системы 943 → 618, цели 9/9
     зелёные, «Проверить» без ошибок; находки калибровки — информационные
     (V1×3 с кандидатами разбиения, V2×2, V4, V5, V6).

Косметика (имена, подписи, позиции) численно нейтральна: стоимость не
зависит от имён и меток.

Раунд 5 (переработка ДАП, v0.03.02d) — отдельный скрипт
scripts/rework_vessel_v2.py: честная семантика forceTrusted (AGENTS.md) —
forceTrusted перенесён с посредников на периферийные сенсоры, посредники
удалены, красные потоки приняты ДДБПЦД-валидаторами; применены trusted-split
советчика для расхождения (валидатор/исполнитель движения, торможение);
ДП перестроены в 4 сценария с полным покрытием взаимодействий ДАП.
Итог раунда 5: C_системы 618 → 610, «Проверить» без ошибок и без W-013/W-008.
"""

import pathlib
import sys

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "samples/vessel/state.yaml"
DST = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "samples/vessel-optimized/state.yaml"


def load():
    return yaml.safe_load(SRC.read_text(encoding="utf-8"))


def save(doc, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    text = yaml.dump(doc, sort_keys=False, allow_unicode=True, width=100)
    path.write_text(text, encoding="utf-8")
    print(f"записано: {path}")


def apply_filter(doc, target_id, red_edge_ids, new_name, position):
    """filterCandidate: посредник принимает красные входы, целевой домен
    освобождается от них (класс ДДБПЦД → ДДБ)."""
    blocks = doc["architecture"]["blocks"]
    target = next(b for b in blocks if b["id"] == target_id)
    taken = {b["id"] for b in blocks}
    filter_id = f"{target_id}-filter"
    assert filter_id not in taken, filter_id
    blocks.append(
        {
            "id": filter_id,
            "name": new_name,
            "cost": 1,
            "forceTrusted": True,
            "position": position,
        }
    )
    edges = doc["architecture"]["edges"]
    for edge in edges:
        if edge["id"] in red_edge_ids:
            assert edge["to"] == target_id, edge["id"]
            edge["to"] = filter_id
    for red_id in sorted(red_edge_ids):
        edges.append({"id": f"{red_id}-via", "from": filter_id, "to": target_id})
    # edge ids стали уникальными, дублей нет
    return filter_id


def apply_split(doc, block_id, moved_fn, new_name, position):
    """partitionCandidate(downstream): валидатор остаётся, переносимая часть —
    новый доверенный домен с зелёным входом от валидатора."""
    arch = doc["architecture"]
    block = next(b for b in arch["blocks"] if b["id"] == block_id)
    assignments = [a for a in doc["assignments"] if a["block"] == block_id]
    functions = {f["id"]: f for f in doc["security"]["functions"]}
    fns = [(a["function"], functions[a["function"]]["cost"]) for a in assignments]
    s_total = sum(c for _, c in fns)
    s_moved = dict(fns)[moved_fn]
    moved_cost = max(0, round(block["cost"] * s_moved / max(1, s_total)))
    new_id = f"{block_id}-exec"
    assert new_id not in {b["id"] for b in arch["blocks"]}, new_id
    block["cost"] = max(0, block["cost"] - moved_cost)
    arch["blocks"].append(
        {
            "id": new_id,
            "name": new_name,
            "cost": moved_cost,
            "group": block.get("group"),
            "position": position,
        }
    )
    arch["edges"].append({"id": f"{new_id}-link", "from": block_id, "to": new_id})
    for a in doc["assignments"]:
        if a["function"] == moved_fn and a["block"] == block_id:
            a["block"] = new_id
    return new_id


def main():
    doc = load()

    # Раунд 1: посредник перед навигационным вычислителем (красный вход от
    # НДБ gps-ins) + разбиение «10. Радиосвязь»: fn-cmd-auth уходит в
    # исполнитель с зелёным входом от валидатора.
    apply_filter(
        doc,
        "blk-nav",
        red_edge_ids={"e-gps-nav"},
        new_name="04а. Фильтр навигационных данных",
        position={"x": 1160, "y": 80},
    )
    apply_split(
        doc,
        "blk-radio",
        moved_fn="fn-cmd-auth",
        new_name="11. Контроль критичных команд",
        position={"x": 720, "y": 431},
    )

    # Раунд 2: посредники перед остальными ДДБПЦД — радиосвязью (красный вход
    # от оператора шлюза) и подсистемой расхождения (красный вход от НДБ ИИ).
    apply_filter(
        doc,
        "blk-radio",
        red_edge_ids={"e-lock-radio"},
        new_name="10а. Фильтр радиоданных",
        position={"x": 280, "y": 550},
    )
    apply_filter(
        doc,
        "blk-avoid",
        red_edge_ids={"e-ai-avoid"},
        new_name="08а. Фильтр потока манёвра",
        position={"x": 2210, "y": 80},
    )

    # Переносимый исполнитель остаётся в ЛГ «Связь и позиционирование»
    # (наследование ЛГ по конструкции советника); посредники вне ЛГ.

    # Раунд 4 (v0.03.02d): завершение размещения обязательных механизмов
    # (советы goal-coverage советника). Домены — по смыслу контуров
    # безопасности; все входы принимающих доменов зелёные, картина доверия
    # не меняется (ДДБ остаются ДДБ, посредники — ДДБПЦД).
    final_placements = [
        {"function": "fn-thruster-power", "block": "blk-avoid"},
        {"function": "fn-brake", "block": "blk-avoid"},
        {"function": "fn-mission-auth", "block": "blk-radio-exec"},
        {"function": "fn-sign", "block": "blk-radio"},
    ]
    placed = {(a["function"], a["block"]) for a in doc["assignments"]}
    for item in final_placements:
        key = (item["function"], item["block"])
        if key not in placed:
            doc["assignments"].append(dict(item))

    # ДП примера 3 (v0.03.02d): встраиваются в state.yaml (секция sequences,
    # режим строгих идентификаторов) — кросс-проверка ДП↔ДАП выполняется
    # и в интерфейсе, и через skib check.
    sequences_path = DST.parent / "sequences.yaml"
    sequences_doc = yaml.safe_load(sequences_path.read_text(encoding="utf-8"))
    doc["sequences"] = sequences_doc["sequences"]

    # Косметика: метка потока через посредник (численно нейтрально).
    for edge in doc["architecture"]["edges"]:
        if edge["id"] == "e-gps-nav-via":
            edge["label"] = "очищенное навигационное решение"
        if edge["id"] == "e-lock-radio-via":
            edge["label"] = "очищенное разрешение шлюзования"
        if edge["id"] == "e-ai-avoid-via":
            edge["label"] = "очищенный план манёвра"
        if edge["id"] == "blk-radio-exec-link":
            edge["label"] = "критичные команды"

    doc["meta"] = {
        "savedAt": "2026-12-16T00:00:00Z",
        "source": "Пример 3: безэкипажное судно после оптимизации по советам советника (v0.03.02d)",
    }
    system = doc["architecture"]["system"]
    system["name"] = "Безэкипажное судно-доставщик (оптимизированное)"
    system["description"] = (
        "Пример 3: архитектура после применения рекомендаций советника —"
        " посредники перед ДДБПЦД (навигация, радиосвязь, расхождение),"
        " разбиение радиосвязи «валидатор + исполнитель» и полное размещение"
        " всех 10 механизмов безопасности"
    )
    save(doc, DST)


if __name__ == "__main__":
    main()
