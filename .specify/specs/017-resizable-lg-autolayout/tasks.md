# Задачи: 017-resizable-lg-autolayout

> Runtime-реализация не начинается до независимого аудита пакета и отдельного утверждения владельцем. Перед каждой задачей заново проверять file claims; не занимать чужие активные файлы.

| ID | Задача | Основной результат | Зависимости |
|---|---|---|---|
| T-0 | Гейт пакета | Независимый аудит spec/plan/readiness/test-plan/tasks/ADR; устранить замечания; получить отдельное одобрение владельца | — |
| T-1 | Контракты и acceptance-first тесты | Тесты AC-1…AC-13, T-U-01…T-U-20, T-E-01…T-E-08, T-P-01; сначала solver/history invariants | T-0 |
| T-2 | Resize solver core | Новый чистый модуль constrained fit: 2D candidates, nested shrink/grow, deterministic scoring, diagnostics | T-1 |
| T-3 | Neighbor cascade | Cascade movement, collision closure, bounded search, area expansion right/down, max-feasible clamp | T-2 |
| T-4 | Model and IO | DomainGroup.size, zod schema, parser, canonical exporter, state.schema.json, normalization/warning, legacy round-trip | T-1; независим от T-2/T-3 |
| T-5 | Geometry integration | computeGroupGeometry/current size reconciliation; синхронизировать size в expand/push (`planExpandShift`/`setGroupCollapsed`), `compactAfterCollapse`, `applyAutoLayout` и `compactPerimeterNow`; одна операция меняет геометрию и size атомарно | T-2, T-4 |
| T-6 | Grouped/scoped history | Новый слой scopes; пересмотреть К-07/Ф-21 и `tests/unit/store.test.ts`; включить silent `updatePositions` в scope затронутых ЛГ; merge/isolation/redo/stable IDs; бюджет ≥100 geometry groups; определить editor-session close | T-1; высокий риск |
| T-7 | Store transaction API | begin/updatePreview/commit/cancel; silent preview; один commit после полного cascade; rollback | T-2, T-3, T-5, T-6 |
| T-8 | UI | 8 маркеров, pointer/keyboard gesture, preview, clamp, Escape/close, serialize commands, error feedback | T-7 |
| T-9 | Regression and docs | E2E, user/developer guide, ai-integration, changelog, full make check, independent review, evidence | T-4…T-8 |

## Разделение ответственности и file claims

- Не запускать параллельные задачи с пересечением файлов.
- Общие файлы (включая package.json, src/engine/types.ts, Makefile, Dockerfile, CHANGELOG.md, UI и store) могут иметь заявки других Issue. Состояние журнала на 23.12.2026 историческое; оно не является разрешением на запись. Проверять .specify/state/file-claims.md и активные PR непосредственно перед стартом.
- Если Issue #26/#36 или иная задача удерживает файл, не менять его и не снимать чужую заявку. Перестроить порядок задач.
- Историю Undo/Redo не считать покрытой существующим commitHistory: текущая модель — глобальные snapshots на каждый commit; T-6 должна отдельно обеспечить Q28–Q54.
- Изменение обычного computeAutoLayout/012 не допускается как побочный эффект resize; любые общие helper changes должны сохранять 012 behavior и иметь regression proof.
- D2-A: повторная обычная 012 обновляет size затронутых ЛГ в той же операции истории; Undo/Redo восстанавливают согласованные layout+size. Это нужно покрыть в T-1/T-5/T-6 и не реализовывать как изменение алгоритма 012.

## Блокировки и инженерные решения до старта соответствующих задач

- T-4: заявки Issue #26 на `src/engine/types.ts` освобождены (PR #33 слит; журнал на 26.12.2026) — блокировка снята; журнал перепроверяется непосредственно перед задачей.
- T-8: заявки Issue #36 на `src/ui/GroupFrameNode.tsx`, `src/i18n/ru.ts` и другие файлы (7 строк) освобождены (зачистка Б-4 аудита; merge PR #64 подтверждает) — блокировка снята; журнал перепроверяется непосредственно перед задачей.
- T-9: заявки Issue #26 на `package.json`, `Makefile`, `CHANGELOG.md`, `Dockerfile` и `src/engine/types.ts` освобождены (PR #33 слит) — блокировка снята; журнал перепроверяется непосредственно перед задачей.
- T-1 использует seeded property loops на Vitest без новой зависимости по умолчанию.
- T-2 фиксирует epsilon и квантование float/drag до реализации; T-2/T-3 публикуют benchmark и фиксируют solver-state cap; T-P-01 проверяет p95 preview ≤16,7 мс на 20-LG fixture.
- T-3 повторно использует `resolveGroupOverlaps` только через адаптер, потому что helper мутирует вход.
- Перед каждой задачей claims проверяются заново; историческая таблица claims не даёт разрешения на запись.

## Критерии завершения

- Все AC связаны с тестами и закрыты.
- Property tests подтверждают детерминизм, отсутствие overlap, nested minima, cascade closure, history isolation.
- IO round-trip и legacy tests зелёные.
- make check полностью зелёный; performance budget измерен.
- Независимый review/evidence опубликованы; SSOT и статусы спецификации обновлены.
