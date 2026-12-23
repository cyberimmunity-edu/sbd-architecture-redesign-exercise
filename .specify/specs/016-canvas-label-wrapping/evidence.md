# Evidence: многострочные названия на канве (Issue #36 / PR #39)

> Статус: подготовлено 23.12.2026, Issue #43 (ветка `docs/016-docs-completion` от main `2858996`). Зафиксированы **только фактически выполненные** проверки с командами и результатами. Непроверенное помечено «не проверено» и не выдаётся за подтверждение. После появления нового head PR #39 документ подлежит повторной актуализации (требование координации Issue #43).

## Объект проверки

- Реализация: PR #39, ветка `feat/canvas-label-wrapping`, head `ae3d551693638c76ad266a0cfa904883ea72cb16` (короткий `ae3d551`), base `ab64420b`.
- Проверка выполнялась в изолированном git worktree; общая рабочая копия не переключалась.
- Среда: локальная песочница Linux, Node 24/npm, Vitest 5.1.0, Playwright chromium headless shell 158.0.8127.18 (v1254), `--retries=0`.
- Документы настоящей ветки: gate и unit-прогоны выполнены на main `2858996` + изменения Issue #43 (см. ниже).

## Подтверждённые результаты (head PR #39 `ae3d551`)

| # | Проверка | Команда | Результат |
|---|---|---|---|
| 1 | Типы TypeScript | `npx tsc --noEmit` | PASS, ошибок нет |
| 2 | ESLint изменённых файлов | `npx eslint src/store/appearanceStore.ts src/ui/DomainNode.tsx src/ui/GroupFrameNode.tsx src/ui/TopBar.tsx src/i18n/ru.ts tests/unit/appearanceStore.test.ts tests/e2e/canvas-labels.spec.ts tests/e2e/toolbars.spec.ts` | PASS, проблем нет |
| 3 | Unit appearanceStore | `npx vitest run tests/unit/appearanceStore.test.ts` | PASS: 10/10 (в т.ч. 4 новых теста ветки: default wrap, persistence, legacy-запись → wrap, неизвестное значение → wrap, недоступный localStorage) |
| 4 | Полный unit-набор | `npx vitest run` | 675 из 676 PASS; 1 FAIL: `tests/unit/sdd-artifacts.test.ts` → `make check-sdd` — гейт spec.md (см. #8) |
| 5 | E2E canvas-labels | `npx playwright test canvas-labels --retries=0` | 0 из 3 PASS (все FAIL — дефекты ожиданий тестов, не реализации: #9, #10) |
| 6 | E2E toolbars (новый тест) | `npx playwright test toolbars -g "режим названий" --retries=0` | 0 из 1 PASS (FAIL — дефект ожидания имени домена, #9) |
| 7 | Регресс существующих E2E | `npx playwright test toolbars canvas-add --retries=0` | На ветке PR присутствует только `toolbars.spec.ts` (7 тестов): 6 PASS / 1 FAIL (#6). `tests/e2e/canvas-add.spec.ts` на ветке отсутствует (появился в main позже, PR #38) — регресс с #27 проверить после слияния main в PR |

## Подтверждённые факты CI (GitHub Actions)

| # | Факт | Детали |
|---|---|---|
| 8 | Гейт check-sdd на head красный | Локальный `node scripts/check_sdd.mjs` на `ae3d551`: ошибка «спецификация … нет обязательного раздела ## Открытые вопросы». Предыдущий CI-прогон run 51289827955 (head `07f8e80`, 2026-12-23T08:45Z) — job «make check (Node 24)» FAILURE: «утверждена» с открытыми вопросами (2); unit/e2e в прогоне не стартовали |
| 9 | Перенумерация доменов «NN. » | Факт из прогона #5/#6: фактическое имя после редактирования — «02. ДлинноеНазваниеБезПробелов…» / «02. Планировщик маршрута»; механизм — `renumberArchitecture` (Ф-30/Ф-34, `src/engine/sequence.ts`), вызывается в `updateDomain` |
| 10 | Лимит имени ЛГ 60 символов | Факт из прогона #5 (тест 2): введено 76 символов, фактически 60 (`GroupDialog.tsx`, `maxLength={60}`) |
| 11 | CI на head не запускался | Для SHA `ae3d551…` на момент подготовки 0 прогонов; последний прогон ветки — `07f8e80` (failure) |
| 12 | Конфликт слияния | `mergeable_state: dirty`, конфликт только `.specify/state/file-claims.md` (base `ab64420b` отстаёт от main `2858996`) |

## Подтверждённые результаты документов (ветка `docs/016-docs-completion`)

| # | Проверка | Команда | Результат |
|---|---|---|---|
| 13 | SDD-гейт | `node scripts/check_sdd.mjs` | PASS: 11 групп, 0 ошибок |
| 14 | Полный unit-набор | `npx vitest run` | PASS: 39 файлов, 676/676 тестов |

## Не проверено (UNKNOWN / отложено)

- Повторный CI на новом head PR #39 после исправлений агента 1 — не выполнено (head на момент подготовки — `ae3d551`, прогонов нет).
- Отсутствие перекрытий соседних узлов/рамок (AC-3, вторая половина) — автотестом не покрыто, визуально не проверено.
- Производительность на больших моделях (AC-7) — perf-прогон не выполнялся.
- Доступность скринридером/клавиатурой (spec AC-5, клавиатурная часть issue AC-2) — ручная проверка не выполнялась; автотестами покрыт только `aria-label`.
- Граничные случаи AC-6: пустое имя, многострочное название, URL-подобная строка, узкая рамка ЛГ, вложенная ЛГ — тестов нет, поведение не проверено.
- Поведение переключения режимов на уже «завёрнутом» узле (сжатие высоты обратно) — автотестом не покрыто.
- Регресс canvas-add (#27) и остальных suites — на ветке PR файлы отсутствуют; проверять после слияния main в PR.

## Источники и артефакты

- Проверка PR #39: изолированный git worktree ветки `feat/canvas-label-wrapping` (`ae3d551…`), команды из таблиц выше; вывод прогонов сохранён в журнале сессии, скриншоты/trace Playwright — во временных каталогах песочницы (не переносятся в репозиторий).
- CI-факты: GitHub API (jobs/logs run 51289827955, runs по branch и head SHA).
- Документы Issue #43: `readiness.md`, `test-plan.md`, `tasks.md`, `review.md`, `evidence.md` (этот файл), изменения в `docs/user-guide.md` и `CHANGELOG.md` (запись без версии).
