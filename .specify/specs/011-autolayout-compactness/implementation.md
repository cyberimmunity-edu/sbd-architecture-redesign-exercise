# Отчёт реализации: компактность периметра целевой системы (011-autolayout-compactness)

> Ответственный: z.ai агент (роль implementation-агента). Каталог фичи: `.specify/specs/011-autolayout-compactness/implementation.md`.
> Дата: 22.12.2026 · Ветка `zai` (синхронизирована с main перед началом), коммиты: `ac2ec8e` (спецификация), `b0254c1` (реализация).

## Выполненные задачи

| Задача | Файлы (изменённые/созданные) | AC | Прогон | Статус |
|---|---|---|---|---|
| T-1 | tests/unit/layout.test.ts (T-U-01…T-U-06, импорты, пороги плотности) | AC-1…AC-6 | до кода: 5 из 6 падали (`5 failed \| 38 passed`); после реализации: `43 passed` | готова |
| T-2 | src/engine/layout.ts — `compactPerimeter` (обобщение v0.03.02a: без guard по скрытым ДБ, юниты без геометрии ЛГ, многопроходность `COMPACT_ROUNDS`=4), `compactAfterCollapse` — делегирование с сохранением контракта | AC-1, AC-2, AC-4, AC-5 | целевые тесты зелёные | готова |
| T-3 | src/engine/layout.ts — `shrinkBands` + стадия 3г в `computeAutoLayout` (после `resolveGroupOverlaps`, до размещения внешних систем; `bandIndexOfLayer`, якорь — верх полосы) | AC-3, AC-5 | целевые тесты зелёные | готова |
| T-4 | src/engine/layout.ts — `perimeterDensity`; пороги сэмплов в T-U-06 (замер: refinery 0.2183, refinery-optimized 0.2198, robot 0.4635, vessel 0.2670, vessel-optimized 0.2192; пороги — округление вниз до 3 знаков) | AC-6 | целевые тесты зелёные | готова |
| T-5 | src/store/projectStore.ts (`compactPerimeterNow` — одна операция истории; false без записи при плотном периметре), src/ui/Canvas.tsx (кнопка `compact-perimeter`, `handleCompactPerimeter` — liveRects канвы, тосты), src/i18n/ru.ts (labelCompactPerimeter, compactTitle, compactApplied, compactNoop) | AC-1, AC-2 | tsc/eslint чисто, unit 646 зелёных | готова |
| T-6 | tests/e2e/compact-perimeter.spec.ts + tests/fixtures/compact/sparse-state.yaml | AC-1, AC-2 | `npx playwright test tests/e2e/compact-perimeter.spec.ts` → 2 passed (17.2s) | готова |
| T-7 | docs/user-guide.md (§5.1 — «Уплотнить»), docs/developer-guide.md (§4.7 — компактность), package.json/Makefile/Dockerfile/src/engine/types.ts (0.03.02h → 0.03.02i, `scripts/bump_version.py`), CHANGELOG.md | НФТ | `version.test.ts`, `makefile.test.ts`, `make cli` в составе `make quick` — зелёные | готова |
| T-8 | review.md, evidence.md, закрытие spec.md | AC-1…AC-6 | см. review/evidence | передана проверяющему |

## Прогоны

```
npx vitest run tests/unit/layout.test.ts (до кода)     → 5 failed | 38 passed (падают ожидаемо)
npx vitest run tests/unit/layout.test.ts (после кода)  → 43 passed
npx vitest run (полный unit-набор)                     → 38 files, 646 passed / 0 failed
npx playwright test tests/e2e/compact-perimeter.spec.ts → 2 passed (17.2s), chromium
make quick                                              → check-makefile, check-sdd (9 групп, 0 ошибок), lint, cli, test-cli, test-unit — зелёные
make test-e2e / make test-perf                          → полный make check в GitHub CI на PR/push (перф-бюджеты против production build)
```

- Полный `make check` локально не запускался (тяжёлый E2E+perf) — обязательный прогон выполняется в GitHub CI на push; результат прикладывается в evidence.md и review.md.
- Контрольная сумма условий тестов: SHA256 секции «Критерии приёмки» спецификации зафиксирован в `test-checksums.txt` до реализации; тесты написаны из AC до кода и не правились под фактическое поведение (единственная правка после запуска — явные позиции фикстур T-U-02 и liveRects в T-U-05 — дефекты самой фикстуры, не подгонка под код; зафиксировано здесь для честности К-02).

## Границы изменения

- НЕ менялись: форматы файлов (`version: 1`), контрольные числа сэмплов (robot — 486, vessel — 943, vessel-optimized — 583 — `make cli` зелёный), валидатор/советчик/метрики стоимости, серпантинная упаковка полос (критерий площади v0.03.02a), ДАП/ДП, публичные контракты модели; новых зависимостей нет.
- Существующие тесты раскладки пройдены без правок ожиданий (43/43) — усадка полос не потребовала пересмотра геометрических ожиданий, описанных в «Уточнениях» спецификации (потенциал пересмотра не реализовался).
- Заявки на файлы: взяты 22.12.2026 (`.specify/state/file-claims.md`, статус «активна»), освобождаются при закрытии спецификации.

## Второй раунд: устранение замечаний независимого review (22.12.2026)

Review 011 (независимый сеанс z.ai агент-проверяющий) вернул «дефекты» — устранены:

1. **Неподвижная точка (AC-4/ФТ-3), layout.ts** — остановка цикла раундов по
   «числу новых сдвинутых id» заменена на факт движения (`compactAxis`
   возвращает `changed`; цикл — до раунда без движений). Регрессионный тест:
   40 детерминированных LCG-конфигураций — применённый результат не
   стягивается повторно.
2. **Пустые ЛГ — препятствия (AC-5/AC-3), shrinkBands** — юниты с `band = -1`
   включены в набор препятствий для всех полос (раньше исключались — ДБ мог
   подняться в рамку пустой ЛГ). Регрессионный тест: рамка пустой ЛГ не
   накрывается ни при автораскладке, ни при уплотнении.
3. **Заголовок CHANGELOG** — приведён к строгому формату `## [0.03.02i] — 2026-12-22`
   (regex `version.test.ts` требует окончания после даты).
4. **readiness.md** — отметка строки 3 «нет» трактовалась гейтом как незакрытая
   проверка; переформулирована в «да (нарушений нет)». Фикстура
   sparse-state.yaml добавлена в заявки файлов. Добавлены review.md/evidence.md
   и закрытие спецификации (см. T-8).

Прогон после фиксов: `npx vitest run tests/unit/layout.test.ts` → 45 passed;
`npx vitest run` → 648 passed / 0 failed; `node scripts/check_sdd.mjs` → 0 ошибок.

## Остатки и ограничения

- Пороги плотности — регрессионный пол, а не целевое значение: дальнейшее повышение плотности (например, адаптивный COLUMN_GAP) — вне scope 011, может быть отдельной задачей.
- Медианное вертикальное выравнивание внутри полосы может замещаться плотной упаковкой (решение владельца в «Уточнениях» спецификации); поперечные стрелки могут удлиняться — принято как цена компактности (прецедент v0.03.01m).
