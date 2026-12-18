#!/usr/bin/env python3
"""
Повторная оптимизация примера 3 «Безэкипажное судно — оптимизированное»
с учётом доработок советчика v0.03.02e (V2/W-022 по всем уникальным ФБ,
baseline validated/provisional, securitySplits) — раунд 6.

Советчик на модели v0.03.02d даёт baseline = provisional:
- V2/W-022 «blk-radio» («10. Радиосвязь», ДДБПЦД): 2 уникальные ФБ
  (fn-ais-auth, fn-sign) при C_блока = 1 — оценка занижена;
- V2/W-022 «blk-radio-exec» («11. Контроль критичных команд», ДДБПЦД):
  2 уникальные ФБ (fn-cmd-auth, fn-mission-auth) при C_блока = 1;
- V1/W-021 на обоих доменах (несколько ФБ в одном доверенном домене);
- securitySplits (trusted-split, downstream): ΔC = 90/90 и 75/75.

Правило AGENTS.md: не включать несколько ФБ в один ДДБ/ДДБПЦД. Применяются
оба разбиения с семантической маршрутизацией (валидатор хранит красный вход,
исполнитель получает зелёный вход от валидатора):
1. «10. Радиосвязь» (ДДБПЦД) оставляет fn-ais-auth — приём красного потока
   из эфира; fn-sign переезжает в «15. Подпись исходящих данных» (ДДБ, зелёный
   вход от валидатора); исходящий поток «заявка на шлюзование» идёт через
   подпись: radio → sign → ether (подпись реально на исходящем потоке).
2. «11. Контроль авторизации миссии» (ДДБПЦД, переименован) оставляет
   fn-mission-auth — приём красного разрешения шлюзования из эфира;
   fn-cmd-auth переезжает в «14. Контроль подлинности команд» (ДДБ, зелёные
   входы: критичные команды от radio + авторизованная миссия от валидатора);
   поток «проверенные команды движения» замыкается с исполнителя команд на
   «12. Исполнительный контур движения».
3. С3 filter-domain отклонены: кандидаты дают W-013 + E-601 + W-008
   (посредник-фильтр вне контура ДАП-Д) — согласуется с раундом 5.

Итог: C_системы 660 → 583 (−11,7 %), калибровка V1–V6 чистая
(baseline = validated), ДП перестроены с полным покрытием.

Запуск: python3 scripts/optimize_vessel_v3.py
"""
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


DESCRIPTION = (
    "Пример 3: архитектура после повторной оптимизации по доработанным "
    "рекомендациям советчика (v0.03.02e: V2/W-022 по всем уникальным ФБ, "
    "baseline, securitySplits) — forceTrusted на периферийных сенсорах "
    "(доверенные датчики), красные потоки из неблагонадёжной среды принимают "
    "ДДБПЦД-валидаторы, каждый доверенный домен несёт одну функцию "
    "безопасности (trusted-split «валидатор + исполнитель» для контура связи "
    "и команд). Все взаимодействия со смежными системами идут через внешнюю "
    "неблагонадёжную среду «Радиоэфир» (благонадёжность среды не оговорена "
    "предположением безопасности): входящие и исходящие потоки проходят через "
    "неё и становятся низкоцелостными (красными)"
)


def main() -> None:
    doc = load()
    arch = doc["architecture"]

    # --- 1. Блоки: переименование валидатора миссии + два новых домена ---
    blocks = []
    for b in arch["blocks"]:
        if b["id"] == "blk-radio-exec":
            b = dict(b, name="11. Контроль авторизации миссии")
        blocks.append(b)
    # Исполнитель разбиения «Радиосвязи»: fn-cmd-auth — зелёные входы
    # (критичные команды от валидатора AIS + авторизованная миссия).
    blocks.append(
        {
            "id": "blk-cmd-exec",
            "name": "14. Контроль подлинности команд",
            "cost": 1,
            "group": "lg-1",
            "position": {"x": 910, "y": 431},
        }
    )
    # Исполнитель разбиения «Контроля критичных команд»: fn-sign — зелёный
    # вход от валидатора AIS, подписывает исходящий поток в среду.
    blocks.append(
        {
            "id": "blk-sign",
            "name": "15. Подпись исходящих данных",
            "cost": 1,
            "group": "lg-1",
            "position": {"x": 720, "y": 197},
        }
    )
    arch["blocks"] = blocks

    # --- 2. Стрелки: команды и заявка идут через исполнителей ---
    edges = []
    for e in arch["edges"]:
        if e["id"] == "e-radio-exec":
            # Критичные команды: radio (валидатор AIS) → контроль команд.
            edges.append(
                {
                    "id": "e-radio-exec",
                    "from": "blk-radio",
                    "to": "blk-cmd-exec",
                    "label": "критичные команды",
                }
            )
        elif e["id"] == "e-radio-med":
            # Заявка на шлюзование уходит в среду через подпись.
            edges.append(
                {
                    "id": "e-radio-sign",
                    "from": "blk-radio",
                    "to": "blk-sign",
                    "label": "заявка на шлюзование для подписи",
                }
            )
            edges.append(
                {
                    "id": "e-sign-med",
                    "from": "blk-sign",
                    "to": "ext-ether",
                    "label": "подписанная заявка на шлюзование",
                }
            )
        elif e["id"] == "e-exec-avoid":
            # Проверенные команды движения выдаёт исполнитель команд.
            edges.append(
                {
                    "id": "e-exec-avoid",
                    "from": "blk-cmd-exec",
                    "to": "blk-avoid-exec",
                    "label": "проверенные команды движения",
                }
            )
        else:
            edges.append(e)
    edges.append(
        {
            "id": "e-mission-cmd",
            "from": "blk-radio-exec",
            "to": "blk-cmd-exec",
            "label": "авторизованная миссия",
        }
    )
    arch["edges"] = edges
    arch["system"]["description"] = DESCRIPTION

    # --- 3. Размещения: по одной ФБ в каждом доверенном домене ---
    reroute = {"fn-cmd-auth": "blk-cmd-exec", "fn-sign": "blk-sign"}
    doc["assignments"] = [
        dict(a, block=reroute[a["function"]]) if a["function"] in reroute else a
        for a in doc["assignments"]
    ]

    doc["meta"] = {
        "savedAt": "2026-12-17T00:00:00Z",
        "source": "Пример 3: повторная оптимизация по доработанным рекомендациям "
        "советчика v0.03.02e (V2/W-022, baseline, securitySplits) — trusted-split "
        "«валидатор + исполнитель» в контуре связи и команд, по одной ФБ в каждом "
        "доверенном домене, ДП с полным покрытием разрешённых взаимодействий",
    }

    # --- 4. ДП: seq-2 перестраивается через новых исполнителей ---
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
            "lifelines": ["ext-shore", "ext-ether", "blk-radio", "blk-ota", "blk-nav", "blk-ai"],
            "arrows": [
                {"id": "a-1", "from": "ext-shore", "to": "ext-ether", "label": "команда удалённого обновления прошивки"},
                {"id": "a-2", "from": "ext-ether", "to": "blk-radio", "label": "команда и пакет образа из радиоэфира"},
                {"id": "a-3", "from": "blk-radio", "to": "blk-ota", "label": "передача пакета образа (OTA)"},
                {"id": "a-4", "from": "blk-ota", "to": "blk-ota", "label": "проверка подписи образа"},
                {"id": "a-5", "from": "blk-ota", "to": "blk-ota", "label": "применение верифицированной прошивки"},
                {"id": "a-6", "from": "blk-ota", "to": "blk-nav", "label": "ввод прошивки в работу"},
                {"id": "a-7", "from": "blk-ota", "to": "blk-ai", "label": "обновление моделей ИИ"},
                {"id": "a-8", "from": "blk-ota", "to": "blk-ota", "label": "отклонение обновления"},
                {"id": "a-9", "from": "blk-ota", "to": "blk-ota", "label": "запись события безопасности"},
            ],
            "blocks": [
                {
                    "id": "g-1",
                    "kind": "loop",
                    "name": "до получения полного образа",
                    "color": "#1E88E5",
                    "arrows": ["a-1", "a-2", "a-3"],
                },
                {
                    "id": "g-2",
                    "kind": "cond",
                    "name": "подлинность прошивки подтверждена",
                    "thenLabel": "нормальное обновление",
                    "elseLabel": "нарушение подлинности",
                    "elseFrom": "a-8",
                    "arrows": ["a-4", "a-5", "a-6", "a-7", "a-8", "a-9"],
                },
            ],
        },
        {
            "id": "seq-2",
            "name": "Приём миссии, авторизация и контроль критичных команд",
            "lifelines": [
                "ext-shore",
                "ext-lock",
                "ext-ether",
                "blk-radio",
                "blk-sign",
                "blk-radio-exec",
                "blk-cmd-exec",
                "blk-nav",
                "blk-avoid-exec",
            ],
            "arrows": [
                {"id": "a-1", "from": "ext-shore", "to": "ext-ether", "label": "передача новой миссии"},
                {"id": "a-2", "from": "ext-ether", "to": "blk-radio", "label": "миссия из радиоэфира"},
                {"id": "a-3", "from": "blk-radio", "to": "blk-nav", "label": "приём миссии на борту"},
                {"id": "a-4", "from": "blk-radio", "to": "blk-cmd-exec", "label": "передача критичных команд миссии"},
                {"id": "a-5", "from": "blk-cmd-exec", "to": "blk-cmd-exec", "label": "контроль подлинности критичных команд"},
                {"id": "a-6", "from": "blk-radio", "to": "blk-sign", "label": "заявка на шлюзование"},
                {"id": "a-7", "from": "blk-sign", "to": "ext-ether", "label": "подписанная заявка на шлюзование"},
                {"id": "a-8", "from": "ext-ether", "to": "ext-lock", "label": "заявка на шлюзование в радиоэфире"},
                {"id": "a-9", "from": "ext-lock", "to": "ext-ether", "label": "разрешение шлюзования"},
                {"id": "a-10", "from": "ext-ether", "to": "blk-radio-exec", "label": "разрешение шлюзования в радиоэфире"},
                {"id": "a-11", "from": "blk-radio-exec", "to": "blk-cmd-exec", "label": "авторизованная миссия"},
                {"id": "a-12", "from": "blk-cmd-exec", "to": "blk-avoid-exec", "label": "проверенные команды движения"},
                {
                    "id": "a-13",
                    "from": "blk-cmd-exec",
                    "to": "blk-cmd-exec",
                    "label": "отказ: контроль подлинности или авторизации не пройден",
                },
            ],
            "blocks": [
                {
                    "id": "g-1",
                    "kind": "cond",
                    "name": "подлинность команд подтверждена, миссия авторизована",
                    "thenLabel": "команды передаются исполнителю движения",
                    "elseLabel": "команда отклонена",
                    "elseFrom": "a-13",
                    "arrows": ["a-3", "a-4", "a-5", "a-6", "a-7", "a-8", "a-9", "a-10", "a-11", "a-12", "a-13"],
                },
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
            "lifelines": ["blk-nav", "blk-cargo", "ext-ether", "ext-shore"],
            "arrows": [
                {"id": "a-1", "from": "blk-nav", "to": "blk-cargo", "label": "маршрутный лист"},
                {"id": "a-2", "from": "blk-cargo", "to": "blk-cargo", "label": "контроль питания привода выгрузки в авторизованном районе"},
                {"id": "a-3", "from": "blk-cargo", "to": "ext-ether", "label": "статус груза и отчёт о выполнении миссии"},
                {"id": "a-4", "from": "ext-ether", "to": "ext-shore", "label": "статус груза и отчёт в радиоэфире"},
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
