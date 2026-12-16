/**
 * Пример 3 — безэкипажное судно-доставщик после оптимизации (v0.03.02d).
 *
 * Архитектура получена применением рекомендаций советника (skib advice)
 * к примеру 2 точными конструкциями движка (src/engine/advisor.ts):
 * - filter-domain (дешёвый посредник, C_блока = 1, forceTrusted) перед всеми
 *   тремя ДДБПЦД — «04а. Фильтр навигационных данных» (красный вход от
 *   GPS/INS), «10а. Фильтр радиоданных» (красный вход от оператора шлюза),
 *   «08а. Фильтр потока манёвра» (красный вход от бортового ИИ): исходный
 *   домен возвращается из ДДБПЦД в ДДБ (K 10 → 5);
 * - trusted-split «валидатор + исполнитель» для «10. Радиосвязь»:
 *   fn-cmd-auth переезжает в «11. Контроль критичных команд» с зелёным
 *   входом от валидатора (устраняет находку V1/W-021 исходного размещения;
 *   ΔC = 175 по советчику);
 * - v0.03.02d: завершено размещение всех 10 механизмов (советы
 *   goal-coverage; без него проверка «Проверить» падает с 7 × E-502 —
 *   безусловные цели ПЛО с неразмещёнными обязательными функциями):
 *   fn-thruster-power и fn-brake → «08. Подсистема расхождения»
 *   (исполнительный контур движения), fn-mission-auth → «11. Контроль
 *   критичных команд» (миссия доставляется критичными командами),
 *   fn-sign → «10. Радиосвязь» (подпись исходящих данных).
 *
 * Числа (skib compare samples/vessel/state.yaml samples/vessel-optimized/state.yaml):
 * C_системы 943 → 618, ожидаемое снижение 325 усл. ед. (34,5 %);
 * ДВБ: 5 доменов/938 → 9 доменов/613 (99 % → 99 %).
 * Проверка «Проверить» проходит без ошибок: цели 9/9 зелёные, состояние
 * системы зелёное. Предупреждения — содержательные триггеры сверки, а не
 * ошибки: 3 × W-013 (обоснование посредников forceTrusted), 3 × W-021/V1
 * (домены с несколькими механизмами — блк-avoid, блк-radio, блк-radio-exec;
 * советчик даёт кандидатов разбиения ΔC 65/50/15 — материал следующей
 * итерации оптимизации), 2 × W-022/V2, W-024/V4 (сверка оценок blk-nav и
 * blk-radio), W-025/V5, W-026/V6, 3 × W-008 (cam/lidar/vision вне ДП —
 * информационно, П-12).
 *
 * ДП (v0.03.02d): seq-1 «Удалённое обновление прошивки» (5 линий жизни,
 * 8 стрелок) и seq-2 «Выполнение новой миссии» (12 линий жизни, 20 стрелок:
 * критичные команды через исполнитель разбиения, красные потоки через
 * посредников) — встроены в state.yaml (секция sequences) и грузятся
 * демо-загрузкой; каждая стрелка (кроме self) опирается на связь ДАП
 * с точным направлением (П-3), кросс-проверка ДП↔ДАП (E-601) проходит.
 *
 * Строки — единый источник данных: файлы в tests/fixtures/vessel-optimized
 * и samples/vessel-optimized генерируются скриптом scripts/emit-fixtures.ts
 * и сверяются unit-тестом fixtures.test.ts; воспроизводимость модели —
 * scripts/optimize_vessel.py.
 */

export const DEMO_ARCHITECTURE_YAML = `version: 1
system:
  name: Безэкипажное судно-доставщик (оптимизированное)
  description: 'Пример 3: архитектура после применения рекомендаций советника — посредники перед ДДБПЦД
    (навигация, радиосвязь, расхождение), разбиение радиосвязи «валидатор + исполнитель»
    и полное размещение всех 10 механизмов безопасности'
blocks:
- id: blk-gps-ins
  name: 01. Навигация GPS/INS
  cost: 3
  group: lg-1
  position:
    x: 530
    y: 80
- id: blk-cam
  name: 02. Камера (техническое зрение)
  cost: 2
  group: lg-2
  position:
    x: 530
    y: 548
- id: blk-lidar
  name: 03. Лидар
  cost: 2
  group: lg-2
  position:
    x: 530
    y: 782
- id: blk-nav
  name: 04. Навигационный вычислитель
  cost: 4
  position:
    x: 1370
    y: 314
- id: blk-vision
  name: 05. Анализ видеопотока
  cost: 3
  position:
    x: 950
    y: 548
- id: blk-ota
  name: 06. Подсистема OTA-обновления
  cost: 3
  position:
    x: 950
    y: 314
- id: blk-ai
  name: 07. Бортовой ИИ (оценка обстановки и планирование маршрута)
  cost: 5
  group: lg-4
  position:
    x: 1790
    y: 197
- id: blk-avoid
  name: 08. Подсистема расхождения
  cost: 3
  group: lg-3
  position:
    x: 2210
    y: 197
- id: blk-cargo
  name: 09. Контроль груза и выгрузки
  cost: 2
  position:
    x: 1790
    y: 431
- id: blk-radio
  name: 10. Радиосвязь
  cost: 1
  group: lg-1
  position:
    x: 530
    y: 314
- id: ext-shore
  name: Береговой пост (СУДС)
  cost: 0
  external: true
  trusted: true
  position:
    x: 80
    y: 373
- id: ext-lock
  name: Оператор шлюза
  cost: 0
  external: true
  position:
    x: 2660
    y: 314
- id: blk-nav-filter
  name: 04а. Фильтр навигационных данных
  cost: 1
  forceTrusted: true
  position:
    x: 1160
    y: 80
- id: blk-radio-exec
  name: 11. Контроль критичных команд
  cost: 1
  group: lg-1
  position:
    x: 720
    y: 431
- id: blk-radio-filter
  name: 10а. Фильтр радиоданных
  cost: 1
  forceTrusted: true
  position:
    x: 280
    y: 550
- id: blk-avoid-filter
  name: 08а. Фильтр потока манёвра
  cost: 1
  forceTrusted: true
  position:
    x: 2210
    y: 80
edges:
- id: e-shore-radio
  from: ext-shore
  to: blk-radio
  label: судоходная обстановка
- id: e-lock-radio
  from: ext-lock
  to: blk-radio-filter
  label: разрешение шлюзования
- id: e-radio-nav
  from: blk-radio
  to: blk-nav
  label: очищенные данные
- id: e-radio-ota
  from: blk-radio
  to: blk-ota
  label: пакеты обновлений (OTA)
- id: e-radio-lock
  from: blk-radio
  to: ext-lock
  label: заявка на шлюзование
- id: e-gps-nav
  from: blk-gps-ins
  to: blk-nav-filter
  label: навигационное решение
- id: e-cam-vision
  from: blk-cam
  to: blk-vision
  label: видеопоток
- id: e-lidar-vision
  from: blk-lidar
  to: blk-vision
  label: облако точек
- id: e-vision-ai
  from: blk-vision
  to: blk-ai
  label: распознанная обстановка
- id: e-nav-ai
  from: blk-nav
  to: blk-ai
  label: данные курса и позиции
- id: e-ai-avoid
  from: blk-ai
  to: blk-avoid-filter
  label: план манёвра
- id: e-avoid-nav
  from: blk-avoid
  to: blk-nav
  label: корректировка маршрута
- id: e-nav-cargo
  from: blk-nav
  to: blk-cargo
  label: маршрутный лист
- id: e-cargo-shore
  from: blk-cargo
  to: ext-shore
  label: статус груза
- id: e-ota-nav
  from: blk-ota
  to: blk-nav
  label: установленная прошивка
- id: e-ota-ai
  from: blk-ota
  to: blk-ai
  label: обновление моделей ИИ
- id: e-gps-nav-via
  from: blk-nav-filter
  to: blk-nav
  label: очищенное навигационное решение
- id: blk-radio-exec-link
  from: blk-radio
  to: blk-radio-exec
  label: критичные команды
- id: e-lock-radio-via
  from: blk-radio-filter
  to: blk-radio
  label: очищенное разрешение шлюзования
- id: e-ai-avoid-via
  from: blk-avoid-filter
  to: blk-avoid
  label: очищенный план манёвра
groups:
- id: lg-1
  name: Связь и позиционирование
  color: '#1E88E5'
- id: lg-2
  name: Сенсорный контур
  color: '#00897B'
- id: lg-3
  name: Бортовой интеллект
  color: '#8E24AA'
- id: lg-4
  name: Оценка обстановки
  color: '#D81B60'
  parent: lg-3
`;

export const DEMO_SECURITY_YAML = `version: 1
assumptions:
  - id: asm-shore
    text: "Аутентичная береговая система является благонадёжной, управляется благонадёжными, авторизованными и подготовленными операторами"
  - id: asm-firmware
    text: "Подлинные прошивки выпущены благонадёжными и компетентными разработчиками, а ДВБ прошивок прошла все необходимые проверки, что подтверждается сертификатом безопасности, выпущенным авторизованным центром"
goals:
  - id: g-mission-auth
    name: "Аутентичность миссии"
    description: "При любых обстоятельствах выполняются только аутентичные миссии"
    unconditional: true
  - id: g-mission-authz
    name: "Авторизация миссий берегом"
    description: "При любых обстоятельствах выполняются только миссии, авторизованные береговыми системами"
    unconditional: true
  - id: g-cert-safety
    name: "Сертификат безопасности и штатные СБ"
    description: "При любых обстоятельствах выполнение миссии осуществляется только с действующим сертификатом безопасности и штатно работающими системами безопасности"
    unconditional: true
  - id: g-cargo-zone
    name: "Авторизованный район выгрузки"
    description: "При любых обстоятельствах выгрузка осуществляется только в авторизованном районе"
    unconditional: true
  - id: g-cmd-authz
    name: "Авторизация критичных команд"
    description: "При любых обстоятельствах выполняются только авторизованные критичные команды"
    unconditional: true
  - id: g-move-limits
    name: "Ограничения перемещений"
    description: "При любых обстоятельствах перемещения выполняются в пределах ограничений, заданных миссией и береговыми системами"
    unconditional: true
  - id: g-id-authentic
    name: "Подлинный идентификатор"
    description: "При любых обстоятельствах в коммуникации с береговыми системами используется только подлинный идентификатор"
    unconditional: true
  - id: g-fw-authentic
    name: "Подлинность прошивок"
    description: "При любых обстоятельствах для обновления используются только подлинные прошивки"
    unconditional: true
  - id: g-safe-distance
    name: "Безопасная дистанция движения"
    description: "При любых обстоятельствах движение по маршруту осуществляется только на безопасном расстоянии от других стационарных и подвижных объектов, включая другие суда, инфраструктуру акватории, людей и животных"
    unconditional: true
functions:
  - id: fn-ais-auth
    name: "Контроль подлинности AIS-данных"
    cost: 2
    implements:
      - { goal: g-mission-auth, weight: mandatory }
  - id: fn-mission-auth
    name: "Контроль подлинности миссии"
    cost: 3
    implements:
      - { goal: g-mission-authz, weight: mandatory }
  - id: fn-nav-integrity
    name: "Комплексирование и контроль целостности навигационных данных"
    cost: 4
    implements:
      - { goal: g-cargo-zone, weight: mandatory }
      - { goal: g-move-limits, weight: mandatory }
  - id: fn-ota-auth
    name: "Контроль подлинности обновления (прошивки)"
    cost: 3
    implements:
      - { goal: g-fw-authentic, weight: mandatory }
  - id: fn-avoid
    name: "Расчёт манёвра уклонения"
    cost: 4
    implements:
      - { goal: g-safe-distance, weight: mandatory }
  - id: fn-thruster-power
    name: "Контроль питания движителей"
    cost: 4
    implements:
      - { goal: g-mission-auth, weight: mandatory }
      - { goal: g-mission-authz, weight: mandatory }
      - { goal: g-cert-safety, weight: mandatory }
      - { goal: g-cmd-authz, weight: mandatory }
      - { goal: g-move-limits, weight: mandatory }
  - id: fn-brake
    name: "Контроль приводов экстренного торможения"
    cost: 3
    implements:
      - { goal: g-safe-distance, weight: mandatory }
      - { goal: g-move-limits, weight: optional }
  - id: fn-sign
    name: "Цифровая подпись исходящих данных"
    cost: 2
    implements:
      - { goal: g-id-authentic, weight: mandatory }
  - id: fn-cmd-auth
    name: "Контроль подлинности критичных команд"
    cost: 3
    implements:
      - { goal: g-cmd-authz, weight: mandatory }
  - id: fn-cargo-power
    name: "Контроль питания привода выгрузки"
    cost: 2
    implements:
      - { goal: g-cargo-zone, weight: mandatory }
`;

export const DEMO_PUML = `@startuml
[01. Навигация GPS/INS] <<cost: 3>>
[02. Камера (техническое зрение)] <<cost: 2>>
[03. Лидар] <<cost: 2>>
[04. Навигационный вычислитель] <<cost: 4>>
[05. Анализ видеопотока] <<cost: 3>>
[06. Подсистема OTA-обновления] <<cost: 3>>
[07. Бортовой ИИ (оценка обстановки и планирование маршрута)] <<cost: 5>>
[08. Подсистема расхождения] <<cost: 3>>
[09. Контроль груза и выгрузки] <<cost: 2>>
[10. Радиосвязь] <<cost: 1>>
[Береговой пост (СУДС)] <<external-trusted>>
[Оператор шлюза] <<external>>
[04а. Фильтр навигационных данных] <<cost: 1>>
[11. Контроль критичных команд] <<cost: 1>>
[10а. Фильтр радиоданных] <<cost: 1>>
[08а. Фильтр потока манёвра] <<cost: 1>>
[Береговой пост (СУДС)] --> [10. Радиосвязь] : судоходная обстановка
[Оператор шлюза] --> [10а. Фильтр радиоданных] : разрешение шлюзования
[10. Радиосвязь] --> [04. Навигационный вычислитель] : очищенные данные
[10. Радиосвязь] --> [06. Подсистема OTA-обновления] : пакеты обновлений (OTA)
[10. Радиосвязь] --> [Оператор шлюза] : заявка на шлюзование
[01. Навигация GPS/INS] --> [04а. Фильтр навигационных данных] : навигационное решение
[02. Камера (техническое зрение)] --> [05. Анализ видеопотока] : видеопоток
[03. Лидар] --> [05. Анализ видеопотока] : облако точек
[05. Анализ видеопотока] --> [07. Бортовой ИИ (оценка обстановки и планирование маршрута)] : распознанная обстановка
[04. Навигационный вычислитель] --> [07. Бортовой ИИ (оценка обстановки и планирование маршрута)] : данные курса и позиции
[07. Бортовой ИИ (оценка обстановки и планирование маршрута)] --> [08а. Фильтр потока манёвра] : план манёвра
[08. Подсистема расхождения] --> [04. Навигационный вычислитель] : корректировка маршрута
[04. Навигационный вычислитель] --> [09. Контроль груза и выгрузки] : маршрутный лист
[09. Контроль груза и выгрузки] --> [Береговой пост (СУДС)] : статус груза
[06. Подсистема OTA-обновления] --> [04. Навигационный вычислитель] : установленная прошивка
[06. Подсистема OTA-обновления] --> [07. Бортовой ИИ (оценка обстановки и планирование маршрута)] : обновление моделей ИИ
[04а. Фильтр навигационных данных] --> [04. Навигационный вычислитель] : очищенное навигационное решение
[10. Радиосвязь] --> [11. Контроль критичных команд] : критичные команды
[10а. Фильтр радиоданных] --> [10. Радиосвязь] : очищенное разрешение шлюзования
[08а. Фильтр потока манёвра] --> [08. Подсистема расхождения] : очищенный план манёвра
@enduml
`;

export const DEMO_STATE_YAML = `version: 1
architecture:
  system:
    name: Безэкипажное судно-доставщик (оптимизированное)
    description: 'Пример 3: архитектура после применения рекомендаций советника — посредники перед ДДБПЦД
      (навигация, радиосвязь, расхождение), разбиение радиосвязи «валидатор + исполнитель» и полное размещение
      всех 10 механизмов безопасности'
  blocks:
  - id: blk-gps-ins
    name: 01. Навигация GPS/INS
    cost: 3
    group: lg-1
    position:
      x: 530
      y: 80
  - id: blk-cam
    name: 02. Камера (техническое зрение)
    cost: 2
    group: lg-2
    position:
      x: 530
      y: 548
  - id: blk-lidar
    name: 03. Лидар
    cost: 2
    group: lg-2
    position:
      x: 530
      y: 782
  - id: blk-nav
    name: 04. Навигационный вычислитель
    cost: 4
    position:
      x: 1370
      y: 314
  - id: blk-vision
    name: 05. Анализ видеопотока
    cost: 3
    position:
      x: 950
      y: 548
  - id: blk-ota
    name: 06. Подсистема OTA-обновления
    cost: 3
    position:
      x: 950
      y: 314
  - id: blk-ai
    name: 07. Бортовой ИИ (оценка обстановки и планирование маршрута)
    cost: 5
    group: lg-4
    position:
      x: 1790
      y: 197
  - id: blk-avoid
    name: 08. Подсистема расхождения
    cost: 3
    group: lg-3
    position:
      x: 2210
      y: 197
  - id: blk-cargo
    name: 09. Контроль груза и выгрузки
    cost: 2
    position:
      x: 1790
      y: 431
  - id: blk-radio
    name: 10. Радиосвязь
    cost: 1
    group: lg-1
    position:
      x: 530
      y: 314
  - id: ext-shore
    name: Береговой пост (СУДС)
    cost: 0
    external: true
    trusted: true
    position:
      x: 80
      y: 373
  - id: ext-lock
    name: Оператор шлюза
    cost: 0
    external: true
    position:
      x: 2660
      y: 314
  - id: blk-nav-filter
    name: 04а. Фильтр навигационных данных
    cost: 1
    forceTrusted: true
    position:
      x: 1160
      y: 80
  - id: blk-radio-exec
    name: 11. Контроль критичных команд
    cost: 1
    group: lg-1
    position:
      x: 720
      y: 431
  - id: blk-radio-filter
    name: 10а. Фильтр радиоданных
    cost: 1
    forceTrusted: true
    position:
      x: 280
      y: 550
  - id: blk-avoid-filter
    name: 08а. Фильтр потока манёвра
    cost: 1
    forceTrusted: true
    position:
      x: 2210
      y: 80
  edges:
  - id: e-shore-radio
    from: ext-shore
    to: blk-radio
    label: судоходная обстановка
  - id: e-lock-radio
    from: ext-lock
    to: blk-radio-filter
    label: разрешение шлюзования
  - id: e-radio-nav
    from: blk-radio
    to: blk-nav
    label: очищенные данные
  - id: e-radio-ota
    from: blk-radio
    to: blk-ota
    label: пакеты обновлений (OTA)
  - id: e-radio-lock
    from: blk-radio
    to: ext-lock
    label: заявка на шлюзование
  - id: e-gps-nav
    from: blk-gps-ins
    to: blk-nav-filter
    label: навигационное решение
  - id: e-cam-vision
    from: blk-cam
    to: blk-vision
    label: видеопоток
  - id: e-lidar-vision
    from: blk-lidar
    to: blk-vision
    label: облако точек
  - id: e-vision-ai
    from: blk-vision
    to: blk-ai
    label: распознанная обстановка
  - id: e-nav-ai
    from: blk-nav
    to: blk-ai
    label: данные курса и позиции
  - id: e-ai-avoid
    from: blk-ai
    to: blk-avoid-filter
    label: план манёвра
  - id: e-avoid-nav
    from: blk-avoid
    to: blk-nav
    label: корректировка маршрута
  - id: e-nav-cargo
    from: blk-nav
    to: blk-cargo
    label: маршрутный лист
  - id: e-cargo-shore
    from: blk-cargo
    to: ext-shore
    label: статус груза
  - id: e-ota-nav
    from: blk-ota
    to: blk-nav
    label: установленная прошивка
  - id: e-ota-ai
    from: blk-ota
    to: blk-ai
    label: обновление моделей ИИ
  - id: e-gps-nav-via
    from: blk-nav-filter
    to: blk-nav
    label: очищенное навигационное решение
  - id: blk-radio-exec-link
    from: blk-radio
    to: blk-radio-exec
    label: критичные команды
  - id: e-lock-radio-via
    from: blk-radio-filter
    to: blk-radio
    label: очищенное разрешение шлюзования
  - id: e-ai-avoid-via
    from: blk-avoid-filter
    to: blk-avoid
    label: очищенный план манёвра
  groups:
  - id: lg-1
    name: Связь и позиционирование
    color: '#1E88E5'
  - id: lg-2
    name: Сенсорный контур
    color: '#00897B'
  - id: lg-3
    name: Бортовой интеллект
    color: '#8E24AA'
  - id: lg-4
    name: Оценка обстановки
    color: '#D81B60'
    parent: lg-3
security:
  assumptions:
  - id: asm-shore
    text: Аутентичная береговая система является благонадёжной, управляется благонадёжными, авторизованными
      и подготовленными операторами
  - id: asm-firmware
    text: Подлинные прошивки выпущены благонадёжными и компетентными разработчиками, а ДВБ прошивок прошла
      все необходимые проверки, что подтверждается сертификатом безопасности, выпущенным авторизованным
      центром
  goals:
  - id: g-mission-auth
    name: Аутентичность миссии
    description: При любых обстоятельствах выполняются только аутентичные миссии
    unconditional: true
  - id: g-mission-authz
    name: Авторизация миссий берегом
    description: При любых обстоятельствах выполняются только миссии, авторизованные береговыми системами
    unconditional: true
  - id: g-cert-safety
    name: Сертификат безопасности и штатные СБ
    description: При любых обстоятельствах выполнение миссии осуществляется только с действующим сертификатом
      безопасности и штатно работающими системами безопасности
    unconditional: true
  - id: g-cargo-zone
    name: Авторизованный район выгрузки
    description: При любых обстоятельствах выгрузка осуществляется только в авторизованном районе
    unconditional: true
  - id: g-cmd-authz
    name: Авторизация критичных команд
    description: При любых обстоятельствах выполняются только авторизованные критичные команды
    unconditional: true
  - id: g-move-limits
    name: Ограничения перемещений
    description: При любых обстоятельствах перемещения выполняются в пределах ограничений, заданных миссией
      и береговыми системами
    unconditional: true
  - id: g-id-authentic
    name: Подлинный идентификатор
    description: При любых обстоятельствах в коммуникации с береговыми системами используется только подлинный
      идентификатор
    unconditional: true
  - id: g-fw-authentic
    name: Подлинность прошивок
    description: При любых обстоятельствах для обновления используются только подлинные прошивки
    unconditional: true
  - id: g-safe-distance
    name: Безопасная дистанция движения
    description: При любых обстоятельствах движение по маршруту осуществляется только на безопасном расстоянии
      от других стационарных и подвижных объектов, включая другие суда, инфраструктуру акватории, людей
      и животных
    unconditional: true
  functions:
  - id: fn-ais-auth
    name: Контроль подлинности AIS-данных
    cost: 2
    implements:
    - goal: g-mission-auth
      weight: mandatory
  - id: fn-mission-auth
    name: Контроль подлинности миссии
    cost: 3
    implements:
    - goal: g-mission-authz
      weight: mandatory
  - id: fn-nav-integrity
    name: Комплексирование и контроль целостности навигационных данных
    cost: 4
    implements:
    - goal: g-cargo-zone
      weight: mandatory
    - goal: g-move-limits
      weight: mandatory
  - id: fn-ota-auth
    name: Контроль подлинности обновления (прошивки)
    cost: 3
    implements:
    - goal: g-fw-authentic
      weight: mandatory
  - id: fn-avoid
    name: Расчёт манёвра уклонения
    cost: 4
    implements:
    - goal: g-safe-distance
      weight: mandatory
  - id: fn-thruster-power
    name: Контроль питания движителей
    cost: 4
    implements:
    - goal: g-mission-auth
      weight: mandatory
    - goal: g-mission-authz
      weight: mandatory
    - goal: g-cert-safety
      weight: mandatory
    - goal: g-cmd-authz
      weight: mandatory
    - goal: g-move-limits
      weight: mandatory
  - id: fn-brake
    name: Контроль приводов экстренного торможения
    cost: 3
    implements:
    - goal: g-safe-distance
      weight: mandatory
    - goal: g-move-limits
      weight: optional
  - id: fn-sign
    name: Цифровая подпись исходящих данных
    cost: 2
    implements:
    - goal: g-id-authentic
      weight: mandatory
  - id: fn-cmd-auth
    name: Контроль подлинности критичных команд
    cost: 3
    implements:
    - goal: g-cmd-authz
      weight: mandatory
  - id: fn-cargo-power
    name: Контроль питания привода выгрузки
    cost: 2
    implements:
    - goal: g-cargo-zone
      weight: mandatory
assignments:
- function: fn-ais-auth
  block: blk-radio
- function: fn-cmd-auth
  block: blk-radio-exec
- function: fn-nav-integrity
  block: blk-nav
- function: fn-ota-auth
  block: blk-ota
- function: fn-avoid
  block: blk-avoid
- function: fn-cargo-power
  block: blk-cargo
- function: fn-thruster-power
  block: blk-avoid
- function: fn-brake
  block: blk-avoid
- function: fn-mission-auth
  block: blk-radio-exec
- function: fn-sign
  block: blk-radio
meta:
  savedAt: '2026-12-16T00:00:00Z'
  source: 'Пример 3: безэкипажное судно после оптимизации по советам советника (v0.03.02d)'
sequences:
- id: seq-1
  name: Удалённое обновление прошивки
  lifelines:
  - ext-shore
  - blk-radio
  - blk-ota
  - blk-nav
  - blk-ai
  arrows:
  - id: a-1
    from: ext-shore
    to: blk-radio
    label: команда удалённого обновления прошивки
  - id: a-2
    from: blk-radio
    to: blk-ota
    label: передача пакета образа (OTA)
  - id: a-3
    from: blk-ota
    to: blk-ota
    label: проверка подписи образа
  - id: a-4
    from: blk-ota
    to: blk-ota
    label: применение верифицированной прошивки
  - id: a-5
    from: blk-ota
    to: blk-nav
    label: ввод прошивки в работу
  - id: a-6
    from: blk-ota
    to: blk-ai
    label: обновление моделей ИИ
  - id: a-7
    from: blk-ota
    to: blk-ota
    label: отклонение обновления
  - id: a-8
    from: blk-ota
    to: blk-ota
    label: запись события безопасности
  blocks:
  - id: g-1
    kind: loop
    name: до получения полного образа
    color: '#1E88E5'
    arrows:
    - a-1
    - a-2
  - id: g-2
    kind: cond
    name: подлинность прошивки подтверждена
    thenLabel: нормальное обновление
    elseLabel: нарушение подлинности
    elseFrom: a-7
    arrows:
    - a-3
    - a-4
    - a-5
    - a-6
    - a-7
    - a-8
- id: seq-2
  name: Выполнение новой миссии
  lifelines:
  - ext-shore
  - ext-lock
  - blk-radio
  - blk-radio-exec
  - blk-radio-filter
  - blk-gps-ins
  - blk-nav-filter
  - blk-nav
  - blk-ai
  - blk-avoid-filter
  - blk-avoid
  - blk-cargo
  arrows:
  - id: a-1
    from: ext-shore
    to: blk-radio
    label: передача новой миссии
  - id: a-2
    from: blk-radio
    to: blk-radio-exec
    label: передача критичных команд миссии
  - id: a-3
    from: blk-radio-exec
    to: blk-radio-exec
    label: контроль подлинности миссии и критичных команд
  - id: a-4
    from: blk-radio
    to: blk-nav
    label: приём миссии на борту
  - id: a-5
    from: blk-gps-ins
    to: blk-nav-filter
    label: навигационное решение
  - id: a-6
    from: blk-nav-filter
    to: blk-nav
    label: очищенное навигационное решение
  - id: a-7
    from: blk-nav
    to: blk-ai
    label: данные курса и позиции
  - id: a-8
    from: blk-ai
    to: blk-avoid-filter
    label: план манёвра
  - id: a-9
    from: blk-avoid-filter
    to: blk-avoid
    label: очищенный план манёвра
  - id: a-10
    from: blk-avoid
    to: blk-nav
    label: корректировка маршрута
  - id: a-11
    from: blk-nav
    to: blk-cargo
    label: маршрутный лист
  - id: a-12
    from: blk-avoid
    to: blk-avoid
    label: контроль питания движителей
  - id: a-13
    from: blk-radio
    to: ext-lock
    label: заявка на шлюзование
  - id: a-14
    from: ext-lock
    to: blk-radio-filter
    label: разрешение шлюзования
  - id: a-15
    from: blk-radio-filter
    to: blk-radio
    label: очищенное разрешение шлюзования
  - id: a-16
    from: blk-cargo
    to: ext-shore
    label: отчёт о выполнении миссии
  - id: a-17
    from: blk-ai
    to: blk-avoid-filter
    label: план аварийного манёвра
  - id: a-18
    from: blk-avoid
    to: blk-avoid
    label: контроль приводов экстренного торможения
  - id: a-19
    from: blk-avoid
    to: blk-nav
    label: блокировка движения
  - id: a-20
    from: blk-avoid
    to: blk-avoid
    label: запись события безопасности
  blocks:
  - id: g-1
    kind: loop
    name: контроль обстановки по ходу миссии
    color: '#1E88E5'
    arrows:
    - a-5
    - a-6
    - a-7
    - a-8
    - a-9
    - a-10
  - id: g-2
    kind: cond
    name: критических нарушений в системе управления не выявлено
    thenLabel: нормальное выполнение миссии
    elseLabel: аварийная остановка
    elseFrom: a-17
    arrows:
    - a-11
    - a-12
    - a-13
    - a-14
    - a-15
    - a-16
    - a-17
    - a-18
    - a-19
    - a-20
`;

export const DEMO_SEQUENCES_YAML = `version: 1
# ДП демонстрационного комплекта «Безэкипажное судно — оптимизированное»
# (v0.03.02d): участники — ровно домены ДАП примера 3, каждая стрелка
# (кроме self) опирается на связь ДАП с точным направлением (П-3):
# seq-1 «Удалённое обновление прошивки» (5 линий жизни, 8 стрелок —
# поток OTA в оптимизированной архитектуре не изменился) и seq-2
# «Выполнение новой миссии» (12 линий жизни, 20 стрелок: критичные
# команды миссии проходят через исполнитель разбиения «11. Контроль
# критичных команд», красные потоки — через посредников «04а»/«10а»/«08а»,
# цикл «контроль обстановки по ходу миссии», условный блок «критических
# нарушений в системе управления не выявлено» с ветками «нормальное
# выполнение миссии» и «аварийная остановка»).
# Те же ДП встроены в state.yaml (секция sequences, режим строгих
# идентификаторов) — skib check выполняет кросс-проверку ДП↔ДАП (E-601).
domains:
  ext-shore: Береговой пост (СУДС) (внешняя)
  ext-lock: Оператор шлюза (внешняя)
  blk-radio: 10. Радиосвязь
  blk-radio-exec: 11. Контроль критичных команд
  blk-radio-filter: 10а. Фильтр радиоданных
  blk-gps-ins: 01. Навигация GPS/INS
  blk-nav-filter: 04а. Фильтр навигационных данных
  blk-nav: 04. Навигационный вычислитель
  blk-ai: 07. Бортовой ИИ (оценка обстановки и планирование маршрута)
  blk-avoid-filter: 08а. Фильтр потока манёвра
  blk-avoid: 08. Подсистема расхождения
  blk-cargo: 09. Контроль груза и выгрузки
sequences:
  - id: seq-1
    name: Удалённое обновление прошивки
    lifelines: [ext-shore, blk-radio, blk-ota, blk-nav, blk-ai]
    arrows:
      - id: a-1
        from: ext-shore
        to: blk-radio
        label: команда удалённого обновления прошивки
      - id: a-2
        from: blk-radio
        to: blk-ota
        label: передача пакета образа (OTA)
      - id: a-3
        from: blk-ota
        to: blk-ota
        label: проверка подписи образа
      - id: a-4
        from: blk-ota
        to: blk-ota
        label: применение верифицированной прошивки
      - id: a-5
        from: blk-ota
        to: blk-nav
        label: ввод прошивки в работу
      - id: a-6
        from: blk-ota
        to: blk-ai
        label: обновление моделей ИИ
      - id: a-7
        from: blk-ota
        to: blk-ota
        label: отклонение обновления
      - id: a-8
        from: blk-ota
        to: blk-ota
        label: запись события безопасности
    blocks:
      - id: g-1
        kind: loop
        name: до получения полного образа
        color: '#1E88E5'
        arrows: [a-1, a-2]
      - id: g-2
        kind: cond
        name: подлинность прошивки подтверждена
        thenLabel: нормальное обновление
        elseLabel: нарушение подлинности
        elseFrom: a-7
        arrows: [a-3, a-4, a-5, a-6, a-7, a-8]
  - id: seq-2
    name: Выполнение новой миссии
    lifelines: [ext-shore, ext-lock, blk-radio, blk-radio-exec, blk-radio-filter, blk-gps-ins, blk-nav-filter, blk-nav, blk-ai, blk-avoid-filter, blk-avoid, blk-cargo]
    arrows:
      - id: a-1
        from: ext-shore
        to: blk-radio
        label: передача новой миссии
      - id: a-2
        from: blk-radio
        to: blk-radio-exec
        label: передача критичных команд миссии
      - id: a-3
        from: blk-radio-exec
        to: blk-radio-exec
        label: контроль подлинности миссии и критичных команд
      - id: a-4
        from: blk-radio
        to: blk-nav
        label: приём миссии на борту
      - id: a-5
        from: blk-gps-ins
        to: blk-nav-filter
        label: навигационное решение
      - id: a-6
        from: blk-nav-filter
        to: blk-nav
        label: очищенное навигационное решение
      - id: a-7
        from: blk-nav
        to: blk-ai
        label: данные курса и позиции
      - id: a-8
        from: blk-ai
        to: blk-avoid-filter
        label: план манёвра
      - id: a-9
        from: blk-avoid-filter
        to: blk-avoid
        label: очищенный план манёвра
      - id: a-10
        from: blk-avoid
        to: blk-nav
        label: корректировка маршрута
      - id: a-11
        from: blk-nav
        to: blk-cargo
        label: маршрутный лист
      - id: a-12
        from: blk-avoid
        to: blk-avoid
        label: контроль питания движителей
      - id: a-13
        from: blk-radio
        to: ext-lock
        label: заявка на шлюзование
      - id: a-14
        from: ext-lock
        to: blk-radio-filter
        label: разрешение шлюзования
      - id: a-15
        from: blk-radio-filter
        to: blk-radio
        label: очищенное разрешение шлюзования
      - id: a-16
        from: blk-cargo
        to: ext-shore
        label: отчёт о выполнении миссии
      - id: a-17
        from: blk-ai
        to: blk-avoid-filter
        label: план аварийного манёвра
      - id: a-18
        from: blk-avoid
        to: blk-avoid
        label: контроль приводов экстренного торможения
      - id: a-19
        from: blk-avoid
        to: blk-nav
        label: блокировка движения
      - id: a-20
        from: blk-avoid
        to: blk-avoid
        label: запись события безопасности
    blocks:
      - id: g-1
        kind: loop
        name: контроль обстановки по ходу миссии
        color: '#1E88E5'
        arrows: [a-5, a-6, a-7, a-8, a-9, a-10]
      - id: g-2
        kind: cond
        name: критических нарушений в системе управления не выявлено
        thenLabel: нормальное выполнение миссии
        elseLabel: аварийная остановка
        elseFrom: a-17
        arrows: [a-11, a-12, a-13, a-14, a-15, a-16, a-17, a-18, a-19, a-20]
`;

/** Размещения функций: третий пример демонстрирует готовую оптимизированную архитектуру (в отличие от примеров 1–2, где размещения — шаг 1 для студента). */
export const DEMO_ASSIGNMENTS: ReadonlyArray<{ function: string; block: string }> = [
  { function: 'fn-ais-auth', block: 'blk-radio' },
  { function: 'fn-cmd-auth', block: 'blk-radio-exec' },
  { function: 'fn-nav-integrity', block: 'blk-nav' },
  { function: 'fn-ota-auth', block: 'blk-ota' },
  { function: 'fn-avoid', block: 'blk-avoid' },
  { function: 'fn-cargo-power', block: 'blk-cargo' },
  { function: 'fn-thruster-power', block: 'blk-avoid' },
  { function: 'fn-brake', block: 'blk-avoid' },
  { function: 'fn-mission-auth', block: 'blk-radio-exec' },
  { function: 'fn-sign', block: 'blk-radio' },
];
