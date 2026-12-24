# Журнал заявок на файлы

> Один файл в один момент — один агент. Срок по умолчанию — одна рабочая сессия; истёкшая заявка освобождается автоматически; завершение/прерывание — освободить записью. Шаблон: `.agents/templates/claim-file-template.md`.

| Файл | Фича/задача | Исполнитель | Взято | Срок | Статус |
|---|---|---|---|---|---|
| src/ui/ToolApp.tsx, src/ui/PoolPanel.tsx, src/ui/GoalsPanel.tsx, src/ui/InspectorPanel.tsx, src/ui/SummaryPanel.tsx, src/ui/DvbPanel.tsx, src/ui/AdvisorPanel.tsx | Реализация #35: сворачиваемые секции боковых панелей; доработка по ревью PR #40 (ToolApp — синк панелей) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (доработка по ревью PR #40 завершена) |
| src/store/appearanceStore.ts, tests/unit/appearanceStore.test.ts (новый), tests/e2e/sidebar-sections.spec.ts (новый) | Реализация #35: состояние секций (setSection для синка панелей), persistence, acceptance-first тесты на демо-проекте | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (доработка по ревью PR #40 завершена) |
| .specify/specs/015-collapsible-sidebar-sections/ (spec, plan, readiness, test-plan, tasks, implementation, review, evidence) | Спецификация и артефакты SDD фичи «сворачивание секций боковых панелей» (#35); дополнения по ревью PR #40 | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (доработка по ревью PR #40 завершена) |
| docs/user-guide.md, CHANGELOG.md, package.json, src/engine/types.ts, Makefile, Dockerfile | Реализация #35: документация, версия 0.03.02p (после сведения с main), запись CHANGELOG | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (доработка по ревью PR #40 завершена) |
| src/store/projectStore.ts | Issue #48: централизация фиксации истории (К-5 аудита) — обёртка commitHistory, перевод мутирующих действий | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, make quick/check зелёные, PR #50) |
| tests/unit/store.test.ts | Issue #48: тесты инварианта — redo-invalidation, silent-обновления, автосохранение | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, make quick/check зелёные, PR #50) |
| CHANGELOG.md, Makefile, Dockerfile, package.json, src/engine/types.ts | Issue #48: бамп версии 0.03.02o (n занята параллельным релизом 016) и запись CHANGELOG | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (бамп и запись выполнены, PR #50) |
| .specify/state/file-claims.md | Issue #48: ведение журнала (сеанс рефакторинга projectStore) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (сеанс завершён) |
| docs/architecture/goal-standard.md (новый), .agents/templates/goal-template.md (новый) | Issue #26: стандарт оформления целей и методики выполнения | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (PR #33 слит) |
| .agents/templates/README.md, .agents/skills/skills.md | Issue #26: каталоги шаблонов и навыков — строка goal-template, ссылка на стандарт | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (PR #33 слит) |
| AGENTS.md, docs/architecture/ssot-registry.md | Issue #26: ссылка из §4.3, регистрация стандарта и шаблона в SSOT-реестре | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (PR #33 слит) |
| docs/architecture/auto-layout-lg-columns-goal.md | Issue #26: пилотное переоформление открытой цели по стандарту (scope/DoD без изменений) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (PR #33 слит) |
| scripts/check_sdd.mjs, tests/fixtures/sdd-positive/, tests/fixtures/sdd-negative/goal-marker-without-required-sections/, tests/fixtures/sdd-negative/goal-marker-unknown-status/ | Issue #26: структурные проверки целей + фикстуры selftest | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (PR #33 слит) |
| package.json, src/engine/types.ts, Makefile, Dockerfile, CHANGELOG.md | Issue #26: бамп версии 0.03.02k и запись CHANGELOG | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (PR #33 слит) |
| src/engine/layout.ts | Спека 012 (T-2/T-3/T-4): многоколоночная укладка семей-горлышек — фаза B, выбор K, целостность полос | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| tests/unit/layout.test.ts | Спека 012 (T-1/T-4/T-5): тесты T-U-07…T-U-11, пороги T-U-06 (acceptance-first) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| docs/user-guide.md, docs/developer-guide.md | Спека 012 (T-7): документация многоколоночной укладки | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| package.json, src/engine/types.ts, Makefile, Dockerfile, CHANGELOG.md | Спека 012 (T-8): бамп версии 0.03.02m (l занята параллельным релизом 014) и запись CHANGELOG | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| .specify/specs/012-autolayout-lg-columns/ (tasks, spec, implementation, review, evidence) | Спека 012 (T-8): статусы задач и трассировки, отчёт реализации, review, evidence | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (спецификация закрыта) |
| .specify/state/file-claims.md | Ведение журнала (сеанс реализации 012) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 |

| docs/ai-dev-process-improvements-hints.md | SDD-анализ и подсказки (z.ai агент, задача из AGENTS.md §«Правила для агентов») | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| docs/architecture/auto-layout-improvement-goal.md | Постановка цели: доработка автораскладки — компактность периметра (без реализации) | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| .specify/specs/011-autolayout-compactness/ (spec, plan, readiness, test-plan, tasks, implementation, review, evidence) | Спецификация и артефакты SDD фичи «компактность периметра» | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| src/engine/layout.ts | Реализация: compactPerimeter, усадка полос, плотность | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| src/store/projectStore.ts | Действие compactPerimeterNow (история) | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| src/ui/Canvas.tsx | Кнопка «Уплотнить» на канве | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| src/i18n/ru.ts | Строки команды «Уплотнить» | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| tests/unit/layout.test.ts | Тесты T-U-01…T-U-06 из приёмки | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| tests/e2e/compact-perimeter.spec.ts, tests/fixtures/compact/sparse-state.yaml | E2E команды «Уплотнить» и разреженная фикстура стенда | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| docs/user-guide.md, docs/developer-guide.md | Документация команды и алгоритма | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| package.json, src/engine/types.ts, Makefile, Dockerfile, CHANGELOG.md | Бамп версии 0.03.02i и запись CHANGELOG | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| .specify/specs/011-autolayout-compactness/spec.md | Завершение жизненного цикла: статус «закрыта» после зелёного CI на main (run 51148075626) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 |
| docs/architecture/auto-layout-improvement-goal.md | Синхронизация статуса цели по факту реализации (правило 11 цели): «цель реализована», ссылка на закрытую спецификацию 011 | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 |
| .specify/state/file-claims.md | Ведение журнала (завершающая сессия проверки выполнения) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 |
| src/engine/dp-scenario.ts (новый) | Реализация #5: сценарный checker PASS/FAIL/UNKNOWN + helpers (T-05) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| src/engine/sequence.ts | Реализация #5: рефакторинг validateSequencesRows на общие helpers (T-05, ФТ-6) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| tests/unit/dp-scenario.test.ts (новый) | Реализация #5: acceptance-first тесты T-U-01…T-U-07 (T-04) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| src/io/errors.ts | Реализация #5: диагностики сценарного check (T-06) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| src/ui/sequence/SeqRightPanel.tsx | Реализация #5: вывод результатов сценарного check в SeqValidation (T-07) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| tests/e2e/sequences.spec.ts | Реализация #5: E2E T-E-01 немутативность (T-08) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| .specify/specs/001-dp-scenario-preservation/* | Реализация #5: перемаркировка readiness, статусы трассировки, checksum, evidence (T-02/T-10) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация завершена, review принят) |
| docs/architecture/auto-layout-lg-columns-goal.md | Постановка цели: многоколоночная укладка ЛГ (анализ кода, замеры на 5 сэмплах, постановка — без реализации) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 |
| .specify/specs/012-autolayout-lg-columns/ (spec, plan, readiness, test-plan, tasks, test-checksums) | Пакет подготовки спецификации 012: полный цикл подготовки по решению владельца «выполняй» (без изменений кода); независимая readiness-проверка — отдельный сеанс | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 |
| .specify/state/file-claims.md | Ведение журнала (сеанс подготовки 012) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 |
| docs/audits/2026-12-documentation/ (5 отчётных файлов), scripts/docs_inventory_scan.py, scripts/gen_inventory_md.py, scripts/docs-inventory-data.json | P0-инвентаризация и SSOT-карта документации (Issue #12, discovery) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 |
| .specify/state/file-claims.md | Ведение журнала (сессия P0 discovery Issue #12) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 |
| src/ui/DomainNode.tsx | Issue #36: перенос названий доменов | ChatGPT | 23.12.2026 | одна сессия | активно |
| src/ui/GroupFrameNode.tsx | Issue #36: перенос названий ЛГ | ChatGPT | 23.12.2026 | одна сессия | активно |
| src/store/appearanceStore.ts | Issue #36: режим названий и persistence | ChatGPT | 23.12.2026 | одна сессия | активно |
| tests/unit/appearanceStore.test.ts | Issue #36: тесты режима названий | ChatGPT | 23.12.2026 | одна сессия | активно |
| src/ui/TopBar.tsx | Issue #36: переключатель режима названий в Settings | ChatGPT | 23.12.2026 | одна сессия | активно |
| src/i18n/ru.ts | Issue #36: локализация режима названий | ChatGPT | 23.12.2026 | одна сессия | активно |
| tests/e2e/toolbars.spec.ts | Issue #36: E2E режимов отображения названий | ChatGPT | 23.12.2026 | одна сессия | активно |
| tests/e2e/canvas-labels.spec.ts (новый) | Issue #36: acceptance E2E длинных имён и measured-size pipeline | ChatGPT | 23.12.2026 | одна сессия | освобождена 23.12.2026 (сессия реализации 016 завершена, head 6e66975; продолжение — доработка по замечаниям приёмки PR #39, z.ai агент) |
| .specify/specs/014-canvas-model-element-creation/ (spec, plan, readiness, test-plan, tasks, test-checksums) | Пакет подготовки спецификации 014 (Issue #27, создание элементов из канвы): полный цикл подготовки по решению владельца «выполняй», без изменений кода | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (merge PR #34, 3717ee6) |
| docs/architecture/ssot-registry.md | Регистрация спецификации 014 в SSOT-реестре | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (merge PR #34, 3717ee6) |
| .specify/state/file-claims.md | Ведение журнала (сеанс подготовки 014) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (merge PR #34, 3717ee6) |
| src/ui/Canvas.tsx | Реализация #27 (спека 014, T-2): Add-контрол и меню создания на канве | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация 014 завершена, полный make check зелёный) |
| src/i18n/ru.ts | Реализация #27 (T-3): строки Add-контрола (секция canvas) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация 014 завершена, полный make check зелёный) |
| tests/e2e/canvas-add.spec.ts (новый) | Реализация #27 (T-1): E2E T-E-01…T-E-06 (acceptance-first) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация 014 завершена, полный make check зелёный) |
| docs/user-guide.md, docs/developer-guide.md | Реализация #27 (T-5): документация Add-контрола | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация 014 завершена, полный make check зелёный) |
| CHANGELOG.md, package.json, src/engine/types.ts, Makefile, Dockerfile | Реализация #27 (T-6): бамп версии 0.03.02k и запись CHANGELOG | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация 014 завершена, полный make check зелёный) |
| .specify/specs/014-canvas-model-element-creation/ (spec, readiness, tasks, test-plan) | Реализация #27 (T-6): статусы трассировки, readiness-гейт, статусы задач | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация 014 завершена, полный make check зелёный) |
| .specify/state/file-claims.md | Ведение журнала (сеанс реализации 014) | z.ai агент (оркестратор) | 23.12.2026 | одна сессия | освобождена 23.12.2026 (реализация 014 завершена, полный make check зелёный) |

| tests/e2e/canvas-labels.spec.ts | Issue #36 / PR #39: доработка по замечаниям независимой приёмки — AC-3 сверка source/target, регрессия wrap→ellipsis→wrap, AC-5 клавиатура/accessibility tree | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (доработка завершена: полный make check exit 0, unit 680/680, E2E 107 passed, canvas-labels 7/7) |
| .specify/specs/016-canvas-label-wrapping/ (spec, review, evidence) | Issue #36 / PR #39: замечание приёмки №2 — актуализация статусов раздела «Приёмка» spec.md; фиксация проверки AC-5 и результатов в review/evidence | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 (доработка завершена, check-sdd 11 групп / 0 ошибок) |
| .specify/state/file-claims.md | Ведение журнала (доработка PR #39 по замечаниям приёмки) | z.ai агент | 23.12.2026 | одна сессия | освобождена 23.12.2026 |
| scripts/test_checksums.mjs (новый), tests/unit/test_checksums.test.ts (новый) | Реализация #54: каноническая процедура контрольных сумм условий тестов (навык 05, К-02) — режимы --check/--update и тесты | z.ai агент3 | 24.12.2026 | одна сессия | освобождена 24.12.2026 (PR по #54 сдан, без merge — решение владельца) |
| .agents/skills/05-testify.md, .agents/templates/test-plan-template.md | Реализация #54: документирование канонической команды фиксации/сверки сумм в навыке 05 и шаблоне | z.ai агент3 | 24.12.2026 | одна сессия | освобождена 24.12.2026 (PR по #54 сдан) |
| .specify/specs/001-dp-scenario-preservation/test-checksums.txt, 011, 012, 014, 015 (5 файлов) | Реализация #54: канонизация файлов сумм с сохранением истории (условия тестов не менялись) | z.ai агент3 | 24.12.2026 | одна сессия | освобождена 24.12.2026 (PR по #54 сдан) |
| CHANGELOG.md, package.json, src/engine/types.ts, Makefile, Dockerfile | Реализация #54: бамп версии 0.03.02q и запись CHANGELOG | z.ai агент3 | 24.12.2026 | одна сессия | освобождена 24.12.2026 (PR по #54 сдан) |
| .specify/state/file-claims.md | Ведение журнала (сеанс реализации #54) | z.ai агент3 | 24.12.2026 | одна сессия | освобождена 24.12.2026 |

| src/ui/sectionLayout.ts (новый), src/ui/ToolApp.tsx | Issue #56: исправление раскладки левой панели — setLayout-драйв секций Пул/Цели, чистые функции collapse/expand, поглотитель без maxSize, autosave v3 | z.ai агент | 24.12.2026 | одна сессия | активно |
| tests/unit/sectionLayout.test.ts (новый) | Issue #56: unit-тесты геометрии (15 сценариев: матрица комбинаций, разворот без застревания, инварианты) | z.ai агент | 24.12.2026 | одна сессия | активно |
| tests/e2e/sidebar-sections.spec.ts | Issue #56: регресс T-E-10 (развернутая секция занимает высоту, поглотитель пуст, persist, устаревший goals-v2 не применяется) | z.ai агент | 24.12.2026 | одна сессия | активно |
| CHANGELOG.md, package.json, src/engine/types.ts, Makefile, Dockerfile | Issue #56: бамп версии 0.03.02r и запись CHANGELOG | z.ai агент | 24.12.2026 | одна сессия | активно |
| docs/developer-guide.md | Issue #56: описание механизма изменяемой высоты целей (setLayout вместо collapse/expand) | z.ai агент | 24.12.2026 | одна сессия | активно |
| .specify/specs/015-collapsible-sidebar-sections/evidence.md | Issue #56: замеры геометрии до/после фикса, диагнозы P1/P2 | z.ai агент | 24.12.2026 | одна сессия | активно |
| .specify/state/file-claims.md | Ведение журнала (сеанс Issue #56) | z.ai агент | 24.12.2026 | одна сессия | активно |
