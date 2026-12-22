# SSOT-реестр фикстуры selftest (сокращённая копия для тестов checker)

> Версия реестра: 1.0.0-fixture · Дата: 22.12.2026 · Сокращённая копия реестра проекта для позитивной фикстуры самопроверки checker; SSOT — `docs/architecture/ssot-registry.md` основного репозитория.

## Различение классов информации

| Класс | Что это | Где фиксируется |
|---|---|---|
| Требуемое поведение | утверждённые спецификации и конституция | `.specify/`, `docs/product-spec.md` |
| Фактическое поведение | исходный код | `src/`, `cli/` |
| Проверяемое поведение | тесты | `tests/`, гейт `make check` |

## Реестр источников

| Класс информации | Авторитетный источник | Допустимые производные | Ответственный | Автопроверка |
|---|---|---|---|---|
| Принципы и нормы процесса | `.specify/memory/constitution.md` | `AGENTS.md` (ссылки), навыки `.agents/skills/` | владелец проекта | `make check-sdd` (структура, уникальность К-ID) |
| Всегда-читаемые правила агентов | `AGENTS.md` | — | владелец проекта | review PR |
| Спецификации фич (AC, трассировка) | `.specify/specs/NNN-фича/spec.md` | GitHub Issue фичи (ссылка на spec) | владелец (утверждение) | `make check-sdd` |
| Навыки агентов и шаблоны | `.agents/skills/`, `.agents/templates/` | — | владелец проекта | `make check-sdd` |

## Автопроверяемые источники

Каждая строка — путь, существование которого проверяет `make check-sdd` (offline, детерминированно):

- `.specify/memory/constitution.md` — конституция (К-01…К-09)
- `.specify/state/README.md` — правила координации и исключений
- `.specify/state/file-claims.md` — журнал заявок на файлы
- `.specify/specs/001-positive-demo/spec.md` — демонстрационная спецификация фикстуры
- `AGENTS.md` — точка входа агентов
- `.agents/skills/skills.md` — каталог навыков
- `.agents/templates/spec-template.md` — шаблон спецификации
- `.agents/templates/clarify-template.md` — шаблон журнала уточнений
- `.agents/templates/plan-template.md` — шаблон плана
- `.agents/templates/readiness-template.md` — шаблон проверки готовности
- `.agents/templates/test-plan-template.md` — шаблон тест-плана
- `.agents/templates/tasks-template.md` — шаблон задач
- `.agents/templates/implementation-template.md` — шаблон отчёта реализации
- `.agents/templates/review-template.md` — шаблон заключения проверяющего
- `.agents/templates/evidence-template.md` — шаблон evidence-отчёта
- `.agents/templates/claim-file-template.md` — шаблон заявки на файл
