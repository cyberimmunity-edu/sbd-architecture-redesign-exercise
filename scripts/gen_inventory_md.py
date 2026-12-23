#!/usr/bin/env python3
"""Generate inventory.md for docs/audits/2026-12-documentation (P0 discovery).

Reads scripts/docs-inventory-data.json, applies classification map,
writes docs/audits/2026-12-documentation/inventory.md.
"""
import json

ROOT = "/home/z/my-project"
DATA = json.load(open(f"{ROOT}/scripts/docs-inventory-data.json"))
REC = {r["path"]: r for r in DATA["records"]}
SNAP = DATA["snapshot"]
SHA, DATE = SNAP["sha"], SNAP["date"]

KB = lambda b: "%.1f KB" % (b / 1000) if b >= 1000 else "%d B" % b

# path -> (назначение, аудитория, статус, canonical/зависимость, дубли, риск)
META = {
    "AGENTS.md": ("Правила агентов: проверки, контрольные числа §3, архитектура §4, SDD §4.2, релиз §5, сокращения",
                  "AI-агенты", "нормативный", "сам; конституция — выше по уровню",
                  "сокращения дублируют glossary кратко (допустимо по реестру)", "В"),
    "README.md": ("Вход в проект: возможности, быстрый старт, демо, релизные заметки по версиям",
                  "все аудитории", "производный (вход+выдержки)",
                  "product-spec.md, CHANGELOG.md, гайды",
                  "релизные заметки дублируют CHANGELOG; «Текущая версия 0.03.02d» устарела (C-01)", "С"),
    "CHANGELOG.md": ("История релизов, 38 записей, 234 KB",
                     "все аудитории", "нормативный (история изменений; реестр)",
                     "сам; факт изменения ADR дублирует", "верхняя запись = версия релиза (version.test.ts)", "В"),
    "Makefile": ("Цели: check/check-sdd/lint/cli/test/zip/docker; гейт качества",
                 "разработчики, агенты, CI", "нормативный (команды)",
                 "сам; состав страхует makefile.test.ts", "—", "В"),
    "package.json": ("Метаданные пакета, npm-скрипты, версия 0.03.02i",
                     "разработчики, CI", "нормативный (версия, скрипты)",
                     "APP_VERSION/TAG/Dockerfile/CHANGELOG — 5 точек синхронизации", "—", "В"),
    "LICENSE": ("Лицензия проекта", "все", "нормативный (юридический)", "сам", "—", "Н"),
}

DOCS_META = {
    "docs/product-spec.md": ("Продуктовая спецификация «Моделирование СКИБ» v1.0.0, утверждена 22.12.2026 (SSOT требований)",
                             "владелец, агенты, разработчики", "нормативный", "сам (К-09)", "—", "В"),
    "docs/glossary.md": ("Терминология ДАП/ДП/СКИБ, сокращения", "все", "нормативный (термины)", "сам",
                         "краткие сокращения допустимо дублирует AGENTS.md", "С"),
    "docs/user-guide.md": ("Руководство пользователя: канва, валидация, импорт/экспорт, ДП",
                           "пользователь", "актуальный справочный", "поведение — src/ui; лимиты — types.ts",
                           "правится открытым PR #28", "С"),
    "docs/developer-guide.md": ("Руководство разработчика: структура, engine/io/store/ui, CLI",
                                "разработчики, агенты", "актуальный справочный", "архитектура — architecture-overview.md",
                                "правится открытым PR #28", "С"),
    "docs/testing-guide.md": ("Руководство по тестированию: unit/E2E/perf, структура тестов",
                              "тестировщики, агенты", "актуальный справочный с устаревшим фактом",
                              "тесты — tests/, гейт make check", "«Всего 607 unit» устарело (C-02)", "С"),
    "docs/teacher-guide.md": ("Руководство преподавателя: сценарии занятий, демо",
                              "преподаватели", "актуальный справочный", "user-guide.md",
                              "последняя правка 16.12 — сверка интерфейса UNKNOWN", "С"),
    "docs/ai-integration.md": ("Справочник ИИ-агента: CLI-команды, схемы, итерации/калибровка",
                               "AI-агенты", "актуальный справочный", "cli/*.ts, src/io",
                               "—", "С"),
    "docs/deployment-guide.md": ("Развёртывание: статика/Docker/обратный прокси",
                                 "администраторы", "справочный с устаревшими метками",
                                 "Dockerfile, Makefile, Caddyfile/nginx",
                                 "«Версия 0.01.09», «TAG ?= 0.01.02» (C-04); механика — сверить", "С"),
    "docs/github-pages.md": ("Публикация на GitHub Pages", "администраторы", "справочный, частично устарел",
                             ".github/workflows/gh-pages.yml",
                             "не отражает unit-регрессию перед публикацией (5aedb4b, 22.12) (C-05)", "Н"),
    "docs/dev-roadmap.md": ("Продуктовая дорожная карта и статус направлений",
                            "владелец, разработчики", "актуальный справочный", "GitHub Issues (статусы)",
                            "—", "С"),
    "docs/k3-goals.md": ("Постановка цели агента G1 (предшественник Issue #5), 21.12.2026",
                         "агенты, владелец", "исторический", "superseded: .specify/specs/001-*",
                         "0 входящих ссылок, 0 упоминаний; в реестре не зарегистрирован (C-08)", "Н"),
    "docs/ai-dev-process-improvements-hints.md": ("Аналитический материал по SDD-инфраструктуре (не нормативный), вход Issue #13",
                                                  "агенты, владелец", "ненормативный аналитический", "—",
                                                  "—", "Н"),
    "docs/state.schema.json": ("JSON-схема state.yaml — проекция zod-схем",
                               "пользователи формата, агенты", "производный (нормативное отображение)",
                               "src/io/schema.ts; автопроверка stateSchema.test.ts", "—", "В"),
}

ARCH_META = {
    "docs/architecture/architecture-overview.md": ("Границы слоёв engine/io/store/ui, поток данных",
                                                   "разработчики, агенты", "нормативный", "сам",
                                                   "—", "В"),
    "docs/architecture/invariants.md": ("Инварианты И-01…, контракт ДАП↔ДП, совместимость",
                                        "разработчики, агенты", "нормативный", "сам; лимиты — types.ts",
                                        "—", "В"),
    "docs/architecture/ssot-registry.md": ("Карта источников истины + автопроверяемые пути",
                                           "агенты, владелец", "нормативный", "сам",
                                           "38 путей под автопроверкой check-sdd", "В"),
    "docs/architecture/adr-process.md": ("Процесс архитектурных решений", "разработчики, агенты",
                                         "нормативный", "сам", "—", "С"),
    "docs/architecture/adr/0001-sdd-adoption.md": ("ADR-0001: внедрение SDD", "владелец, агенты",
                                                   "нормативный (принято)", "adr-process.md", "—", "С"),
    "docs/architecture/sdd-agent-remediation-plan.md": ("Remediation-план #11: P0/P1/P2, таблица #5–#10",
                                                        "владелец, агенты", "исторический (выполнен)",
                                                        "Issue #11 (закрыта), evidence-remediation.md",
                                                        "строка #5 и чекбоксы P2 устарели (C-09)", "Н"),
    "docs/architecture/ai-dev-process-agent-goal.md": ("Цель агента по улучшению ИИ-процесса (Issue #13)",
                                                       "агенты, владелец", "актуальный процессный",
                                                       "Issue #13", "—", "Н"),
    "docs/architecture/auto-layout-improvement-goal.md": ("Цель «компактность периметра» — реализована (спека 011 закрыта 23.12)",
                                                          "владелец, агенты", "исторический (цель реализована)",
                                                          ".specify/specs/011-*", "—", "Н"),
}

AGENTS_SPEC = {
    ".agents/rules/README.md": ("Указатель порядка чтения правил (совместимость с раскладкой метода, слайд 17)",
                                "агенты", "производный (указатель)", "AGENTS.md", "—", "Н"),
    ".agents/skills/skills.md": ("Каталог 12 навыков: фаза → карточка", "агенты", "нормативный",
                                 "constitution.md, шаблоны", "—", "В"),
    ".agents/templates/README.md": ("Каталог 10 шаблонов + порядок применения + исключения",
                                    "агенты", "нормативный", "skills.md", "—", "В"),
}

SPEC_META = {
    "001-dp-scenario-preservation": ("Пилотная фича #5 «сохранение сценариев ДП» — утверждена 22.12.2026, реализация в PR #28",
                                     "In Progress", "В"),
    "006-methodology-integration": ("Эпик #6 (обвязка методики) — черновик", "Draft", "С"),
    "007-methodology-inventory": ("Фича #7 инвентаризация методики — черновик", "Draft", "С"),
    "008-methodology-catalog-resolver": ("Фича #8 каталог+resolver — черновик", "Draft", "С"),
    "009-analysis-methodology-ui": ("Фича #9 «Анализ и методика» UI — черновик", "Draft", "С"),
    "010-methodology-docs-e2e": ("Фича #10 документация+E2E — черновик", "Draft", "С"),
    "011-autolayout-compactness": ("Фича 011 «компактность периметра» — закрыта 23.12.2026", "Done (закрыта)", "Н"),
}

SPEC_FILE_PURPOSE = {
    "spec.md": "спецификация: AC/ФТ/трассировка",
    "plan.md": "техплан фазы 03",
    "readiness.md": "readiness-гейт фазы 04",
    "test-plan.md": "тест-план/матрица фазы 05",
    "tasks.md": "задачи реализации T-xx",
    "implementation.md": "отчёт реализации фазы 06",
    "review.md": "независимое review фазы 07",
    "evidence.md": "evidence-отчёт фазы 08",
    "test-checksums.txt": "контрольные суммы тестовой матрицы",
}

STATE_META = {
    ".specify/state/README.md": ("Правила координации: file-claims, сроки, восстановление",
                                 "агенты", "нормативный (процесс)", "constitution.md К-06/К-07", "—", "В"),
    ".specify/state/file-claims.md": ("Журнал заявок на файлы (координация параллельной работы)",
                                      "агенты", "операционный (нормативный журнал)", "state/README.md", "—", "В"),
    ".specify/state/evidence-remediation.md": ("Evidence внедрения SDD по Issue #11 (прогоны, review)",
                                               "владелец, агенты", "исторический evidence", "Issue #11", "—", "Н"),
}

OTHER_META = {
    "docs/ТЗ_Конструктор_СКИБ.md": ("ТЗ v0.01.01 — историческая исходная поставка", "владелец, аудит проекта",
                                    "исторический", "сам (источник для аудита соответствия)",
                                    "зарегистрирован в реестре как исторический", "Н"),
    "docs/ТЗ_Конструктор_СКИБ.pdf": ("PDF-копия ТЗ (историческая поставка)", "владелец, аудит проекта",
                                     "исторический", "docs/ТЗ_Конструктор_СКИБ.md",
                                     "производная PDF-копия md", "Н"),
    "docs/Отчёт_Конструктор_СКИБ.md": ("Отчёт по ТЗ — историческая поставка", "владелец, аудит проекта",
                                       "исторический", "сам", "зарегистрирован в реестре", "Н"),
    "docs/Отчёт_Конструктор_СКИБ.pdf": ("PDF-копия отчёта", "владелец, аудит проекта", "исторический",
                                        "docs/Отчёт_Конструктор_СКИБ.md", "производная PDF-копия", "Н"),
    "docs/sdd/sdd_intro.pdf": ("Методология SDD (64 слайда) — входной материал процесса",
                               "агенты, владелец", "входной (не нормативный)",
                               "внешний источник; применён через конституцию/навыки",
                               "зарегистрирован в автопроверке реестра", "Н"),
    "docs/sdd/archive/014-canvas-model-element-creation.spec.md": ("Архив UX-наброска 014 (6d402fa)",
                                                                   "агенты", "исторический (архив)",
                                                                   "—", "в реестре не зарегистрирован", "Н"),
    "docs/sprints/2026-12-22-sprint-goal.md": ("Цель продуктового спринта 22.12", "владелец, агенты",
                                               "актуальный процессный", "GitHub Issues (статусы)",
                                               "зарегистрирован в реестре", "С"),
    "docs/sprints/2026-12-22-sdd-adoption-goal.md": ("Цель внедрения SDD (Issue #11) — выполнена и закрыта",
                                                     "владелец, агенты", "исторический (цель закрыта)",
                                                     "Issue #11 (закрыта), evidence-remediation.md",
                                                     "зарегистрирован в реестре", "Н"),
    "docs/sprints/2026-12-23-docs-p0-inventory-goal.md": ("Цель P0-discovery документации (Issue #12) — текущая",
                                                          "владелец, агенты", "актуальный процессный",
                                                          "Issue #12", "в реестре не зарегистрирован (C-07)", "Н"),
    "docs/sprint-planning/ai-dev-process-improvements.md": ("Sprint planning Issue #13: CI-1 выполнена (PR #19), остальное proposal",
                                                            "владелец, агенты", "актуальный процессный",
                                                            "Issue #13", "каталог дублирует класс docs/sprints/ (S-03)", "Н"),
    ".github/workflows/ci.yml": ("CI: полный make check на PR и main (PR #19)",
                                 "разработчики, агенты, CI", "конфиг процесса",
                                 "Makefile (make check)", "дефект branches: ain] (C-03)", "В"),
    ".github/workflows/gh-pages.yml": ("Публикация Pages: unit-регрессия → сборка → deploy",
                                       "администраторы", "конфиг процесса",
                                       "Makefile, docs/github-pages.md (описание)",
                                       "github-pages.md не отражает unit-шаг (C-05)", "С"),
    ".specify/memory/constitution.md": ("Конституция К-01…К-09 v1.0.0, утверждена 22.12.2026",
                                        "агенты, владелец", "нормативный (высший уровень)",
                                        "сам", "—", "В"),
}

IMG_PURPOSE = "иллюстрация интерфейса для гайдов/README"

SAMPLE_META = {
    "robot": "демо «робот» — контрольные числа 486",
    "vessel": "демо «судно» — контрольные числа 943",
    "vessel-optimized": "демо «судно оптимизированное»",
}

def classification(path):
    """возвращает (назначение, аудитория, статус, canonical, дубли, риск) или None."""
    if path in META:
        return META[path]
    if path in DOCS_META:
        return DOCS_META[path]
    if path in ARCH_META:
        return ARCH_META[path]
    if path in STATE_META:
        return STATE_META[path]
    if path in OTHER_META:
        return OTHER_META[path]
    if path in AGENTS_SPEC:
        return AGENTS_SPEC[path]
    if path.startswith(".agents/skills/") and path != ".agents/skills/skills.md":
        n = path.split("/")[-1].replace(".md", "")
        titles = {"00-constitution": "конституция (К-01…К-09)", "01-specify": "спецификация",
                  "02-clarify": "уточнение", "03-plan": "план", "04-readiness": "readiness-гейт",
                  "05-testify": "тестирование", "06-tasks": "задачи", "07-analyze": "анализ",
                  "08-implement": "реализация", "09-review": "независимое review",
                  "10-orchestrate": "оркестрация", "11-claim-file": "заявка на файл"}
        return ("Карточка навыка: %s" % titles.get(n, n), "агенты", "нормативный",
                "skills.md, шаблоны", "—", "В")
    if path.startswith(".agents/templates/") and path != ".agents/templates/README.md":
        return ("Шаблон SDD-артефакта фазы", "агенты", "нормативный",
                "templates/README.md (каталог)", "—", "В")
    if path.startswith("docs/img/"):
        return (IMG_PURPOSE, "пользователи, преподаватели", "производный",
                "user-guide.md / teacher-guide.md / README.md", "коллизия нумерации 06-* (S-04)", "Н")
    if path.startswith(".specify/specs/"):
        parts = path.split("/")
        spec_id = parts[2]
        fname = parts[-1]
        purpose, stage, risk = SPEC_META[spec_id]
        what = SPEC_FILE_PURPOSE.get(fname, fname)
        return ("%s: %s" % (what, purpose.split(" — ")[0]),
                "агенты, владелец",
                "SDD-артефакт фичи (%s)" % stage,
                "spec.md фичи, GitHub Issue", "—", risk)
    if path.startswith("samples/"):
        parts = path.split("/")
        demo = parts[1]
        return ("Контрольный пример: %s (%s)" % (demo, SAMPLE_META[demo]),
                "пользователи, CLI-смоук, тесты", "производный (автосинк)",
                "src/samples/%s/content.ts; сравнение fixtures.test.ts" % demo,
                "дубликат src/samples/%s и tests/fixtures/%s (задокументировано, автосинк)" % (demo, demo),
                "В")
    return None


def row(path):
    r = REC[path]
    m = classification(path)
    if m is None:
        m = ("", "", "требует ручной проверки", "", "—", "?")
    purpose, aud, status, canon, dup, risk = m
    lc = r["last_commit"]
    date = lc["date"]
    links = "%d/%d" % (r["in_n"], r.get("out_n", 0))
    fmt = path.rsplit(".", 1)[-1] if "." in path else "—"
    size = KB(r["size"])
    if len(purpose) > 150:
        purpose = purpose[:147] + "…"
    cells = [f"`{path}`", fmt + ", " + size, purpose, aud, status, canon, date, links, dup, risk]
    return "| " + " | ".join(cells) + " |"


HEAD = ("| Путь | Формат, размер | Назначение | Аудитория | Статус | Canonical/зависимость | Посл. коммит | Ссылки вх/исх | Дублирование | Риск |\n"
        "|---|---|---|---|---|---|---|---|---|---|\n")

def table(paths):
    return HEAD + "\n".join(row(p) for p in paths) + "\n"

def pick(pred):
    return [p for p in sorted(REC) if pred(p)]

root_files = pick(lambda p: "/" not in p)
docs_main = pick(lambda p: p.startswith("docs/") and p.count("/") == 1
                 and not p.startswith(("docs/img/", "docs/architecture/", "docs/sdd/", "docs/sprints/", "docs/sprint-planning/"))
                 and not p.endswith(".png")
                 and not p.startswith(("docs/ТЗ", "docs/Отчёт")))
docs_arch = pick(lambda p: p.startswith("docs/architecture/"))
docs_sprints = pick(lambda p: p.startswith(("docs/sprints/", "docs/sprint-planning/")))
docs_sdd = pick(lambda p: p.startswith("docs/sdd/"))
docs_hist = pick(lambda p: p.startswith(("docs/ТЗ", "docs/Отчёт")))
docs_img = pick(lambda p: p.startswith("docs/img/"))
specs_001 = pick(lambda p: p.startswith(".specify/specs/001"))
specs_draft = pick(lambda p: p.startswith(".specify/specs/0") and not p.startswith(".specify/specs/001") and not p.startswith(".specify/specs/011"))
specs_011 = pick(lambda p: p.startswith(".specify/specs/011"))
state_files = pick(lambda p: p.startswith(".specify/state/"))
constitution = pick(lambda p: p == ".specify/memory/constitution.md")
agents_files = pick(lambda p: p.startswith(".agents/"))
gh_files = pick(lambda p: p.startswith(".github/"))
samples = pick(lambda p: p.startswith("samples/"))

all_listed = (root_files + docs_main + docs_arch + docs_sprints + docs_sdd + docs_hist
              + docs_img + specs_001 + specs_draft + specs_011 + state_files + constitution
              + agents_files + gh_files + samples)
unlisted = [p for p in sorted(REC) if p not in all_listed]

import collections
_cnt = collections.Counter()
for p in REC:
    st = classification(p)[2]
    if st.startswith("нормативный") or "SDD-артефакт" in st:
        _cnt["normative"] += 1
    elif "аналитический" in st or "входной" in st:
        _cnt["analytic"] += 1
    elif "операционный" in st:
        _cnt["operational"] += 1
    elif "справочный" in st:
        _cnt["reference"] += 1
    elif "производный" in st:
        _cnt["derived"] += 1
    elif "исторический" in st:
        _cnt["historical"] += 1
    elif "процессный" in st or "конфиг" in st:
        _cnt["process"] += 1
    else:
        _cnt["other:" + st] += 1

_summary_rows = (
    "| нормативный (норм. документы, SDD-артефакты фич, правила/навыки/шаблоны) | %d |\n"
    "| актуальный справочный | %d |\n"
    "| производный (вход/копии/иллюстрации/схема-проекция) | %d |\n"
    "| конфиг и цели процесса (workflows, sprint goals) | %d |\n"
    "| ненормативный аналитический / входной | %d |\n"
    "| исторический (поставки, архивы, закрытые цели, evidence) | %d |\n"
    "| операционный журнал (file-claims) | %d |"
) % (_cnt["normative"], _cnt["reference"], _cnt["derived"], _cnt["process"],
     _cnt["analytic"], _cnt["historical"], _cnt["operational"])

def n(paths):
    return len(paths)

content = f"""# Инвентаризация документации — P0 Discovery (Issue #12)

> **Назначение:** полный инвентарный список документирующих файлов репозитория с классификацией статуса, canonical-зависимостей, дублей и риска. Отчётный артефакт Discovery.
> **Статус документа:** draft / non-normative — не вводит требований, не входит в SSOT registry.
> **Snapshot:** `main` @ `{SHA}`, {DATE}. Всего документирующих файлов в охвате: **{DATA['total']}**.
> **Автор:** z.ai агент (исполнитель P0 discovery, цель [docs/sprints/2026-12-23-docs-p0-inventory-goal.md](../../sprints/2026-12-23-docs-p0-inventory-goal.md), Issue #12).
> **Связанные артефакты:** [ssot-map.md](ssot-map.md) · [contradictions.md](contradictions.md) · [cleanup-proposals.md](cleanup-proposals.md) · [owner-review.md](owner-review.md).

## 1. Методика и охват

- Сбор автоматически: `scripts/docs_inventory_scan.py` (работает read-only, данные `scripts/docs-inventory-data.json`); таблицы этого файла собирает `scripts/gen_inventory_md.py` из тех же данных — отчёт воспроизводим на том же snapshot.
- **Охват:** корень (`*.md`, `Makefile`, `package.json`, `LICENSE`), `docs/**` (md, pdf, png, json), `.agents/**`, `.specify/**`, `outbox/` (локальные черновики не коммитятся и в snapshot отсутствуют), `.github/workflows/*`, `samples/**` (yaml/puml контрольных примеров).
- **Не входит в построчный разбор** (технические данные, не документация): `src/**` (кроме упоминаний как canonical), `tests/**`, `cli/**` — но файлы, используемые как канонические источники (`src/engine/types.ts`, `src/io/*`), учтены в [ssot-map.md](ssot-map.md); `tests/fixtures/**` — тестовые данные; `src/samples/**` — встроенные копии контрольных примеров (см. дубль S-01 ниже); `package-lock.json`/`bun.lock` — generated.
- **Намеренно исключены как конфиги/утилиты, не документация:** `Dockerfile`, `Caddyfile`, `docker-compose.yml`, `nginx/`, `public/`, `scripts/` (утилитные скрипты; сам scan/gen-скрипт — часть методики), `tests/fixtures/**`, `src/samples/**` (учтены как производные копии через класс 8 в ssot-map), `package-lock.json`/`bun.lock` — generated.
- Дата последнего коммита каждого файла и счётчики ссылок — по git/scan от snapshot; входящие/исходящие md-ссылки (относительные), текстовые упоминания вне md-ссылок сверялись отдельно (`grep -rl`).
- **Битые относительные md-ссылки в охвате: 0** (проверка сканером; гейт `check-sdd` страхует `.agents`, `.specify`, `docs/architecture`).
- Ограничение: «актуальный справочный» присваивался с учётом даты правки и сверки фактов; файлы без проверяемых фактов помечены UNKNOWN в [contradictions.md](contradictions.md), а не «актуальный по умолчанию».

## 2. Сводка

| Классификация | Файлов |
|---|---|
{_summary_rows}

Примечание к бакетам: файлы со статусами «справочный **с устаревшими метками**» / «справочный, **частично устарел**» (`deployment-guide`, `github-pages`) отнесены к «актуальный справочный» — устаревшие факты внутри них перечислены отдельно ([contradictions.md](contradictions.md) C-01…C-05); классификация описывает назначение файла, а не безошибочность содержания.

По расширениям: md {DATA['by_ext'].get('.md', 0)}, pdf {DATA['by_ext'].get('.pdf', 0)}, yaml {DATA['by_ext'].get('.yaml', 0)}, png {DATA['by_ext'].get('.png', 0)}, puml {DATA['by_ext'].get('.puml', 0)}, yml {DATA['by_ext'].get('.yml', 0)}, json {DATA['by_ext'].get('.json', 0)}, txt {DATA['by_ext'].get('.txt', 0)}, без расширения (LICENSE) и Makefile. Бинарные: 12 (3 pdf, 9 png). Generated-файлы в охвате документации отсутствуют (lock-файлы исключены как технические).

## 3. Корень репозитория ({n(root_files)})

{table(root_files)}

## 4. docs/ — руководства и спецификации ({n(docs_main)})

{table(docs_main)}

## 5. docs/architecture/ ({n(docs_arch)})

{table(docs_arch)}

## 6. Цели и планирование: docs/sprints/, docs/sprint-planning/ ({n(docs_sprints)})

{table(docs_sprints)}

## 7. Методология и архивы: docs/sdd/, исторические поставки ({n(docs_sdd) + n(docs_hist)})

{table(docs_sdd + docs_hist)}

## 8. docs/img/ ({n(docs_img)})

{table(docs_img)}

## 9. .specify/ — конституция, состояние, спецификации фич ({n(state_files + constitution + specs_001 + specs_draft + specs_011)})

### 9.1 Конституция и состояние процесса

{table(constitution + state_files)}

### 9.2 Спецификация 001 (Issue #5, In Progress)

{table(specs_001)}

### 9.3 Спецификации 006–010 (Issue #6–#10, Draft)

{table(specs_draft)}

### 9.4 Спецификация 011 (закрыта 23.12.2026)

{table(specs_011)}

## 10. .agents/ — навыки и шаблоны ({n(agents_files)})

{table(agents_files)}

## 11. .github/workflows/ ({n(gh_files)})

{table(gh_files)}

## 12. samples/ — контрольные примеры ({n(samples)})

{table(samples)}

## 13. Полнота и пропуски

- В таблицы выше включено {len(all_listed)} из {DATA['total']} файлов охвата; не попали построчно: {", ".join(f"`{p}`" for p in unlisted) if unlisted else "— (все включены)"}.
- Классификация «требует ручной проверки» в таблицах не встречается; UNKNOWN-утверждения (актуальность содержания teacher-guide, поведение ci.yml-триггеров) вынесены в [contradictions.md](contradictions.md).
- Статусы фич GitHub (#5–#13) в файлах не дублируются — по правилу реестра статусы живут в GitHub Issues; локальные документы фиксируют цели/артефакты, не статусы.
"""

out = f"{ROOT}/docs/audits/2026-12-documentation/inventory.md"
import os
os.makedirs(f"{ROOT}/docs/audits/2026-12-documentation", exist_ok=True)
with open(out, "w", encoding="utf-8") as fh:
    fh.write(content)
print("written:", out, len(content), "chars")
print("unlisted:", unlisted)
print("counts: normative/refs etc. — см. сводку")
