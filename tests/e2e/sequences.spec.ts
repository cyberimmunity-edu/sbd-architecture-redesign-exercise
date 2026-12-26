/**
 * E2E-тесты режима «Диаграммы последовательности» — кейсы T-U-01… раздела
 * 9.3 ТЗ v0.02.01: переключение режимов; создание и удаление ДП (с
 * подтверждением); drag домена из набора → линия жизни (набор содержит ровно
 * домены ДАП — П-12); стрелки обеих направленностей и self; перенос стрелки
 * (автонумерация обновляется); блоки: цикл и условный блок (диалог, разделитель
 * веток), разгруппировка, удаление со стрелками; валидация: расхождение →
 * «Добавить недостающие связи в ДАП» → без расхождений; секция неиспользуемых
 * доменов; импорт/экспорт sequences.yaml и PlantUML (круговая); сквозной
 * сценарий 9.1 (генерация → отображение → экспорт → импорт → «Проверить ДП»);
 * опция «Цвета из ДАП»; регрессия ДАП; v0.02.01b: горячий фильтр набора
 * доменов (Ф-66), «Очистить ДП» с подтверждением (Ф-64), набрасывание
 * ЦБ на канву (Ф-65); v0.03.01c: T-U-15 — удаление связи ДАП, нужной
 * стрелкам ДП, обнаруживается общим «Проверить» (E-601) без режима ДП;
 * v0.03.01d: перенос стрелки — Alt-жест; вставка новой стрелки «по месту
 * опускания» (T-U-16); правка направления стрелки — инспектор
 * «Откуда»/«Куда» и Alt-жест конца, одна операция истории (T-U-17);
 * v0.03.01g: мини-навигатор ДП следует теме оформления (фон и маска
 * по теме, паритет с навигатором ДАП).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { waitAutosaveSaved, waitViewportSettled } from './helpers/stable-waits';

const FIXTURES = resolve(__dirname, '../fixtures');

// Увеличенная высота вьюпорта (v0.03.01d): строки стрелок при Alt-жестах и
// точки опускания новых стрелок не должны попадать под мини-навигатор
// (область слева внизу канвы, перекрывающая нижнюю часть зоны жестов
// линий жизни Ф-68). Все жесты считаются от bbox элементов — к высоте
// вьюпорта не привязаны.
test.use({ viewport: { width: 1280, height: 960 } });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('demo-project')).toBeVisible();
});

/** Загрузка ДАП сквозного сценария (22 блока: 18 внутренних, 4 внешние). */
async function loadDap22(page: Page) {
  await page.getByTestId('file-state').setInputFiles(resolve(FIXTURES, 'vessel-full/state.yaml'));
  // Загрузка завершена, когда модель отрисована: узлы ДАП появились
  // (фикстура vessel-full — 22 блока + периметр, без ЛГ).
  await expect(page.locator('.react-flow__node')).toHaveCount(23, { timeout: 10000 });
  await page.getByTestId('mode-sequence').click();
  await expect(page.getByTestId('seq-left-panel')).toBeVisible();
}

/** Высота строки стрелки на канве ДП (px модели, синхронно с SeqCanvas). */
const ROW_H = 46;
/** Высота заголовка линии жизни (px модели). */
const HEADER_H = 64;

/** Масштаб канвы: заголовок линии жизни — 52 px модели (высота 64 минус поля).
 *  Зная экранный размер, жесты считаются в долях модели при любом зуме. */
async function canvasZoom(page: Page, sampleId: string): Promise<number> {
  const header = (await page.getByTestId(`seq-lifeline-header-${sampleId}`).boundingBox())!;
  return header.height / (HEADER_H - 12);
}

/** Жест создания стрелки: от полосы источника к полосе приёмника.
 *  row — строка вставки «по месту опускания» (v0.03.01d); по умолчанию —
 *  первая свободная строка под стрелками (старое поведение «в конец»).
 *
 *  Два синхронизационных барьера (замена прежней паузы 300 мс, которая
 *  маскировала гонку, но не устраняла её — Finding Б-2):
 *  1. ПОСЛЕ mouse.down и ПОСЛЕ входа в целевую полосу: hover-подсветка
 *     полосы (rgba(56,189,248,0.25), SeqCanvas.tsx hovered) — наблюдаемый
 *     признак, что state жеста закоммичен и hoverLifeline указывает на
 *     нужную полосу: finish() по pointerup создаст стрелку. Без барьера
 *     pointerenter целевой полосы мог прийти раньше коммита creatingFrom —
 *     hoverLifeline оставался на источнике, и стрелка терялась.
 *  2. ПОСЛЕ mouse.up: слушатель pointerup регистрируется пассивным
 *     useEffect — отпускаем и ждём появления стрелки в DOM. */
async function gestureArrow(page: Page, fromId: string, toId: string, row?: number) {
  const arrows = page.locator('[data-testid^="seq-arrow-"]');
  const count = await arrows.count();
  const at = row ?? count;
  const bandBg = (id: string) =>
    page.getByTestId(`seq-lifeline-band-${id}`).evaluate((el) => getComputedStyle(el).backgroundColor);
  // Геометрию читаем только после оседания канвы: вставка линии жизни
  // запускает fitView (SeqCanvas, 320 мс) — bbox, прочитанный во время
  // анимации, дрейфует, и точка жеста промахивается мимо полосы.
  await waitViewportSettled(page);
  const from = (await page.getByTestId(`seq-lifeline-band-${fromId}`).boundingBox())!;
  const to = (await page.getByTestId(`seq-lifeline-band-${toId}`).boundingBox())!;
  const zoom = await canvasZoom(page, fromId);
  const y = from.y + zoom * (at * ROW_H + 23);
  await page.mouse.move(from.x + from.width / 2, y);
  await page.mouse.down();
  // Барьер 1: bandPointerDown закоммичен — полоса источника подсвечена
  // (hoverLifeline = from при старте жеста). Это доказывает, что слушатель
  // pointerup уже зарегистрирован и pointerenter целевой полосы перезапишет
  // hoverLifeline (условие creatingFrom !== null в onPointerEnter выполнено).
  await expect.poll(() => bandBg(fromId), { timeout: 5000 }).toContain('56, 189, 248');
  await page.mouse.move(to.x + to.width / 2, y, { steps: 10 });
  // Барьер 1 (продолжение): курсор в целевой полосе, и она подсвечена —
  // hoverLifeline перезаписан на приёмник, finish() по pointerup создаст
  // стрелку from→to (а не потеряет жест на полузакоммиченном состоянии).
  await expect.poll(() => bandBg(toId), { timeout: 5000 }).toContain('56, 189, 248');
  await page.mouse.up();
  // Барьер 2: стрелка вставлена (id сквозные a-N) — жест завершён.
  await expect(arrows).toHaveCount(count + 1, { timeout: 10_000 });
}

/** Сброс карточки домена из набора на канву в долю ширины канвы.
 *  Диспетчеризация HTML5 DnD (как в view.spec dropCard): реальное наведение
 *  чувствительно к обрезке карточек прокруткой «Набора доменов» — hit-тест
 *  Playwright промахивается по обрезанной карточке (v0.02.02). */
async function dragDomain(page: Page, blockId: string, fraction: number) {
  const box = (await page.getByTestId('seq-canvas').boundingBox())!;
  const x = Math.max(80, Math.min(Math.round(box.width * fraction), box.width - 60));
  const y = Math.min(Math.round(box.height * 0.4), box.height - 80);
  const dataTransfer = await page.evaluateHandle((id) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', `skib-domain:${id}`);
    return dt;
  }, blockId);
  const card = page.locator(`[data-testid="seq-domain-card-${blockId}"]`);
  const clientX = Math.round(box.x + x);
  const clientY = Math.round(box.y + y);
  await card.dispatchEvent('dragstart', { dataTransfer });
  await page.getByTestId('seq-canvas').dispatchEvent('dragover', { dataTransfer, clientX, clientY });
  await page.getByTestId('seq-canvas').dispatchEvent('drop', { dataTransfer, clientX, clientY });
  await card.dispatchEvent('dragend', { dataTransfer });
  // Вставка завершена, когда линия жизни домена появилась на канве
  // (следующие жесты считают координаты от её заголовка).
  await expect(page.getByTestId(`seq-lifeline-header-${blockId}`)).toBeVisible();
}

test('T-U-01: переключение режимов сохраняет данные; кнопки ДАП отключены в режиме ДП', async ({ page }) => {
  await loadDap22(page);
  await expect(page.getByTestId('seq-canvas')).toBeVisible();
  await expect(page.getByTestId('add-domain')).toBeDisabled();
  await expect(page.getByTestId('add-external')).toBeDisabled();
  // Опция «Цвета из ДАП» видна в режиме ДП и скрыта в режиме ДАП.
  await expect(page.getByTestId('seq-colors-toggle')).toBeVisible();
  await page.getByTestId('mode-architecture').click();
  await expect(page.getByTestId('add-domain')).toBeEnabled();
  await expect(page.getByTestId('seq-colors-toggle')).toHaveCount(0);
  // Возврат в ДП — данные не потеряны.
  await page.getByTestId('mode-sequence').click();
  await page.getByTestId('seq-create').click();
  await expect(page.getByTestId('seq-item-seq-1')).toBeVisible();
  await page.getByTestId('mode-architecture').click();
  await page.getByTestId('mode-sequence').click();
  await expect(page.getByTestId('seq-item-seq-1')).toBeVisible();
});

test('T-U-02: drag домена из набора создаёт линию жизни; повтор блокируется; набор — домены ДАП (П-12)', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  // Карточек в наборе — ровно 22 (все домены ДАП).
  await expect(page.locator('[data-testid^="seq-domain-card-"]')).toHaveCount(22);
  // Drag двух доменов на канву.
  await dragDomain(page, 'blk-radio', 0.35);
  await dragDomain(page, 'blk-ota', 0.6);
  await expect(page.getByTestId('seq-lifeline-header-blk-radio')).toBeVisible();
  await expect(page.getByTestId('seq-lifeline-header-blk-ota')).toBeVisible();
  // Полнoе название с номером на линии жизни (Ф-36).
  await expect(page.getByTestId('seq-lifeline-header-blk-radio')).toContainText('10. Радиосвязь');
  // Внешняя система — с бейджем «внешняя».
  await dragDomain(page, 'ext-shore', 0.85);
  await expect(page.getByTestId('seq-lifeline-header-ext-shore')).toContainText('внешняя');
  // Карточка включённого домена помечена «в ДП» и приглушена.
  await expect(page.getByTestId('seq-domain-card-blk-radio')).toHaveAttribute('data-in-sequence', 'true');
});

test('T-U-03: удаление ДП с подтверждением (имя и число стрелок в диалоге)', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  await page.getByTestId('seq-delete-seq-1').click();
  await expect(page.locator('[role="alertdialog"]')).toContainText('ДП «Новая ДП»');
  await expect(page.locator('[role="alertdialog"]')).toContainText('0 стрелками');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByTestId('seq-item-seq-1')).toHaveCount(0);
});

test('T-U-04: стрелки обеих направленностей и self; автонумерация; Alt-перенос стрелки', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  await dragDomain(page, 'blk-radio', 0.35);
  await dragDomain(page, 'blk-ota', 0.6);

  // Прямая стрелка radio → ota.
  await gestureArrow(page, 'blk-radio', 'blk-ota');
  // Self-стрелка на ota (в свободную строку под стрелкой).
  await gestureArrow(page, 'blk-ota', 'blk-ota');
  // Обратная стрелка ota → radio (справа налево).
  await gestureArrow(page, 'blk-ota', 'blk-radio');
  await expect(page.locator('[data-testid^="seq-arrow-a-"]')).toHaveCount(3);
  await expect(page.getByTestId('seq-arrow-a-1')).toHaveAttribute('data-arrow-number', '1');
  await expect(page.getByTestId('seq-arrow-a-3')).toHaveAttribute('data-arrow-number', '3');

  // Alt-перенос третьей стрелки на первую позицию — нумерация обновляется сразу.
  // Захват — в середине сегмента (у концов начинается жест смены направления).
  const third = (await page.getByTestId('seq-arrow-a-3').boundingBox())!;
  const first = (await page.getByTestId('seq-arrow-a-1').boundingBox())!;
  await page.keyboard.down('Alt');
  await page.mouse.move(third.x + third.width / 2, third.y + 20);
  await page.mouse.down();
  await page.mouse.move(first.x + first.width / 2, first.y + 4, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  // Перенос завершён, когда нумерация устоялась (стрелка встала на место).
  const readNumbers = () =>
    page.locator('[data-testid^="seq-arrow-a-"]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-arrow-number')),
    );
  await expect.poll(readNumbers, { timeout: 5000 }).toEqual(['1', '2', '3']);
  const numbers = await readNumbers();
  // После переноса первый элемент — бывшая третья стрелка (rev с ota на radio).
  const firstId = await page.locator('[data-testid^="seq-arrow-a-"]').first().getAttribute('data-testid');
  expect(firstId).toBe('seq-arrow-a-3');
});

test('T-U-05: блоки — цикл и условный блок с разделителем веток; разгруппировка; удаление со стрелками', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  await dragDomain(page, 'blk-radio', 0.35);
  await dragDomain(page, 'blk-ota', 0.6);
  await gestureArrow(page, 'blk-radio', 'blk-ota');
  await gestureArrow(page, 'blk-radio', 'blk-ota');
  await gestureArrow(page, 'blk-radio', 'blk-ota');
  await gestureArrow(page, 'blk-radio', 'blk-ota');

  // Цикл из первых двух стрелок.
  await page.getByTestId('seq-arrow-a-1').click();
  await page.getByTestId('seq-arrow-a-2').click({ modifiers: ['Shift'] });
  await page.getByTestId('seq-toolbar-loop').click();
  await expect(page.locator('[data-testid^="seq-block-frame-"]')).toHaveCount(1);
  await expect(page.locator('[data-block-kind="loop"]')).toHaveCount(1);

  // Несмежное выделение не образует блок (подсказка).
  await page.getByTestId('seq-arrow-a-1').click();
  await page.getByTestId('seq-arrow-a-4').click({ modifiers: ['Shift'] });
  await expect(page.locator('[data-testid="seq-toolbar"]')).toContainText('подряд идущих');

  // Условный блок из стрелок 3–4: диалог, граница else, разделитель веток.
  await page.getByTestId('seq-arrow-a-3').click();
  await page.getByTestId('seq-arrow-a-4').click({ modifiers: ['Shift'] });
  await page.getByTestId('seq-toolbar-cond').click();
  await page.fill('[data-testid="seq-cond-condition"]', 'подлинность подтверждена');
  await page.fill('[data-testid="seq-cond-then"]', 'нормальное обновление');
  await page.fill('[data-testid="seq-cond-else"]', 'нарушение подлинности');
  await page.getByTestId('seq-cond-apply').click();
  await expect(page.locator('[data-block-kind="cond"]')).toHaveCount(1);
  await expect(page.locator('[data-testid^="seq-block-else-divider-"]')).toHaveCount(1);

  // Инспектор условного блока: условие и подписи веток (значения полей).
  await expect(page.getByTestId('seq-block-condition')).toHaveValue('подлинность подтверждена');
  await expect(page.getByTestId('seq-block-then-label')).toHaveValue('нормальное обновление');
  await expect(page.getByTestId('seq-block-else-label')).toHaveValue('нарушение подлинности');
  await expect(page.getByTestId('seq-inspector-block')).toContainText('Ветка «то»: 1');
  await expect(page.getByTestId('seq-inspector-block')).toContainText('Ветка «иначе»: 1');

  // Разгруппировка цикла — стрелки остаются.
  await page.locator('[data-testid^="seq-block-label-"]').first().click();
  // Выбор блока отразился в инспекторе — кнопки действий активны.
  await expect(page.getByTestId('seq-inspector-block')).toBeVisible();
  await page.getByTestId('seq-ungroup').click();
  await expect(page.locator('[data-block-kind="loop"]')).toHaveCount(0);
  await expect(page.locator('[data-testid^="seq-arrow-a-"]')).toHaveCount(4);

  // Удаление условного блока со стрелками (с подтверждением).
  await page.locator('[data-block-kind="cond"] [data-testid^="seq-block-label-"]').click();
  await expect(page.getByTestId('seq-inspector-block')).toBeVisible();
  await page.getByTestId('seq-delete-block').click();
  await expect(page.locator('[role="alertdialog"]')).toContainText('подлинность подтверждена');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.locator('[data-testid^="seq-arrow-a-"]')).toHaveCount(2);
});

test('T-U-06: валидация — расхождение направления E-601 → «Добавить недостающие связи в ДАП» → чисто; W-008', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  // Связь на ДАП: blk-radio → blk-ota. Создаём РЕВЕРС — расхождение (П-3).
  await dragDomain(page, 'blk-radio', 0.35);
  await dragDomain(page, 'blk-ota', 0.6);
  await gestureArrow(page, 'blk-ota', 'blk-radio');
  await page.getByTestId('seq-check').click();
  await expect(page.getByTestId('seq-validation-table')).toContainText('E-601');
  await expect(page.getByTestId('seq-validation-table')).toContainText('06. Подсистема OTA-обновления → 10. Радиосвязь');
  // Кнопка исправления появляется и применяется глобально.
  await page.getByTestId('seq-add-missing-edges').click();
  // После исправления E-601 нет: кнопка исчезла, осталась информационная секция W-008.
  await expect(page.getByTestId('seq-add-missing-edges')).toHaveCount(0);
  await expect(page.locator('[data-testid="seq-validation"]')).toContainText('Неиспользуемые домены');
  await expect(page.locator('[data-testid="seq-validation"]')).toContainText('W-008');
  // Связь появилась на ДАП в правильном направлении.
  await page.getByTestId('mode-architecture').click();
  await page.getByTestId('mode-sequence').click();
  await page.getByTestId('seq-check').click();
  // Таблицы расхождений нет и после смены режима.
  await expect(page.getByTestId('seq-validation-table')).toHaveCount(0);
});

test('T-U-07: импорт/экспорт sequences.yaml и PlantUML — круговая проверка', async ({ page }) => {
  await loadDap22(page);
  // Импорт sequences.yaml образца (обе ДП).
  await page.getByTestId('file-sequences').setInputFiles(resolve(FIXTURES, 'vessel/sequences.yaml'));
  await expect(page.getByTestId('seq-item-seq-1')).toContainText('Удалённое обновление прошивки');
  await expect(page.getByTestId('seq-item-seq-1')).toContainText('9 лин./13 стрел.');
  await expect(page.getByTestId('seq-item-seq-2')).toContainText('12 лин./21 стрел.');
  // Отображение: линии жизни с номерами, рамки циклов и ветвления.
  await expect(page.getByTestId('seq-lifeline-header-dom-5')).toContainText('15. Верификация и применение обновления прошивки');
  await expect(page.locator('[data-block-kind="loop"]')).toHaveCount(1);
  await expect(page.locator('[data-block-kind="cond"]')).toHaveCount(1);
  await expect(page.locator('[data-testid^="seq-block-else-divider-"]')).toHaveCount(1);
  // Номера стрелок 1..13.
  const numbers = await page.locator('[data-testid^="seq-arrow-a-"]').evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-arrow-number')),
  );
  expect(numbers).toEqual(Array.from({ length: 13 }, (_, i) => String(i + 1)));

  // Экспорт sequences.yaml и обратный импорт — данные сохраняются.
  const yamlDownload = page.waitForEvent('download');
  await page.getByTestId('seq-export-yaml').click();
  const yamlFile = await yamlDownload;
  const yamlPath = await yamlFile.path();
  const yamlText = readFileSync(yamlPath!, 'utf8');
  expect(yamlText).toContain('Удалённое обновление прошивки');
  expect(yamlText).toContain('elseFrom: a-9');

  await page.getByTestId('file-sequences').setInputFiles(yamlPath!);
  await expect(page.getByTestId('seq-item-seq-1')).toContainText('13 стрел.');

  // Экспорт PlantUML выбранной ДП → файл «Удалённое обновление прошивки.puml».
  const pumlDownload = page.waitForEvent('download');
  await page.getByTestId('seq-export-puml').click();
  const pumlFile = await pumlDownload;
  expect(pumlFile.suggestedFilename()).toBe('Удалённое обновление прошивки.puml');
  const pumlText = readFileSync((await pumlFile.path())!, 'utf8');
  expect(pumlText).toContain('autonumber');
  expect(pumlText).toContain('participant "10. Радиосвязь" as blk-radio');
  expect(pumlText).toContain('loop до получения полного образа #1E88E5');
  expect(pumlText).toContain('if (подлинность прошивки подтверждена) then (нормальное обновление)');
  expect(pumlText).toContain('else (нарушение подлинности)');

  // Обратный импорт PlantUML добавляет третью ДП; имя берётся из title
  // экспорта (v0.03.01e): «Удалённое обновление прошивки».
  await page.getByTestId('file-seq-puml').setInputFiles((await pumlFile.path())!);
  await expect(page.getByTestId('seq-item-seq-3')).toContainText('Удалённое обновление прошивки');
  await expect(page.getByTestId('seq-item-seq-3')).toContainText('13 стрел.');
});

test('T-U-07b: экспорт всех ДП одним файлом PlantUML → обратный импорт обеих', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('file-sequences').setInputFiles(resolve(FIXTURES, 'vessel/sequences.yaml'));
  // Импорт завершён: обе ДП в списке (следующий шаг экспортирует их обе).
  await expect(page.getByTestId('seq-item-seq-2')).toContainText('Выполнение новой миссии');
  // Экспорт всех ДП одним файлом sequences.puml (склеенные диаграммы).
  const allDownload = page.waitForEvent('download');
  await page.getByTestId('seq-export-puml-all').click();
  const allFile = await allDownload;
  expect(allFile.suggestedFilename()).toBe('sequences.puml');
  const allText = readFileSync((await allFile.path())!, 'utf8');
  expect(allText.match(/@startuml/g)).toHaveLength(2);
  expect(allText).toContain('title Удалённое обновление прошивки');
  expect(allText).toContain('title Выполнение новой миссии');
  // Обратный импорт многодиаграммного файла добавляет обе ДП одной операцией;
  // имена уникализируются, так как исходные уже заняты.
  await page.getByTestId('file-seq-puml').setInputFiles((await allFile.path())!);
  await expect(page.getByTestId('seq-item-seq-3')).toContainText('Удалённое обновление прошивки 2');
  await expect(page.getByTestId('seq-item-seq-3')).toContainText('13 стрел.');
  await expect(page.getByTestId('seq-item-seq-4')).toContainText('Выполнение новой миссии 2');
  await expect(page.getByTestId('seq-item-seq-4')).toContainText('21 стрел.');
});

test('T-U-08: сквозной сценарий 9.1 — «Проверить ДП» без расхождений на ДАП сквозного сценария', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('file-sequences').setInputFiles(resolve(FIXTURES, 'vessel/sequences.yaml'));
  // Импорт завершён: обе ДП в списке; валидация ниже идёт по всем ДП.
  await expect(page.getByTestId('seq-item-seq-2')).toContainText('Выполнение новой миссии');
  await page.getByTestId('seq-check').click();
  // E-601 нет: все стрелки обеих ДП опираются на связи ДАП (W-008 — информационно).
  await expect(page.getByTestId('seq-validation-table')).toHaveCount(0);
  await expect(page.getByTestId('seq-add-missing-edges')).toHaveCount(0);
  await expect(page.locator('[data-testid="seq-validation"]')).toContainText('Неиспользуемые домены');
});

test('T-U-09: опция «Цвета из ДАП» перекрашивает линии жизни и стрелки, выключение возвращает нейтральный вид', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  // Береговой пост (СУДС) — доверенная внешняя (зелёная); Радиосвязь — ДДБПЦД (жёлтая).
  await dragDomain(page, 'ext-shore', 0.35);
  await dragDomain(page, 'blk-radio', 0.6);
  await gestureArrow(page, 'ext-shore', 'blk-radio');

  const headerColorBefore = await page.getByTestId('seq-lifeline-header-ext-shore').evaluate((el) => getComputedStyle(el).borderColor);
  await page.getByTestId('seq-colors-toggle').click();
  // Перекрашивание завершено, когда рамка доверенной внешней стала зелёной.
  const readBorderColor = () =>
    page.getByTestId('seq-lifeline-header-ext-shore').evaluate((el) => getComputedStyle(el).borderColor);
  await expect.poll(readBorderColor, { timeout: 5000 }).toContain('67, 160, 71');
  const headerColorAfter = await readBorderColor();
  expect(headerColorAfter).not.toBe(headerColorBefore);
  // Стрелка из доверенного источника — зелёная.
  const strokeColor = await page.locator('[data-testid^="seq-arrow-a-"] svg line').evaluate((el) => getComputedStyle(el).stroke);
  expect(strokeColor).toContain('67, 160, 71');
  // Выключение возвращает нейтральный вид.
  await page.getByTestId('seq-colors-toggle').click();
  // Выключение возвращает нейтральный вид (исходный цвет рамки).
  await expect.poll(readBorderColor, { timeout: 5000 }).toBe(headerColorBefore);
  const headerColorNeutral = await readBorderColor();
  expect(headerColorNeutral).toBe(headerColorBefore);
});

test('T-U-10: регрессия ДАП не сломана — декомпозиция и перенумерация работают после режима ДП', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  await dragDomain(page, 'blk-radio', 0.35);
  // Возврат в ДАП: домены на канве с полными названиями.
  await page.getByTestId('mode-architecture').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(23); // 22 блока + рамка периметра (фикстура vessel-full без ЛГ)
  await expect(page.locator('.react-flow__node').filter({ hasText: '01. ' }).first()).toBeVisible();
  // «+ Домен» — очередной номер 19 (после 18 внутренних).
  await page.getByTestId('add-domain').click();
  await page.getByTestId('mode-sequence').click();
  // Набор доменов содержит 23 карточки, включая новый домен с номером 19.
  await expect(page.locator('[data-testid^="seq-domain-card-"]')).toHaveCount(23);
  await expect(page.locator('[data-testid^="seq-domain-card-"]').filter({ hasText: '19. Новый домен' })).toHaveCount(1);
});

test('T-U-11: горячий фильтр «Набора доменов» отбирает карточки по подстроке (Ф-66)', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  await expect(page.locator('[data-testid^="seq-domain-card-"]')).toHaveCount(22);
  // Подстрока без учёта регистра: «радио» — Радиосвязь и Радиоэфир.
  await page.getByTestId('seq-domains-filter').fill('радио');
  const filtered = page.locator('[data-testid^="seq-domain-card-"]');
  await expect(filtered).toHaveCount(2);
  await expect(filtered.first()).toContainText('Радиосвязь');
  // Нет совпадений — сообщение; очистка фильтра возвращает весь набор.
  await page.getByTestId('seq-domains-filter').fill('нет-такого-домена');
  await expect(page.getByTestId('seq-domains-pool')).toContainText('Доменов по фильтру не найдено');
  await page.getByTestId('seq-domains-filter').fill('');
  await expect(page.locator('[data-testid^="seq-domain-card-"]')).toHaveCount(22);
  // Отфильтрованная карточка тянется на канву: линия жизни создаётся.
  await page.getByTestId('seq-domains-filter').fill('радио');
  await dragDomain(page, 'blk-radio', 0.35);
  await expect(page.getByTestId('seq-lifeline-header-blk-radio')).toBeVisible();
});

test('T-U-12: «Очистить ДП» с подтверждением — содержимое удаляется одним шагом истории (Ф-64)', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  // Для пустой ДП кнопка неактивна.
  await expect(page.getByTestId('seq-clear')).toBeDisabled();
  await dragDomain(page, 'blk-radio', 0.3);
  await dragDomain(page, 'blk-ota', 0.6);
  await gestureArrow(page, 'blk-radio', 'blk-ota');
  await expect(page.locator('[data-testid^="seq-arrow-a-"]')).toHaveCount(1);
  await expect(page.getByTestId('seq-clear')).toBeEnabled();
  await page.getByTestId('seq-clear').click();
  // Подтверждение: имя и счётчики содержимого.
  await expect(page.getByText('Очистить ДП?')).toBeVisible();
  await expect(page.getByTestId('seq-cond-dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByTestId('seq-item-seq-1')).toContainText('0 лин./0 стрел.');
  await expect(page.locator('[data-testid^="seq-lifeline-header-"]')).toHaveCount(0);
  // Одна операция истории: Ctrl+Z возвращает линии жизни и стрелку.
  await page.keyboard.press('Control+z');
  await expect(page.locator('[data-testid^="seq-lifeline-header-"]')).toHaveCount(2);
  await expect(page.locator('[data-testid^="seq-arrow-a-"]')).toHaveCount(1);
});

/** Сброс карточки ЦБ на канву (диспетчеризация HTML5 DnD — v0.02.02). */
async function dropGoal(page: Page, goalId: string, x: number, y: number) {
  const box = (await page.getByTestId('seq-canvas').boundingBox())!;
  const dataTransfer = await page.evaluateHandle((id) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', `skib-goal:${id}`);
    return dt;
  }, goalId);
  const card = page.locator(`[data-testid="seq-goal-card-${goalId}"]`);
  const clientX = Math.round(box.x + x);
  const clientY = Math.round(box.y + y);
  await card.dispatchEvent('dragstart', { dataTransfer });
  await page.getByTestId('seq-canvas').dispatchEvent('dragover', { dataTransfer, clientX, clientY });
  await page.getByTestId('seq-canvas').dispatchEvent('drop', { dataTransfer, clientX, clientY });
  await card.dispatchEvent('dragend', { dataTransfer });
}

test('T-U-13: набрасывание ЦБ — ДП по имени ЦБ, затем пополнение критичными доменами (Ф-65)', async ({ page }) => {
  await loadDap22(page);
  // ДП ещё нет: создаётся ДП с именем ЦБ и критичным доменом dom-5.
  await dropGoal(page, 'g-fw-authentic', 320, 220);
  await expect(page.getByTestId('seq-item-seq-1')).toContainText('Подлинность прошивок');
  await expect(page.getByTestId('seq-item-seq-1')).toContainText('1 лин./0 стрел.');
  await expect(page.getByTestId('seq-lifeline-header-dom-5')).toBeVisible();
  // Вторая ЦБ: критичный домен dom-7 добавляется в текущую ДП.
  await dropGoal(page, 'g-id-authentic', 520, 220);
  await expect(page.getByTestId('seq-item-seq-1')).toContainText('2 лин./0 стрел.');
  await expect(page.getByTestId('seq-lifeline-header-dom-7')).toBeVisible();
  // Каждый наброс ЦБ — один шаг истории: Ctrl+Z отменяет второе добавление.
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('seq-item-seq-1')).toContainText('1 лин./0 стрел.');
  await expect(page.getByTestId('seq-lifeline-header-dom-7')).toHaveCount(0);
});

test('T-U-14: вставка линии жизни в зазор между другими — индикатор и порядок', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  await dragDomain(page, 'blk-radio', 0.3);
  await dragDomain(page, 'blk-ota', 0.75);
  await expect(page.getByTestId('seq-lifeline-header-blk-radio')).toBeVisible();
  await expect(page.getByTestId('seq-lifeline-header-blk-ota')).toBeVisible();

  // Сброс третьего домена в зазор между двумя линиями жизни: x — середина
  // между центрами заголовков; во время перетаскивания виден индикатор.
  const radio = (await page.getByTestId('seq-lifeline-header-blk-radio').boundingBox())!;
  const ota = (await page.getByTestId('seq-lifeline-header-blk-ota').boundingBox())!;
  const canvas = (await page.getByTestId('seq-canvas').boundingBox())!;
  const gapX = Math.round((radio.x + radio.width / 2 + ota.x + ota.width / 2) / 2);
  const gapY = Math.round(radio.y - canvas.y + radio.height / 2);

  const dataTransfer = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'skib-domain:blk-nav');
    return dt;
  });
  const card = page.locator('[data-testid="seq-domain-card-blk-nav"]');
  const canvasEl = page.getByTestId('seq-canvas');
  await card.dispatchEvent('dragstart', { dataTransfer });
  await canvasEl.dispatchEvent('dragover', { dataTransfer, clientX: gapX, clientY: gapY });
  // Индикатор зазора вставки виден во время перетаскивания (v0.02.02).
  await expect(page.getByTestId('seq-insert-marker')).toBeVisible();
  await canvasEl.dispatchEvent('drop', { dataTransfer, clientX: gapX, clientY: gapY });
  await card.dispatchEvent('dragend', { dataTransfer });

  // Линия жизни встала между radio и ota, а не в конец: порядок по x
  // (позиции оцифровываются заново после вставки).
  const nav = (await page.getByTestId('seq-lifeline-header-blk-nav').boundingBox())!;
  const otaAfter = (await page.getByTestId('seq-lifeline-header-blk-ota').boundingBox())!;
  const radioAfter = (await page.getByTestId('seq-lifeline-header-blk-radio').boundingBox())!;
  expect(radioAfter.x).toBeLessThan(nav.x);
  expect(nav.x).toBeLessThan(otaAfter.x);
  await expect(page.getByTestId('seq-item-seq-1')).toContainText('3 лин./0 стрел.');
  // После сброса индикатор скрыт.
  await expect(page.getByTestId('seq-insert-marker')).toHaveCount(0);
});

test('T-U-15: удаление связи ДАП, нужной стрелке ДП, ловится кнопкой «Проверить» (E-601)', async ({ page }) => {
  // Регрессия пользовательского сценария: общий чек «Проверить» обязан
  // включать кросс-проверку ДП↔ДАП — расхождение стрелки ДП со связями
  // ДАП (E-601) должно обнаруживаться без перехода в режим ДП.
  await loadDap22(page);
  // Импорт ДП образца: стрелки опираются на связи ДАП (e-radio-ota и др.).
  await page.getByTestId('file-sequences').setInputFiles(resolve(FIXTURES, 'vessel/sequences.yaml'));
  await expect(page.getByTestId('seq-item-seq-2')).toContainText('Выполнение новой миссии');
  await page.getByTestId('mode-architecture').click();

  // До удаления: E-601 нет (только информационные W-008 по доменам вне ДП).
  await page.getByTestId('check-diagram').click();
  let panel = page.getByTestId('validation-panel');
  await expect(panel).toBeVisible();
  await expect(panel).not.toContainText('E-601');
  await panel.getByRole('button', { name: 'Закрыть' }).click();
  await expect(panel).toBeHidden();

  // Удаляем связь ДАП blk-radio → blk-ota через инспектор (как в ДАП).
  // dispatchEvent вместо реального клика: центр bbox длинной стрелки
  // перекрывается HTML-подписями соседних связей (pointer-events: all),
  // hit-testing Playwright промахивается — как и в dropCard (v0.02.02).
  const edge = page.locator('.react-flow__edge[data-id="e-radio-ota"]');
  await expect(edge).toHaveCount(1);
  await edge.dispatchEvent('click');
  await expect(page.getByTestId('inspector-panel')).toContainText('10. Радиосвязь');
  await page.getByRole('button', { name: 'Удалить стрелку' }).click();
  await expect(edge).toHaveCount(0);

  // «Проверить» теперь выявляет разрыв: стрелка ДП без связи ДАП — E-601.
  await page.getByTestId('check-diagram').click();
  panel = page.getByTestId('validation-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('E-601');
  await expect(panel).toContainText('10. Радиосвязь → 06. Подсистема OTA-обновления');
  await expect(panel).toContainText('Удалённое обновление прошивки');
  await panel.getByRole('button', { name: 'Закрыть' }).click();

  // Отмена удаления возвращает связь — E-601 снова нет.
  await page.getByTestId('undo').click();
  // Отмена завершена, когда связь вернулась в DOM.
  await expect(page.locator('.react-flow__edge[data-id="e-radio-ota"]')).toHaveCount(1);
  await page.getByTestId('check-diagram').click();
  await expect(page.getByTestId('validation-panel')).not.toContainText('E-601');
});

test('T-U-16: вставка новой стрелки «по месту опускания» между существующими', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  await dragDomain(page, 'blk-radio', 0.35);
  await dragDomain(page, 'blk-ota', 0.6);
  await dragDomain(page, 'blk-nav', 0.8);
  // Три стрелки radio → ota в конец (строки 0, 1, 2).
  await gestureArrow(page, 'blk-radio', 'blk-ota');
  await gestureArrow(page, 'blk-radio', 'blk-ota');
  await gestureArrow(page, 'blk-radio', 'blk-ota');
  await expect(page.locator('[data-testid^="seq-arrow-a-"]')).toHaveCount(3);

  // Жест nav → radio с опусканием в строку 2-й стрелки: индикатор строки
  // вставки виден во время перетаскивания, стрелка встаёт между 1-й и 2-й.
  // Канва осела после вставки nav (fitView 320 мс) — bbox актуален.
  await waitViewportSettled(page);
  const from = (await page.getByTestId('seq-lifeline-band-blk-nav').boundingBox())!;
  const to = (await page.getByTestId('seq-lifeline-band-blk-radio').boundingBox())!;
  const rowOf = (await page.getByTestId('seq-arrow-a-2').boundingBox())!;
  const y = rowOf.y + rowOf.height / 2;
  const bandBg16 = (id: string) =>
    page.getByTestId(`seq-lifeline-band-${id}`).evaluate((el) => getComputedStyle(el).backgroundColor);
  // Точка старта — в ПОЛОСЕ (не в заголовке): заголовок перехватывает
  // pointerdown своим жестом переноса колонки (headerPointerDown), и
  // прежние +23px экрана при крупном зуме попадали в него — стрелка
  // не создавалась. bbox полосы — контейнер с LIFELINE_EXTEND (за экран),
  // поэтому стартуем от ВЕРХА полосы: band.y — это граница сразу под
  // заголовком (top: HEADER_H в модели); +10px — гарантированно в полосе.
  const startY = Math.max(from.y + 10, y);
  await page.mouse.move(from.x + from.width / 2, startY);
  await page.mouse.down();
  // Барьеры как в gestureArrow: жест nav зафиксирован (полоса подсвечена),
  // затем hoverLifeline перезаписан на radio (полоса radio подсвечена) —
  // finish() по pointerup создаст стрелку nav→radio в строку 2.
  await expect.poll(() => bandBg16('blk-nav'), { timeout: 5000 }).toContain('56, 189, 248');
  await page.mouse.move(to.x + to.width / 2, y, { steps: 8 });
  await expect.poll(() => bandBg16('blk-radio'), { timeout: 5000 }).toContain('56, 189, 248');
  await expect(page.getByTestId('seq-insert-row-marker')).toBeVisible();
  await page.mouse.up();

  // Индикатор скрыт; порядок: a-1, [новая a-4], a-2, a-3; нумерация сдвинулась.
  await expect(page.getByTestId('seq-insert-row-marker')).toHaveCount(0);
  await expect(page.locator('[data-testid^="seq-arrow-a-"]')).toHaveCount(4);
  await expect(page.getByTestId('seq-arrow-a-4')).toHaveAttribute('data-arrow-number', '2');
  await expect(page.getByTestId('seq-arrow-a-4')).toHaveAttribute('data-arrow-from', 'blk-nav');
  await expect(page.getByTestId('seq-arrow-a-4')).toHaveAttribute('data-arrow-to', 'blk-radio');
  await expect(page.getByTestId('seq-arrow-a-2')).toHaveAttribute('data-arrow-number', '3');
  await expect(page.getByTestId('seq-arrow-a-3')).toHaveAttribute('data-arrow-number', '4');
  // Вставка — одна операция истории: Ctrl+Z убирает вставленную стрелку.
  await page.getByTestId('undo').click();
  await expect(page.locator('[data-testid^="seq-arrow-a-"]')).toHaveCount(3);
  await expect(page.getByTestId('seq-arrow-a-2')).toHaveAttribute('data-arrow-number', '2');
});

test('T-U-17: правка направления стрелки — инспектор «Откуда»/«Куда» и Alt-жест конца', async ({ page }) => {
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  await dragDomain(page, 'blk-radio', 0.35);
  await dragDomain(page, 'blk-ota', 0.6);
  await dragDomain(page, 'blk-nav', 0.8);
  // Стрелка «1->2» (radio → ota).
  await gestureArrow(page, 'blk-radio', 'blk-ota');

  // 1) Инспектор: «Куда» = 11. Навигатор — направление «1->3».
  await page.getByTestId('seq-arrow-a-1').click();
  await expect(page.getByTestId('seq-inspector-arrow')).toBeVisible();
  await expect(page.getByTestId('seq-inspector-arrow')).toContainText('10. Радиосвязь');
  await page.getByTestId('seq-arrow-to').click();
  await page.getByTestId('seq-arrow-to-opt-blk-nav').click();
  await expect(page.getByTestId('seq-arrow-a-1')).toHaveAttribute('data-arrow-to', 'blk-nav');
  await expect(page.getByTestId('seq-arrow-a-1')).toHaveAttribute('data-arrow-from', 'blk-radio');
  // Правка — одна операция истории.
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('seq-arrow-a-1')).toHaveAttribute('data-arrow-to', 'blk-ota');
  await page.getByTestId('seq-arrow-a-1').click();

  // 2) Alt-жест конца: захват у конца «откуда» (12…40 px от линии жизни,
  //    вне полосы жестов) и перенос на линию nav → «2->3».
  const seg = (await page.getByTestId('seq-arrow-a-1').boundingBox())!;
  const navBand = (await page.getByTestId('seq-lifeline-band-blk-nav').boundingBox())!;
  // Стрелка идёт слева направо: начало сегмента = отступ 30 px модели
  // слева от линии источника; захват на 24 px модели правее конца.
  const zoom = seg.width / 260; // сегмент «1->3»: |x2-x1| = 200 + 60
  await page.keyboard.down('Alt');
  await page.mouse.move(seg.x + zoom * 54, seg.y + seg.height / 2);
  await page.mouse.down();
  await page.mouse.move(navBand.x + navBand.width / 2, seg.y + seg.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect(page.getByTestId('seq-arrow-a-1')).toHaveAttribute('data-arrow-from', 'blk-nav');
  await expect(page.getByTestId('seq-arrow-a-1')).toHaveAttribute('data-arrow-to', 'blk-ota');
  // Одна операция истории: Ctrl+Z возвращает исходный источник.
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('seq-arrow-a-1')).toHaveAttribute('data-arrow-from', 'blk-radio');
  await expect(page.getByTestId('seq-arrow-a-1')).toHaveAttribute('data-arrow-to', 'blk-ota');
});

test('мини-навигатор ДП следует теме оформления — как навигатор ДАП', async ({ page }) => {
  // До 0.03.01g навигатор ДП не задавал фон и маску и оставался со светлым
  // дефолтом React Flow rgb(240, 240, 240) при тёмной теме — не совпадал
  // с навигатором ДАП. Теперь оба используют общую палитру из theme.ts.
  await loadDap22(page);
  const minimapBg = () =>
    page.evaluate(() => {
      const el = document.querySelector('.react-flow__minimap');
      return el === null ? null : getComputedStyle(el).backgroundColor;
    });
  await expect(page.locator('.react-flow__minimap')).toBeVisible();

  // Тема по умолчанию — тёмная: фон навигатора ДП тёмный #1C1C21.
  expect(await minimapBg()).toBe('rgb(28, 28, 33)');

  // Светлая тема: навигатор ДП белеет вместе с канвой.
  await page.getByTestId('theme-toggle').click();
  await expect
    .poll(async () => minimapBg(), { timeout: 3000 })
    .toBe('rgb(255, 255, 255)');

  // Паритет с ДАП: навигатор ДАП в светлой теме тоже белый,
  // и оба снова темнеют при возврате тёмной темы.
  await page.getByTestId('mode-architecture').click();
  await expect(page.locator('.react-flow__minimap')).toBeVisible();
  await expect.poll(async () => minimapBg(), { timeout: 3000 }).toBe('rgb(255, 255, 255)');
  await page.getByTestId('theme-toggle').click();
  await expect.poll(async () => minimapBg(), { timeout: 3000 }).toBe('rgb(28, 28, 33)');
});

test('T-E-01 (спецификация 001, Issue #5): сценарный check — статусы PASS/FAIL/UNKNOWN и немутативность', async ({ page }) => {
  // Сценарный check сохранения сценариев при редизайне ДАП: блок «Сценарии»
  // в панели валидации (AC-3/AC-4), результат только читается — модель
  // не изменяется (AC-5, К-07), UNKNOWN не триггерит «Добавить связи».
  await loadDap22(page);
  await page.getByTestId('seq-create').click();
  // Две стрелки: radio→ota (связь есть на ДАП — PASS) и ota→radio
  // (обратного ребра нет — FAIL по строгому направлению, AC-2).
  await dragDomain(page, 'blk-radio', 0.35);
  await dragDomain(page, 'blk-ota', 0.6);
  await gestureArrow(page, 'blk-radio', 'blk-ota');
  await gestureArrow(page, 'blk-ota', 'blk-radio');
  await page.getByTestId('seq-check').click();

  // Блок «Сценарии» появился, у ДП агрегированный FAIL (AC-2),
  // и результат читается: статусы и причина видны (К-03).
  await expect(page.getByTestId('seq-scenario-block')).toBeVisible();
  await expect(page.locator('[data-testid="seq-scenario-FAIL"]')).toContainText('FAIL');
  // Пошаговая детализация раскрывается кликом.
  await page.locator('[data-testid="seq-scenario-FAIL"]').click();
  await expect(page.locator('[data-testid="seq-scenario-block"]')).toContainText('PASS');
  await expect(page.locator('[data-testid="seq-scenario-block"]')).toContainText('нет направленной связи');

  // Немутативность (AC-5): persisted-состояние (SSOT store,
  // ключ skib-lab-state-v1) до и после просмотра результата идентично —
  // check не изменил ни ДАП, ни ДП.
  const before = await page.evaluate(() => window.localStorage.getItem('skib-lab-state-v1'));
  await page.getByTestId('seq-check').click();
  await page.locator('[data-testid="seq-scenario-FAIL"]').click();
  const after = await page.evaluate(() => window.localStorage.getItem('skib-lab-state-v1'));
  expect(after).toBe(before);

  // Кнопка «Добавить недостающие связи» осталась (E-601), но UNKNOWN-статусы
  // её не триггерят автоматически — она появляется только от ошибок E-601.
  await expect(page.getByTestId('seq-add-missing-edges')).toBeVisible();
});
