# Задачи: проверка сохранения сценариев ДП при редизайне ДАП (Issue #5)

> Атомарно; implementation не стартует до одобрения spec, plan, test plan и readiness владельцем и независимым reviewer. Статусы ниже — план, не выполненная работа.

| ID | Задача | Файл(ы) | AC | Параллельно | Статус |
|---|---|---|---|---|---|
| T-01 | Утвердить границу v1 ordered-sequence semantics и план | spec.md, plan.md, readiness.md | AC-3, AC-6 | нет | review владельца |
| T-02 | Зафиксировать тестовую матрицу и checksum AC | test-plan.md, test-checksums.txt | AC-1..6 | нет, после T-01 | не начата |
| T-03 | Оформить file claims и изучить существующие engine/io/UI contracts, подготовить тестовые fixtures | .specify/state/file-claims.md, tests/unit/* | AC-1..6 | да, с независимым исследователем без production edits | не начата |
| T-04 | Написать acceptance-first unit tests сценарного check | tests/unit/dp-scenario.test.ts | AC-1..6 | нет | не начата |
| T-05 | Реализовать чистый engine checker и status aggregation | src/engine/* | AC-1..6 | нет, после T-04 | не начата |
| T-06 | Подключить error registry/существующий DP Validator, diagnostics | src/io/errors.ts, существующий validator integration | AC-2..6 | нет, после T-05 | не начата |
| T-07 | Отобразить результаты в существующей validation panel без нового раздела | существующий UI validation panel | AC-1..6 | нет, после T-06 | не начата |
| T-08 | E2E немутативности и читаемости результата | tests/e2e/* | AC-5, NFR | нет, после T-07 | не начата |
| T-09 | Regression/performance, импорт/экспорт и примеры; обновить docs | tests/*, docs/* | AC-1..6 | можно параллельно с docs review | не начата |
| T-10 | Независимый архитектурный/регрессионный review, evidence и Issue update | review.md, evidence.md, Issue #5 | AC-1..6 | нет | не начата |

## Параллельность и ограничения
- Engine algorithm, io diagnostics, UI integration — отдельные последовательные file ownership зоны.
- Независимый исследователь может изучать код/тесты и сообщать результаты, но не изменяет production code, пока implementation gate не открыт.
- Не выдавать одновременно зависимые задачи T-04/T-05 или T-05/T-06 разным агентам.
- Полный `make check` выполняется в GitHub CI; локально использовать `make quick` как быстрый feedback loop. Не ослаблять CI и не менять acceptance scope ради скорости.
- Все статусы обновлять только после фактических результатов; tests/CI/evidence не заявлять заранее как пройденные.
