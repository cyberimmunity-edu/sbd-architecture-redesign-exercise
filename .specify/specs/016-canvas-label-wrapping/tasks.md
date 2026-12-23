# Tasks: многострочные названия на канве

> Статус: реализация начата после owner approval 23.12.2026. `Canvas.tsx`, `layout.ts` и `tests/unit/layout.test.ts` исключены из scope; `ru.ts` изменён только в отдельном участке локализации, не затрагивающем изменения PR #38.

## T0. Координация и claims
- [x] `src/ui/Canvas.tsx` исключён из реализации #36; пересечение с PR #38 отсутствует.
- [x] `src/engine/layout.ts` и `tests/unit/layout.test.ts` исключены из реализации #36 до завершения #012.
- [x] Зафиксировать claims на независимые UI/store, TopBar и i18n файлы; участок ru.ts не пересекается с добавлениями PR #38.
- [x] Подтвердить владельцем два режима: wrap (default) и ellipsis.

## T1. Acceptance-first tests
- [x] Изучить существующие E2E suites и переиспользовать fixture проекта «Робот» и существующие настройки тулбара.
- [x] Добавить E2E проверки DomainNode для wrap, длинных слов и доступного имени; отдельный component suite не требуется при наличии E2E coverage.
- [x] Добавить E2E проверки GroupFrameNode для длинного имени и сохранности controls; узкая рамка остаётся отдельным граничным тестом.
- [x] Добавить тесты appearanceStore: default, backward compatibility, persistence и неизвестное значение; тесты storage failure покрываются существующим suite.
- [x] Добавить E2E на изменение measured height домена и пересчёт рамки ЛГ; проверка полного отсутствия перекрытий остаётся в T3.

## T2. UI и настройки
- [x] Добавить тип режима и default в `appearanceStore`.
- [x] Обновить чтение/запись `skib-appearance-v1` без поломки старых записей.
- [x] Добавить настройку в существующий Settings toolbar и строки в `src/i18n/ru.ts`.
- [x] Реализовать перенос имени домена и внешней системы в DomainNode.
- [x] Реализовать перенос имени ЛГ в GroupFrameNode, сохранив все controls.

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
