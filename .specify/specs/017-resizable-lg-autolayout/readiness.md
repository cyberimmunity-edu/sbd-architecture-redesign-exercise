# Readiness: 017-resizable-lg-autolayout

> Состояние: продуктовые решения Q1–Q89 собраны; пакет ожидает независимого аудита. Runtime-реализация не одобрена.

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
| 12 | Независимая приёмка | не выполнена | После обновления пакета независимый аудитор должен проверить непротиворечивость и полноту AC→tests→tasks. |
| 13 | Утверждение владельцем | ожидается | Отдельное одобрение spec/plan/ADR требуется до runtime-реализации. |

## Решение readiness

Пакет готов к независимому аудиту, но **не готов к старту runtime-реализации** до:
1. закрытия замечаний независимого аудита;
2. отдельного утверждения владельцем;
3. повторной проверки актуального main и file claims;
4. отдельного решения по архитектуре grouped/scoped history в рамках утверждённого контракта.

Остальные детали (поиск, epsilon, конкретные API и UI implementation) разрешаются инженерами в ходе реализации без дополнительных продуктовых вопросов, если не обнаружено противоречие с Q1–Q89.
