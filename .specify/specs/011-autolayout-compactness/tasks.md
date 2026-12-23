# Задачи: компактность периметра целевой системы (011-autolayout-compactness)

> Атомарно: один смысл — один проверяемый результат. Параллельные задачи без пересечений файлов.

| ID | Задача | Файл(ы) | AC | Параллельно | Статус |
|---|---|---|---|---|---|
| T-1 | Тесты из приёмки (T-U-01…T-U-06) до кода; прогон — «падает (ожидаемо)» | tests/unit/layout.test.ts | AC-1…AC-6 | нет | готова (прогон) |
| T-2 | Обобщённое уплотнение: `compactPerimeter` + многопроходность, делегирование `compactAfterCollapse` | src/engine/layout.ts | AC-1, AC-2, AC-4, AC-5 | нет | готова (прогон) |
| T-3 | Усадка полос: стадия в `computeAutoLayout` после `resolveGroupOverlaps` | src/engine/layout.ts | AC-3, AC-5 | нет | готова (прогон) |
| T-4 | Метрика плотности `perimeterDensity` + пороги сэмплов | src/engine/layout.ts | AC-6 | нет | готова (прогон) |
| T-5 | Действие `compactPerimeterNow` с историей + кнопка «Уплотнить» + строки i18n | src/store/projectStore.ts, src/ui/Canvas.tsx, src/i18n/ru.ts | AC-1, AC-2 | нет | готова (прогон) |
| T-6 | E2E команды «Уплотнить» (история, Ctrl+Z) | tests/e2e/compact-perimeter.spec.ts | AC-1 | да (после T-5) | готова (прогон) |
| T-7 | Документация (user/developer guide), бамп версии 0.03.02i, CHANGELOG | docs/user-guide.md, docs/developer-guide.md, package.json, src/engine/types.ts, Makefile, Dockerfile, CHANGELOG.md | НФТ | нет | готова (прогон) |
| T-8 | Независимый review + evidence + закрытие спецификации | .specify/specs/011-autolayout-compactness/ | AC-1…AC-6 | нет | принята (review) |

Статусы: не начата / в работе (заявка: файл, агент, срок) / готова (прогон) / передана проверяющему / принята (review). Все задачи закрыты прогонами 22.12.2026 (implementation.md); T-8 — принята по review.md (второй раунд, «принято»).
