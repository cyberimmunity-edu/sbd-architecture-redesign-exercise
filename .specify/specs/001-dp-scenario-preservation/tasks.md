# Задачи: проверка сохранения сценариев ДП при редизайне ДАП (Issue #5)

> Атомарно; implementation не стартует до одобрения spec, plan, test plan и readiness владельцем и независимым reviewer. Статусы ниже — план, не выполненная работа.

| ID | Задача | Файл(ы) | AC | Параллельно | Статус |
|---|---|---|---|---|---|
| T-01 | Утвердить границу v1 ordered-sequence semantics и план | spec.md, plan.md, readiness.md | AC-3, AC-6 | нет | выполнена 23.12.2026 (owner approval в задании) |
| T-02 | Зафиксировать тестовую матрицу и checksum AC | test-plan.md, test-checksums.txt | AC-1..6 | нет, после T-01 | выполнена 23.12.2026 |
| T-03 | Оформить file claims и изучить существующие engine/io/UI contracts, подготовить тестовые fixtures | .specify/state/file-claims.md, tests/unit/* | AC-1..6 | да, с независимым исследователем без production edits | выполнена 23.12.2026 |
| T-04 | Написать acceptance-first unit tests сценарного check | tests/unit/dp-scenario.test.ts | AC-1..6 | нет | выполнена 23.12.2026 |
| T-05 | Реализовать чистый engine checker и status aggregation; контракт результата — статусы PASS/FAIL/UNKNOWN в новом engine-типе, без параллельного реестра E-/W- (И-05); общие проверки ребра/блока вынести из validateSequencesRows в helpers src/engine и переиспользовать (ФТ-6, без дублирования E-601/E-605) | src/engine/* | AC-1..6 | нет, после T-04 | выполнена 23.12.2026 |
| T-06 | Подключить error registry/существующий DP Validator, diagnostics | src/io/errors.ts, существующий validator integration | AC-2..6 | нет, после T-05 | выполнена 23.12.2026 |
| T-07 | Отобразить результаты в существующей validation panel без нового раздела: SeqValidation в src/ui/sequence/SeqRightPanel.tsx (testid `seq-check`/`seq-validation-table`), НЕ ValidationPanel.tsx; UNKNOWN-результаты не триггерят `addMissingEdgesToDap` автоматически | src/ui/sequence/SeqRightPanel.tsx | AC-1..6 | нет, после T-06 | выполнена 23.12.2026 |
| T-08 | E2E немутативности и читаемости результата | tests/e2e/* | AC-5, NFR | нет, после T-07 | выполнена 23.12.2026 |
| T-09 | Regression/performance, импорт/экспорт и примеры; обновить docs | tests/*, docs/* | AC-1..6 | можно параллельно с docs review | выполнена 23.12.2026 |
| T-10 | Независимый архитектурный/регрессионный review, evidence и синхронизация Issue #5 | review.md, evidence.md, Issue #5 | AC-1..6 | нет | review/evidence выполнены 23.12.2026; полный CI на main @ c43f9c9 — success; Issue #5 ожидает завершения текущего main CI @ 0a597ee и финального status/evidence sync |

## Параллельность и ограничения
- Engine algorithm, io diagnostics, UI integration — отдельные последовательные file ownership зоны.
- Независимый исследователь может изучать код/тесты и сообщать результаты, но не изменяет production code, пока implementation gate не открыт.
- Не выдавать одновременно зависимые задачи T-04/T-05 или T-05/T-06 разным агентам.
- Полный `make check` выполняется в GitHub CI; локально использовать `make quick` как быстрый feedback loop. Не ослаблять CI и не менять acceptance scope ради скорости.
- Все статусы обновлять только после фактических результатов; tests/CI/evidence не заявлять заранее как пройденные.
- Ответственный за перемаркировку readiness.md (строки 8, 15, 24) после owner review и file claims — оркестратор (тот же агент, что ведёт T-03); до перемаркировки перевод спецификации в «в работу» в check_sdd упадёт (это осознанный гейт).
