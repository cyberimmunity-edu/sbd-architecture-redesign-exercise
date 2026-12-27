# Тест-план: 017-resizable-lg-autolayout

## Матрица acceptance tests

| ID | Слой | Сценарий | Проверяемый инвариант |
|---|---|---|---|
| T-U-01 | groups | computeGroupGeometry для обычной, пустой и свёрнутой ЛГ | size задаёт текущий размер; collapse/expand сохраняет его; reset command/natural-size drag удаляет size; legacy без size не меняется |
| T-U-02 | group-resize | resize ширины, высоты, обеих осей; 8 handle constraints | противоположная грань закреплена; Shift сохраняет ratio |
| T-U-03 | group-resize | адаптивная перестройка rows/columns | domain rect неизменен; bounds fit; no overlap |
| T-U-04 | group-resize | nested shrink cascade | child уменьшается только когда блокирует parent; min clamp; parent продолжает fit через siblings |
| T-U-05 | group-resize | nested parent growth | если child minimum не помещается, parent/ancestors растут; child не auto-restores при parent grow |
| T-U-06 | group-resize | candidate scoring | center displacement, area, row/column delta, stable ID order применяются строго лексикографически |
| T-U-07 | group-resize | neighbor cascade | позиции соседей перераспределены существующим неизменённым 012; транзитивные столкновения устранены; размеры соседей сохранены |
| T-U-08 | group-resize | area expansion and max-feasible clamp | рост только right/down; top-left anchor неизменен; infeasible без частичной мутации |
| T-U-09 | store/history | drag transaction lifecycle | preview silent; один commit после cascade; no-op не создаёт history |
| T-U-10 | store/history | rollback | Escape, close, solver error, infeasible восстанавливают исходное состояние |
| T-U-11 | store/history | serialized actions | второй resize/геометрическое действие не параллелится; Undo/Redo во время drag ignored |
| T-U-12 | history | grouped/scoped history | scopes merge при пересечении, независимые группы изолированы, undo/redo по group, post-undo change rebuilds Redo, rename separate |
| T-U-13 | history | save/session semantics | save clears redo only; undo preserved; close resets; deleted IDs restored |
| T-U-14 | IO | state.yaml round-trip | size parse/export/schema consistency; invalid values normalized with warning |
| T-U-15 | IO | legacy state | файл без size загружается/экспортируется без поведенческого изменения |
| T-U-16 | regression | обычный computeAutoLayout | 012 outputs unchanged; resize solver не влияет на обычный путь |
| T-U-17 | store/geometry | reconciliation внешних геопотоков | expand-push, compact-after-collapse, applyAutoLayout и compactPerimeterNow синхронизируют size затронутых ЛГ в той же операции (обычный 012 дополнительно проверяется T-U-20 по D2-A) |
| T-U-18 | store/groups | операции с членами после resize: добавление/удаление/перенос | size обновляется в той же операции; рамка растёт при необходимости; сохранённый размер не теряется без явного действия (Q25–Q27; родительский AC-6 Issue #37) |
| T-U-19 | solver | измеренные размеры доменов изменились после render | solver получает актуальные измерения; preview и commit используют одну согласованную measurement snapshot |
| T-U-20 | store/history | повторный запуск обычной автораскладки 012 при сохранённом size (D2-A, AC-13) | раскладка пересчитывается существующим алгоритмом 012 без изменения его логики и выходных данных; size каждой затронутой ЛГ обновляется до полученной рамки в той же атомарной операции истории — отдельной записи для синхронизации size не создаётся; Undo восстанавливает прежние геометрию и size; Redo повторно применяет рассчитанные раскладку и size |
| T-E-01 | E2E | 8 маркеров + pointer/keyboard resize + reset | доступность, handle constraints, expanded/collapsed/empty states, persisted-size indicator, explicit reset и drag-to-natural-size |
| T-E-02 | E2E | live preview + row/column jump | каскад виден непрерывно, скачок допустим, история не меняется до pointer-up |
| T-E-03 | E2E | clamp boundary | pointer не проходит за ближайшую допустимую границу |
| T-E-04 | E2E | nested and neighbor cascade | parent/child/siblings перестраиваются без overlap с использованием существующего неизменённого 012 для перераспределения соседей; collapse/expand сохраняет текущий expanded size |
| T-E-05 | E2E | commit, undo, redo | одна завершённая resize gesture — одна атомарная операция; полное восстановление |
| T-E-06 | E2E | cancel and error paths | return-to-origin, Escape, close, solver failure — rollback без history |
| T-E-07 | E2E | concurrent commands | второй resize/геометрическое действие сериализуется; Undo/Redo during drag ignored |
| T-E-08 | E2E | регресс связей/выделения/collapse/drag-drop после resize (AC-12, родительский AC-7 Issue #37) | связи остаются якорными и читаемыми, выделение сохраняется, collapse/expand и drag/drop в затронутых ЛГ работают после завершённого resize |

## Property-based invariants

Инфраструктура: детерминированные seeded-циклы поверх существующего Vitest; seed фиксируется в сообщении об ошибке и воспроизводится локально. Новая зависимость (например, fast-check) не добавляется без отдельного обоснования и согласования package.json claim.

Для сгенерированных и фиксированных деревьев групп и прямоугольников:
1. Повторяемость: одинаковые входы дают одинаковый результат и diagnostics.
2. Непересечение: никакие итоговые видимые rects не пересекаются.
3. Ограниченность: потомки помещаются в родителя с учётом padding; доменные размеры не меняются.
4. Nested minimum: ВЛГ не меньше своего вычисленного физического минимума.
5. Parent fit: если все элементы помещаются в target rect, solver не расширяет parent без необходимости.
6. Cascade closure: после neighbor reflow не остаётся пересечений, вызванных resize.
7. Area growth: при расширении области top-left неизменен, minX/minY не уменьшаются, расширение идёт только вправо/вниз.
8. Scoring: победитель не хуже альтернативы по первому различающемуся критерию.
9. Atomicity: error/infeasible/cancel не изменяют исходную модель, history и autosave.
10. History isolation: undo одного scope не меняет сущности независимого scope.

## Performance acceptance

| ID | Слой | Сценарий | Проверяемый инвариант |
|---|---|---|---|
| T-P-01 | perf | 100 последовательных нормализованных pointer-move на фиксированной fixture (20 ЛГ, глубина ≤3) | p95 полного preview ≤16,7 мс на зафиксированном CI/reference runner; solver states не превышают опубликованный детерминированный лимит; повтор одинакового нормализованного запроса обслуживается из cache |

Квантование координат и cache key детерминированы; тест проверяет отсутствие публикации промежуточной геометрии с overlap. Лимит solver states и шаг квантования фиксируются в T-2 до реализации и записываются в benchmark evidence.

## Негативные и граничные случаи

- Свёрнутая ЛГ: маркеров нет, resize API возвращает недопустимую операцию.
- Пустая развёрнутая ЛГ: разрешён resize, position — anchor, size — текущие width/height.
- Только ВЛГ, максимальная глубина вложенности, несколько уровней shrink cascade.
- Содержимое невозможно уместить даже после shrink всех ВЛГ: parent grows; если нет решения для соседей после expansion — clamp target по drag path или rollback.
- Ошибка/исключение solver: исходное состояние и history неизменны; пользователь видит ошибку.
- Pointer возвращён в исходную позицию: no-op, no history.
- Escape/close during drag: rollback.
- Undo/Redo during drag: ignored.
- Save clears redo only; independent scope redo remains until same scope changes or save.
- Rename LG всегда отдельная history operation.
- Удалённая ЛГ и её потомки восстанавливаются по стабильным IDs.
- Legacy state без size и повреждённое size поле.
- Измеренные размеры доменов меняются после render: solver должен получать актуальные измерения; preview/commit используют одну согласованную measurement snapshot.
- Геометрия меняется не через resize: expand/push, compact-after-collapse, applyAutoLayout и compactPerimeterNow обязаны синхронизировать size в той же операции (повторный обычный 012 при сохранённом size — сценарий T-U-20, D2-A/AC-13).
- `resolveGroupOverlaps` получает копию positions через адаптер; тест подтверждает отсутствие мутации входного объекта.
- История: К-07/Ф-21 и silent `updatePositions` проверяются с учётом нового scope; независимые geometry groups не влияют на Undo/Redo друг друга; лимит — минимум 100 групп.
- Editor close в SPA означает явное закрытие/выход или unmount при навигации; скрытие вкладки/окна не сбрасывает session history.

## Регрессионные гейты

- Все тесты текущей спецификации 012 и обычной автоукладки остаются зелёными без изменения ожидаемых результатов.
- make check, CLI smoke, schema consistency, unit, E2E и performance tests проходят.
- Контрольные числа и cost/trust/validation/sequences неизменны.

## Контрольная сумма AC

SHA256 конкатенации точных строк AC-1…AC-13 из spec.md с разделителем LF (пересчитана 26.12.2026 после добавления AC-13 по D2-A и уточнения AC-6 по Q12):
`f4eebc81b81928106909c1299e4a857589c68e48b3cfdeef8b0e55ad5d46a966`.
Историческое значение тех же 13 строк AC-1…AC-13 до уточнения AC-6 по Q12 (первая редакция после D2-A): `7d36d6d88c8bacaa204bb79e329a57f4533840e4efb3b8d81aba49519a353634`.
Историческое значение AC-1…AC-12 до добавления AC-13: `d762c7b822c023955d879a880ee4ad3bee6a734b244c1ba83b5536d0b5f64ccb`.
Историческое значение AC-1…AC-11 до добавления AC-12: `306c689504aeddb730757bcab383fc2bd0044ad3afe3653f4b4ed5f621cfa551`.
