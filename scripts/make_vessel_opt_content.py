#!/usr/bin/env python3
"""
Генерация src/samples/vessel-optimized/content.ts из файлов
samples/vessel-optimized/ (единый источник — как у примеров 1 и 2).
Запуск: python3 scripts/make_vessel_opt_content.py
"""

import json
import pathlib

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
SAMPLES = ROOT / "samples/vessel-optimized"
OUT = ROOT / "src/samples/vessel-optimized/content.ts"

HEADER = """/**
 * Пример 3 — безэкипажное судно-доставщик после оптимизации (v0.03.02c).
 *
 * Архитектура получена применением рекомендаций советника (skib advice)
 * к примеру 2 точными конструкциями движка (src/engine/advisor.ts):
 * - filter-domain (дешёвый посредник, C_блока = 1, forceTrusted) перед всеми
 *   тремя ДДБПЦД — «04а. Фильтр навигационных данных» (красный вход от
 *   GPS/INS), «10а. Фильтр радиоданных» (красный вход от оператора шлюза),
 *   «08а. Фильтр потока манёвра» (красный вход от бортового ИИ): исходный
 *   домен возвращается из ДДБПЦД в ДДБ (K 10 → 5);
 * - trusted-split «валидатор + исполнитель» для «10. Радиосвязь»:
 *   fn-cmd-auth переезжает в «11. Контроль критичных команд» с зелёным
 *   входом от валидатора (устраняет находку V1/W-021 — две функции
 *   безопасности в одном домене; ΔC = 175 по советчику).
 *
 * Числа (skib compare samples/vessel/state.yaml samples/vessel-optimized/state.yaml):
 * C_системы 943 → 468, ожидаемое снижение 475 усл. ед. (50,4 %);
 * ДВБ: 5 доменов/938 → 9 доменов/463 (99 % в обоих случаях).
 * Размещения функций — как в примере 2 (6 из 10), цели и предположения
 * те же: сравнение изолирует эффект перестроения архитектуры.
 *
 * Проверка оптимизированной модели остаётся содержательной (skib check):
 * 3 × W-013 — посредники forceTrusted с красным входом (обоснование:
 * доверенные элементы без собственных ФБ, повышающие целостность потока —
 * допустимый по подсказке W-013 паттерн), W-024/V4 — сверка ручных оценок
 * сходных доменов blk-nav (4) и blk-radio (1), W-025/V5 — сверка оценки
 * blk-radio с числом связей; это триггеры сверки, а не ошибки. 7 × E-502 и
 * 4 × W-006 унаследованы от примера 2 (размещения 4 функций — вне рамки
 * данной оптимизации).
 *
 * Строки — единый источник данных: файлы в tests/fixtures/vessel-optimized
 * и samples/vessel-optimized генерируются скриптом scripts/emit-fixtures.ts
 * и сверяются unit-тестом fixtures.test.ts.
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
    assignments = yaml.safe_load(
        (SAMPLES / "state.yaml").read_text(encoding="utf-8")
    )["assignments"]

    parts = [HEADER]
    parts.append(f"export const DEMO_ARCHITECTURE_YAML = `{arch}`;\n\n")
    parts.append(f"export const DEMO_SECURITY_YAML = `{sec}`;\n\n")
    parts.append(f"export const DEMO_PUML = `{puml}`;\n\n")
    parts.append(f"export const DEMO_STATE_YAML = `{state}`;\n\n")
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
