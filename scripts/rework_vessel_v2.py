#!/usr/bin/env python3
"""
Переработка ДАП примера 3 «Безэкипажное судно — оптимизированное»:
честная семантика forceTrusted (AGENTS.md) + повторная оптимизация по
рекомендациям советчика (skib advice) + ДП с полным покрытием разрешённых
взаимодействий ДАП.

Что меняется (раунд 5, v0.03.02d — номер версии не меняется):
1. forceTrusted переносится с посредников на периферийные сенсоры
   «01. Навигация GPS/INS», «02. Камера», «03. Лидар»: внешние данные
   приходят не через монитор безопасности (входящей стрелки нет),
   компрометация критична для ЦБ (g-cargo-zone/g-move-limits/g-safe-distance),
   собственных ФБ нет — канонический случай «доверенных датчиков».
2. Посредники «04а/10а/08а» (filterCandidate, forceTrusted + красный вход)
   удалены — признак forceTrusted маскировал отсутствие контроля целостности
   (3 × W-013). Красные потоки идут напрямую в ДДБПЦД-валидаторы:
   - разрешение шлюзования (ext-lock) → «11. Контроль критичных команд»
     (fn-mission-auth/fn-cmd-auth — подлинность разрешений и команд);
   - план манёвра (бортовой ИИ) → «08. Подсистема расхождения» (fn-avoid —
     расчёт манёвра уклонения по плану и обстановке).
3. trusted-split (partitionCandidate, downstream) «08. Подсистема расхождения»:
   валидатор fn-avoid (красный вход от ИИ, ДДБПЦД) + исполнитель
   «12. Исполнительный контур движения» (fn-thruster-power + fn-brake,
   зелёный вход от валидатора, ДДБ) — совет советчика ΔC = 200 на
   переработанной модели (V1/W-021: 3 механизма в одном доверенном домене).
4. Новый поток «проверенные команды движения» radio-exec → исполнитель
   движения: завершает контур управления (валидация команд → исполнение),
   роль взаимодействия показывается в ДП.
5. ДП: 4 сценария, покрывающие каждое разрешённое в ДАП взаимодействие
   (все 19 стрелок, все 12 внутренних доменов + 2 внешние системы —
   W-008 не возникает): seq-1 обновление прошивки, seq-2 приём миссии
   и контроль команд, seq-3 движение с контролем обстановки, seq-4 выгрузка
   и отчёт.

Итог (skib): C_системы 943 → 635, размещение 10/10, цели 9/9 зелёные,
«Проверить» и «Проверить ДП» без ошибок и без W-013/W-008.

Запуск: python3 scripts/rework_vessel_v2.py
"""
import math
import pathlib

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
SAMPLES = ROOT / "samples/vessel-optimized"
SRC = SAMPLES / "state.yaml"


def load() -> dict:
    return yaml.safe_load(SRC.read_text(encoding="utf-8"))


def save(doc: dict, path: pathlib.Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = yaml.dump(doc, sort_keys=False, allow_unicode=True, width=100)
    path.write_text(text, encoding="utf-8")
    print(f"записано: {path}")


def main() -> None:
    doc = load()
    arch = doc["architecture"]

    # --- 1. Сенсоры: правильное применение forceTrusted («доверенные датчики») ---
    sensors = {"blk-gps-ins", "blk-cam", "blk-lidar"}
    filters = {"blk-nav-filter", "blk-radio-filter", "blk-avoid-filter"}

    blocks = []
    for b in arch["blocks"]:
        if b["id"] in filters:
            continue
        if b["id"] in sensors:
            b = dict(b, forceTrusted=True)
        blocks.append(b)
    # Исполнитель разбиения — после radio-exec (номер 12 по порядку следования).
    # C_блока = 2 от первого разбиения (round(3*7/11)); после переноса
    # fn-brake (round(2*3/7) = 1) остаётся 1.
    blocks.append(
        {
            "id": "blk-avoid-exec",
            "name": "12. Исполнительный контур движения",
            "cost": 1,
            "group": "lg-3",
            "position": {"x": 2210, "y": 431},
        }
    )
    # Второе честное разбиение (советчик, ΔC = 25): экстренное торможение —
    # отдельный механизм безопасности со своей границей доверия; C_блока
    # делится как round(2*3/7) = 1 + 1 (без артефакта нулевой оценки).
    blocks.append(
        {
            "id": "blk-brake",
            "name": "13. Контроль экстренного торможения",
            "cost": 1,
            "group": "lg-3",
            "position": {"x": 2210, "y": 665},
        }
    )
    # Валидатор разбиения: C_блока делится пропорционально переносимым
    # функциям (round(3*7/11) = 2 исполнитель, 3-2 = 1 валидатор) — как
    # partitionCandidate(src/engine/advisor.ts).
    for b in blocks:
        if b["id"] == "blk-avoid":
            b["cost"] = 1
            b["position"] = {"x": 2210, "y": 197}

    # --- 2. Стрелки: посредники удалены, красные потоки — в ДДБПЦД-валидаторы ---
    drop = {"e-gps-nav-via", "e-lock-radio-via", "e-ai-avoid-via"}
    # Перенаправление красных потоков: посредник → потребитель-валидатор.
    reroute = {
        "e-gps-nav": "blk-nav",  # GPS/INS → навигационный вычислитель
        "e-ai-avoid": "blk-avoid",  # план манёвра ИИ → валидатор расхождения
    }
    edges = []
    for e in arch["edges"]:
        if e["id"] in drop:
            continue
        if e["id"] == "e-lock-radio":
            edges.append(
                {
                    "id": "e-lock-exec",
                    "from": "ext-lock",
                    "to": "blk-radio-exec",
                    "label": "разрешение шлюзования",
                }
            )
        elif e["id"] in reroute:
            edges.append(dict(e, to=reroute[e["id"]]))
        elif e["id"] == "blk-radio-exec-link":
            edges.append(
                {
                    "id": "e-radio-exec",
                    "from": "blk-radio",
                    "to": "blk-radio-exec",
                    "label": "критичные команды",
                }
            )
        elif e["id"] == "e-shore-radio":
            edges.append(
                dict(
                    e,
                    label="судоходная обстановка, миссия и критичные команды",
                )
            )
        else:
            edges.append(e)
    edges.append(
        {
            "id": "e-exec-avoid",
            "from": "blk-radio-exec",
            "to": "blk-avoid-exec",
            "label": "проверенные команды движения",
        }
    )
    edges.append(
        {
            "id": "e-avoid-exec-link",
            "from": "blk-avoid",
            "to": "blk-avoid-exec",
            "label": "проверенный манёвр",
        }
    )
    edges.append(
        {
            "id": "e-exec-brake",
            "from": "blk-avoid-exec",
            "to": "blk-brake",
            "label": "команда экстренного торможения",
        }
    )

    arch["blocks"] = blocks
    arch["edges"] = edges
    arch["system"]["description"] = (
        "Пример 3: архитектура после повторной оптимизации по рекомендациям советника — "
        "forceTrusted перенесён с посредников на периферийные сенсоры (доверенные датчики), "
        "красные потоки принимают ДДБПЦД-валидаторы (контроль команд и разбиение расхождения "
        "«валидатор + исполнитель»), размещены все 10 механизмов безопасности"
    )

    # --- 3. Размещения: исполнительные функции переезжают в blk-avoid-exec, ---
    # ---     торможение — в отдельный домен blk-brake                     ---
    assignments = []
    for a in doc["assignments"]:
        if a["function"] == "fn-thruster-power":
            a = dict(a, block="blk-avoid-exec")
        if a["function"] == "fn-brake":
            a = dict(a, block="blk-brake")
        assignments.append(a)
    doc["assignments"] = assignments

    doc["meta"] = {
        "savedAt": "2026-12-16T00:00:00Z",
        "source": "Пример 3: переработка ДАП — честная семантика forceTrusted, "
        "разбиение расхождения по совету советчика, ДП с полным покрытием "
        "разрешённых взаимодействий (v0.03.02d)",
    }

    # --- 4. ДП: четыре сценария, полное покрытие взаимодействий ДАП ---
    doc["sequences"] = build_sequences()

    save(doc, SAMPLES / "state.yaml")
    export_architecture(doc)
    export_security(doc)
    export_sequences(doc)


def build_sequences() -> list:
    """Четыре ДП: каждое разрешённое в ДАП взаимодействие показано в роли."""
    return [
        {
            "id": "seq-1",
            "name": "Удалённое обновление прошивки",
            "lifelines": ["ext-shore", "blk-radio", "blk-ota", "blk-nav", "blk-ai"],
            "arrows": [
                {"id": "a-1", "from": "ext-shore", "to": "blk-radio", "label": "команда удалённого обновления прошивки"},
                {"id": "a-2", "from": "blk-radio", "to": "blk-ota", "label": "передача пакета образа (OTA)"},
                {"id": "a-3", "from": "blk-ota", "to": "blk-ota", "label": "проверка подписи образа"},
                {"id": "a-4", "from": "blk-ota", "to": "blk-ota", "label": "применение верифицированной прошивки"},
                {"id": "a-5", "from": "blk-ota", "to": "blk-nav", "label": "ввод прошивки в работу"},
                {"id": "a-6", "from": "blk-ota", "to": "blk-ai", "label": "обновление моделей ИИ"},
                {"id": "a-7", "from": "blk-ota", "to": "blk-ota", "label": "отклонение обновления"},
                {"id": "a-8", "from": "blk-ota", "to": "blk-ota", "label": "запись события безопасности"},
            ],
            "blocks": [
                {
                    "id": "g-1",
                    "kind": "loop",
                    "name": "до получения полного образа",
                    "color": "#1E88E5",
                    "arrows": ["a-1", "a-2"],
                },
                {
                    "id": "g-2",
                    "kind": "cond",
                    "name": "подлинность прошивки подтверждена",
                    "thenLabel": "нормальное обновление",
                    "elseLabel": "нарушение подлинности",
                    "elseFrom": "a-7",
                    "arrows": ["a-3", "a-4", "a-5", "a-6", "a-7", "a-8"],
                },
            ],
        },
        {
            "id": "seq-2",
            "name": "Приём миссии и контроль критичных команд",
            "lifelines": [
                "ext-shore",
                "ext-lock",
                "blk-radio",
                "blk-radio-exec",
                "blk-nav",
                "blk-avoid-exec",
            ],
            "arrows": [
                {"id": "a-1", "from": "ext-shore", "to": "blk-radio", "label": "передача новой миссии"},
                {"id": "a-2", "from": "blk-radio", "to": "blk-radio-exec", "label": "передача критичных команд миссии"},
                {"id": "a-3", "from": "blk-radio-exec", "to": "blk-radio-exec", "label": "контроль подлинности миссии и критичных команд"},
                {"id": "a-4", "from": "blk-radio", "to": "blk-nav", "label": "приём миссии на борту"},
                {"id": "a-5", "from": "blk-radio", "to": "ext-lock", "label": "заявка на шлюзование"},
                {"id": "a-6", "from": "ext-lock", "to": "blk-radio-exec", "label": "разрешение шлюзования"},
                {"id": "a-7", "from": "blk-radio-exec", "to": "blk-avoid-exec", "label": "проверенные команды движения"},
                {"id": "a-8", "from": "blk-radio-exec", "to": "blk-radio-exec", "label": "отказ: команда не проходит контроль подлинности"},
            ],
            "blocks": [
                {
                    "id": "g-1",
                    "kind": "cond",
                    "name": "подлинность подтверждена, разрешение шлюзования получено",
                    "thenLabel": "команды передаются исполнителю движения",
                    "elseLabel": "команда отклонена",
                    "elseFrom": "a-8",
                    "arrows": ["a-2", "a-3", "a-4", "a-5", "a-6", "a-7", "a-8"],
                }
            ],
        },
        {
            "id": "seq-3",
            "name": "Движение по маршруту с контролем обстановки",
            "lifelines": [
                "blk-gps-ins",
                "blk-cam",
                "blk-lidar",
                "blk-vision",
                "blk-nav",
                "blk-ai",
                "blk-avoid",
                "blk-avoid-exec",
                "blk-brake",
            ],
            "arrows": [
                {"id": "a-1", "from": "blk-cam", "to": "blk-vision", "label": "видеопоток"},
                {"id": "a-2", "from": "blk-lidar", "to": "blk-vision", "label": "облако точек"},
                {"id": "a-3", "from": "blk-vision", "to": "blk-ai", "label": "распознанная обстановка"},
                {"id": "a-4", "from": "blk-gps-ins", "to": "blk-nav", "label": "навигационное решение"},
                {"id": "a-5", "from": "blk-nav", "to": "blk-ai", "label": "данные курса и позиции"},
                {"id": "a-6", "from": "blk-ai", "to": "blk-avoid", "label": "план манёвра"},
                {"id": "a-7", "from": "blk-avoid", "to": "blk-avoid", "label": "расчёт манёвра уклонения по плану и обстановке"},
                {"id": "a-8", "from": "blk-avoid", "to": "blk-nav", "label": "корректировка маршрута"},
                {"id": "a-9", "from": "blk-avoid", "to": "blk-avoid-exec", "label": "проверенный манёвр"},
                {"id": "a-10", "from": "blk-avoid-exec", "to": "blk-avoid-exec", "label": "контроль питания движителей"},
                {"id": "a-11", "from": "blk-avoid-exec", "to": "blk-brake", "label": "команда экстренного торможения"},
                {"id": "a-12", "from": "blk-brake", "to": "blk-brake", "label": "контроль приводов экстренного торможения"},
            ],
            "blocks": [
                {
                    "id": "g-1",
                    "kind": "loop",
                    "name": "контроль обстановки по ходу движения",
                    "color": "#1E88E5",
                    "arrows": ["a-1", "a-2", "a-3", "a-4", "a-5", "a-6", "a-7", "a-8", "a-9"],
                },
                {
                    "id": "g-2",
                    "kind": "cond",
                    "name": "манёвр подтверждён валидатором расхождения",
                    "thenLabel": "нормальное исполнение манёвра",
                    "elseLabel": "аварийная остановка",
                    "elseFrom": "a-11",
                    "arrows": ["a-10", "a-11", "a-12"],
                },
            ],
        },
        {
            "id": "seq-4",
            "name": "Выгрузка и отчёт о выполнении миссии",
            "lifelines": ["blk-nav", "blk-cargo", "ext-shore"],
            "arrows": [
                {"id": "a-1", "from": "blk-nav", "to": "blk-cargo", "label": "маршрутный лист"},
                {"id": "a-2", "from": "blk-cargo", "to": "blk-cargo", "label": "контроль питания привода выгрузки в авторизованном районе"},
                {"id": "a-3", "from": "blk-cargo", "to": "ext-shore", "label": "статус груза и отчёт о выполнении миссии"},
            ],
            "blocks": [],
        },
    ]


def export_architecture(doc: dict) -> None:
    """architecture.yaml — архитектурная часть состояния."""
    arch = doc["architecture"]
    out = {
        "version": 1,
        "system": arch["system"],
        "blocks": arch["blocks"],
        "edges": arch["edges"],
        "groups": arch["groups"],
    }
    save(out, SAMPLES / "architecture.yaml")


def export_security(doc: dict) -> None:
    """security.yaml — цели и функции (без изменений переработки)."""
    sec = doc["security"]
    out = {"version": 1, "assumptions": sec["assumptions"], "goals": sec["goals"], "functions": sec["functions"]}
    save(out, SAMPLES / "security.yaml")


def export_sequences(doc: dict) -> None:
    """sequences.yaml — ДП как самостоятельный файл примера."""
    save({"version": 1, "sequences": doc["sequences"]}, SAMPLES / "sequences.yaml")


if __name__ == "__main__":
    main()
