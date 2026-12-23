# План: проверка сохранения сценариев ДП при редизайне ДАП (Issue #5)

> Gate плана: конституция существует — да; спецификация и решения владельца утверждены — да (PR #22/#23, owner confirmation в Issue #5). План подготовлен для review; одобрение плана/readiness владельцем требуется до implementation.
> Одобрен: ожидает review владельца.
> Независимая readiness-проверка (агент-проверяющий z.ai, отдельный сеанс, 23.12.2026): ГОТОВО К РЕАЛИЗАЦИИ, блокеров нет; 8 замечаний учтены в этом плане, test-plan.md и tasks.md.

## Подход
- Реализовать детерминированный сценарный check в `src/engine`, интегрировать в существующий DP Validator и существующую панель валидации.
- Сохранить существующие проверки sequence rows, импорта/экспорта и форматы моделей; не вводить отдельный UI workflow.
- Результат — структурированные статусы и диагностика по стрелке/блоку и агрегированный статус ДП; использовать имеющиеся error/warning contracts, расширять registry только при необходимости.
- Не применять fuzzy `matchDomain` для доказательства сохранения участника; только точный ID, отсутствующие/неоднозначные lineage дают UNKNOWN.

## Граница проверки упорядоченности (v1)
- Порядок `diagram.arrows` — канонический порядок представленных шагов для обхода, диагностики и проверки ссылок `SeqBlock` на непрерывность/непересечение.
- Каждый представленный шаг проверяется отдельно на разрешение участников и наличие соответствующего направленного ребра ДАП. Все шаги и представленные ветви loop/cond учитываются; структурные ограничения блоков проверяются.
- v1 **не** моделирует состояние системы между шагами, композицию переходов, достижимость следующего шага после предыдущего, истинность/полноту условий, число итераций или завершение цикла. Эти свойства отсутствуют в достаточном формальном виде в текущем контракте модели.
- Поэтому «проверка сценария как упорядоченной последовательности» в v1 означает проверку каждого шага в заданном порядке и целостности представленных конструкций, а не model checking поведения/состояний. Не заявлять более сильную гарантию.
- Если владелец считает требование Issue #5 (проверку сохранения сценариев) требующим семантической композиции между шагами, implementation gate остаётся закрытым до отдельного уточнения scope/spec/тестов. Не добавлять такое поведение молча.

## Модель данных и контракты
- Использовать текущие `Block.id`, `SeqArrow.id/from/to`, `SequenceDiagram.id/name/lifelines/arrows`, `SeqBlock` и `elseFrom`.
- Новые persisted поля, lineage-таблицы, миграции форматов и внешние сервисы не нужны.
- Архитектурные контракты/лимиты не меняются; ADR не требуется при соблюдении этого плана.
- Диагностика: scenario ID/name, arrow ID, 1-based position, participants, status/reason; structural block diagnostics include block ID/name and reason.
- Контракт результата checker (зафиксировано по замечанию независимой проверки): статусы PASS/FAIL/UNKNOWN живут в новом типе результата в `src/engine` (не persisted, не параллельный реестр кодов); `SeqValidationRow` в sequence.ts их не расширяет. UNKNOWN-диагностики не получают собственных кодов E-/W- (в реестре только ошибки/предупреждения); в UI статус передаётся отдельным полем строки результата. Реестр E-/W- расширяется только если владельцем принято решение выводить UNKNOWN как предупреждения — по умолчанию не расширять (И-05).
- Переиспользование (ФТ-6): общие проверки ребра/блока (направленное ребро, self-arrow, E-605 непрерывность/непересечение/состав SeqBlock) выносятся из `validateSequencesRows` (src/engine/sequence.ts) в общие helpers `src/engine` и используются и legacy-валидацией, и сценарным checker — не плодить параллельную реализацию E-601/E-605.

## Влияние на ДП (К-01)
- Feature проверяет сценарии ДП относительно текущего ДАП; сама реализация не меняет архитектуру или сценарии.
- Для split/merge точный сохранившийся ID продолжает проверяться. Удалённый/неоднозначный участник без lineage — UNKNOWN, не попытка угадать соответствие.
- После реализации тесты должны доказать отсутствие mutation и сохранение legacy validation/import/export behavior.

## Сверка с конституцией
| Принцип | Соблюдён/нарушен | Комментарий |
|---|---|---|
| К-01 целостность ДАП↔ДП | соблюдён | Проверка регрессий сценариев, без автоисправлений |
| К-02 спецификация перед реализацией | соблюдён | Реализация только после plan/readiness approval |
| К-03 объяснимость | соблюдён | PASS/FAIL/UNKNOWN с диагностикой |
| К-04 безопасность по умолчанию | соблюдён | UNKNOWN при недостатке доказательств |
| К-05 local-first/offline | соблюдён | чистая локальная engine-проверка |
| К-06 границы слоёв | соблюдён | алгоритм engine, сообщения io, представление UI |
| К-07 немутативность | соблюдён | проверка не изменяет модель |
| К-08 совместимость | соблюдён | без миграции формата, сохраняется язык ДП |
| К-09 SSOT | соблюдён | spec — требования, план — способ реализации |

## Тест-план
| AC | Слой (unit/E2E/CLI) | Файл теста | Фикстуры |
|---|---|---|---|
| AC-1 | unit | tests/unit/dp-scenario.test.ts | valid directed arrows, valid blocks |
| AC-2 | unit | tests/unit/dp-scenario.test.ts | missing and reverse-only edge |
| AC-3 | unit | tests/unit/dp-scenario.test.ts | loop body, cond both branches, group structure, mixed FAIL+UNKNOWN |
| AC-4 | unit | tests/unit/dp-scenario.test.ts | retained exact ID, deleted/ambiguous participant, no fuzzy lineage |
| AC-5 | unit + E2E | tests/unit/dp-scenario.test.ts; existing validation-panel E2E | deep snapshot before/after; inspect result without edits |
| AC-6 | unit | tests/unit/dp-scenario.test.ts | empty arrows/lifelines, dangling ID, participant outside lifelines |
| AC-1..6 | regression | existing unit/sample/import-export suite | current demo models and legacy formats |

## Заметки об исследовании
- PR #23 formalized current types and semantics; no production implementation was included.
- `validateSequencesRows` checks directed edge existence and skips self arrows; E-605 checks SeqBlock structure.
- `matchDomain` has name/number/sub-string fallback for import, unsuitable as lineage evidence.
- `Block`/decompose currently persist no explicit parent→successor lineage.
- Current model represents arrow order and branch/block boundaries, but not formal condition truth, loop iteration count, execution state, or transition composition.
