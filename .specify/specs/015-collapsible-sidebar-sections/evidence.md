# Evidence: сворачивание секций боковых панелей (015-collapsible-sidebar-sections)

> Дата: 23.12.2026 · Версия: 0.03.02l · Ветка: feat/collapsible-sidebar-sections-35
> Прогоны воспроизводимы: те же команды в корне репозитория на этом коммите.

## Изменения

- `src/store/appearanceStore.ts` — `SectionId`, `SECTION_IDS`, `collapsedSections`, `toggleSection`, persistence в `skib-appearance-v1` (старые записи совместимы), фильтрация неизвестных ID.
- `src/ui/SectionCollapsible.tsx` (новый) — доступный заголовок-кнопка (aria-expanded, Enter/Space, шеврон), `forceMount` + CSS `hidden` (без размонтирования).
- `src/ui/PoolPanel.tsx`, `GoalsPanel.tsx`, `InspectorPanel.tsx`, `SummaryPanel.tsx`, `DvbPanel.tsx`, `AdvisorPanel.tsx` — секции обёрнуты; разметка, порядок и содержимое сохранены.
- `src/i18n/ru.ts` — строки «Свернуть/Развернуть секцию».
- `tests/unit/appearanceStore.test.ts` — T-U-01…T-U-03; `tests/e2e/sidebar-sections.spec.ts` (новый) — T-E-01…T-E-08.
- `docs/user-guide.md`, `CHANGELOG.md`, версия 0.03.02l (package.json, types.ts, Makefile, Dockerfile).

## Трассировка AC → тесты → прогоны

| AC | Тесты | Прогон | Результат |
|---|---|---|---|
| AC-1 | T-E-01, T-E-02 (unit ФТ-3 через aria) | playwright sidebar-sections | 8/8 PASS, 31.1s |
| AC-2 | T-U-01, T-E-03 | vitest appearanceStore 9/9; playwright | PASS |
| AC-3 | T-E-04 | playwright | PASS |
| AC-4 | T-U-02, T-U-03, T-E-05 | vitest 9/9; playwright | PASS |
| AC-5 | T-E-06, T-E-07 | playwright | PASS |
| AC-6 | T-E-08 | playwright | PASS |
| AC-7 | весь набор + регрессия | см. ниже | PASS |

## Полный quality gate (локально, этот коммит)

- `make quick` — зелёный: Makefile dry-run, SDD checker (11 групп/0 ошибок), lint (tsc --noEmit + eslint), CLI smoke (контроль 486), CLI-тесты, unit 39 файлов / 674 теста.
- `make check` (полный) — **exit 0**: unit 674/674; E2E Playwright **101 passed (8.6m)**; perf-E2E против production build **1 passed (10.1s)** — бюджеты большой модели (импорт ≤ 2 с, операции ЛГ ≤ 1 с, экспорт ≤ 1 с) в норме.
- `node scripts/check_sdd.mjs --selftest` — 0 ошибок.
- Контрольные суммы условий тестов: `test-checksums.txt` (зафиксированы до реализации, сверены после — без изменений).

## Независимое review

- `review.md` — проверяющий не автор: сверка всех AC, негативные пробы (битый JSON, не-массив, неизвестные ID, без window), честность тестов по коду, повторный прогон. Заключение: **принято**.

## Ограничения

- Свёрнутые секции сохраняют DOM (forceMount) — осознанный компромисс в пользу сохранения фильтров/выбора/скролла (НФТ-1); скрытие через CSS не оставляет «мёртвых» интерактивных зон (hidden-контент недоступен фокусу).
- Состояние живёт в общем ключе `skib-appearance-v1`: сброс настроек браузера сбрасывает и секции (ожидаемое поведение настроек рабочего места).

## Версия

- 0.03.02l синхронно: package.json, `APP_VERSION` (src/engine/types.ts), `TAG` (Makefile), `ARG APP_VERSION` (Dockerfile). CHANGELOG — раздел [0.03.02l].
