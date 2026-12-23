# Evidence: проверка сохранения сценариев ДП при редизайне ДАП (Issue #5)

> Доказательства приёмки по матрице test-plan.md · Дата: 23.12.2026.

## Полный CI-гейт
- GitHub Actions, make check (quick + unit + E2E + perf): **success** на коммите cba7438 ветки feat/dp-scenario-preservation — run 51253237236 (job 158313015904 перезапущен на cba7438). Внутри: unit 676 (включая 23 acceptance-first + version 5), E2E suites включая T-E-01, perf-бюджеты.
- Предыдущий упавший прогон 816726b — только версионный тест (APP_VERSION), исправлен коммитом cba7438.

## Acceptance-first тесты (написаны до реализации, RED подтверждён: Cannot find module dp-scenario)
- tests/unit/dp-scenario.test.ts — T-U-01 (AC-1) PASS, T-U-02 (AC-2) PASS, T-U-03 (AC-3) PASS, T-U-04 (AC-4, случаи A/C, no fallback) PASS, T-U-05 (AC-5 немутативность, deep snapshot) PASS, T-U-06 (AC-6 пустые/dangling/вне lifelines) PASS, T-U-07 (ФТ-5 детерминированность) PASS — 23/23 локально и в CI.
- tests/e2e/sequences.spec.ts T-E-01 (AC-5 сквозной): статусы в UI (seq-scenario-block, FAIL агрегированный, PASS в детализации), немутативность persisted-состояния (skib-lab-state-v1 до/после идентичны) — success в CI run 51253237236.

## Контрольные суммы (test-checksums.txt)
- test-plan.md 95a7f968… и tests/unit/dp-scenario.test.ts b078913f… — совпадают с pre-implementation фиксацией (коммит 816726b): условия приёмки не менялись после написания тестов.
- spec.md — сумма обновлена 23.12.2026: менялись только статусная колонка трассировки и стадия (перемаркировка по факту), содержательные ячейки AC/ФТ/тест — без изменений (подтверждено diff в review).

## Немутативность (К-07, AC-5)
- Unit: deep snapshot проекта до/после checkDpScenarios идентичен (T-U-05).
- E2E: localStorage skib-lab-state-v1 до/после просмотра результата идентичен (T-E-01).
- Единственный мутатор addMissingEdgesToDap — только явная кнопка пользователя; UNKNOWN-статусы её не вызывают.

## Независимые проверки
- Readiness-проверка планирования: ГОТОВО К РЕАЛИЗАЦИИ (23.12.2026), 8 замечаний учтены (PR #25).
- Review реализации: принято с замечаниями (23.12.2026), блокеров нет — review.md.

## Регрессии
- validateSequencesRows: формулы/форматы E-601/E-605/W-008 сохранены; локально sequence.test.ts, audit.test.ts, sequencesYaml, sample-sequences, sequenceStore, version — все зелёные; полный CI success.

## Интеграция в main
- PR #28 влит в main 23.12.2026; итоговая ветка включает merge/reconciliation-коммиты после feature HEAD.
- Полный CI на feature HEAD `cba7438` — success, run 51253237236 (см. выше).
- Полный CI на интегрированном main commit `c43f9c9` — **success**, run [51265788545](https://github.com/cyberimmunity-edu/sbd-architecture-redesign-exercise/actions/runs/51265788545).

- После merge PR #30 текущий main `0a597ee` проходит новый полный `make check` в run [51267834585](https://github.com/cyberimmunity-edu/sbd-architecture-redesign-exercise/actions/runs/51267834585); на момент обновления он ещё выполняется. Это отдельная интеграционная проверка CI workflow и docs/SSOT reconciliation.

## Закрытие (23.12.2026)
- PR #28 влит владельцем (cyberimmunity-edu) в main: merge commit 0639f69, 06:20 UTC; приёмка владельца = merge.
- Полный make check на интегрированном main @ c43f9c9 — success, run 51265788545; CI ветки PR #28 (13aa309) — success, run 51264676674; feature HEAD cba7438 — success, run 51253237236.
- Интеграционные раны после PR #30 (0a597ee, run 51267834585) и PR #31 отменялись concurrency-группой при следующих docs-only пушах; внутри отменённого рана make check прошёл success. Docs-only CI стабилизирован хотфиксом 855c536 (SSOT-реестр: убрана ссылка на удалённый goal-файл, run 51269348842 был красный из-за 40ec960).
- Спецификация переведена в статус «закрыта»; цель Issue #5 (v1, ordered-sequence semantics) реализована.
