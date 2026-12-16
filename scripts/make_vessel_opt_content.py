#!/usr/bin/env python3
"""
Генерация src/samples/vessel-optimized/content.ts из файлов
samples/vessel-optimized/ (единый источник — как у примеров 1 и 2).
Запуск: python3 scripts/make_vessel_opt_content.py
"""

import pathlib

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
SAMPLES = ROOT / "samples/vessel-optimized"
OUT = ROOT / "src/samples/vessel-optimized/content.ts"

HEADER = """/**
 * Пример 3 — безэкипажное судно-доставщик после повторной оптимизации (v0.03.02d).
 *
 * Архитектура получена переработкой ДАП по честной семантике forceTrusted
 * (AGENTS.md) с применением рекомендаций советчика (skib advice) точными
 * конструкциями движка (src/engine/advisor.ts):
 * - forceTrusted перенесён с посредников на периферийные сенсоры «01. Навигация
 *   GPS/INS», «02. Камера», «03. Лидар»: внешние данные приходят не через монитор
 *   безопасности (входящей стрелки нет), компрометация критична для ЦБ
 *   (g-cargo-zone/g-move-limits/g-safe-distance), собственных ФБ нет —
 *   канонический случай «доверенных датчиков»;
 * - посредники-фильтры «04а/10а/08а» (filterCandidate: forceTrusted + красный
 *   вход) удалены — признак forceTrusted маскировал отсутствие контроля
 *   целостности (3 × W-013). Красные потоки принимают ДДБПЦД-валидаторы:
 *   разрешение шлюзования → «11. Контроль критичных команд» (fn-mission-auth/
 *   fn-cmd-auth), план манёвра ИИ → «08. Подсистема расхождения» (fn-avoid);
 * - trusted-split «валидатор + исполнитель» для «08. Подсистема расхождения»
 *   (советчик ΔC = 200 на переработанной модели): валидатор fn-avoid (красный
 *   вход от ИИ) + «12. Исполнительный контур движения» (fn-thruster-power,
 *   зелёный вход от валидатора); второе честное разбиение (ΔC = 25):
 *   «13. Контроль экстренного торможения» (fn-brake) — отдельная граница
 *   доверия аварийного контура;
 * - новый поток «проверенные команды движения» radio-exec → исполнитель
 *   движения завершает контур управления (роль показана в seq-2);
 * - кандидаты разбиения для «10. Радиосвязь» (ΔC = 40) и «11. Контроль
 *   критичных команд» (ΔC = 75) ОТКЛОНЕНЫ: деление C_блока = 1 между частями
 *   даёт валидатору C_блока = 0 — «бесплатный» доверенный домен (артефакт
 *   округления, тот же класс трюков, что forceTrusted-посредники); функции
 *   сгруппированы по контурам (канал: fn-ais-auth + fn-sign; контроль команд:
 *   fn-cmd-auth + fn-mission-auth) — V1/V2 остаются информационными триггерами.
 *
 * Числа (skib compare samples/vessel/state.yaml samples/vessel-optimized/state.yaml):
 * C_системы 943 → 610, ожидаемое снижение 333 усл. ед. (35,3 %); честная
 * переработка дешевле прежнего варианта с forceTrusted-посредниками
 * (618): + сенсоры forceTrusted (35), − посредники (30), линия расхождения
 * 165+10 → 105 (валидатор 60 + исполнитель 30 + торможение 15).
 * ДВБ: 9 доменов/613 → 11 доменов/608 (99 % → 100 %).
 * Проверка «Проверить» проходит без ошибок И без предупреждений W-013:
 * цели 9/9 зелёные, система зелёная, все входы принимающих доменов зелёные.
 * Остаточные находки — триггеры сверки, не ошибки: V1/W-021 ×2 (radio,
 * radio-exec — разбиения отклонены как артефакт C_блока = 0), 2 × W-022/V2,
 * W-024/V4 (сверка оценок blk-nav и blk-radio), W-026/V6.
 *
 * ДП: 4 сценария, покрывающие КАЖДОЕ разрешённое в ДАП взаимодействие (все
 * 20 стрелок ДАП и все 13 внутренних + 2 внешних домена — W-008 не возникает):
 * seq-1 «Удалённое обновление прошивки» (5 линий жизни, 8 стрелок),
 * seq-2 «Приём миссии и контроль критичных команд» (6 линий жизни, 8 стрелок:
 * миссия, команды, разрешение шлюзования через ДДБПЦД-валидатор, ветвление
 * «команды передаются исполнителю / команда отклонена»), seq-3 «Движение по
 * маршруту с контролем обстановки» (9 линий жизни, 12 стрелок: сенсорный
 * контур, красный план манёвра от ИИ, цикл контроля, ветвление «нормальное
 * исполнение / аварийная остановка» через домен торможения), seq-4 «Выгрузка
 * и отчёт о выполнении миссии» (3 линии жизни, 3 стрелки) — встроены в
 * state.yaml (секция sequences) и грузятся демо-загрузкой; каждая стрелка
 * (кроме self) опирается на связь ДАП с точным направлением (П-3).
 *
 * Строки — единый источник данных: файлы в tests/fixtures/vessel-optimized
 * и samples/vessel-optimized генерируются скриптом scripts/emit-fixtures.ts
 * и сверяются unit-тестом fixtures.test.ts; воспроизводимость модели —
 * scripts/rework_vessel_v2.py (переработка ДАП поверх rounds 1–4
 * scripts/optimize_vessel.py).
 */

"""


def esc(text: str) -> str:
    assert "`" not in text, "обратная кавычка в YAML недопустима для шаблона"
    assert "${" not in text, "подстановка в YAML недопустима для шаблона"
    return text


def main() -> None:
    arch = esc((SAMPLES / "architecture.yaml").read_text(encoding="utf-8"))
    sec = esc((SAMPLES / "security.yaml").read_text(encoding="utf-8"))
    state = esc((SAMPLES / "state.yaml").read_text(encoding="utf-8"))
    puml = esc((SAMPLES / "architecture.puml").read_text(encoding="utf-8"))
    seq = esc((SAMPLES / "sequences.yaml").read_text(encoding="utf-8"))
    state_doc = yaml.safe_load(
        (SAMPLES / "state.yaml").read_text(encoding="utf-8")
    )
    assignments = state_doc["assignments"]
    assert len(assignments) == 10, f"ожидаются размещения 10/10, получено {len(assignments)}"

    parts = [HEADER]
    parts.append(f"export const DEMO_ARCHITECTURE_YAML = `{arch}`;\n\n")
    parts.append(f"export const DEMO_SECURITY_YAML = `{sec}`;\n\n")
    parts.append(f"export const DEMO_PUML = `{puml}`;\n\n")
    parts.append(f"export const DEMO_STATE_YAML = `{state}`;\n\n")
    parts.append(f"export const DEMO_SEQUENCES_YAML = `{seq}`;\n\n")
    parts.append(
        "/** Размещения функций: третий пример демонстрирует готовую"
        " оптимизированную архитектуру (в отличие от примеров 1–2, где"
        " размещения — шаг 1 для студента). */\n"
    )
    lines = ["export const DEMO_ASSIGNMENTS: ReadonlyArray<{ function: string; block: string }> = ["]
    for item in assignments:
        lines.append(f"  {{ function: '{item['function']}', block: '{item['block']}' }},")
    lines.append("];")
    parts.append("\n".join(lines) + "\n")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("".join(parts), encoding="utf-8")
    print(f"записан {OUT} ({OUT.stat().st_size} байт)")


if __name__ == "__main__":
    main()
