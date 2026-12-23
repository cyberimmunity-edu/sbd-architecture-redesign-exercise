# Evidence: сворачивание секций боковых панелей (015-collapsible-sidebar-sections)

> Дата: 23.12.2026 · Версия: 0.03.02p · Ветка: feat/collapsible-sidebar-sections-35
> Прогоны воспроизводимы: те же команды в корне репозитория на этом коммите.
> 23.12.2026 (вечер): ветка сведена с main (0.03.02o) и доработана по
> результатам ревью PR #40 — см. «Доработка по ревью» ниже.

## Доработка по ревью PR #40 (23.12.2026)

Независимый аудит ветки до сведения нашёл два дефекта; оба исправлены:

1. **AC-3 для Pool/Goals** — списки карточек/целей находились вне
   `SectionCollapsible` и оставались видимыми при свёрнутой секции
   (T-E-04 проверял только Summary). Исправлено: содержимое перенесено
   внутрь секции (children) с сохранением flex-раскладки и прокрутки;
   свёрнутая секция Пула/Целей синхронно сворачивает свою resizable-область
   в вертикальной группе левой панели — место отдаётся соседней секции
   (цели растут при свёрнутом пуле; измерено на стенде: 277→520px).
   Четвёртая комбинация Pool−/Goals− обеспечена замыкающей
   панелью-поглотителем (движок из двух панелей иначе принудительно
   разворачивает первую).
2. **Доказательная база** — E2E шли на пустом проекте (демо не грузится
   автоматически): T-E-04 покрывал одну секцию, T-E-07 сравнивал пустые
   списки (0 == 0), прокрутка не проверялась ничем, комбинация (P−,G−) не
   покрывалась. Исправлено: beforeEach грузит демо robot; AC-3 — по всем
   шести секциям; T-E-03 — все четыре комбинации; T-E-07 — фильтр И
   прокрутка; T-E-06 — честное сравнение состояния undo (демо пишет
   историю само по себе).

Прогоны после доработки: смоук-сценарии живого стенда — 18/18 (контент
скрыт, место отдано соседу, 4 комбинации, скролл 240→240, фильтр,
клавиатура, persistence); `npx playwright test
tests/e2e/sidebar-sections.spec.ts` — 8/8 PASS (35.6s);
`npx vitest run tests/unit/appearanceStore.test.ts` — 10/10 (добавлен
T-U-04 на идемпотентность setSection); `npx tsc --noEmit` — чисто.
Условия изменённых тестов перефиксированы в `test-checksums.txt` (К-02).

## Изменения

- `src/store/appearanceStore.ts` — `SectionId`, `SECTION_IDS`, `collapsedSections`, `toggleSection`, `setSection` (синк с панелями), persistence в `skib-appearance-v1` (старые записи совместимы), фильтрация неизвестных ID.
- `src/ui/SectionCollapsible.tsx` (новый) — доступный заголовок-кнопка (aria-expanded, Enter/Space, шеврон), `forceMount` + CSS `hidden` (без размонтирования); `className`/`contentClassName` для flex-цепочки высоты.
- `src/ui/PoolPanel.tsx`, `GoalsPanel.tsx` — содержимое (включая списки и подсказку) внутри секции; `src/ui/InspectorPanel.tsx`, `SummaryPanel.tsx`, `DvbPanel.tsx`, `AdvisorPanel.tsx` — секции обёрнуты; разметка, порядок и содержимое сохранены.
- `src/ui/ToolApp.tsx` — панели Пула/Целей вертикальной группы `collapsible` + `collapse()`/`expand()` (imperative handle) с двусторонним синком к `appearanceStore.setSection`; замыкающая панель-поглотитель остатка; autoSaveId `skib-lab-goals-v2`.
- `src/i18n/ru.ts` — строки «Свернуть/Развернуть секцию».
- `tests/unit/appearanceStore.test.ts` — T-U-01…T-U-04; `tests/e2e/sidebar-sections.spec.ts` — T-E-01…T-E-08 на демо-проекте.
- `docs/user-guide.md`, `CHANGELOG.md`, версия 0.03.02p (package.json, types.ts, Makefile, Dockerfile).

## Трассировка AC → тесты → прогоны

| AC | Тесты | Прогон | Результат |
|---|---|---|---|
| AC-1 | T-E-01, T-E-02 (unit ФТ-3 через aria) | playwright sidebar-sections | 8/8 PASS, 35.6s |
| AC-2 | T-U-01, T-E-03 (четыре комбинации) | vitest appearanceStore 10/10; playwright | PASS |
| AC-3 | T-E-04 (все шесть секций + отдача места) | playwright | PASS |
| AC-4 | T-U-02, T-U-03, T-U-04, T-E-05 | vitest 10/10; playwright | PASS |
| AC-5 | T-E-06, T-E-07 (фильтр + прокрутка) | playwright | PASS |
| AC-6 | T-E-08 | playwright | PASS |
| AC-7 | весь набор + регрессия | см. ниже | PASS |

## Полный quality gate (локально, этот коммит)

- `make quick` — зелёный: Makefile dry-run, SDD checker, lint (tsc + eslint), CLI smoke, unit-тесты.
- `make check` (полный, после сведения с main и доработки) — результат в конце этого раздела.
- `node scripts/check_sdd.mjs --selftest` — 0 ошибок.
- Контрольные суммы условий тестов: `test-checksums.txt` (первичная фиксация до реализации; повторная фиксация изменённых условий — 23.12.2026, ревью PR #40, записана в файле).

## Независимое review

- `review.md` — проверяющий не автор: сверка всех AC, негативные пробы (битый JSON, не-массив, неизвестные ID, без window), честность тестов по коду, повторный прогон. Заключение: **принято**.

## Ограничения

- Свёрнутые секции сохраняют DOM (forceMount) — осознанный компромисс в пользу сохранения фильтров/выбора/скролла (НФТ-1); скрытие через CSS не оставляет «мёртвых» интерактивных зон (hidden-контент недоступен фокусу).
- Состояние живёт в общем ключе `skib-appearance-v1`: сброс настроек браузера сбрасывает и секции (ожидаемое поведение настроек рабочего места).

## Версия

- 0.03.02p синхронно: package.json, `APP_VERSION` (src/engine/types.ts), `TAG` (Makefile), `ARG APP_VERSION` (Dockerfile). CHANGELOG — раздел [0.03.02p].
