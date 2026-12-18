/**
 * Пример 3 — безэкипажное судно-доставщик после повторной оптимизации (v0.03.02e).
 *
 * Архитектура получена переработкой ДАП по честной семантике forceTrusted
 * (AGENTS.md) с применением доработанных рекомендаций советчика (skib advice
 * v0.03.02e: V2/W-022 по всем уникальным ФБ, baseline validated/provisional,
 * structuralSplits) точными конструкциями движка (src/engine/advisor.ts):
 * - forceTrusted перенесён с посредников на периферийные сенсоры «01. Навигация
 *   GPS/INS», «02. Камера», «03. Лидар»: внешние данные приходят не через монитор
 *   безопасности (входящей стрелки нет), компрометация критична для ЦБ
 *   (g-cargo-zone/g-move-limits/g-safe-distance), собственных ФБ нет —
 *   канонический случай «доверенных датчиков»;
 * - посредники-фильтры «04а/10а/08а» (filterCandidate: forceTrusted + красный
 *   вход) удалены — признак forceTrusted маскировал отсутствие контроля
 *   целостности (3 × W-013). Красные потоки принимают ДДБПЦД-валидаторы:
 *   разрешение шлюзования → «11. Контроль критичных команд» (fn-mission-auth/
 *   fn-cmd-auth), план манёвра ИИ → «08. Подсистема расхождения» (fn-avoid);
 * - trusted-split «валидатор + исполнитель» для «08. Подсистема расхождения»
 *   (советчик ΔC = 200 на переработанной модели): валидатор fn-avoid (красный
 *   вход от ИИ) + «12. Исполнительный контур движения» (fn-thruster-power,
 *   зелёный вход от валидатора); второе честное разбиение (ΔC = 25):
 *   «13. Контроль экстренного торможения» (fn-brake) — отдельная граница
 *   доверия аварийного контура;
 * - раунд 6 (v0.03.02e): доработки советчика раскрыли заниженную базовую
 *   оценку контура связи — V2/W-022 по всем уникальным ФБ пометил «10.
 *   Радиосвязь» (fn-ais-auth + fn-sign) и «11. Контроль критичных команд»
 *   (fn-cmd-auth + fn-mission-auth), baseline = provisional, structuralSplits
 *   показал структурные кандидаты независимо от знака ΔC. Применены оба
 *   trusted-split «валидатор + исполнитель» с честным делением C_блока
 *   (обе части по 1, без артефакта нулевой оценки — прецедент раунда 5):
 *   «11. Контроль авторизации миссии» (ДДБПЦД, fn-mission-auth, красный
 *   вход из эфира) + «14. Контроль подлинности команд» (ДДБ, fn-cmd-auth,
 *   зелёные входы: критичные команды от радио + авторизованная миссия);
 *   «10. Радиосвязь» (ДДБПЦД, fn-ais-auth) + «15. Подпись исходящих данных»
 *   (ДДБ, fn-sign): исходящая «заявка на шлюзование» идёт через подпись
 *   (radio → sign → ether). В каждом доверенном домене — одна ФБ;
 *   кандидаты С3 filter-domain отклонены (W-013 + E-601 + W-008 — посредник
 *   вне контура ДАП-Д, согласуется с раундом 5);
 * - новый поток «проверенные команды движения» cmd-exec → исполнитель
 *   движения завершает контур управления (роль показана в seq-2);
 * - среда между смежными системами и целевой системой (доработка з2): все
 *   взаимодействия со смежными системами идут через внешнюю неблагонадёжную
 *   систему «Радиоэфир» (благонадёжность среды не оговорена предположением
 *   безопасности), поэтому входящие и исходящие потоки проходят через неё
 *   и становятся низкоцелостными (красными). Прямые стрелки смежная → ДБ
 *   и ДБ → смежная удалены: каждая заменена парой ног «смежная → эфир → ДБ»
 *   или «ДБ → эфир → смежная». Следствие: «10. Радиосвязь» принимает красный
 *   поток из эфира и становится ДДБПЦД (честная цена канала связи; ранее
 *   зелёный вход от «доверенного» берега маскировал среду). Сенсоры
 *   forceTrusted остаются без входящих стрелок: их физические сигналы
 *   не проходят через монитор безопасности (AGENTS.md, «Контекст»);
 * - кандидаты разбиения для «10. Радиосвязь» (ΔC = 90) в раунде 5 были
 *   отклонены из-за артефакта деления C_блока = 1 (валидатор получает 0 —
 *   «бесплатный» доверенный домен); в раунде 6 разбиение выполнено честно
 *   (обе части по 1) после доработок советчика, вскрывших заниженную
 *   базовую оценку этих доменов (V2/W-022, baseline provisional);
 *
 * Числа (skib compare samples/vessel/state.yaml samples/vessel-optimized/state.yaml):
 * C_системы 943 → 583 (v0.03.02e, раунд 6: − 77 от 660 раунда 5); честная
 * переработка дешевле прежнего варианта с forceTrusted-посредниками (618)
 * и базового примера 2 (943). Радиолиния: «Радиосвязь» 100 → 50 + «Подпись
 * исходящих данных» 10; контур команд: «Контроль авторизации миссии» 90 → 30
 * + «Контроль подлинности команд» 23.
 * ДВБ: 13 доменов/581 (100 % C_системы).
 * Проверка «Проверить» и «Проверить ДП» проходит без ошибок и без W-013/W-008:
 * цели 9/9 зелёные, система зелёная. Калибровка V1–V6 чистая (0 находок):
 * baseline = validated, экономика советчика надёжна; structuralSplits пуст —
 * все структурные разбиения применены; остаточные советы — только С3
 * filter-domain (отклоняются: посредник вне контура ДАП-Д) и С7 cost-leader.
 *
 * ДП: 4 сценария, покрывающие КАЖДОЕ разрешённое в ДАП взаимодействие (все
 * 26 стрелок ДАП и все 15 внутренних + 3 внешних домена — W-008 не возникает):
 * seq-1 «Удалённое обновление прошивки» (6 линий жизни, 9 стрелок: команда
 * берега проходит через эфир, ветвление «обновление/отклонение»),
 * seq-2 «Приём миссии, авторизация и контроль критичных команд» (9 линий
 * жизни, 13 стрелок: миссия через эфир, заявка на шлюзование через подпись,
 * авторизация миссии валидатором, ветвление «команды передаются исполнителю /
 * команда отклонена»), seq-3 «Движение по маршруту с контролем обстановки» (9 линий жизни, 12 стрелок: сенсорный
 * контур, красный план манёвра от ИИ, цикл контроля, ветвление «нормальное
 * исполнение / аварийная остановка» через домен торможения), seq-4 «Выгрузка
 * и отчёт о выполнении миссии» (4 линии жизни, 4 стрелки: отчёт уходит
 * в эфир и по эфиру на берег) — встроены в state.yaml (секция sequences)
 * и грузятся демо-загрузкой; каждая стрелка (кроме self) опирается на связь
 * ДАП с точным направлением (П-3).
 *
 * Строки — единый источник данных: файлы в tests/fixtures/vessel-optimized
 * и samples/vessel-optimized генерируются скриптом scripts/emit-fixtures.ts
 * и сверяются unit-тестом fixtures.test.ts; воспроизводимость модели —
 * scripts/optimize_vessel_v3.py (раунд 6 поверх rounds 1–5:
 * scripts/optimize_vessel.py, scripts/rework_vessel_v2.py).
 */

export const DEMO_ARCHITECTURE_YAML = `version: 1
system:
  name: Безэкипажное судно-доставщик (оптимизированное)
  description: 'Пример 3: архитектура после повторной оптимизации по доработанным рекомендациям советчика
    (v0.03.02e: V2/W-022 по всем уникальным ФБ, baseline, structuralSplits) — forceTrusted на периферийных
    сенсорах (доверенные датчики), красные потоки из неблагонадёжной среды принимают ДДБПЦД-валидаторы,
    каждый доверенный домен несёт одну функцию безопасности (trusted-split «валидатор + исполнитель» для
    контура связи и команд). Все взаимодействия со смежными системами идут через внешнюю неблагонадёжную
    среду «Радиоэфир» (благонадёжность среды не оговорена предположением безопасности): входящие и исходящие
    потоки проходят через неё и становятся низкоцелостными (красными)'
blocks:
- id: blk-gps-ins
  name: 01. Навигация GPS/INS
  cost: 3
  group: lg-1
  position:
    x: 530
    y: 80
  forceTrusted: true
- id: blk-cam
  name: 02. Камера (техническое зрение)
  cost: 2
  group: lg-2
  position:
    x: 530
    y: 548
  forceTrusted: true
- id: blk-lidar
  name: 03. Лидар
  cost: 2
  group: lg-2
  position:
    x: 530
    y: 782
  forceTrusted: true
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
  cost: 1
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
- id: ext-ether
  name: Радиоэфир (неблагонадёжная среда)
  cost: 0
  external: true
  position:
    x: 1250
    y: 1080
- id: blk-radio-exec
  name: 11. Контроль авторизации миссии
  cost: 1
  group: lg-1
  position:
    x: 720
    y: 431
- id: blk-avoid-exec
  name: 12. Исполнительный контур движения
  cost: 1
  group: lg-3
  position:
    x: 2210
    y: 431
- id: blk-brake
  name: 13. Контроль экстренного торможения
  cost: 1
  group: lg-3
  position:
    x: 2210
    y: 665
- id: blk-cmd-exec
  name: 14. Контроль подлинности команд
  cost: 1
  group: lg-1
  position:
    x: 910
    y: 431
- id: blk-sign
  name: 15. Подпись исходящих данных
  cost: 1
  group: lg-1
  position:
    x: 720
    y: 197
edges:
- id: e-shore-med
  from: ext-shore
  to: ext-ether
  label: судоходная обстановка, миссия и критичные команды
- id: e-med-radio
  from: ext-ether
  to: blk-radio
  label: 'принятые из эфира данные: обстановка, миссия, команды'
- id: e-lock-med
  from: ext-lock
  to: ext-ether
  label: разрешение шлюзования
- id: e-med-exec
  from: ext-ether
  to: blk-radio-exec
  label: разрешение шлюзования в радиоэфире
- id: e-radio-nav
  from: blk-radio
  to: blk-nav
  label: очищенные данные
- id: e-radio-ota
  from: blk-radio
  to: blk-ota
  label: пакеты обновлений (OTA)
- id: e-radio-sign
  from: blk-radio
  to: blk-sign
  label: заявка на шлюзование для подписи
- id: e-sign-med
  from: blk-sign
  to: ext-ether
  label: подписанная заявка на шлюзование
- id: e-med-lock
  from: ext-ether
  to: ext-lock
  label: заявка на шлюзование в радиоэфире
- id: e-gps-nav
  from: blk-gps-ins
  to: blk-nav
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
  to: blk-avoid
  label: план манёвра
- id: e-avoid-nav
  from: blk-avoid
  to: blk-nav
  label: корректировка маршрута
- id: e-nav-cargo
  from: blk-nav
  to: blk-cargo
  label: маршрутный лист
- id: e-cargo-med
  from: blk-cargo
  to: ext-ether
  label: статус груза
- id: e-med-shore
  from: ext-ether
  to: ext-shore
  label: статус груза и отчёт в радиоэфире
- id: e-ota-nav
  from: blk-ota
  to: blk-nav
  label: установленная прошивка
- id: e-ota-ai
  from: blk-ota
  to: blk-ai
  label: обновление моделей ИИ
- id: e-radio-exec
  from: blk-radio
  to: blk-cmd-exec
  label: критичные команды
- id: e-exec-avoid
  from: blk-cmd-exec
  to: blk-avoid-exec
  label: проверенные команды движения
- id: e-avoid-exec-link
  from: blk-avoid
  to: blk-avoid-exec
  label: проверенный манёвр
- id: e-exec-brake
  from: blk-avoid-exec
  to: blk-brake
  label: команда экстренного торможения
- id: e-mission-cmd
  from: blk-radio-exec
  to: blk-cmd-exec
  label: авторизованная миссия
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
`;

export const DEMO_PUML = `@startuml
[01. Навигация GPS/INS] <<cost: 3>>
[02. Камера (техническое зрение)] <<cost: 2>>
[03. Лидар] <<cost: 2>>
[04. Навигационный вычислитель] <<cost: 4>>
[05. Анализ видеопотока] <<cost: 3>>
[06. Подсистема OTA-обновления] <<cost: 3>>
[07. Бортовой ИИ (оценка обстановки и планирование маршрута)] <<cost: 5>>
[08. Подсистема расхождения] <<cost: 1>>
[09. Контроль груза и выгрузки] <<cost: 2>>
[10. Радиосвязь] <<cost: 1>>
[Береговой пост (СУДС)] <<external-trusted>>
[Оператор шлюза] <<external>>
[Радиоэфир (неблагонадёжная среда)] <<external>>
[11. Контроль авторизации миссии] <<cost: 1>>
[12. Исполнительный контур движения] <<cost: 1>>
[13. Контроль экстренного торможения] <<cost: 1>>
[14. Контроль подлинности команд] <<cost: 1>>
[15. Подпись исходящих данных] <<cost: 1>>
[Береговой пост (СУДС)] --> [Радиоэфир (неблагонадёжная среда)] : судоходная обстановка, миссия и критичные команды
[Радиоэфир (неблагонадёжная среда)] --> [10. Радиосвязь] : принятые из эфира данные: обстановка, миссия, команды
[Оператор шлюза] --> [Радиоэфир (неблагонадёжная среда)] : разрешение шлюзования
[Радиоэфир (неблагонадёжная среда)] --> [11. Контроль авторизации миссии] : разрешение шлюзования в радиоэфире
[10. Радиосвязь] --> [04. Навигационный вычислитель] : очищенные данные
[10. Радиосвязь] --> [06. Подсистема OTA-обновления] : пакеты обновлений (OTA)
[10. Радиосвязь] --> [15. Подпись исходящих данных] : заявка на шлюзование для подписи
[15. Подпись исходящих данных] --> [Радиоэфир (неблагонадёжная среда)] : подписанная заявка на шлюзование
[Радиоэфир (неблагонадёжная среда)] --> [Оператор шлюза] : заявка на шлюзование в радиоэфире
[01. Навигация GPS/INS] --> [04. Навигационный вычислитель] : навигационное решение
[02. Камера (техническое зрение)] --> [05. Анализ видеопотока] : видеопоток
[03. Лидар] --> [05. Анализ видеопотока] : облако точек
[05. Анализ видеопотока] --> [07. Бортовой ИИ (оценка обстановки и планирование маршрута)] : распознанная обстановка
[04. Навигационный вычислитель] --> [07. Бортовой ИИ (оценка обстановки и планирование маршрута)] : данные курса и позиции
[07. Бортовой ИИ (оценка обстановки и планирование маршрута)] --> [08. Подсистема расхождения] : план манёвра
[08. Подсистема расхождения] --> [04. Навигационный вычислитель] : корректировка маршрута
[04. Навигационный вычислитель] --> [09. Контроль груза и выгрузки] : маршрутный лист
[09. Контроль груза и выгрузки] --> [Радиоэфир (неблагонадёжная среда)] : статус груза
[Радиоэфир (неблагонадёжная среда)] --> [Береговой пост (СУДС)] : статус груза и отчёт в радиоэфире
[06. Подсистема OTA-обновления] --> [04. Навигационный вычислитель] : установленная прошивка
[06. Подсистема OTA-обновления] --> [07. Бортовой ИИ (оценка обстановки и планирование маршрута)] : обновление моделей ИИ
[10. Радиосвязь] --> [14. Контроль подлинности команд] : критичные команды
[14. Контроль подлинности команд] --> [12. Исполнительный контур движения] : проверенные команды движения
[08. Подсистема расхождения] --> [12. Исполнительный контур движения] : проверенный манёвр
[12. Исполнительный контур движения] --> [13. Контроль экстренного торможения] : команда экстренного торможения
[11. Контроль авторизации миссии] --> [14. Контроль подлинности команд] : авторизованная миссия
@enduml
`;

export const DEMO_STATE_YAML = `version: 1
architecture:
  system:
    name: Безэкипажное судно-доставщик (оптимизированное)
    description: 'Пример 3: архитектура после повторной оптимизации по доработанным рекомендациям советчика
      (v0.03.02e: V2/W-022 по всем уникальным ФБ, baseline, structuralSplits) — forceTrusted на периферийных
      сенсорах (доверенные датчики), красные потоки из неблагонадёжной среды принимают ДДБПЦД-валидаторы,
      каждый доверенный домен несёт одну функцию безопасности (trusted-split «валидатор + исполнитель»
      для контура связи и команд). Все взаимодействия со смежными системами идут через внешнюю неблагонадёжную
      среду «Радиоэфир» (благонадёжность среды не оговорена предположением безопасности): входящие и исходящие
      потоки проходят через неё и становятся низкоцелостными (красными)'
  blocks:
  - id: blk-gps-ins
    name: 01. Навигация GPS/INS
    cost: 3
    group: lg-1
    position:
      x: 530
      y: 80
    forceTrusted: true
  - id: blk-cam
    name: 02. Камера (техническое зрение)
    cost: 2
    group: lg-2
    position:
      x: 530
      y: 548
    forceTrusted: true
  - id: blk-lidar
    name: 03. Лидар
    cost: 2
    group: lg-2
    position:
      x: 530
      y: 782
    forceTrusted: true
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
    cost: 1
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
  - id: ext-ether
    name: Радиоэфир (неблагонадёжная среда)
    cost: 0
    external: true
    position:
      x: 1250
      y: 1080
  - id: blk-radio-exec
    name: 11. Контроль авторизации миссии
    cost: 1
    group: lg-1
    position:
      x: 720
      y: 431
  - id: blk-avoid-exec
    name: 12. Исполнительный контур движения
    cost: 1
    group: lg-3
    position:
      x: 2210
      y: 431
  - id: blk-brake
    name: 13. Контроль экстренного торможения
    cost: 1
    group: lg-3
    position:
      x: 2210
      y: 665
  - id: blk-cmd-exec
    name: 14. Контроль подлинности команд
    cost: 1
    group: lg-1
    position:
      x: 910
      y: 431
  - id: blk-sign
    name: 15. Подпись исходящих данных
    cost: 1
    group: lg-1
    position:
      x: 720
      y: 197
  edges:
  - id: e-shore-med
    from: ext-shore
    to: ext-ether
    label: судоходная обстановка, миссия и критичные команды
  - id: e-med-radio
    from: ext-ether
    to: blk-radio
    label: 'принятые из эфира данные: обстановка, миссия, команды'
  - id: e-lock-med
    from: ext-lock
    to: ext-ether
    label: разрешение шлюзования
  - id: e-med-exec
    from: ext-ether
    to: blk-radio-exec
    label: разрешение шлюзования в радиоэфире
  - id: e-radio-nav
    from: blk-radio
    to: blk-nav
    label: очищенные данные
  - id: e-radio-ota
    from: blk-radio
    to: blk-ota
    label: пакеты обновлений (OTA)
  - id: e-radio-sign
    from: blk-radio
    to: blk-sign
    label: заявка на шлюзование для подписи
  - id: e-sign-med
    from: blk-sign
    to: ext-ether
    label: подписанная заявка на шлюзование
  - id: e-med-lock
    from: ext-ether
    to: ext-lock
    label: заявка на шлюзование в радиоэфире
  - id: e-gps-nav
    from: blk-gps-ins
    to: blk-nav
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
    to: blk-avoid
    label: план манёвра
  - id: e-avoid-nav
    from: blk-avoid
    to: blk-nav
    label: корректировка маршрута
  - id: e-nav-cargo
    from: blk-nav
    to: blk-cargo
    label: маршрутный лист
  - id: e-cargo-med
    from: blk-cargo
    to: ext-ether
    label: статус груза
  - id: e-med-shore
    from: ext-ether
    to: ext-shore
    label: статус груза и отчёт в радиоэфире
  - id: e-ota-nav
    from: blk-ota
    to: blk-nav
    label: установленная прошивка
  - id: e-ota-ai
    from: blk-ota
    to: blk-ai
    label: обновление моделей ИИ
  - id: e-radio-exec
    from: blk-radio
    to: blk-cmd-exec
    label: критичные команды
  - id: e-exec-avoid
    from: blk-cmd-exec
    to: blk-avoid-exec
    label: проверенные команды движения
  - id: e-avoid-exec-link
    from: blk-avoid
    to: blk-avoid-exec
    label: проверенный манёвр
  - id: e-exec-brake
    from: blk-avoid-exec
    to: blk-brake
    label: команда экстренного торможения
  - id: e-mission-cmd
    from: blk-radio-exec
    to: blk-cmd-exec
    label: авторизованная миссия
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
  block: blk-cmd-exec
- function: fn-nav-integrity
  block: blk-nav
- function: fn-ota-auth
  block: blk-ota
- function: fn-avoid
  block: blk-avoid
- function: fn-cargo-power
  block: blk-cargo
- function: fn-thruster-power
  block: blk-avoid-exec
- function: fn-brake
  block: blk-brake
- function: fn-mission-auth
  block: blk-radio-exec
- function: fn-sign
  block: blk-sign
meta:
  savedAt: '2026-12-17T00:00:00Z'
  source: 'Пример 3: повторная оптимизация по доработанным рекомендациям советчика v0.03.02e (V2/W-022,
    baseline, structuralSplits) — trusted-split «валидатор + исполнитель» в контуре связи и команд, по одной
    ФБ в каждом доверенном домене, ДП с полным покрытием разрешённых взаимодействий'
sequences:
- id: seq-1
  name: Удалённое обновление прошивки
  lifelines:
  - ext-shore
  - ext-ether
  - blk-radio
  - blk-ota
  - blk-nav
  - blk-ai
  arrows:
  - id: a-1
    from: ext-shore
    to: ext-ether
    label: команда удалённого обновления прошивки
  - id: a-2
    from: ext-ether
    to: blk-radio
    label: команда и пакет образа из радиоэфира
  - id: a-3
    from: blk-radio
    to: blk-ota
    label: передача пакета образа (OTA)
  - id: a-4
    from: blk-ota
    to: blk-ota
    label: проверка подписи образа
  - id: a-5
    from: blk-ota
    to: blk-ota
    label: применение верифицированной прошивки
  - id: a-6
    from: blk-ota
    to: blk-nav
    label: ввод прошивки в работу
  - id: a-7
    from: blk-ota
    to: blk-ai
    label: обновление моделей ИИ
  - id: a-8
    from: blk-ota
    to: blk-ota
    label: отклонение обновления
  - id: a-9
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
    - a-3
  - id: g-2
    kind: cond
    name: подлинность прошивки подтверждена
    thenLabel: нормальное обновление
    elseLabel: нарушение подлинности
    elseFrom: a-8
    arrows:
    - a-4
    - a-5
    - a-6
    - a-7
    - a-8
    - a-9
- id: seq-2
  name: Приём миссии, авторизация и контроль критичных команд
  lifelines:
  - ext-shore
  - ext-lock
  - ext-ether
  - blk-radio
  - blk-sign
  - blk-radio-exec
  - blk-cmd-exec
  - blk-nav
  - blk-avoid-exec
  arrows:
  - id: a-1
    from: ext-shore
    to: ext-ether
    label: передача новой миссии
  - id: a-2
    from: ext-ether
    to: blk-radio
    label: миссия из радиоэфира
  - id: a-3
    from: blk-radio
    to: blk-nav
    label: приём миссии на борту
  - id: a-4
    from: blk-radio
    to: blk-cmd-exec
    label: передача критичных команд миссии
  - id: a-5
    from: blk-cmd-exec
    to: blk-cmd-exec
    label: контроль подлинности критичных команд
  - id: a-6
    from: blk-radio
    to: blk-sign
    label: заявка на шлюзование
  - id: a-7
    from: blk-sign
    to: ext-ether
    label: подписанная заявка на шлюзование
  - id: a-8
    from: ext-ether
    to: ext-lock
    label: заявка на шлюзование в радиоэфире
  - id: a-9
    from: ext-lock
    to: ext-ether
    label: разрешение шлюзования
  - id: a-10
    from: ext-ether
    to: blk-radio-exec
    label: разрешение шлюзования в радиоэфире
  - id: a-11
    from: blk-radio-exec
    to: blk-cmd-exec
    label: авторизованная миссия
  - id: a-12
    from: blk-cmd-exec
    to: blk-avoid-exec
    label: проверенные команды движения
  - id: a-13
    from: blk-cmd-exec
    to: blk-cmd-exec
    label: 'отказ: контроль подлинности или авторизации не пройден'
  blocks:
  - id: g-1
    kind: cond
    name: подлинность команд подтверждена, миссия авторизована
    thenLabel: команды передаются исполнителю движения
    elseLabel: команда отклонена
    elseFrom: a-13
    arrows:
    - a-3
    - a-4
    - a-5
    - a-6
    - a-7
    - a-8
    - a-9
    - a-10
    - a-11
    - a-12
    - a-13
- id: seq-3
  name: Движение по маршруту с контролем обстановки
  lifelines:
  - blk-gps-ins
  - blk-cam
  - blk-lidar
  - blk-vision
  - blk-nav
  - blk-ai
  - blk-avoid
  - blk-avoid-exec
  - blk-brake
  arrows:
  - id: a-1
    from: blk-cam
    to: blk-vision
    label: видеопоток
  - id: a-2
    from: blk-lidar
    to: blk-vision
    label: облако точек
  - id: a-3
    from: blk-vision
    to: blk-ai
    label: распознанная обстановка
  - id: a-4
    from: blk-gps-ins
    to: blk-nav
    label: навигационное решение
  - id: a-5
    from: blk-nav
    to: blk-ai
    label: данные курса и позиции
  - id: a-6
    from: blk-ai
    to: blk-avoid
    label: план манёвра
  - id: a-7
    from: blk-avoid
    to: blk-avoid
    label: расчёт манёвра уклонения по плану и обстановке
  - id: a-8
    from: blk-avoid
    to: blk-nav
    label: корректировка маршрута
  - id: a-9
    from: blk-avoid
    to: blk-avoid-exec
    label: проверенный манёвр
  - id: a-10
    from: blk-avoid-exec
    to: blk-avoid-exec
    label: контроль питания движителей
  - id: a-11
    from: blk-avoid-exec
    to: blk-brake
    label: команда экстренного торможения
  - id: a-12
    from: blk-brake
    to: blk-brake
    label: контроль приводов экстренного торможения
  blocks:
  - id: g-1
    kind: loop
    name: контроль обстановки по ходу движения
    color: '#1E88E5'
    arrows:
    - a-1
    - a-2
    - a-3
    - a-4
    - a-5
    - a-6
    - a-7
    - a-8
    - a-9
  - id: g-2
    kind: cond
    name: манёвр подтверждён валидатором расхождения
    thenLabel: нормальное исполнение манёвра
    elseLabel: аварийная остановка
    elseFrom: a-11
    arrows:
    - a-10
    - a-11
    - a-12
- id: seq-4
  name: Выгрузка и отчёт о выполнении миссии
  lifelines:
  - blk-nav
  - blk-cargo
  - ext-ether
  - ext-shore
  arrows:
  - id: a-1
    from: blk-nav
    to: blk-cargo
    label: маршрутный лист
  - id: a-2
    from: blk-cargo
    to: blk-cargo
    label: контроль питания привода выгрузки в авторизованном районе
  - id: a-3
    from: blk-cargo
    to: ext-ether
    label: статус груза и отчёт о выполнении миссии
  - id: a-4
    from: ext-ether
    to: ext-shore
    label: статус груза и отчёт в радиоэфире
  blocks: []
`;

export const DEMO_SEQUENCES_YAML = `version: 1
sequences:
- id: seq-1
  name: Удалённое обновление прошивки
  lifelines:
  - ext-shore
  - ext-ether
  - blk-radio
  - blk-ota
  - blk-nav
  - blk-ai
  arrows:
  - id: a-1
    from: ext-shore
    to: ext-ether
    label: команда удалённого обновления прошивки
  - id: a-2
    from: ext-ether
    to: blk-radio
    label: команда и пакет образа из радиоэфира
  - id: a-3
    from: blk-radio
    to: blk-ota
    label: передача пакета образа (OTA)
  - id: a-4
    from: blk-ota
    to: blk-ota
    label: проверка подписи образа
  - id: a-5
    from: blk-ota
    to: blk-ota
    label: применение верифицированной прошивки
  - id: a-6
    from: blk-ota
    to: blk-nav
    label: ввод прошивки в работу
  - id: a-7
    from: blk-ota
    to: blk-ai
    label: обновление моделей ИИ
  - id: a-8
    from: blk-ota
    to: blk-ota
    label: отклонение обновления
  - id: a-9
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
    - a-3
  - id: g-2
    kind: cond
    name: подлинность прошивки подтверждена
    thenLabel: нормальное обновление
    elseLabel: нарушение подлинности
    elseFrom: a-8
    arrows:
    - a-4
    - a-5
    - a-6
    - a-7
    - a-8
    - a-9
- id: seq-2
  name: Приём миссии, авторизация и контроль критичных команд
  lifelines:
  - ext-shore
  - ext-lock
  - ext-ether
  - blk-radio
  - blk-sign
  - blk-radio-exec
  - blk-cmd-exec
  - blk-nav
  - blk-avoid-exec
  arrows:
  - id: a-1
    from: ext-shore
    to: ext-ether
    label: передача новой миссии
  - id: a-2
    from: ext-ether
    to: blk-radio
    label: миссия из радиоэфира
  - id: a-3
    from: blk-radio
    to: blk-nav
    label: приём миссии на борту
  - id: a-4
    from: blk-radio
    to: blk-cmd-exec
    label: передача критичных команд миссии
  - id: a-5
    from: blk-cmd-exec
    to: blk-cmd-exec
    label: контроль подлинности критичных команд
  - id: a-6
    from: blk-radio
    to: blk-sign
    label: заявка на шлюзование
  - id: a-7
    from: blk-sign
    to: ext-ether
    label: подписанная заявка на шлюзование
  - id: a-8
    from: ext-ether
    to: ext-lock
    label: заявка на шлюзование в радиоэфире
  - id: a-9
    from: ext-lock
    to: ext-ether
    label: разрешение шлюзования
  - id: a-10
    from: ext-ether
    to: blk-radio-exec
    label: разрешение шлюзования в радиоэфире
  - id: a-11
    from: blk-radio-exec
    to: blk-cmd-exec
    label: авторизованная миссия
  - id: a-12
    from: blk-cmd-exec
    to: blk-avoid-exec
    label: проверенные команды движения
  - id: a-13
    from: blk-cmd-exec
    to: blk-cmd-exec
    label: 'отказ: контроль подлинности или авторизации не пройден'
  blocks:
  - id: g-1
    kind: cond
    name: подлинность команд подтверждена, миссия авторизована
    thenLabel: команды передаются исполнителю движения
    elseLabel: команда отклонена
    elseFrom: a-13
    arrows:
    - a-3
    - a-4
    - a-5
    - a-6
    - a-7
    - a-8
    - a-9
    - a-10
    - a-11
    - a-12
    - a-13
- id: seq-3
  name: Движение по маршруту с контролем обстановки
  lifelines:
  - blk-gps-ins
  - blk-cam
  - blk-lidar
  - blk-vision
  - blk-nav
  - blk-ai
  - blk-avoid
  - blk-avoid-exec
  - blk-brake
  arrows:
  - id: a-1
    from: blk-cam
    to: blk-vision
    label: видеопоток
  - id: a-2
    from: blk-lidar
    to: blk-vision
    label: облако точек
  - id: a-3
    from: blk-vision
    to: blk-ai
    label: распознанная обстановка
  - id: a-4
    from: blk-gps-ins
    to: blk-nav
    label: навигационное решение
  - id: a-5
    from: blk-nav
    to: blk-ai
    label: данные курса и позиции
  - id: a-6
    from: blk-ai
    to: blk-avoid
    label: план манёвра
  - id: a-7
    from: blk-avoid
    to: blk-avoid
    label: расчёт манёвра уклонения по плану и обстановке
  - id: a-8
    from: blk-avoid
    to: blk-nav
    label: корректировка маршрута
  - id: a-9
    from: blk-avoid
    to: blk-avoid-exec
    label: проверенный манёвр
  - id: a-10
    from: blk-avoid-exec
    to: blk-avoid-exec
    label: контроль питания движителей
  - id: a-11
    from: blk-avoid-exec
    to: blk-brake
    label: команда экстренного торможения
  - id: a-12
    from: blk-brake
    to: blk-brake
    label: контроль приводов экстренного торможения
  blocks:
  - id: g-1
    kind: loop
    name: контроль обстановки по ходу движения
    color: '#1E88E5'
    arrows:
    - a-1
    - a-2
    - a-3
    - a-4
    - a-5
    - a-6
    - a-7
    - a-8
    - a-9
  - id: g-2
    kind: cond
    name: манёвр подтверждён валидатором расхождения
    thenLabel: нормальное исполнение манёвра
    elseLabel: аварийная остановка
    elseFrom: a-11
    arrows:
    - a-10
    - a-11
    - a-12
- id: seq-4
  name: Выгрузка и отчёт о выполнении миссии
  lifelines:
  - blk-nav
  - blk-cargo
  - ext-ether
  - ext-shore
  arrows:
  - id: a-1
    from: blk-nav
    to: blk-cargo
    label: маршрутный лист
  - id: a-2
    from: blk-cargo
    to: blk-cargo
    label: контроль питания привода выгрузки в авторизованном районе
  - id: a-3
    from: blk-cargo
    to: ext-ether
    label: статус груза и отчёт о выполнении миссии
  - id: a-4
    from: ext-ether
    to: ext-shore
    label: статус груза и отчёт в радиоэфире
  blocks: []
`;

/** Размещения функций: третий пример демонстрирует готовую оптимизированную архитектуру (в отличие от примеров 1–2, где размещения — шаг 1 для студента). */
export const DEMO_ASSIGNMENTS: ReadonlyArray<{ function: string; block: string }> = [
  { function: 'fn-ais-auth', block: 'blk-radio' },
  { function: 'fn-cmd-auth', block: 'blk-cmd-exec' },
  { function: 'fn-nav-integrity', block: 'blk-nav' },
  { function: 'fn-ota-auth', block: 'blk-ota' },
  { function: 'fn-avoid', block: 'blk-avoid' },
  { function: 'fn-cargo-power', block: 'blk-cargo' },
  { function: 'fn-thruster-power', block: 'blk-avoid-exec' },
  { function: 'fn-brake', block: 'blk-brake' },
  { function: 'fn-mission-auth', block: 'blk-radio-exec' },
  { function: 'fn-sign', block: 'blk-sign' },
];
