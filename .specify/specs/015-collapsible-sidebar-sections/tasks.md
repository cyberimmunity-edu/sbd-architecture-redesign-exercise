# Задачи: сворачивание секций боковых панелей (015-collapsible-sidebar-sections)

> Атомарно: один смысл — один проверяемый результат. Параллельные задачи без пересечений файлов.

| ID | Задача | Файл(ы) | AC | Параллельно | Статус |
|---|---|---|---|---|---|
| T-1 | Store-тесты из приёмки (T-U-01…T-U-03) до кода; прогон — «падает (ожидаемо)» | tests/unit/appearanceStore.test.ts | AC-2, AC-4 | нет | готова (прогон) |
| T-2 | `SectionId`, `collapsedSections`, `toggleSection` в appearanceStore с persistence и защитой от повреждённых данных | src/store/appearanceStore.ts | AC-2, AC-4 | нет | готова (прогон) |
| T-3 | Обёртка `SectionCollapsible` (Radix Collapsible, forceMount, aria-expanded, шеврон) + строки i18n | src/ui/SectionCollapsible.tsx (новый), src/i18n/ru.ts | AC-1, AC-3 | нет | готова (прогон) |
| T-4 | Встраивание в левую панель: Pool, Goals | src/ui/PoolPanel.tsx, src/ui/GoalsPanel.tsx | AC-1, AC-2 | нет | готова (прогон) |
| T-5 | Встраивание в правую панель: Inspector, Summary, Dvb, Advisor | src/ui/InspectorPanel.tsx, src/ui/SummaryPanel.tsx, src/ui/DvbPanel.tsx, src/ui/AdvisorPanel.tsx | AC-1, AC-2 | нет | готова (прогон) |
| T-6 | E2E T-E-01…T-E-08 (toggle, клавиатура, независимость, persistence, немутативность, регрессии) | tests/e2e/sidebar-sections.spec.ts (новый) | AC-1…AC-7 | да (после T-4, T-5) | готова (прогон) |
| T-7 | Документация (user-guide), бамп версии 0.03.02l, CHANGELOG | docs/user-guide.md, package.json, src/engine/types.ts, Makefile, Dockerfile, CHANGELOG.md | НФТ | нет | готова (прогон) |
| T-8 | Независимый review + evidence + закрытие спецификации | .specify/specs/015-collapsible-sidebar-sections/ | AC-1…AC-7 | нет | принята (review) |
| T-9 | Доработка по ревью PR #40: содержимое Pool/Goals внутрь секций, синк с resizable-панелями (место соседу, комбинация P−/G−), честные тесты на демо-проекте, версия 0.03.02p после сведения с main | src/ui/PoolPanel.tsx, src/ui/GoalsPanel.tsx, src/ui/SectionCollapsible.tsx, src/ui/ToolApp.tsx, src/store/appearanceStore.ts, tests/e2e/sidebar-sections.spec.ts, tests/unit/appearanceStore.test.ts | AC-3, AC-2, AC-5 | нет | готова (ревью) |
