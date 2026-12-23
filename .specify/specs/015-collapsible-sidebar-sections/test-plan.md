# Тест-план: сворачивание секций боковых панелей (015-collapsible-sidebar-sections)

> Назначение: матрица проверки критериев приёмки по слоям (unit / E2E), выводится из AC ДО реализации (навык 05).
> Ответственный: z.ai агент (роль test-агента). Каталог фичи: `.specify/specs/015-collapsible-sidebar-sections/test-plan.md`.

## Матрица тестов

| AC | Слой | Файл теста | Имя кейса | Фикстуры | Статус |
|---|---|---|---|---|---|
| AC-1 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-01: каждая из 6 секций сворачивается и разворачивается кликом по toggle; aria-expanded меняется | пример 5 (refinery-optimized) | PASS 23.12.2026 |
| AC-1 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-02: клавиатура — фокус на toggle, Enter и Space разворачивают/сворачивают | пример 5 (refinery-optimized) | PASS 23.12.2026 |
| AC-2 | unit | tests/unit/appearanceStore.test.ts | T-U-01: toggleSection меняет только свою секцию; остальные не тронуты | MemoryStorage | PASS 23.12.2026 |
| AC-2 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-03: все четыре комбинации Pool×Goals — (P+,G+), (P−,G+), (P−,G−) с проверкой устойчивости, (P+,G−); Inspector не меняет Summary/Dvb/Advisor | пример 5 (refinery-optimized) | PASS 23.12.2026 (финал) |
| AC-3 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-04: свёрнутая секция — компактный заголовок с toggle; содержимое скрыто (не занимает высоту) — по ВСЕМ шести секциям; свёрнутый Пул отдаёт высоту панели целей | пример 5 (refinery-optimized) | PASS 23.12.2026 (финал) |
| AC-4 | unit | tests/unit/appearanceStore.test.ts | T-U-02: collapsedSections persist в localStorage и гидратируются | MemoryStorage | PASS 23.12.2026 |
| AC-4 | unit | tests/unit/appearanceStore.test.ts | T-U-03: повреждённый JSON / null / неизвестные ID → секции раскрыты, приложение не падает | MemoryStorage | PASS 23.12.2026 |
| AC-4 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-05: после reload состояние восстанавливается, включая обе секции левой панели (pool, goals) и dvb; карточки пула скрыты | пример 5 (refinery-optimized) | PASS 23.12.2026 (финал) |
| AC-4 | unit | tests/unit/appearanceStore.test.ts | T-U-04: setSection — прямая установка для синка с resizable-панелями; идемпотентна, persistence | MemoryStorage | PASS 23.12.2026 (финал) |
| AC-5 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-06: collapse/expand Pool/Goals не влияет на модель — автосохранение байт-идентично, undo/redo в исходных состояниях, первый Ctrl+Z отменяет загрузку примера (не сворачивание), Ctrl+Y возвращает модель байт-в-байт | пример 5 (refinery-optimized) | PASS 23.12.2026 (финал) |
| AC-5 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-07: фильтр реально влияет (свободные → 0, размещённые → все); фильтр и прокрутка пула сохраняются после сворачивания/разворачивания Pool (forceMount) | пример 5 (refinery-optimized) | PASS 23.12.2026 (финал) |
| AC-6 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-08: ресайз реально меняет геометрию — drag разделителя высоты целей меняет высоты пула/целей (замер DOM), независимость после resize, drag правого разделителя смещает границу; автоскрытие и ДАП/ДП живы | пример 5 (refinery-optimized) | PASS 23.12.2026 (финал) |
| AC-6 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-09: UX-блокеры владельца по preview — повторный toggle Goals (collapse→expand дважды, реальная видимость); раскрытая Goals занимает доступную высоту (растёт при свёрнутом Пуле, ≥80% панели) | пример 5 (refinery-optimized) | PASS 23.12.2026 (финал) |
| AC-7 | E2E | tests/e2e/sidebar-sections.spec.ts | полный сценарий T-E-01…T-E-08 прогоном | пример 5 (refinery-optimized) | PASS 23.12.2026 |
| ФТ-3 | E2E | tests/e2e/sidebar-sections.spec.ts | T-E-01/T-E-02 (aria-expanded, семантическая кнопка) | пример 5 (refinery-optimized) | PASS 23.12.2026 |

Негативные случаи: T-U-03 (повреждённые/отсутствующие данные), T-E-06 (нет мутаций), T-E-04 (содержимое скрыто).

## Контрольные суммы

Условия тестов фиксируются в `test-checksums.txt` отдельным прогоном до реализации (навык 05): изменение условий спецификационного теста после PASS без записи в спецификации запрещено (К-02).

Повторная фиксация 23.12.2026 (ревью PR #40): условия T-E-03…T-E-08 усилены по итогам аудита (демо-проект, все шесть секций в AC-3, четыре комбинации Pool×Goals, прокрутка, честный undo), добавлен T-U-04; новые суммы — в `test-checksums.txt`, изменения отражены в `evidence.md`.

Повторная фиксация 23.12.2026 (вечер, финальная доработка): прогоны переведены на ПРИМЕР 5 (demo-refinery-optimized, директива владельца), T-E-06 — поведенческое доказательство отсутствия записей истории (Ctrl+Z отменяет загрузку примера), T-E-08 — замер реальной геометрии при drag; суммы T-E-06…08 обновлены в `test-checksums.txt`.
