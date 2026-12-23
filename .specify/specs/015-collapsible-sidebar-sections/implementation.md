# Отчёт реализации: сворачивание секций боковых панелей (015-collapsible-sidebar-sections)

> Автор: z.ai агент (implementation-агент) · Дата: 23.12.2026 · Версия: 0.03.02p

## Задачи → файлы → прогоны

| ID | Задача | Файл(ы) | Прогон | Статус |
|---|---|---|---|---|
| T-1 | Store-тесты T-U-01…T-U-03 до кода | tests/unit/appearanceStore.test.ts | `npx vitest run tests/unit/appearanceStore.test.ts` — 3 упали (нет toggleSection/collapsedSections/SECTION_IDS) — «падает (ожидаемо)» | готова |
| T-2 | `SectionId`, `SECTION_IDS`, `collapsedSections`, `toggleSection`, persistence + защита | src/store/appearanceStore.ts | тот же прогон — 9/9 PASS | готова |
| T-3 | `SectionCollapsible` (Radix, forceMount, button-триггер с aria-expanded, шеврон) + строки i18n | src/ui/SectionCollapsible.tsx (новый), src/i18n/ru.ts | tsc --noEmit — 0 ошибок; eslint — чисто | готова |
| T-4 | Встраивание: Pool, Goals | src/ui/PoolPanel.tsx, src/ui/GoalsPanel.tsx | tsc/eslint чисто; E2E T-E-01…T-E-03, T-E-07 PASS | готова |
| T-5 | Встраивание: Inspector, Summary, Dvb, Advisor | src/ui/InspectorPanel.tsx, src/ui/SummaryPanel.tsx, src/ui/DvbPanel.tsx, src/ui/AdvisorPanel.tsx | tsc/eslint чисто; E2E T-E-01, T-E-03, T-E-04, T-E-06, T-E-08 PASS | готова |
| T-6 | E2E T-E-01…T-E-08 | tests/e2e/sidebar-sections.spec.ts (новый) | `npx playwright test tests/e2e/sidebar-sections.spec.ts` — 8/8 PASS (31.1s); регрессия всех E2E — 101 passed (8.5m) | готова |
| T-7 | user-guide, версия 0.03.02p (4 источника), CHANGELOG | docs/user-guide.md, package.json, src/engine/types.ts, Makefile, Dockerfile, CHANGELOG.md | `make quick` зелёный (674 unit, lint, tsc, CLI) | готова |
| T-8 | review + evidence | .specify/specs/015-collapsible-sidebar-sections/ | review.md, evidence.md | готова |

## Границы изменения

- Внесено ровно то, что заявлено: store-поле и action, обёртка, 6 панелей, i18n, тесты, docs, версия. Компоновка ToolApp, порядок секций, их содержимое, режим ДП, resizable-механизм — не тронуты.
- Отклонений от плана два, оба в границах плана: (1) триггер — настоящая `<button>` вместо div (план подразумевал «кнопку», уточнение потребовала клавиатурная активация — AC-1); (2) `SectionCollapsible` принял необязательную иконку для советника (лампочка сохранена в заголовке — содержимое секции не менялось, Non-goal).

## Остатки

- Нет. Follow-up вне scope не обнаружено: все регрессии (ресайз, автоскрытие, режимы, persistence) зелёные.

## Доработка по ревью PR #40 (23.12.2026, после сведения с main 0.03.02o)

Ветка сведена с main (6 механических конфликтов версий/CHANGELOG/заявок;
версия релиза переназначена 0.03.02l → 0.03.02p). По результатам внешнего
аудита доработано:

- PoolPanel/GoalsPanel: списки и подсказка — внутрь `SectionCollapsible`
  (children, `className`/`contentClassName` для flex-высоты); прежде
  оставались видимыми при свёрнутой секции.
- ToolApp: вертикальная группа левой панели — панели Пула/Целей
  `collapsible` с двусторонним синком к `appearanceStore.setSection`;
  замыкающая панель-поглотитель делает комбинацию Pool−/Goals− достижимой;
  autoSaveId → `skib-lab-goals-v2`; первый колбэк укладки пропускается
  (не затирает hydrate).
- Тесты: демо-проект robot в beforeEach; T-E-03 — четыре комбинации;
  T-E-04 — все шесть секций + отдача места соседу; T-E-05 — левая панель;
  T-E-06 — честное сравнение undo; T-E-07 — фильтр и прокрутка;
  T-U-04 — setSection. Чексуммы перефиксированы (test-checksums.txt).
- Прогоны: смоук-стенд 18/18; E2E sidebar 8/8 (35.6s); unit appearanceStore
  10/10; tsc/eslint чисто.
