# Evidence-отчёт: компактность периметра целевой системы (011-autolayout-compactness)

> Что подтверждается: прогон, журнал, трассировка. Не доказательство: скриншот без прогона, пересказ модели, «у меня работает».
> Дата: 22.12.2026 · Ветка `zai` · Версия 0.03.02i · Автор: z.ai агент (implementation), проверяющий: z.ai агент-проверяющий (независимый сеанс).

## 1. Изменения

- src/engine/layout.ts — `compactPerimeter` (обобщённое многопроходное уплотнение, лимит COMPACT_ROUNDS=4), `shrinkBands` + стадия 3г `computeAutoLayout` (усадка полос после resolveGroupOverlaps), `perimeterDensity` (метрика плотности); `compactAfterCollapse` — делегирование с сохранением контракта v0.03.02a (T-2, T-3, T-4).
- src/store/projectStore.ts — действие `compactPerimeterNow`: одна операция истории; null (стягивать нечего) — false без записи истории (T-5).
- src/ui/Canvas.tsx — кнопка «Уплотнить» (testId compact-perimeter) рядом с «Раскладкой», тосты результата (T-5).
- src/i18n/ru.ts — строки labelCompactPerimeter, compactTitle, compactApplied, compactNoop (T-5).
- tests/unit/layout.test.ts — T-U-01…T-U-06 + два регрессионных теста по замечаниям review (стресс неподвижной точки на 40 LCG-конфигурациях; пустая ЛГ как препятствие) (T-1).
- tests/e2e/compact-perimeter.spec.ts + tests/fixtures/compact/sparse-state.yaml — E2E команды и разреженный стенд (T-6).
- docs/user-guide.md (§5.1 «Уплотнить»), docs/developer-guide.md (§4.7 компактность), CHANGELOG.md (0.03.02i), package.json / Makefile / Dockerfile / src/engine/types.ts — бамп 0.03.02h → 0.03.02i (T-7).
- Артефакты SDD каталога фичи: spec/plan/readiness/test-plan/tasks/implementation/review/evidence (T-8).

## 2. Трассировка

| AC | Тест | Результат |
|---|---|---|
| AC-1 | T-U-01 (unit) + tests/e2e/compact-perimeter.spec.ts | PASS: уплотнение без свёрнутых ЛГ, одна операция истории, Ctrl+Z одним шагом |
| AC-2 | T-U-02 (unit) + E2E «повторное уплотнение…» | PASS: плотный периметр — null, история не растёт, тост «уже плотный» |
| AC-3 | T-U-03 (unit) | PASS: щели полос собраны, внешние системы не перекрыты, детерминизм |
| AC-4 | T-U-04 + стресс (40 конфигураций) + независимый стресс проверяющего (200 конфигураций) | PASS: неподвижная точка достигается, 0 нарушений |
| AC-5 | T-U-05 + регрессия «пустая ЛГ» | PASS: рамки ЛГ/внешние системы/скрытые члены — гарантии на трёх сценариях + пустая ЛГ |
| AC-6 | T-U-06 | PASS: плотность сэмплов 0.2183/0.2198/0.4635/0.2670/0.2192 не ниже порогов; двойной прогон идентичен |

## 3. Прогоны

```
npx vitest run tests/unit/layout.test.ts (до кода)      → 5 failed | 38 passed (падают ожидаемо)
npx vitest run tests/unit/layout.test.ts (после кода)   → 43 passed; после регрессий review → 45 passed
npx vitest run (полный unit-набор)                      → 38 files, 648 passed / 0 failed
npx playwright test tests/e2e/compact-perimeter.spec.ts → 2 passed (chromium)
make quick (полный локальный контур)                    → check-makefile, check-sdd, lint, cli, test-cli, test-unit — зелёные
make cli                                                → 486 / 943 (контрольные числа), vessel-optimized 583 — tests/cli/run.mjs
node scripts/check_sdd.mjs                              → 9 групп пройдено, 0 ошибок
node scripts/check_sdd.mjs --selftest                   → 0 ошибок
```

- Полный `make check` (E2E + perf против production build) выполняется GitHub CI на push в `main` — обязательный гейт приёмки; зелёный run фиксируется в закрывающем коммите спецификации (раздел «Приёмка», см. review.md «Заключение»).
- Контрольная сумма условий тестов сверена: совпадает с .specify/specs/011-autolayout-compactness/test-checksums.txt (К-02).

## 4. Независимое review

- заключение: принято 22.12.2026, z.ai агент-проверяющий (независимый сеанс) — review.md; два раунда: первый вернул 4 дефекта (неподвижная точка цикла, пустые ЛГ-препятствия, заголовок CHANGELOG, readiness/заявки), все устранены и проверены во втором раунде.

## 5. Ограничения и открытые вопросы

- Пороги плотности — регрессионный пол (не целевое значение); дальнейшее повышение плотности — вне scope 011.
- Медианное вертикальное выравнивание внутри полосы может замещаться плотной упаковкой (решение владельца в «Уточнениях» спецификации); поперечные стрелки могут удлиняться — принятая цена компактности.
- Открытых вопросов нет.

## 6. Версия

- 0.03.02i (package.json, APP_VERSION src/engine/types.ts, TAG Makefile, ARG APP_VERSION Dockerfile — синхронно, tests/unit/version.test.ts 5 passed); коммиты: ac2ec8e (спецификация), b0254c1 (реализация), закрывающий коммит — после зелёного CI main.
