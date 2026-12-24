/**
 * Тесты геометрии вертикальной группы левой панели (Issue #56, v0.03.02r):
 * сворачивание/разворачивание секций Пул/Цели через чистые функции
 * sectionLayout.ts. Проверяют матрицу четырёх комбинаций Pool×Goals,
 * восстановление размеров после drag-сворачивания (застревание на minSize),
 * опустошение поглотителя под развёрнутой секцией и инвариант суммы = 100.
 */

import { describe, expect, it } from 'vitest';
import {
  collapseSectionLayout,
  expandSectionLayout,
  isSectionCollapsed,
  SECTION_COLLAPSED_SIZE,
  SECTION_DEFAULT_SIZE,
  type LeftLayout,
} from '@/ui/sectionLayout';

/** Инвариант Issue #56: сумма размеров группы всегда 100. */
function expectSum100(layout: LeftLayout): void {
  expect(layout[0] + layout[1] + layout[2]).toBeCloseTo(100, 6);
}

describe('sectionLayout: isSectionCollapsed', () => {
  it('распознаёт свёрнутую секцию по высоте заголовка (с допуском)', () => {
    expect(isSectionCollapsed('pool', SECTION_COLLAPSED_SIZE.pool)).toBe(true);
    expect(isSectionCollapsed('goals', SECTION_COLLAPSED_SIZE.goals + 0.4)).toBe(true);
    expect(isSectionCollapsed('pool', SECTION_COLLAPSED_SIZE.pool + 1)).toBe(false);
    expect(isSectionCollapsed('goals', SECTION_DEFAULT_SIZE.goals)).toBe(false);
  });
});

describe('sectionLayout: collapseSectionLayout — матрица четырёх комбинаций', () => {
  it('P+G+ → P−G+: место свёрнутого Пула отдаётся секции целей', () => {
    const next = collapseSectionLayout([52, 48, 0], 'pool');
    expect(next).toEqual([10, 90, 0]);
    expectSum100(next);
  });

  it('P+G+ → P+G−: место свёрнутых Целей отдаётся Пулу (не пустоте)', () => {
    const next = collapseSectionLayout([52, 48, 0], 'goals');
    expect(next).toEqual([92, 8, 0]);
    expectSum100(next);
  });

  it('P−G+ → P−G−: при свёрнутом Пуле место забирает поглотитель', () => {
    const next = collapseSectionLayout([10, 90, 0], 'goals');
    expect(next).toEqual([10, 8, 82]);
    expectSum100(next);
  });

  it('P+G− → P−G−: при свёрнутых Целях место забирает поглотитель', () => {
    const next = collapseSectionLayout([92, 8, 0], 'pool');
    expect(next).toEqual([10, 8, 82]);
    expectSum100(next);
  });

  it('идемпотентно: повторное сворачивание свёрнутой секции ничего не меняет', () => {
    expect(collapseSectionLayout([10, 90, 0], 'pool')).toEqual([10, 90, 0]);
    expect(collapseSectionLayout([10, 8, 82], 'goals')).toEqual([10, 8, 82]);
    expect(collapseSectionLayout([10, 8, 82], 'pool')).toEqual([10, 8, 82]);
  });
});

describe('sectionLayout: expandSectionLayout — разворот без застревания', () => {
  it('P−G+ ← разворот Пула возвращает дефолтный сплит 52/48', () => {
    const next = expandSectionLayout([10, 90, 0], 'pool', SECTION_DEFAULT_SIZE.pool);
    expect(next).toEqual([52, 48, 0]);
    expectSum100(next);
  });

  it('P+G− ← разворот Целей после drag-сворачивания (P1: было застревание на 8%)', () => {
    const next = expandSectionLayout([92, 8, 0], 'goals', SECTION_DEFAULT_SIZE.goals);
    expect(next).toEqual([52, 48, 0]);
    expectSum100(next);
  });

  it('P+G− ← разворот Целей на произвольный target 70', () => {
    const next = expandSectionLayout([92, 8, 0], 'goals', 70);
    expect(next).toEqual([30, 70, 0]);
    expectSum100(next);
  });

  it('P−G− ← разворот Целей забирает весь остаток поглотителя (P2: было 80% пустоты)', () => {
    const next = expandSectionLayout([10, 8, 82], 'goals', SECTION_DEFAULT_SIZE.goals);
    expect(next).toEqual([10, 90, 0]);
    expectSum100(next);
  });

  it('P−G− ← разворот Пула забирает весь остаток поглотителя', () => {
    const next = expandSectionLayout([10, 8, 82], 'pool', SECTION_DEFAULT_SIZE.pool);
    expect(next).toEqual([92, 8, 0]);
    expectSum100(next);
  });

  it('лечит застарелое состояние [52, 8, 40] (v0.03.02p): поглотитель обнуляется', () => {
    const next = expandSectionLayout([52, 8, 40], 'goals', SECTION_DEFAULT_SIZE.goals);
    expect(next).toEqual([52, 48, 0]);
    expectSum100(next);
  });

  it('сосед не опускается ниже высоты своего заголовка', () => {
    // Цели хотят 90, но Пул не может отдать больше 92−10.
    const next = expandSectionLayout([92, 8, 0], 'goals', 90);
    expect(next[0]).toBeGreaterThanOrEqual(SECTION_COLLAPSED_SIZE.pool);
    expectSum100(next);
    expect(next[1]).toBeCloseTo(90, 6);
  });

  it('идемпотентно: разворот развёрнутой секции без пустоты ничего не меняет', () => {
    expect(expandSectionLayout([52, 48, 0], 'goals', 48)).toEqual([52, 48, 0]);
    expect(expandSectionLayout([52, 48, 0], 'pool', 52)).toEqual([52, 48, 0]);
  });
});

describe('sectionLayout: инварианты на случайных путях toggle', () => {
  it('любая последовательность collapse/expand сохраняет сумму 100 и не оставляет пустоту под развёрнутой секцией', () => {
    const states: LeftLayout[] = [
      [52, 48, 0],
      [10, 90, 0],
      [92, 8, 0],
      [10, 8, 82],
      [70, 30, 0],
    ];
    for (const start of states) {
      for (const id of ['pool', 'goals'] as const) {
        const collapsed = collapseSectionLayout([...start] as LeftLayout, id);
        expectSum100(collapsed);
        // Разворот после сворачивания возвращает секцию не ниже заголовка
        // и не оставляет поглотитель под развёрнутой секцией, когда сосед
        // тоже развёрнут.
        const expanded = expandSectionLayout(collapsed, id, SECTION_DEFAULT_SIZE[id]);
        expectSum100(expanded);
        if (!isSectionCollapsed(id === 'pool' ? 'goals' : 'pool', expanded[id === 'pool' ? 1 : 0])) {
          expect(expanded[2]).toBeCloseTo(0, 6);
        }
        // Обратный путь: expand → collapse → expand стабилен.
        const recollapsed = collapseSectionLayout(expanded, id);
        expectSum100(recollapsed);
        const reexpanded = expandSectionLayout(recollapsed, id, SECTION_DEFAULT_SIZE[id]);
        expectSum100(reexpanded);
      }
    }
  });
});
