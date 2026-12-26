# SSOT-реестр — единые источники истины проекта «Моделирование СКИБ»

> Версия реестра: 1.0.3 · Дата: 26.12.2026 · Принцип: у каждого класса информации ровно один авторитетный источник (К-09 конституции).
> Правило: производные документы ссылаются на источник и не вводят альтернативных требований; при расхождении — фиксировать противоречие и передавать решение владельцу (молчаливый выбор трактовки запрещён).
> Ответственный за изменение источника указан в таблице; агент правит источник только по утверждённой спецификации, производные — синхронно с источником в том же PR.

## Различение классов информации

| Класс | Что это | Где фиксируется |
|---|---|---|
| Требуемое поведение | утверждённые спецификации и конституция | `.specify/`, `docs/product-spec.md` |
| Фактическое поведение | исходный код | `src/`, `cli/` |
| Проверяемое поведение | тесты | `tests/`, гейт `make check` |
| Статус работ | задачи и их состояние | GitHub Issues/PR (в файлах не дублируется; цели спринтов — `docs/sprints/`) |
| Доказательства | прогоны, журналы, review | вывод `make check`, `CHANGELOG.md`, заключения проверяющего, CI-прогоны |

Код не является источником требований; тесты не заменяют спецификацию.

## Реестр источников

| Класс информации | Авторитетный источник | Допустимые производные | Ответственный | Автопроверка |
|---|---|---|---|---|
| Принципы и нормы процесса | `.specify/memory/constitution.md` | `AGENTS.md` (ссылки), навыки `.agents/skills/` | владелец проекта | `make check-sdd` (структура, уникальность К-ID) |
| Всегда-читаемые правила агентов | `AGENTS.md` | `.agents/rules/README.md` (указатель) | владелец проекта | review PR |
| Карта источников (этот реестр) | `docs/architecture/ssot-registry.md` | — | владелец проекта | `make check-sdd` (существование источников) |
| Продуктовые требования (что и зачем) | `docs/product-spec.md` | README.md (краткие выдержки), цели спринтов | владелец проекта | `make check-sdd` (ссылки) |
| Терминология и определения | `docs/glossary.md` | `AGENTS.md` (краткие сокращения), `docs/user-guide.md` | владелец проекта | review PR |
| Архитектура и границы слоёв | `docs/architecture/architecture-overview.md` | `AGENTS.md` §4 (краткие правила) | владелец проекта | review PR |
| Инварианты и контракт ДАП↔ДП | `docs/architecture/invariants.md` | AGENTS.md §3 (контрольные числа), `stateSchema.test.ts` | владелец проекта | `make check` (тесты-страховки) |
| Архитектурные решения | `docs/architecture/adr/` (ADR-процесс: `docs/architecture/adr-process.md`) | CHANGELOG.md (факт изменения) | владелец проекта | review PR |
| Спецификации фич (AC, трассировка) | `.specify/specs/NNN-фича/spec.md` | GitHub Issue фичи (ссылка на spec), `docs/architecture/sdd-agent-remediation-plan.md` (таблица соответствия — только статусы/ссылки) | владелец (утверждение) | `make check-sdd` (жизненный цикл, уникальность AC-ID/ФТ, двусторонняя трассировка ФТ↔AC, связь AC→тест, readiness/review/evidence по стадиям, ≤3 открытых вопросов) |
| Лимиты модели (числа) | `src/engine/types.ts` | `docs/state.schema.json`, `docs/user-guide.md`, `docs/ai-integration.md`, CLI-вывод | владелец проекта | `stateSchema.test.ts` (схема = константам) |
| Контракты форматов файлов (`version: 1`) | парсеры `src/io/*` | `docs/state.schema.json`, гайды | владелец проекта | unit-тесты парсеров, round-trip `cli.test.ts` |
| Контрольные числа примеров | `AGENTS.md` §3 | — (не дублировать) | владелец проекта | `make cli` (смоук 486/943), `fixtures.test.ts` |
| Совместимость и миграция форматов | `docs/architecture/invariants.md` (раздел совместимости) | CHANGELOG.md | владелец проекта | unit-тесты на старые файлы |
| Статус и история изменений кода | `CHANGELOG.md` | GitHub Releases/Pages | владелец проекта | review PR |
| Пользовательская и эксплуатационная документация поведения | `docs/user-guide.md`, `docs/developer-guide.md`, `docs/teacher-guide.md`, `docs/testing-guide.md`, `docs/deployment-guide.md`, `docs/github-pages.md` | `docs/img/*` | владелец проекта | review PR (док должен соответствовать фактическому поведению) |
| Справочник ИИ-агента | `docs/ai-integration.md` | `AGENTS.md` (ссылка) | владелец проекта | review PR |
| Навыки агентов и шаблоны | `.agents/skills/`, `.agents/templates/` | — | владелец проекта | `make check-sdd` (каталог, 12 навыков, 8 разделов карточки) |
| Правила постановки и выполнения целей (agent-ready стандарт) | `docs/architecture/goal-standard.md` | `.agents/templates/goal-template.md`, ссылки из AGENTS.md §4.3 и каталогов навыков/шаблонов | владелец проекта | `make check-sdd` (структура стандарта и шаблона, обязательные разделы целей с маркером) |
| Протокол выполнения задач по GitHub Issue и короткой команде | `.agents/agent-execution-protocol.md` | `AGENTS.md` §4.4, `docs/architecture/goal-standard.md` §2.2–2.3, шаблон цели | владелец проекта | review PR; доступ и фактическая доставка подтверждаются в каждой задаче |
| Заявки на файлы (координация) | `.specify/state/file-claims.md` | — | оркестратор | `make check-sdd` (существование журнала) |
| Исторические и superseded материалы (не нормативные) | Существующие архивные/закрытые материалы: `docs/ai-dev-process-improvements-hints.md`, `docs/architecture/ai-dev-process-agent-goal.md`, `docs/architecture/sdd-agent-remediation-plan.md`, `docs/sdd/archive/` | Ссылки на актуальные спецификации/Issues; архивные материалы не задают требований | владелец проекта | review PR |

Legacy-поставки `docs/ТЗ_Конструктор_СКИБ.{md,pdf}` и `docs/Отчёт_Конструктор_СКИБ.{md,pdf}` удалены из рабочего дерева коммитом `c43f9c9` (23.12.2026); они доступны только в истории Git и не являются текущими нормативными источниками. Ссылки на них в текущей документации не использовать. Исторические версии-спецификации (`spec_v0.02.*`) удалены решением владельца 22.12.2026: их ограничения не применяются; при конфликте исторического текста с текущими источниками действует текущий источник.

## Автопроверяемые источники

Каждая строка — путь, существование которого проверяет `make check-sdd` (offline, детерминированно):

- `.specify/memory/constitution.md` — конституция (К-01…К-09)
- `.specify/state/README.md` — правила координации и исключений
- `.specify/state/file-claims.md` — журнал заявок на файлы
- `.specify/specs/001-dp-scenario-preservation/spec.md` — пилотная спецификация Issue #5
- `.specify/specs/006-methodology-integration/spec.md` — спецификация-обвязка эпика Issue #6
- `.specify/specs/007-methodology-inventory/spec.md` — спецификация Issue #7 (инвентаризация методики)
- `.specify/specs/008-methodology-catalog-resolver/spec.md` — спецификация Issue #8 (каталог и resolver)
- `.specify/specs/009-analysis-methodology-ui/spec.md` — спецификация Issue #9 (раздел «Анализ и методика»)
- `.specify/specs/010-methodology-docs-e2e/spec.md` — спецификация Issue #10 (документация и сквозные тесты)
- `.specify/specs/014-canvas-model-element-creation/spec.md` — спецификация UX-фичи Issue #27 (создание элементов модели из канвы)
- `AGENTS.md` — точка входа агентов
- `docs/product-spec.md` — продуктовая спецификация
- `docs/glossary.md` — глоссарий
- `docs/architecture/architecture-overview.md` — обзор архитектуры
- `docs/architecture/invariants.md` — инварианты и контракт ДАП↔ДП
- `docs/architecture/adr-process.md` — ADR-процесс
- `docs/architecture/adr/0001-sdd-adoption.md` — ADR-0001 внедрение SDD
- `docs/architecture/sdd-agent-remediation-plan.md` — план доработок SDD и таблица соответствия #11/#5–#10
- `docs/architecture/goal-standard.md` — стандарт agent-ready целей и методики выполнения (Issue #26)
- `docs/ai-integration.md` — справочник ИИ-агента
- `docs/user-guide.md` — руководство пользователя
- `docs/developer-guide.md` — руководство разработчика
- `docs/teacher-guide.md` — руководство преподавателя
- `docs/testing-guide.md` — руководство по тестированию
- `docs/state.schema.json` — JSON-схема state.yaml
- `docs/sprints/2026-12-22-sprint-goal.md` — цель продуктового спринта
- `docs/sdd/sdd_intro.pdf` — исходный материал по SDD
- `.agents/skills/skills.md` — каталог навыков
- `.agents/templates/README.md` — каталог шаблонов (назначение, обязательные поля, ответственный, критерий заполнения, workflow, исключения)
- `.agents/templates/spec-template.md` — шаблон спецификации
- `.agents/templates/clarify-template.md` — шаблон журнала уточнений
- `.agents/templates/plan-template.md` — шаблон плана
- `.agents/templates/readiness-template.md` — шаблон проверки готовности
- `.agents/templates/test-plan-template.md` — шаблон тест-плана/матрицы тестов
- `.agents/templates/tasks-template.md` — шаблон задач
- `.agents/templates/implementation-template.md` — шаблон отчёта реализации
- `.agents/templates/review-template.md` — шаблон заключения проверяющего
- `.agents/templates/evidence-template.md` — шаблон evidence-отчёта
- `.agents/templates/claim-file-template.md` — шаблон заявки на файл
