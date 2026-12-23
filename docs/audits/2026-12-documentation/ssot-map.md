# SSOT-карта документации — черновик (P0 Discovery, Issue #12)

> **Назначение:** черновая карта «класс информации → нормативный источник → допустимые производные → автопроверка/владелец» по 14 классам из цели discovery. Отчётный артефакт Discovery.
> **Статус документа:** draft / non-normative — **не вводит** конкурирующих источников истины; расхождения с действующим реестром вынесены в раздел 3 и [contradictions.md](contradictions.md), а не разрешены здесь.
> **Snapshot:** `main` @ `0af56d2`, 2026-12-23.
> **Автор:** z.ai агент (исполнитель P0 discovery, [цель](../../sprints/2026-12-23-docs-p0-inventory-goal.md), Issue #12).
> **Связанные артефакты:** [inventory.md](inventory.md) · [contradictions.md](contradictions.md) · [cleanup-proposals.md](cleanup-proposals.md) · [owner-review.md](owner-review.md). Действующий нормативный реестр: [docs/architecture/ssot-registry.md](../../architecture/ssot-registry.md) (изменения — только по [процедуре владельца](../../sprints/2026-12-23-docs-p0-inventory-goal.md) вне этой discovery-цели).

## 1. Карта классов информации

Порядок и состав классов — по цели discovery. Столбец «Реестр» — соответствие строке действующего `ssot-registry.md` (✓ — согласовано; ✗ — расхождение, см. раздел 3).

| # | Класс информации | Нормативный источник | Допустимые производные | Автопроверка / владелец | Реестр |
|---|---|---|---|---|---|
| 1 | Принципы и нормы процесса (constitution/process) | `.specify/memory/constitution.md` (К-01…К-09, v1.0.0) | `AGENTS.md` (ссылки), навыки `.agents/skills/`, `.agents/rules/README.md` (указатель) | `make check-sdd` (структура, К-ID); владелец | ✓ |
| 2 | Продуктовые требования | `docs/product-spec.md` (v1.0.0, утверждена 22.12.2026) | `README.md` (краткие выдержки), цели спринтов | `make check-sdd` (ссылки); владелец | ✓ |
| 3 | Архитектура/инварианты/ADR | `docs/architecture/architecture-overview.md`; `docs/architecture/invariants.md`; `docs/architecture/adr/` + `adr-process.md` | `AGENTS.md` §3–§4 (кратко), `CHANGELOG.md` (факт изменения ADR) | `make check` (тесты-страховки: `stateSchema.test.ts`, лимиты в `types.ts`); review PR | ✓ |
| 4 | Спецификации фич (AC/ФТ/трассировка) | `.specify/specs/NNN-фича/spec.md` (001 — утверждена/In Progress; 006–010 — Draft; 011 — закрыта) | GitHub Issue фичи (ссылка на spec), таблица в remediation-плане (только статусы/ссылки) | `make check-sdd` (жизненный цикл, уникальность ID, двусторонняя трассировка); владелец | ✓ |
| 5 | Терминология | `docs/glossary.md` | `AGENTS.md` (краткие сокращения), гайды | review PR; владелец | ✓ |
| 6 | Фактическое поведение | код `src/`, `cli/` (вне документации) | гайды (описания), `docs/img/*` (иллюстрации) | unit/E2E (`make check`); разработчики | ✓ |
| 7 | Проверяемое поведение / тесты | `tests/` + гейт `make check` (состав страхует `tests/unit/makefile.test.ts`) | `docs/testing-guide.md` (описание того, как проверять) | `make check` в CI (`ci.yml`); тестировщики | ✓ (описание — справочное) |
| 8 | Форматы файлов (`version: 1`) | парсеры `src/io/*` | `docs/state.schema.json` (проекция zod-схем), гайды, `samples/` + `src/samples/` + `tests/fixtures/` (контрольные примеры — тройная раскладка, автосинк) | `stateSchema.test.ts` (схема = константам), `fixtures.test.ts` (копии = embedded), CLI-смоук 486/943 (`make cli`) | ✓ |
| 9 | Руководства по ролям (user/developer/teacher/tester) | `docs/user-guide.md`, `docs/developer-guide.md`, `docs/teacher-guide.md`, `docs/testing-guide.md` | `docs/img/*` | review PR («док соответствует фактическому поведению»); владелец | ✓, но в строку реестра не входят deployment/github-pages (✗ D-01) |
| 10 | Правила/навыки/шаблоны агентов | `AGENTS.md` (всегда-читаемые правила); `.agents/skills/` (12 навыков); `.agents/templates/` (10 шаблонов + каталог) | `.agents/rules/README.md` (указатель по раскладке метода) | `make check-sdd` (каталог, 12 навыков, 8 разделов карточки); владелец | ✓ |
| 11 | Roadmap и цели спринтов | `docs/dev-roadmap.md` (продукт), `docs/sprints/*.md` (цели) | GitHub Issues (там статусы, не копии) | review PR; владелец | ✗ D-02 (dev-roadmap и `docs/sprint-planning/` в реестре не упомянуты) |
| 12 | Статус работ | GitHub Issues/PR — **единственный** источник статусов; в файлах статусы не дублируются | локальные цели/планы фиксируют артефакты, не статусы | дисциплина review; владелец | ✓ |
| 13 | Evidence и история релизов | прогоны `make check`/CI-логи; `CHANGELOG.md` (история, 38 записей); `.specify/state/evidence-*.md` (evidence задач) | GitHub Releases/Pages, комментарии Issues | `version.test.ts` (верхняя запись CHANGELOG = версия); владелец | ✓ |
| 14 | Исторические исходные документы | `docs/ТЗ_Конструктор_СКИБ.md`, `docs/Отчёт_Конструктор_СКИБ.md` (поставки 11.11.2026) | их PDF-копии (производные поставки) | — (не автопроверяется); владелец | ✓ частично (✗ D-03: класс шире фактического состава) |

Методология процесса (входной, не нормативный материал): `docs/sdd/sdd_intro.pdf` — зарегистрирован в автопроверяемом списке реестра; применён через конституцию и навыки, требований не вводит.

## 2. Правила производных копий (подтверждённые на snapshot)

- **Версия релиза — 5 точек синхронизации**: `APP_VERSION` (`src/engine/types.ts`), `package.json`, `TAG` (`Makefile`), `ARG APP_VERSION` (`Dockerfile`), верхняя запись `CHANGELOG.md`. Политика бампа — `AGENTS.md` §5.1; рассинхрон ловит `tests/unit/version.test.ts`. На snapshot — 0.03.02i везде (проверено: `make cli` → `version 0.03.02i`; grep 5 файлов).
- **Контрольные числа примеров** (robot 486, vessel 943): SSOT — `AGENTS.md` §3; страхуют `make cli` и `fixtures.test.ts`. На snapshot — подтверждено прогоном.
- **Контрольные примеры — тройная раскладка** `samples/` (CLI/демо) ↔ `src/samples/<demo>/content.ts` (embedded в приложение) ↔ `tests/fixtures/<demo>/` (тестовый доступ): синхронизацию проверяет `fixtures.test.ts` («Встроенные строки совпадают с файлами src/samples и tests/fixtures»). Это задокументированное дублирование с автопроверкой, а не конфликт.
- **Лимиты модели**: SSOT — `src/engine/types.ts` (`MAX_LIFELINES = 50` и др.); `docs/state.schema.json` и гайды — производные (И-03 invariants.md; `stateSchema.test.ts`).

## 3. Расхождения с действующим реестром (не разрешаются молча)

| ID | Расхождение | Свидетельство | Вопрос владельцу |
|---|---|---|---|
| D-01 | Строка «Пользовательская документация поведения» реестра не включает `docs/deployment-guide.md` и `docs/github-pages.md`, хотя это справочные руководства той же природы | [ssot-registry.md](../../architecture/ssot-registry.md), строка таблицы; [inventory.md](inventory.md) §4 | Расширить строку реестра или завести отдельный класс «руководства администратора» |
| D-02 | Класс «roadmap/цели спринтов» в реестре представлен только упоминанием «цели спринтов — docs/sprints/»; `docs/dev-roadmap.md` и каталог `docs/sprint-planning/` (Issue #13) не упомянуты | реестр, строка «Статус работ»; [inventory.md](inventory.md) §6 | Добавить класс в реестр; решить судьбу второго каталога (S-03) |
| D-03 | Строка «Исторические материалы» реестра покрывает только ТЗ/Отчёт; фактический состав исторических/ненормативных шире: `docs/k3-goals.md`, `docs/ai-dev-process-improvements-hints.md`, `docs/architecture/ai-dev-process-agent-goal.md`, `docs/architecture/sdd-agent-remediation-plan.md`, `docs/sprints/2026-12-22-sdd-adoption-goal.md`, `docs/sdd/archive/014-*` | [inventory.md](inventory.md) §§5–7 | Регистрировать исторические/ненормативные материалы отдельным рядом при каждой поставке |
| D-04 | Новая цель [docs/sprints/2026-12-23-docs-p0-inventory-goal.md](../../sprints/2026-12-23-docs-p0-inventory-goal.md) не входит в автопроверяемый список реестра (38 путей) — её удаление гейт не заметит | `check-sdd` список путей; коммит 742723b | Добавить (если цель считается подлежащей сохранению) или явно пометить как временную |
| D-05 | `docs/product-spec.md` назван «SSOT для продуктовых требований» и сам, и реестром — конкуренции нет, но производные README-выдержки на snapshot устарели (C-01) | [contradictions.md](contradictions.md) C-01 | Обновить выдержки или ослабить формулировку «краткие выдержки» на «см. product-spec» |

Каждое расхождение — кандидат на изменение реестра в отдельном PR после решения владельца; в рамках этой discovery-цели реестр не менялся.
