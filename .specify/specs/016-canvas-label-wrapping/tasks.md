# Tasks: многострочные названия на канве

> Статус: подготовительный backlog. **Не выполнять кодовые задачи до owner approval плана и подтверждения file claims.**

## T0. Координация и claims
- [ ] Получить подтверждение исполнителя #27, что `src/ui/Canvas.tsx` свободен либо согласовать совместное владение.
- [ ] Получить подтверждение исполнителя #012, что `src/engine/layout.ts` и `tests/unit/layout.test.ts` не будут затронуты #36; предпочтительно исключить их из реализации #36.
- [ ] Зафиксировать эксклюзивные claims на UI/store файлы после сверки активных worktree.
- [ ] Подтвердить владельцем два режима: wrap (default) и ellipsis.

## T1. Acceptance-first tests
- [ ] Изучить существующие component/E2E suites и переиспользовать их fixtures.
- [ ] Добавить тесты DomainNode для wrap/ellipsis, длинных слов и доступности.
- [ ] Добавить тесты GroupFrameNode для длинного имени, controls и узкой рамки.
- [ ] Добавить тесты appearanceStore: default, backward compatibility, persistence, storage failure.
- [ ] Добавить E2E на отсутствие перекрытий и корректное измерение.

## T2. UI и настройки
- [ ] Добавить тип режима и default в `appearanceStore`.
- [ ] Обновить чтение/запись `skib-appearance-v1` без поломки старых записей.
- [ ] Добавить настройку в существующий Settings toolbar и строки в `src/i18n/ru.ts`.
- [ ] Реализовать перенос имени домена и внешней системы в DomainNode.
- [ ] Реализовать перенос имени ЛГ в GroupFrameNode, сохранив все controls.

## T3. Геометрия и интеграция
- [ ] Доказать тестом, что React Flow перемеряет узлы после изменения содержимого/режима.
- [ ] Проверить обновление `viewStore.measuredSizes`, `liveRects`, `frameGeometry`.
- [ ] Если существующий pipeline достаточен — не менять Canvas/groups/layout.
- [ ] Если недостаточен — остановиться и согласовать минимальную корректировку отдельным file claim; не менять layout.ts параллельно #012.

## T4. Проверка и завершение
- [ ] Профильные unit/component/E2E тесты.
- [ ] `make check` и предусмотренный perf suite.
- [ ] Независимый review с проверкой AC, доступности, геометрии и регрессий.
- [ ] Заполнить `review.md` и `evidence.md`.
- [ ] Обновить существующие user/developer guides и CHANGELOG без дублирования документации.
- [ ] Закрыть Issue #36 только после merge и evidence.
