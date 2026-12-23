# Задачи: ручное изменение размера ЛГ с перераскладкой (017-resizable-lg-autolayout)

> Атомарно: один смысл — один проверяемый результат. Зависимые задачи не выдаются двум агентам одновременно; параллельные — без пересечений файлов.
> Заявки на файлы оформляются в `.specify/state/file-claims.md` перед началом соответствующей задачи (фаза 11); активных пересечений на перечисленные файлы нет (проверено 23.12.2026, `src/engine/layout.ts` свободен — спека 012 закрыта).
> Реализация не начинается до T-1 (утверждение владельцем).

| ID | Задача | Файл(ы) | AC | Параллельно | Статус |
|---|---|---|---|---|---|
| T-1 | Ворота утверждения: ответы на «Открытые вопросы» → раздел «Уточнения» spec (фаза 02), статус spec → «утверждена», план — «Одобрен», ADR-0002 → «принято» + синхронизация `invariants.md` (правило 3 ADR-процесса) | .specify/specs/017-resizable-lg-autolayout/spec.md, plan.md, docs/architecture/adr/0002-lg-user-size.md, docs/architecture/invariants.md | все (ворота) | нет | не начата (владелец) |
| T-2 | Acceptance-first unit-тесты: T-U-01…T-U-04, T-U-08, T-U-10 (groups.test.ts), T-U-03, T-U-05 (layout.test.ts), T-U-06, T-U-09 (store.test.ts), T-U-07 (cli.test.ts) — падают (ожидаемо) | tests/unit/groups.test.ts, tests/unit/layout.test.ts, tests/unit/store.test.ts, tests/unit/cli.test.ts | AC-1…AC-8 | нет | не начата |
| T-3 | Acceptance-first E2E-тесты: T-E-01…T-E-05 (resize-жест, перераспределение, persistence, якорность связей, регресс collapse/drag) — падают (ожидаемо) | tests/e2e/lg-resize.spec.ts | AC-1, AC-2, AC-4, AC-7, AC-8 | нет | не начата |
| T-4 | IO-контракт: поле `size` в zod-схеме, разборе, каноническом экспорте и JSON-схеме; защитная нормализация некорректных значений (+ код W- реестра с подсказкой HINTS); тип в `DomainGroup`; stateSchema/cli-тесты зелёные | src/engine/types.ts, src/io/schema.ts, src/io/archYaml.ts, src/io/errors.ts, docs/state.schema.json | AC-4, НФТ-2 | да (после T-1, параллельно с T-5/T-6 — файлы не пересекаются) | не начата |
| T-5 | Engine/геометрия: учёт `size` в `computeGroupGeometry` (рамка ≥ size, кламп к минимуму содержимого, вложенность снизу вверх) + чистая функция распределения свободного пространства поддерева ЛГ | src/engine/groups.ts | AC-2, AC-3, AC-5 | да (после T-1; файлы не пересекаются с T-4/T-6) | не начата |
| T-6 | Engine/автораскладка: `computeAutoLayout` уважает `size` — расширение укладки семейства до пользовательского размера, детерминированно; без поля поведение 1:1 | src/engine/layout.ts | AC-4, НФТ-1 | да (после T-1; файлы не пересекаются с T-4/T-5) | не начата |
| T-7 | Store: правка размера (`updateGroup`-patch) + перераспределение позиций членов в одной операции истории; пункт «Сбросить размер» | src/store/projectStore.ts | AC-4, AC-6 | нет (после T-5) | не начата |
| T-8 | UI: resize-ручки развёрнутой рамки (`GroupFrameNode`), жест и перераспределение на канве (`Canvas.tsx`), строки i18n (секция `lg`); свёрнутая/пустая ЛГ — без ручек | src/ui/GroupFrameNode.tsx, src/ui/Canvas.tsx, src/i18n/ru.ts | AC-1, AC-2, AC-3, AC-7 | нет (после T-7) | не начата |
| T-9 | Документация и релиз: user/developer guide (раздел ЛГ), ai-integration §7 (размер ЛГ — в модели), CHANGELOG, бамп версии (`scripts/bump_version.py`, 4 источника), статусы трассировки/test-plan, implementation.md, полный `make check`, независимый review и evidence | docs/user-guide.md, docs/developer-guide.md, docs/ai-integration.md, CHANGELOG.md, package.json, src/engine/types.ts, Makefile, Dockerfile, .specify/specs/017-resizable-lg-autolayout/ | AC-8, НФТ | нет (после T-8) | не начата |

Статусы: не начата / в работе (заявка: <файл, агент, срок>) / готова (прогон) / передана проверяющему / принята (review).
