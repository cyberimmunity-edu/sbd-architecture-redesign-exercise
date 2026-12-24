# Readiness: 017-resizable-lg-autolayout

> Состояние: продуктовые решения Q1–Q89 собраны; архитектурный аудит выполнен 24.12.2026. Архитектура реализуема, но пакет возвращён на доработку и повторный аудит. Runtime-реализация не одобрена.

| # | Проверка | Состояние | Основание / остаточный риск |
|---|---|---|---|
| 1 | Проблема, scope, non-goals | готово | Resize отделён от обычного layout 012; домены не масштабируются. |
| 2 | Продуктовый контракт | готово | Q1–Q89 зафиксированы в Issue #37; вопросы владельцу прекращены, кроме блокирующих противоречий. |
| 3 | Модель и persistence | проект решения готов | Одно опциональное поле текущего размера; нужен ADR approval и IO implementation. |
| 4 | Геометрия и solver | архитектура описана | Отдельный чистый constrained-fit solver; сложность bounded search и nested fitting требует property/perf tests. |
| 5 | Соседи и область | архитектура описана | Cascade reflow, expansion right/down, max-feasible clamp. |
| 6 | Детерминизм | критерии формализованы | Центр displacement → bounding area → rows/columns delta → stable IDs; epsilon и search budget определить/зафиксировать в реализации. |
| 7 | Undo/Redo | **высокий архитектурный риск** | Текущий global snapshot history не обеспечивает scoped groups Q28–Q54. Нужен отдельный дизайн и тесты grouped/scoped history. |
| 8 | UI transaction | контракт готов | Preview, one commit, rollback, Escape/close, serialization of geometry actions, ignore Undo/Redo while dragging. |
| 9 | IO compatibility | план готов | Старые файлы без size; schema/parser/canonical exporter/state schema должны быть синхронизированы. |
| 10 | Testability | план готов | Unit/property/store/IO/E2E + regressions 012. |
| 11 | File claims | проверить перед каждой реализационной задачей | На момент подготовки #26/#36 имели активные заявки; проверить свежий журнал перед каждым файлом. |
| 12 | Независимая приёмка | повторно требуется | Архитектурный аудит: реализуемо, но с блокерами Б-1…Б-4 и высокими рисками В-1…В-3; после правок нужен повторный независимый аудит полного пакета. |
| 13 | Утверждение владельцем | ожидается | Отдельное одобрение spec/plan/ADR требуется до runtime-реализации. |

## Решение readiness

Архитектура признана реализуемой по main `ceabeba`, но пакет **не готов к старту runtime-реализации**. До T-0 повторного аудита необходимо:
1. Снять/согласовать активные file claims: #26 блокирует `src/engine/types.ts` (T-4) и release-файлы (T-9); #36 блокирует `GroupFrameNode.tsx` и `ru.ts` (T-8). Проверять claims непосредственно перед задачами.
2. Зафиксировать seeded property loops на существующем Vitest без новой зависимости.
3. Исправить трассировку AC-11: фактический E2E regression-файл — `tests/e2e/layout-groups.spec.ts`, а не `tests/e2e/layout.spec.ts`.
4. Синхронизировать size в четырёх сторонних геопотоках (expand-push, compact-after-collapse, applyAutoLayout, compactPerimeterNow) в рамках T-5.
5. В T-6 пересмотреть К-07/Ф-21 и store tests, включить silent manual positions в geometry scopes, задать лимит ≥100 групп и определить editor-session close.
6. В plan/test-plan зафиксировать preview performance gate (p95 ≤16,7 мс на 20-LG fixture), quantization/cache и детерминированный solver-state cap.
7. Зафиксировать epsilon/float quantization до T-2; повторное использование `resolveGroupOverlaps` разрешать только через адаптер на копии.
8. Перепроверить checksum AC-1…AC-11. Текущая сумма `306c689504aeddb730757bcab383fc2bd0044ad3afe3653f4b4ed5f621cfa551` независимо воспроизведена по текущим точным строкам с LF; исходное замечание о несовпадении на текущем HEAD не подтвердилось.
9. Провести повторный независимый аудит исправленного пакета и получить отдельное утверждение владельцем spec/plan/ADR до runtime.

Остальные детали (поиск, epsilon, конкретные API и UI implementation) разрешаются инженерами в ходе реализации без дополнительных продуктовых вопросов, если не обнаружено противоречие с Q1–Q89.


## Результат архитектурного аудита 24.12.2026

- Вердикт архитектуры: **реализуема**; ключевые швы кода и ограничения текущего runtime подтверждены.
- Старт runtime: **BLOCKED** до закрытия координационных блокировок и высоких рисков.
- Б-1: активные claims #26/#36; это координационная блокировка, не дефект архитектуры.
- Б-2: закрыт решением использовать seeded Vitest loops без новой зависимости.
- Б-3: checksum повторно рассчитана по текущему spec и совпала с сохранённой; finding не воспроизведён для HEAD `b9a2acac`.
- Б-4: исправлена ссылка AC-11 на `tests/e2e/layout-groups.spec.ts`.
- В-1/В-2/В-3: отражены в T-6, T-5 и performance acceptance соответственно; остаются обязательными проверками реализации и повторного аудита.
