/**
 * Общие event-driven ожидания для E2E ( Finding Б-2, Issue #66):
 * замена фиксированных waitForTimeout на проверки реального состояния.
 *
 * Принципы (классификация Issue #66):
 * 1. Дебаунс автосохранения (300 мс, Ф-22) — ждать не «паузу», а сам факт
 *    записи в localStorage: JSON изменился и распарсился.
 * 2. Анимация viewport (setCenter/setViewport/fitView, 420/320 мс) —
 *    ждать стабилизации transform канвы: два последовательных замера
 *    идентичны (кадр после последнего keyframe).
 * 3. Оседание компоновки (fitView после монтирования, пересборка
 *    раскладки) — ждать стабилизации boundingBox целевого элемента.
 *
 * Ни одно ожидание не подменяет проверку увеличенным timeout: все
 * последующие assertions остаются прежней строгости.
 */

import { expect, type Locator, type Page } from '@playwright/test';

/** Ключ автосохранения проекта (Ф-22, projectStore). */
const STORAGE_KEY = 'skib-lab-state-v1';

/**
 * Дождаться, когда автосохранение записало ПОСЛЕДНЕЕ состояние проекта
 * в localStorage. Проверяется сам факт записи (не тайминг): значение
 * распарсилось и стабильно. Ключевой момент — интервал опроса 350 мс
 * БОЛЬШЕ окна дебаунса (300 мс, Ф-22): любой отложенный к моменту вызова
 * таймер записи успевает сработать МЕЖДУ двумя замерами, поэтому «два
 * идентичных чтения подряд» невозможно проскочить по незаписанному
 * старому значению — запись Debounce-а либо уже видна в первом замере,
 * либо меняет второй. Дальнейшие действия (reload, чтение модели)
 * видят актуальные данные.
 */
export async function waitAutosaveSaved(page: Page): Promise<void> {
  let prev: string | null = null;
  await expect
    .poll(
      async () => {
        const raw = await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);
        if (raw === null) return 'pending';
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          return 'invalid';
        }
        const serialized = JSON.stringify(parsed);
        const stable = prev !== null && serialized === prev;
        prev = serialized;
        return stable ? 'saved' : 'written';
      },
      { timeout: 5000, intervals: [350] },
    )
    .toBe('saved');
}

/**
 * Дождаться завершения анимации viewport канвы (setCenter/setViewport/
 * fitView — 420 мс; fitView ДП — 320 мс). Стиль .react-flow__viewport
 * меняется в каждом кадре анимации: два одинаковых последовательных
 * замера означают, что transform устоялся. Замер «до» для сравнения
 * вида нужно делать ПОСЛЕ этого ожидания.
 */
export async function waitViewportSettled(page: Page): Promise<void> {
  const viewport = page.locator('.react-flow__viewport');
  let prev: string | null = null;
  await expect
    .poll(
      async () => {
        const cur = (await viewport.getAttribute('style')) ?? '';
        const stable = prev !== null && cur === prev;
        prev = cur;
        return stable;
      },
      { timeout: 5000, intervals: [120, 240] },
    )
    .toBe(true);
}

/**
 * Дождаться, когда boundingBox элемента перестал меняться (канва
 * дособирается: fitView после монтирования, пересборка раскладки,
 * анимация свёртывания). Оседание = два идентичных замера подряд;
 * появление/исчезновение элемента не маскируется: null-замер просто
 * продолжает poll.
 */
export async function waitBoxSettled(locator: Locator, timeout = 8000): Promise<void> {
  let prev: string | null = null;
  await expect
    .poll(
      async () => {
        const box = await locator.boundingBox();
        const cur = box === null ? 'null' : JSON.stringify(box);
        const stable = prev !== null && cur === prev;
        prev = cur;
        return stable;
      },
      { timeout, intervals: [150, 300] },
    )
    .toBe(true);
}
