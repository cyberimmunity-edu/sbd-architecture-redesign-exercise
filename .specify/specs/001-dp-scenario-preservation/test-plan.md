# Тест-план: проверка сохранения сценариев ДП при редизайне ДАП (Issue #5)

> Матрица выведена из AC до реализации. Ответственный за тесты: Test/QA role; независимый reviewer сверяет условия с spec и checksum перед implementation.
> Каталог: `.specify/specs/001-dp-scenario-preservation/` · Связанные артефакты: spec.md, plan.md, readiness.md, tasks.md.

## Матрица тестов
| AC | Слой | Файл теста | Имя кейса | Фикстуры | Статус |
|---|---|---|---|---|---|
| AC-1 | unit | tests/unit/dp-scenario.test.ts | T-U-01: все корректные стрелки/участники/блоки дают PASS | valid architecture + sequence | план |
| AC-2 | unit | tests/unit/dp-scenario.test.ts | T-U-02: missing/reverse-only directed edge → FAIL с шагом и участниками | directed edge negative | план |
| AC-3 | unit | tests/unit/dp-scenario.test.ts | T-U-03: loop/cond/group проверяются по представленным частям; mixed FAIL+UNKNOWN сохраняет FAIL | composed sequence structures | план |
| AC-4 | unit | tests/unit/dp-scenario.test.ts | T-U-04: exact ID работает; отсутствующий/ambiguous lineage → UNKNOWN; no name/number/position fallback | split/merge fixtures | план |
| AC-5 | unit | tests/unit/dp-scenario.test.ts | T-U-05: результат не мутирует model state | immutable snapshot | план |
| AC-5 | E2E | tests/e2e/sequences.spec.ts (расширение существующего файла, testid `seq-check`/`seq-validation-table`, строки 261-280) | T-E-01: открыть/запустить DP Validator, прочитать результат; модель до/после идентична | user model with diagnostic | план |
| AC-6 | unit | tests/unit/dp-scenario.test.ts | T-U-06: empty arrows/lifelines, dangling ID, participant outside lifelines → UNKNOWN | incomplete model fixtures | план |
| AC-1..6 | regression | существующие unit/sample/import-export tests | T-R-01: legacy models and validation remain compatible | current samples + old format fixtures | план |
| NFR | perf | tests/e2e/perf.spec.ts | T-P-01: full make check remains within existing performance budget | large-model fixture | план |
| ФТ-5 | unit | tests/unit/dp-scenario.test.ts | T-U-07: детерминированность — повторный прогон check на той же модели даёт идентичный результат (precedent: advisor.test.ts:153) | любая фикстура T-U-01..06 | план |

## Негативные и граничные случаи
- Обратное ребро не удовлетворяет требованию directed edge.
- Пустой сценарий не получает PASS.
- Неизвестный ID, dangling arrow reference, участник вне lifelines — UNKNOWN/diagnostic, без crash.
- Ambiguous split/merge mapping не угадывается.
- Неподдерживаемая семантика loop/cond даёт локальный UNKNOWN; известный FAIL не скрывается.
- Непрерывность/непересечение/непустой состав SeqBlock проверяются.
- Self-arrow сохраняет текущую семантику и не требует edge.
- Пределы MAX_LIFELINES/MAX_SEQ_ARROWS не увеличиваются и не обходятся.

## Происхождение фикстур
- Фикстуры dangling ID / участник-вне-lifelines — синтетические, строят объект проекта напрямую в тесте, минуя импорт: это осознанная защитная проверка по spec.md:46 (импорт такие состояния отсекает — E-604, sequencesYaml.ts; store каскадирует удаления). Тест не обязан проходить через YAML-импорт, т.к. проверяет устойчивость checker к битым данным, а не путь импорта.

## Ordered sequence — явный oracle
- Перестановка массива `diagram.arrows` меняет 1-based position и порядок диагностики; проверка должна обходить именно заданный порядок.
- Каждый arrow независимо проверяется на допустимость взаимодействия; никакое ребро не «переносит» доказательство на следующий шаг.
- v1 не утверждает, что наличие всех ребёр доказывает достижимость/согласованность состояний последовательности; такой тест потребовал бы дополнительной семантики модели и отдельного scope decision.

## Контрольная сумма условий
- Будет создана/обновлена `test-checksums.txt` после review AC и до написания тестов.
- Проверяющий сверяет checksum с spec; тесты, созданные после production implementation, не считаются acceptance-first.
