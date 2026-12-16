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
 * Пример 3 — безэкипажное судно-доставщик после оптимизации (v0.03.02d).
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
 *   входом от валидатора (устраняет находку V1/W-021 исходного размещения;
 *   ΔC = 175 по советчику);
 * - v0.03.02d: завершено размещение всех 10 механизмов (советы
 *   goal-coverage; без него проверка «Проверить» падает с 7 × E-502 —
 *   безусловные цели ПЛО с неразмещёнными обязательными функциями):
 *   fn-thruster-power и fn-brake → «08. Подсистема расхождения»
 *   (исполнительный контур движения), fn-mission-auth → «11. Контроль
 *   критичных команд» (миссия доставляется критичными командами),
 *   fn-sign → «10. Радиосвязь» (подпись исходящих данных).
 *
 * Числа (skib compare samples/vessel/state.yaml samples/vessel-optimized/state.yaml):
 * C_системы 943 → 618, ожидаемое снижение 325 усл. ед. (34,5 %);
 * ДВБ: 5 доменов/938 → 9 доменов/613 (99 % → 99 %).
 * Проверка «Проверить» проходит без ошибок: цели 9/9 зелёные, состояние
 * системы зелёное. Предупреждения — содержательные триггеры сверки, а не
 * ошибки: 3 × W-013 (обоснование посредников forceTrusted), 3 × W-021/V1
 * (домены с несколькими механизмами — блк-avoid, блк-radio, блк-radio-exec;
 * советчик даёт кандидатов разбиения ΔC 65/50/15 — материал следующей
 * итерации оптимизации), 2 × W-022/V2, W-024/V4 (сверка оценок blk-nav и
 * blk-radio), W-025/V5, W-026/V6, 3 × W-008 (cam/lidar/vision вне ДП —
 * информационно, П-12).
 *
 * ДП (v0.03.02d): seq-1 «Удалённое обновление прошивки» (5 линий жизни,
 * 8 стрелок) и seq-2 «Выполнение новой миссии» (12 линий жизни, 20 стрелок:
 * критичные команды через исполнитель разбиения, красные потоки через
 * посредников) — встроены в state.yaml (секция sequences) и грузятся
 * демо-загрузкой; каждая стрелка (кроме self) опирается на связь ДАП
 * с точным направлением (П-3), кросс-проверка ДП↔ДАП (E-601) проходит.
 *
 * Строки — единый источник данных: файлы в tests/fixtures/vessel-optimized
 * и samples/vessel-optimized генерируются скриптом scripts/emit-fixtures.ts
 * и сверяются unit-тестом fixtures.test.ts; воспроизводимость модели —
 * scripts/optimize_vessel.py.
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
