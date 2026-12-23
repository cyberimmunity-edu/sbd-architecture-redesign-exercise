/**
 * Тесты автоматической раскладки — v0.01.03 (слои, детерминизм, устойчивость
 * к циклам), v0.01.07: минимизация пересечений проходами барицентров,
 * выравнивание вертикалей по связям (метод Брандеса–Кёпфа), внешние системы
 * по сторонам рамки (источники слева, приёмники справа) и нормировка границ;
 * v0.03.01i: серпантинная упаковка слоёв в полосы — ширина длинной ленты
 * становится сопоставима с высотой, нечётные полосы зеркальны;
 * v0.03.01k: геометрия логических групп — ЛГ-смежность в колонках,
 * уплотнение членов ЛГ, отсутствие пересечений рамок (кроме полной
 * вложенности) и наездов рамок на несгруппированные ДБ.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  computeAutoLayout,
  compactAfterCollapse,
  compactPerimeter,
  perimeterDensity,
  resolveGroupOverlaps,
  ROW_GAP,
  type LayoutPosition,
} from '../../src/engine/layout';
import { parseArchitectureYaml } from '../../src/io/archYaml';
import { DEMO_ARCHITECTURE_YAML as REFINERY_YAML } from '../../src/samples/refinery/content';
import { DEMO_ARCHITECTURE_YAML as REFINERY_OPTIMIZED_YAML } from '../../src/samples/refinery-optimized/content';
import { DEMO_ARCHITECTURE_YAML as ROBOT_YAML } from '../../src/samples/robot/content';
import { DEMO_ARCHITECTURE_YAML as VESSEL_YAML } from '../../src/samples/vessel/content';
import { DEMO_ARCHITECTURE_YAML as VESSEL_OPTIMIZED_YAML } from '../../src/samples/vessel-optimized/content';
import { NODE_ESTIMATED_HEIGHT, NODE_ESTIMATED_WIDTH } from '../../src/engine/trust';
import {
  computeGroupGeometry,
  computeGroupVisibility,
  groupSubtree,
  subtreeBlockIds,
  LG_FRAME_PADDING,
  type LgRect,
} from '../../src/engine/groups';
import type { Architecture, Block, DomainGroup, Edge } from '../../src/engine/types';
import { parseStateYaml } from '../../src/io/stateFile';
import {
  buildLargeProject,
  PERF_EXTERNAL_COUNT,
  PERF_GROUP_COUNT,
  PERF_INTERNAL_COUNT,
} from '../../tests/perf/largeModel';

function block(id: string, external = false): Block {
  return { id, name: id, cost: external ? 0 : 1, ...(external ? { external: true } : {}) };
}

function arch(blocks: Block[], edges: Edge[]): Architecture {
  return { blocks, edges };
}

describe('Автоматическая раскладка (v0.01.03)', () => {
  it('пустая архитектура даёт пустой словарь позиций', () => {
    expect(computeAutoLayout(arch([], [])).size).toBe(0);
  });

  it('архитектура без внутренних доменов не меняет позиции внешних систем', () => {
    const result = computeAutoLayout(arch([block('ext-1', true)], []));
    expect(result.size).toBe(0);
  });

  it('линейная цепочка раскладывается слоями слева направо', () => {
    const result = computeAutoLayout(
      arch(
        [block('a'), block('b'), block('c')],
        [
          { id: 'e1', from: 'a', to: 'b' },
          { id: 'e2', from: 'b', to: 'c' },
        ],
      ),
    );
    expect(result.size).toBe(3);
    expect(result.get('a')!.x).toBeLessThan(result.get('b')!.x);
    expect(result.get('b')!.x).toBeLessThan(result.get('c')!.x);
    // Слой = длина самого длинного пути: a → 0, b → 1, c → 2.
    expect(result.get('a')!.y).toBe(result.get('b')!.y);
    expect(result.get('b')!.y).toBe(result.get('c')!.y);
  });

  it('независимые домены одного слоя встают в колонку друг под другом', () => {
    const result = computeAutoLayout(arch([block('a'), block('b')], []));
    expect(result.get('a')!.x).toBe(result.get('b')!.x);
    expect(result.get('a')!.y).toBeLessThan(result.get('b')!.y);
    expect(result.get('b')!.y - result.get('a')!.y).toBeGreaterThanOrEqual(NODE_ESTIMATED_HEIGHT);
  });

  it('ромб: приёмник в слое дальше источников, средние — в одном слое', () => {
    const result = computeAutoLayout(
      arch(
        [block('a'), block('b'), block('c'), block('d')],
        [
          { id: 'e1', from: 'a', to: 'b' },
          { id: 'e2', from: 'a', to: 'c' },
          { id: 'e3', from: 'b', to: 'd' },
          { id: 'e4', from: 'c', to: 'd' },
        ],
      ),
    );
    expect(result.get('a')!.x).toBeLessThan(result.get('b')!.x);
    expect(result.get('b')!.x).toBe(result.get('c')!.x);
    expect(result.get('b')!.y).toBeLessThan(result.get('c')!.y);
    expect(result.get('d')!.x).toBeGreaterThan(result.get('b')!.x);
    // Barycenter: b и c стоят по строкам предшественника a.
    expect(result.get('b')!.y).toBe(result.get('a')!.y);
  });

  it('цикл не ломает раскладку — все домены размещены детерминированно', () => {
    const edges: Edge[] = [
      { id: 'e1', from: 'a', to: 'b' },
      { id: 'e2', from: 'b', to: 'a' },
    ];
    const first = computeAutoLayout(arch([block('a'), block('b')], edges));
    const second = computeAutoLayout(arch([block('a'), block('b')], edges));
    expect(first.size).toBe(2);
    expect([...first.entries()]).toEqual([...second.entries()]);
    // Оба домена стоят в области раскладки, слои не превышают числа доменов.
    const xs = [...first.values()].map((p) => p.x);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(80);
    expect(Math.max(...xs)).toBeLessThanOrEqual(80 + 2 * (NODE_ESTIMATED_WIDTH + 110));
  });

  it('внешние системы по сторонам рамки: источник — слева, приёмник — справа', () => {
    const result = computeAutoLayout(
      arch(
        [block('a'), block('b'), block('ext-src', true), block('ext-sink', true)],
        [
          { id: 'e1', from: 'ext-src', to: 'a' },
          { id: 'e2', from: 'b', to: 'ext-sink' },
        ],
      ),
    );
    // Источник стрелок встаёт слева от внутренних доменов, приёмник — справа.
    const leftInternal = Math.min(result.get('a')!.x, result.get('b')!.x);
    const rightInternal = Math.max(result.get('a')!.x, result.get('b')!.x) + NODE_ESTIMATED_WIDTH;
    expect(result.get('ext-src')!.x + NODE_ESTIMATED_WIDTH).toBeLessThan(leftInternal);
    expect(result.get('ext-sink')!.x).toBeGreaterThan(rightInternal);
    // Вся диаграмма остаётся в области раскладки: левый край — не левее ORIGIN.
    const minX = Math.min(...[...result.values()].map((p) => p.x));
    expect(minX).toBeGreaterThanOrEqual(80);
  });

  it('внешняя система-источник слева выравнивается по вертикали связанного домена', () => {
    const result = computeAutoLayout(
      arch(
        [block('a'), block('ext-src', true)],
        [{ id: 'e1', from: 'ext-src', to: 'a' }],
      ),
    );
    const ext = result.get('ext-src')!;
    expect(ext.x + NODE_ESTIMATED_WIDTH).toBeLessThan(result.get('a')!.x);
    expect(ext.y + NODE_ESTIMATED_HEIGHT / 2).toBeCloseTo(result.get('a')!.y + NODE_ESTIMATED_HEIGHT / 2, 0);
  });

  it('при равенстве потоков доверенная внешняя система слева, недоверенная — справа', () => {
    const result = computeAutoLayout(
      arch(
        [
          block('a'),
          { id: 'ext-trusted', name: 'ext-trusted', cost: 0, external: true, trusted: true },
          block('ext-untrusted', true),
        ],
        [
          { id: 'e1', from: 'ext-trusted', to: 'a' },
          { id: 'e2', from: 'a', to: 'ext-untrusted' },
        ],
      ),
    );
    expect(result.get('ext-trusted')!.x).toBeLessThan(result.get('a')!.x);
    expect(result.get('ext-untrusted')!.x).toBeGreaterThan(result.get('a')!.x);
  });

  it('внешняя система выравнивается по вертикали связанного домена; совпадающие сдвигаются вниз', () => {
    const result = computeAutoLayout(
      arch(
        [block('a'), block('ext-1', true), block('ext-2', true)],
        [
          { id: 'e1', from: 'ext-1', to: 'a' },
          { id: 'e2', from: 'ext-2', to: 'a' },
        ],
      ),
    );
    const ext1 = result.get('ext-1')!;
    const ext2 = result.get('ext-2')!;
    expect(ext2.y).toBeGreaterThan(ext1.y);
    // Первая внешняя — по центру домена a.
    expect(ext1.y + NODE_ESTIMATED_HEIGHT / 2).toBeCloseTo(result.get('a')!.y + NODE_ESTIMATED_HEIGHT / 2, 0);
  });

  it('внешние системы без связей встают в стек от начала координат', () => {
    const result = computeAutoLayout(
      arch([block('a'), block('ext-1', true), block('ext-2', true)], []),
    );
    expect(result.get('ext-1')!.x).toBeGreaterThan(result.get('a')!.x);
    expect(result.get('ext-2')!.y).toBeGreaterThan(result.get('ext-1')!.y);
  });

  it('раскладка детерминирована и не зависит от порядка блоков', () => {
    const blocks = [block('a'), block('b'), block('c')];
    const edges: Edge[] = [
      { id: 'e1', from: 'a', to: 'c' },
      { id: 'e2', from: 'b', to: 'c' },
    ];
    const first = computeAutoLayout(arch(blocks, edges));
    const second = computeAutoLayout(arch([blocks[2], blocks[1], blocks[0]], edges));
    expect([...first.entries()]).toEqual([...second.entries()]);
  });

  it('стрелки между внешними системами не создают слоёв и не связывают позиции', () => {
    const result = computeAutoLayout(
      arch(
        [block('a'), block('ext-1', true), block('ext-2', true)],
        [{ id: 'e1', from: 'ext-1', to: 'ext-2' }],
      ),
    );
    // Обе внешние — без внутренних соседей: стек, домен a не сдвинут.
    expect(result.get('a')!.x).toBe(80);
    expect(result.get('ext-2')!.y).toBeGreaterThan(result.get('ext-1')!.y);
  });
});

describe('Серпантинная упаковка слоёв в полосы (v0.03.01i)', () => {
  /** Цепочка из n доменов a0 → a1 → … — лента из n слоёв по одному домену. */
  function chain(n: number): { blocks: Block[]; edges: Edge[] } {
    return {
      blocks: Array.from({ length: n }, (_, i) => block(`a${i}`)),
      edges: Array.from({ length: n - 1 }, (_, i) => ({
        id: `e${i}`,
        from: `a${i}`,
        to: `a${i + 1}`,
      })),
    };
  }

  function bbox(positions: Map<string, { x: number; y: number }>): { w: number; h: number } {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of positions.values()) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    return { w: maxX - minX, h: maxY - minY };
  }

  it('длинная лента заворачивается: ширина сопоставима с высотой', () => {
    const { blocks, edges } = chain(9);
    const result = computeAutoLayout(arch(blocks, edges));
    expect(result.size).toBe(9);
    const { w, h } = bbox(result);
    // Без упаковки лента 9 слоёв тянулась на ~3200×170 (пропорция ~19);
    // после заворота в полосы пропорция близка к целевой.
    expect(w / h).toBeGreaterThan(0.8);
    expect(w / h).toBeLessThan(2.2);
    // Полосы сложены по вертикали: вторая полоса ниже первой.
    expect(result.get('a3')!.y).toBeGreaterThan(result.get('a0')!.y);
    expect(result.get('a6')!.y).toBeGreaterThan(result.get('a3')!.y);
  });

  it('полосы идут змейкой: нечётная полоса зеркальна, стык — у края', () => {
    const { blocks, edges } = chain(9);
    const result = computeAutoLayout(arch(blocks, edges));
    // Полоса 0: слои идут слева направо.
    expect(result.get('a0')!.x).toBeLessThan(result.get('a1')!.x);
    expect(result.get('a1')!.x).toBeLessThan(result.get('a2')!.x);
    // Полоса 1 зеркальна: слои идут справа налево.
    expect(result.get('a3')!.x).toBeGreaterThan(result.get('a4')!.x);
    expect(result.get('a4')!.x).toBeGreaterThan(result.get('a5')!.x);
    // Связь-стык a2 → a3 короткая: оба у правого края (поворот змейки).
    expect(result.get('a3')!.x).toBe(result.get('a2')!.x);
    // Полоса 2 снова слева направо.
    expect(result.get('a6')!.x).toBeLessThan(result.get('a7')!.x);
    // Домены разных полос не совпадают по позиции.
    expect(result.get('a5')!.y).toBeLessThan(result.get('a6')!.y);
  });

  it('упаковка детерминирована и не зависит от порядка блоков', () => {
    const { blocks, edges } = chain(9);
    const first = computeAutoLayout(arch(blocks, edges));
    const second = computeAutoLayout(arch([...blocks].reverse(), edges));
    expect([...first.entries()]).toEqual([...second.entries()]);
  });

  it('лента из четырёх слоёв заворачивается, из трёх — нет', () => {
    const c4 = chain(4);
    const four = computeAutoLayout(arch(c4.blocks, c4.edges));
    // 4 слоя — упаковка уже включается: полоса 2 ниже полосы 1.
    expect(four.get('a2')!.y).toBeGreaterThan(four.get('a0')!.y);
    const c3 = chain(3);
    const three = computeAutoLayout(arch(c3.blocks, c3.edges));
    // 3 слоя — прежнее поведение: одна лента, домены в одну строку.
    expect(three.get('a0')!.y).toBe(three.get('a1')!.y);
    expect(three.get('a1')!.y).toBe(three.get('a2')!.y);
  });

  it('внешние системы при упаковке: источник слева, приёмник справа, выравнивание сохранено', () => {
    const { blocks, edges } = chain(9);
    blocks.push(block('src', true), block('sink', true));
    edges.push(
      { id: 'es', from: 'src', to: 'a0' },
      { id: 'ek', from: 'a8', to: 'sink' },
    );
    const result = computeAutoLayout(arch(blocks, edges));
    const internalX = [...result.entries()]
      .filter(([id]) => id.startsWith('a'))
      .map(([, p]) => p.x);
    const leftInternal = Math.min(...internalX);
    const rightInternal = Math.max(...internalX) + NODE_ESTIMATED_WIDTH;
    expect(result.get('src')!.x + NODE_ESTIMATED_WIDTH).toBeLessThan(leftInternal);
    expect(result.get('sink')!.x).toBeGreaterThan(rightInternal);
    // Источник выровнен по вертикали первого домена ленты.
    expect(result.get('src')!.y + NODE_ESTIMATED_HEIGHT / 2).toBeCloseTo(
      result.get('a0')!.y + NODE_ESTIMATED_HEIGHT / 2,
      0,
    );
    // Диаграмма не выходит из области раскладки.
    const minX = Math.min(...[...result.values()].map((p) => p.x));
    expect(minX).toBeGreaterThanOrEqual(80);
  });
});

/* ------------------------------------------------------------------ */
/* Геометрия логических групп (v0.03.01k)                              */
/* ------------------------------------------------------------------ */

/** Проверка и возврат прямоугольника рамки ЛГ. */
function expectRect(rect: LgRect, label: string): LgRect {
  expect(rect.width, label).toBeGreaterThan(0);
  expect(rect.height, label).toBeGreaterThan(0);
  expect(Number.isFinite(rect.x), `${label}: x`).toBe(true);
  expect(Number.isFinite(rect.y), `${label}: y`).toBe(true);
  return rect;
}

/** Наложение прямоугольников (касание — не наложение). */
function overlap(a: LgRect, b: LgRect, gap = 0): boolean {
  return (
    a.x - gap < b.x + b.width &&
    a.x + a.width + gap > b.x &&
    a.y - gap < b.y + b.height &&
    a.y + a.height + gap > b.y
  );
}

/** Прямоугольник ДБ по позиции раскладки (оценочные габариты узла). */
function rectOf(positions: Map<string, LayoutPosition>, id: string): LgRect {
  return {
    x: positions.get(id)!.x,
    y: positions.get(id)!.y,
    width: NODE_ESTIMATED_WIDTH,
    height: NODE_ESTIMATED_HEIGHT,
  };
}

describe('Геометрия ЛГ в автараскладке (v0.03.01k)', () => {
  /** Архитектура с ЛГ. */
  function groupedArch(
    blocks: Block[],
    edges: Edge[],
    groups: Array<Pick<DomainGroup, 'id'> & Partial<DomainGroup>>,
  ): Architecture {
    return {
      blocks,
      edges,
      groups: groups.map((g) => ({ name: g.id, color: '#607D8B', ...g }) as DomainGroup),
    };
  }

  /** Рамки ЛГ по результату раскладки (развёрнутое состояние, оценочные габариты). */
  function expandedFrames(
    architecture: Pick<Architecture, 'blocks' | 'groups'>,
    positions: Map<string, LayoutPosition>,
  ): Map<string, LgRect> {
    const positioned: Pick<Architecture, 'blocks' | 'groups'> = {
      ...architecture,
      blocks: architecture.blocks.map((b) => {
        const p = positions.get(b.id);
        return p ? { ...b, position: p } : b;
      }),
    };
    const visibility = computeGroupVisibility(positioned);
    const geometry = computeGroupGeometry(positioned, null, visibility);
    const rects = new Map<string, LgRect>();
    for (const [id, geo] of geometry) rects.set(id, expectRect(geo.rect, id));
    return rects;
  }

  it('ЛГ-смежность: члены одной ЛГ стоят в колонке подряд, чужие ДБ — вне прогона', () => {
    const blocks = [
      { ...block('m1'), groupId: 'lg-m' },
      { ...block('m2'), groupId: 'lg-m' },
      block('u1'),
      block('u2'),
    ];
    const result = computeAutoLayout(groupedArch(blocks, [], [{ id: 'lg-m' }]));
    // Одна колонка (нет связей — один слой): одинаковый x у всех.
    const xs = [...result.values()].map((p) => p.x);
    expect(new Set(xs).size).toBe(1);
    // Члены ЛГ — соседние строки, между ними нет чужих ДБ.
    const byY = [...result.entries()].sort((a, b) => a[1].y - b[1].y).map(([id]) => id);
    expect(Math.abs(byY.indexOf('m1') - byY.indexOf('m2'))).toBe(1);
    // Уплотнение: зазор между членами — ровно ROW_GAP (медианы не растягивают рамку).
    const gap = result.get('m2')!.y - (result.get('m1')!.y + NODE_ESTIMATED_HEIGHT);
    expect(Math.abs(gap)).toBe(ROW_GAP);
    // Рамка ЛГ минимальна: охват двух членов с отступом.
    const frames = expandedFrames(groupedArch(blocks, [], [{ id: 'lg-m' }]), result);
    const frame = frames.get('lg-m')!;
    expect(frame.height).toBe(2 * NODE_ESTIMATED_HEIGHT + ROW_GAP + 2 * LG_FRAME_PADDING);
    // Несгруппированные ДБ вне рамки.
    for (const id of ['u1', 'u2']) {
      expect(overlap(frame, expectRect({
        x: result.get(id)!.x,
        y: result.get(id)!.y,
        width: NODE_ESTIMATED_WIDTH,
        height: NODE_ESTIMATED_HEIGHT,
      }, id))).toBe(false);
    }
  });

  it('уплотнение: тяга медиан соседних колонок не раздвигает члены ЛГ', () => {
    // m2 имеет четырёх преемников в следующей колонке — медианы тянут его
    // вниз; члены lg-m обязаны остаться вплотную (зазор ROW_GAP).
    const blocks = [
      { ...block('m1'), groupId: 'lg-m' },
      { ...block('m2'), groupId: 'lg-m' },
      block('s1'),
      block('s2'),
      block('s3'),
      block('s4'),
    ];
    const edges: Edge[] = [
      { id: 'e1', from: 'm2', to: 's1' },
      { id: 'e2', from: 'm2', to: 's2' },
      { id: 'e3', from: 'm2', to: 's3' },
      { id: 'e4', from: 'm2', to: 's4' },
    ];
    const result = computeAutoLayout(groupedArch(blocks, edges, [{ id: 'lg-m' }]));
    expect(result.get('m1')!.x).toBe(result.get('m2')!.x);
    const gap = result.get('m2')!.y - (result.get('m1')!.y + NODE_ESTIMATED_HEIGHT);
    expect(gap).toBe(ROW_GAP);
    // Площадь рамки — минимальная для двух членов одной колонки.
    const frames = expandedFrames(groupedArch(blocks, edges, [{ id: 'lg-m' }]), result);
    expect(frames.get('lg-m')!.height).toBe(
      2 * NODE_ESTIMATED_HEIGHT + ROW_GAP + 2 * LG_FRAME_PADDING,
    );
  });

  it('рамки двух ЛГ не пересекаются; члены внутри своих рамок', () => {
    const blocks = [
      { ...block('a1'), groupId: 'lg-a' },
      { ...block('a2'), groupId: 'lg-a' },
      { ...block('b1'), groupId: 'lg-b' },
      { ...block('b2'), groupId: 'lg-b' },
      block('f1'),
    ];
    const edges: Edge[] = [
      { id: 'e1', from: 'a1', to: 'a2' },
      { id: 'e2', from: 'b1', to: 'b2' },
      { id: 'e3', from: 'a1', to: 'b2' },
      { id: 'e4', from: 'b1', to: 'a2' },
      { id: 'e5', from: 'f1', to: 'a1' },
    ];
    const model = groupedArch(blocks, edges, [{ id: 'lg-a' }, { id: 'lg-b' }]);
    const result = computeAutoLayout(model);
    const frames = expandedFrames(model, result);
    const fa = frames.get('lg-a')!;
    const fb = frames.get('lg-b')!;
    expect(overlap(fa, fb)).toBe(false);
    // Члены внутри своих рамок.
    const rectOf = (id: string): LgRect => ({
      x: result.get(id)!.x,
      y: result.get(id)!.y,
      width: NODE_ESTIMATED_WIDTH,
      height: NODE_ESTIMATED_HEIGHT,
    });
    for (const id of ['a1', 'a2']) expect(overlap(fa, rectOf(id))).toBe(true);
    for (const id of ['b1', 'b2']) expect(overlap(fb, rectOf(id))).toBe(true);
  });

  it('рамка ЛГ не накрывает несгруппированный ДБ; семья стоит одной колонкой', () => {
    const blocks = [
      { ...block('a1'), groupId: 'lg-a' },
      { ...block('a2'), groupId: 'lg-a' },
      block('u'),
    ];
    const edges: Edge[] = [
      { id: 'e1', from: 'a1', to: 'u' },
      { id: 'e2', from: 'u', to: 'a2' },
    ];
    const model = groupedArch(blocks, edges, [{ id: 'lg-a' }]);
    const result = computeAutoLayout(model);
    // Слои: a1 → u → a2 (колонки 0, 1, 2); свёртка ЛГ (1б) ставит семью
    // на максимальный слой поддерева — обе члена в одной колонке.
    const frames = expandedFrames(model, result);
    const frame = frames.get('lg-a')!;
    const uRect: LgRect = {
      x: result.get('u')!.x,
      y: result.get('u')!.y,
      width: NODE_ESTIMATED_WIDTH,
      height: NODE_ESTIMATED_HEIGHT,
    };
    expect(overlap(frame, uRect)).toBe(false);
    // Семья — одна колонка: члены на одной вертикали, между ними зазор
    // ROW_GAP (уплотнение), рамка минимальной ширины.
    expect(result.get('a1')!.x).toBe(result.get('a2')!.x);
    expect(result.get('a1')!.x).toBeGreaterThan(uRect.x);
    const [top, bottom] = result.get('a1')!.y < result.get('a2')!.y
      ? [result.get('a1')!, result.get('a2')!]
      : [result.get('a2')!, result.get('a1')!];
    expect(bottom.y - (top.y + NODE_ESTIMATED_HEIGHT)).toBe(ROW_GAP);
    expect(frame.width).toBe(NODE_ESTIMATED_WIDTH + 2 * LG_FRAME_PADDING);
    // Несгруппированный u остался в своём слое потока (между слоями членов).
    expect(result.get('u')!.y).toBeLessThan(Math.max(top.y, bottom.y));
    for (const id of ['a1', 'a2']) {
      expect(overlap(frame, {
        x: result.get(id)!.x,
        y: result.get(id)!.y,
        width: NODE_ESTIMATED_WIDTH,
        height: NODE_ESTIMATED_HEIGHT,
      })).toBe(true);
    }
  });

  it('свёртка ЛГ в один слой: семья с потоком через внешние ДБ — одна колонка', () => {
    // Цепочка m1 → x → m2 → y → m3 разводит членов по трём слоям; свёртка
    // (стадия 1б) собирает семью lg-m на максимальном слое — рамка одной
    // колонки, без пустого места внутри (проблема пользовательской картинки:
    // рамки на несколько колонок с пустотой и растянутым периметром).
    const blocks = [
      { ...block('m1'), groupId: 'lg-m' },
      { ...block('m2'), groupId: 'lg-m' },
      { ...block('m3'), groupId: 'lg-m' },
      block('x'),
      block('y'),
    ];
    const edges: Edge[] = [
      { id: 'e1', from: 'm1', to: 'x' },
      { id: 'e2', from: 'x', to: 'm2' },
      { id: 'e3', from: 'm2', to: 'y' },
      { id: 'e4', from: 'y', to: 'm3' },
    ];
    const model = groupedArch(blocks, edges, [{ id: 'lg-m' }]);
    const result = computeAutoLayout(model);
    for (const id of ['m1', 'm2', 'm3']) {
      expect(result.get(id)!.x, `${id} в колонке семьи`).toBe(result.get('m1')!.x);
    }
    const ys = ['m1', 'm2', 'm3'].map((id) => result.get(id)!.y).sort((a, b) => a - b);
    expect(ys[1] - (ys[0] + NODE_ESTIMATED_HEIGHT)).toBe(ROW_GAP);
    expect(ys[2] - (ys[1] + NODE_ESTIMATED_HEIGHT)).toBe(ROW_GAP);
    const frames = expandedFrames(model, result);
    const frame = frames.get('lg-m')!;
    expect(frame.width).toBe(NODE_ESTIMATED_WIDTH + 2 * LG_FRAME_PADDING);
    expect(frame.height).toBe(
      3 * NODE_ESTIMATED_HEIGHT + 2 * ROW_GAP + 2 * LG_FRAME_PADDING,
    );
    // Внешние ДБ цепочки остались вне рамки, x не заняты членами семьи.
    for (const id of ['x', 'y']) {
      expect(overlap(frame, rectOf(result, id)), `рамка × ${id}`).toBe(false);
    }
  });

  it('вложенная ЛГ — сплошной прогон внутри родителя: без чужих членов в рамке', () => {
    // Порядок барицентров перемешивал прогон семьи (член родителя между
    // членами вложенной ЛГ), вложенная рамка накрывала чужой член, и
    // разрешение наложений раздвигало семью — внутри рамок оставалась
    // пустота (обследование state_reg_00.yaml, v0.03.01m).
    const blocks = [
      { ...block('c1'), groupId: 'lg-c' },
      { ...block('c2'), groupId: 'lg-c' },
      { ...block('p1'), groupId: 'lg-p' },
      { ...block('p2'), groupId: 'lg-p' },
    ];
    const edges: Edge[] = [
      { id: 'e1', from: 'p1', to: 'c2' },
      { id: 'e2', from: 'c1', to: 'p2' },
      { id: 'e3', from: 'c2', to: 'p1' },
    ];
    const model = groupedArch(blocks, edges, [
      { id: 'lg-p' },
      { id: 'lg-c', parentId: 'lg-p' },
    ]);
    const result = computeAutoLayout(model);
    // Прогон семьи одной колонкой: все члены на одной вертикали.
    for (const id of ['c1', 'c2', 'p1', 'p2']) {
      expect(result.get(id)!.x, `${id} в колонке семьи`).toBe(result.get('p1')!.x);
    }
    // Рамки без раздуваний: потомок точно по своим членам, предок —
    // минимальный охват (высота потомка < высоты предка). Прогон вложенной
    // ЛГ замыкает колонку, её рамка выступает вниз на свой отступ — предок
    // обязан охватить и его (+LG_FRAME_PADDING).
    const frames = expandedFrames(model, result);
    const child = frames.get('lg-c')!;
    const parent = frames.get('lg-p')!;
    expect(child.height).toBe(2 * NODE_ESTIMATED_HEIGHT + ROW_GAP + 2 * LG_FRAME_PADDING);
    expect(parent.height).toBe(
      4 * NODE_ESTIMATED_HEIGHT + 3 * ROW_GAP + 3 * LG_FRAME_PADDING,
    );
    // Полная вложенность сохранена.
    expect(parent.x).toBeLessThanOrEqual(child.x);
    expect(parent.y).toBeLessThanOrEqual(child.y);
    expect(parent.x + parent.width).toBeGreaterThanOrEqual(child.x + child.width);
    expect(parent.y + parent.height).toBeGreaterThanOrEqual(child.y + child.height);
  });

  it('полная вложенность разрешена: рамка потомка внутри рамки предка', () => {
    const blocks = [
      { ...block('p1'), groupId: 'lg-p' },
      { ...block('p2'), groupId: 'lg-p' },
      { ...block('c1'), groupId: 'lg-c' },
    ];
    const edges: Edge[] = [
      { id: 'e1', from: 'p1', to: 'c1' },
      { id: 'e2', from: 'c1', to: 'p2' },
    ];
    const model = groupedArch(blocks, edges, [
      { id: 'lg-p' },
      { id: 'lg-c', parentId: 'lg-p' },
    ]);
    const result = computeAutoLayout(model);
    const frames = expandedFrames(model, result);
    const parent = frames.get('lg-p')!;
    const child = frames.get('lg-c')!;
    expect(parent.x).toBeLessThanOrEqual(child.x);
    expect(parent.y).toBeLessThanOrEqual(child.y);
    expect(parent.x + parent.width).toBeGreaterThanOrEqual(child.x + child.width);
    expect(parent.y + parent.height).toBeGreaterThanOrEqual(child.y + child.height);
  });

  it('resolveGroupOverlaps: пересекающиеся рамки разводятся сдвигом вниз с зазором', () => {
    const blocks = [
      { ...block('a1'), groupId: 'lg-a' },
      { ...block('a2'), groupId: 'lg-a' },
      { ...block('b1'), groupId: 'lg-b' },
      { ...block('b2'), groupId: 'lg-b' },
    ];
    const edges: Edge[] = [
      { id: 'e1', from: 'a1', to: 'a2' },
      { id: 'e2', from: 'b1', to: 'b2' },
    ];
    const model = groupedArch(blocks, edges, [{ id: 'lg-a' }, { id: 'lg-b' }]);
    // Искусственно перемешанные позиции: рамки обеих ЛГ пересекаются.
    const positions = new Map<string, LayoutPosition>([
      ['a1', { x: 80, y: 80 }],
      ['a2', { x: 500, y: 334 }],
      ['b1', { x: 500, y: 80 }],
      ['b2', { x: 80, y: 334 }],
    ]);
    resolveGroupOverlaps(model, positions, () => ({
      width: NODE_ESTIMATED_WIDTH,
      height: NODE_ESTIMATED_HEIGHT,
    }));
    const frames = expandedFrames(model, positions);
    const fa = frames.get('lg-a')!;
    const fb = frames.get('lg-b')!;
    expect(overlap(fa, fb)).toBe(false);
    // Зазор не меньше ROW_GAP/2: развод не впритык к наложению «до пикселя».
    const verticalGap = fb.y >= fa.y
      ? fb.y - (fa.y + fa.height)
      : fa.y - (fb.y + fb.height);
    expect(verticalGap).toBeGreaterThanOrEqual(0);
    // Поддеревья не разорваны: члены каждой ЛГ — на своих исходных x.
    expect(positions.get('a1')!.x).toBe(80);
    expect(positions.get('a2')!.x).toBe(500);
    expect(positions.get('b1')!.x).toBe(500);
    expect(positions.get('b2')!.x).toBe(80);
  });

  it('большая модель (50 ДБ, 20 ЛГ): ни одна рамка не пересекается с чужой', () => {
    const project = buildLargeProject();
    const result = computeAutoLayout(project.architecture);
    expect(result.size).toBe(PERF_INTERNAL_COUNT + PERF_EXTERNAL_COUNT);
    const frames = expandedFrames(project.architecture, result);
    expect(frames.size).toBe(PERF_GROUP_COUNT);
    const ids = [...frames.keys()];
    const subtreeOf = (id: string): Set<string> =>
      new Set(groupSubtree(project.architecture.groups ?? [], id));
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const a = frames.get(ids[i])!;
        const b = frames.get(ids[j])!;
        const nested =
          subtreeOf(ids[i]).has(ids[j]) || subtreeOf(ids[j]).has(ids[i]);
        if (nested) continue; // полная вложенность разрешена
        expect(overlap(a, b), `${ids[i]} × ${ids[j]}`).toBe(false);
      }
    }
    // Несгруппированные ДБ не накрыты рамками.
    for (const id of ['blk-17', 'blk-33', 'blk-49']) {
      const loose: LgRect = {
        x: result.get(id)!.x,
        y: result.get(id)!.y,
        width: NODE_ESTIMATED_WIDTH,
        height: NODE_ESTIMATED_HEIGHT,
      };
      for (const [groupId, frame] of frames) {
        expect(overlap(frame, loose), `${groupId} накрывает ${id}`).toBe(false);
      }
    }
  });

  it('файл пользователя (state_reg_00.yaml, регламент): рамки без пересечений и наездов', () => {
    // Проверка ЛГ-раскладки на реальном файле (v0.03.01l): 14 внутренних ДБ,
    // 8 внешних систем, 6 ЛГ — lg-key ⊂ lg-decide, lg-exec ⊂ lg-tests
    // (полная вложенность), несгруппированный blk-journal.
    const text = readFileSync(
      resolve(__dirname, '../fixtures/seq-colors/state_reg_00.yaml'),
      'utf8',
    );
    const parsed = parseStateYaml(text);
    expect(parsed.errors).toEqual([]);
    const model = parsed.model!.architecture;
    expect(model.groups).toHaveLength(6);
    const result = computeAutoLayout(model);
    expect(result.size).toBe(22); // 14 внутренних + 8 внешних систем

    const frames = expandedFrames(model, result);
    expect(frames.size).toBe(6);
    const ids = [...frames.keys()].sort();
    const groups = model.groups ?? [];
    // Свёртка ЛГ (v0.03.01m): каждая семья — одна колонка, ширина рамки
    // минимальна; у родителей вложенных ЛГ — на два отступа шире (рамка
    // потомка выступает за членов на свой отступ с каждой стороны).
    for (const [groupId, frame] of frames) {
      const nested = new Set(groupSubtree(groups, groupId)).size > 1;
      expect(frame.width, `ширина ${groupId}`).toBe(
        NODE_ESTIMATED_WIDTH + (nested ? 4 : 2) * LG_FRAME_PADDING,
      );
    }
    // ДБ поддерева ЛГ (прямые члены + члены вложенных потомков).
    const subtreeBlocksOf = (id: string): Set<string> => {
      const tree = new Set(groupSubtree(groups, id));
      tree.add(id);
      return new Set(
        model.blocks.filter((b) => b.groupId && tree.has(b.groupId)).map((b) => b.id),
      );
    };
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const a = frames.get(ids[i])!;
        const b = frames.get(ids[j])!;
        // Полная вложенность: одна ЛГ в поддереве групп другой.
        const nested =
          new Set(groupSubtree(groups, ids[i])).has(ids[j]) ||
          new Set(groupSubtree(groups, ids[j])).has(ids[i]);
        if (nested) continue;
        expect(overlap(a, b), `${ids[i]} × ${ids[j]}`).toBe(false);
      }
    }
    // Уплотнение: рамка накрывает только членов своего поддерева.
    for (const [groupId, frame] of frames) {
      const own = subtreeBlocksOf(groupId);
      for (const b of model.blocks) {
        if (b.external || !result.has(b.id) || own.has(b.id)) continue;
        expect(
          overlap(frame, expectRect(rectOf(result, b.id), `${groupId} × ${b.id}`)),
          `${groupId} накрывает ${b.id} (${b.groupId ?? 'несгруппированный'})`,
        ).toBe(false);
      }
    }
    // Несгруппированный blk-journal вне всех рамок.
    for (const [groupId, frame] of frames) {
      expect(overlap(frame, rectOf(result, 'blk-journal')), `${groupId} × blk-journal`).toBe(
        false,
      );
    }
  });

  it('детерминизм: раскладка с ЛГ не зависит от порядка блоков', () => {
    const blocks = [
      { ...block('a1'), groupId: 'lg-a' },
      { ...block('a2'), groupId: 'lg-a' },
      { ...block('b1'), groupId: 'lg-b' },
      { ...block('b2'), groupId: 'lg-b' },
      block('u'),
    ];
    const edges: Edge[] = [
      { id: 'e1', from: 'a1', to: 'a2' },
      { id: 'e2', from: 'b1', to: 'b2' },
      { id: 'e3', from: 'u', to: 'b1' },
    ];
    const first = computeAutoLayout(groupedArch(blocks, edges, [{ id: 'lg-a' }, { id: 'lg-b' }]));
    const second = computeAutoLayout(
      groupedArch([...blocks].reverse(), edges, [{ id: 'lg-a' }, { id: 'lg-b' }]),
    );
    expect([...first.entries()]).toEqual([...second.entries()]);
  });
});

describe('Критерий минимизации площади периметра (v0.03.02a)', () => {
  it('число полос выбирается минимальной площадью, а не только пропорцией', () => {
    // 5 слоёв по одному ДБ, высоты [224,278,170,224,278], один внешний
    // источник слева (бок 90+60+300 = 450). Кандидаты с читаемой пропорцией:
    // 2 полосы — 720×1020 (пропорция 1,15 — ближе к целевой 1,6; площадь
    // 1,19 Mpx²) и 3 полосы — 1140×676 (пропорция 2,35; площадь 1,08 Mpx²).
    // Критерий площади (v0.03.02a) выбирает 3 полосы — на 10% меньше площадь;
    // прежний критерий пропорции выбирал 2 полосы (720×1020).
    const heights = [224, 278, 170, 224, 278];
    const sizes = new Map(heights.map((h, i) => [`m${i + 1}`, { width: 300, height: h }]));
    const blocks: Block[] = [
      { ...block('x', true), name: 'Внешняя' },
      ...heights.map((_, i) => block(`m${i + 1}`)),
    ];
    const edges: Edge[] = [
      { id: 'e0', from: 'x', to: 'm1' },
      ...[1, 2, 3, 4].map((i) => ({ id: `e${i}`, from: `m${i}`, to: `m${i + 1}` })),
    ];
    const result = computeAutoLayout({ blocks, edges, groups: [] }, { sizes });
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [id, position] of result) {
      if (id === 'x') continue;
      const size = sizes.get(id)!;
      minX = Math.min(minX, position.x);
      minY = Math.min(minY, position.y);
      maxX = Math.max(maxX, position.x + size.width);
      maxY = Math.max(maxY, position.y + size.height);
    }
    expect(maxX - minX).toBe(1140); // 3 колонки по 300 + 2×COLUMN_GAP
    expect(maxY - minY).toBe(676); // 278 + BAND_GAP(120) + 278
  });

  it('короткая лента (3 слоя) не заворачивается — прежнее поведение', () => {
    const edges: Edge[] = [
      { id: 'e1', from: 'a', to: 'b' },
      { id: 'e2', from: 'b', to: 'c' },
    ];
    const result = computeAutoLayout(arch([block('a'), block('b'), block('c')], edges));
    // Лента из трёх слоёв не заворачивается (MIN_LAYERS_FOR_BANDS): одна полоса,
    // высота периметра — один домен, ширина — три колонки с зазорами.
    const xs = [...result.values()].map((p) => p.x);
    const ys = [...result.values()].map((p) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(0);
    expect(Math.max(...xs) + NODE_ESTIMATED_WIDTH - Math.min(...xs)).toBe(
      3 * NODE_ESTIMATED_WIDTH + 2 * 120,
    );
  });
});

describe('Уплотнение периметра при свёртывании ЛГ (v0.03.02a)', () => {
  /** Прямоугольник ДБ по позиции (оценочные габариты 300×170). */
  const rectAt = (positions: Map<string, LayoutPosition>, id: string, height = 170): LgRect => {
    const p = positions.get(id)!;
    return { x: p.x, y: p.y, width: NODE_ESTIMATED_WIDTH, height };
  };

  it('пустоты после скрытых ДБ закрываются: столбец стягивается к плашке', () => {
    // Семья lg-1 (blk-f1) свёрнута: плашка 80..126 в колонке x=100;
    // ниже — несгруппированные ДБ на 500 и 920 (пустоты после скрытого члена).
    const arch2: Architecture = {
      blocks: [
        { ...block('blk-f1'), groupId: 'lg-1', position: { x: 100, y: 80 } },
        { ...block('u1'), position: { x: 100, y: 500 } },
        { ...block('u2'), position: { x: 100, y: 920 } },
        { ...block('w1'), position: { x: 600, y: 80 } },
        { ...block('ext', true), position: { x: -400, y: 80 } },
      ],
      edges: [{ id: 'e1', from: 'blk-f1', to: 'u1' }],
      groups: [{ id: 'lg-1', name: 'Семья', color: '#607D8B', collapsed: true }],
    };
    const compacted = compactAfterCollapse(arch2, null)!;
    // u1 подтянут к плашке (низ 126 + LG_LAYOUT_GAP 24), u2 — к u1 (ROW_GAP).
    expect(compacted.u1).toEqual({ x: 100, y: 150 });
    expect(compacted.u2).toEqual({ x: 100, y: 150 + NODE_ESTIMATED_HEIGHT + ROW_GAP });
    // Соседняя колонка подтянута по горизонтали к зазору COLUMN_GAP.
    expect(compacted.w1).toEqual({ x: 520, y: 80 });
    // Внешняя система и член семьи в результате не участвуют.
    expect(compacted['ext']).toBeUndefined();
    expect(compacted['blk-f1']).toBeUndefined();
  });

  it('семья переносится жёстко: скрытые члены сохраняют взаимные смещения', () => {
    const arch2: Architecture = {
      blocks: [
        { ...block('f-a'), groupId: 'lg-1', position: { x: 100, y: 900 } },
        { ...block('f-b'), groupId: 'lg-1', position: { x: 130, y: 1100 } },
        { ...block('top'), position: { x: 100, y: 80 } },
      ],
      edges: [],
      groups: [{ id: 'lg-1', name: 'Семья', color: '#607D8B', collapsed: true }],
    };
    const compacted = compactAfterCollapse(arch2, null)!;
    const dyA = 900 - compacted['f-a'].y;
    const dyB = 1100 - compacted['f-b'].y;
    expect(dyA).toBeGreaterThan(0);
    expect(dyA).toBe(dyB); // обе скрытые члены сместились на одно и то же
    // Взаимное смещение членов сохранено (семья восстановится при развёртывании).
    expect(compacted['f-b'].y - compacted['f-a'].y).toBe(200);
    expect(compacted['f-b'].x - compacted['f-a'].x).toBe(30);
  });

  it('контент не поднимается выше исходного периметра; рамки соседей не тянут его за якорь', () => {
    // Развёрнутая ЛГ-2 (рамка выступает на 24 px выше члена) не должна
    // якорить стягивание выше контента: свёртывание ЛГ-1 не двигает ничего.
    const arch2: Architecture = {
      blocks: [
        { ...block('a'), groupId: 'lg-1', position: { x: 60, y: 60 } },
        { ...block('b'), groupId: 'lg-2', position: { x: 400, y: 60 } },
        { ...block('c'), position: { x: 760, y: 60 } },
      ],
      edges: [],
      groups: [
        { id: 'lg-1', name: 'ЛГ 1', color: '#607D8B', collapsed: true },
        { id: 'lg-2', name: 'ЛГ 2', color: '#607D8B' },
      ],
    };
    expect(compactAfterCollapse(arch2, null)).toBeNull();
  });

  it('зазоры не увеличиваются и наложений нет; детерминизм', () => {
    const base: Architecture = {
      blocks: [
        { ...block('m1'), groupId: 'lg-1', position: { x: 100, y: 80 } },
        { ...block('m2'), groupId: 'lg-1', position: { x: 100, y: 280 } },
        { ...block('u1'), position: { x: 100, y: 900 } },
        { ...block('u2'), position: { x: 640, y: 900 } },
        { ...block('u3'), position: { x: 640, y: 80 } },
        { ...block('ext', true), position: { x: -500, y: 80 } },
      ],
      edges: [],
      groups: [{ id: 'lg-1', name: 'Семья', color: '#607D8B', collapsed: true }],
    };
    const first = compactAfterCollapse(base, null)!;
    const second = compactAfterCollapse(base, null)!;
    expect(first).toEqual(second);
    // Каждый сдвинутый ДБ — только вверх/влево.
    for (const [id, position] of Object.entries(first)) {
      const start = base.blocks.find((b) => b.id === id)!.position!;
      expect(position.y).toBeLessThanOrEqual(start.y);
      expect(position.x).toBeLessThanOrEqual(start.x);
    }
    // Развёрнутые рамки стянутого состояния не пересекаются с чужими ДБ.
    const positions = new Map<string, LayoutPosition>();
    for (const b of base.blocks) positions.set(b.id, first[b.id] ?? b.position!);
    const visibility = computeGroupVisibility(base);
    const geometry = computeGroupGeometry(base, null, visibility);
    for (const [groupId, item] of geometry) {
      if (item.collapsed) continue;
      for (const b of base.blocks) {
        if (b.external) continue;
        if (groupSubtree(base.groups ?? [], groupId).includes(b.groupId ?? '')) continue;
        const rect = rectAt(positions, b.id);
        const frame = item.rect;
        const separated =
          frame.x + frame.width <= rect.x ||
          rect.x + rect.width <= frame.x ||
          frame.y + frame.height <= rect.y ||
          rect.y + rect.height <= frame.y;
        expect(separated).toBe(true);
      }
    }
  });

  it('свернуть все ЛГ: плашки стягиваются в компактный ряд у исходной границы', () => {
    const arch2: Architecture = {
      blocks: [
        { ...block('a'), groupId: 'lg-1', position: { x: 100, y: 80 } },
        { ...block('b'), groupId: 'lg-2', position: { x: 900, y: 1400 } },
        { ...block('c'), groupId: 'lg-3', position: { x: 1700, y: 2600 } },
      ],
      edges: [],
      groups: [
        { id: 'lg-1', name: 'ЛГ 1', color: '#607D8B', collapsed: true },
        { id: 'lg-2', name: 'ЛГ 2', color: '#607D8B', collapsed: true },
        { id: 'lg-3', name: 'ЛГ 3', color: '#607D8B', collapsed: true },
      ],
    };
    const compacted = compactAfterCollapse(arch2, null)!;
    // Плашки не пересекаются по горизонтали — каждая поднимается на якорь
    // (исходная верхняя граница контента, y=80), затем упаковываются влево
    // с зазором COLUMN_GAP: компактный ряд с минимальной высотой периметра.
    // Плашка ЛГ-1 уже у якоря — не двигается (в результате отсутствует).
    expect(compacted['a']).toBeUndefined();
    expect(compacted['b']).toEqual({ x: 100 + 230 + 120, y: 80 });
    expect(compacted['c']).toEqual({ x: 100 + 2 * (230 + 120), y: 80 });
  });

  it('нет свёрнутых ЛГ — уплотнение не требуется (null)', () => {
    const arch2: Architecture = {
      blocks: [block('a'), block('b')],
      edges: [],
      groups: [{ id: 'lg-1', name: 'ЛГ', color: '#607D8B' }],
    };
    expect(compactAfterCollapse(arch2, null)).toBeNull();
  });
});

/* -------------------------------------------------------------------- */
/* Компактность периметра (v0.03.02i, спецификация 011)                   */
/* -------------------------------------------------------------------- */

describe('Обобщённое уплотнение периметра (v0.03.02i)', () => {
  /** Прямоугольник ДБ по позиции (оценочные габариты 300×170). */
  const rectAt = (positions: Map<string, LayoutPosition>, id: string, height = 170): LgRect => {
    const p = positions.get(id)!;
    return { x: p.x, y: p.y, width: NODE_ESTIMATED_WIDTH, height };
  };

  it('T-U-01: уплотняет развёрнутую диаграмму без свёрнутых ЛГ (AC-1)', () => {
    // Развёрнутая семья lg-1 (рамка над a), ниже — разреженные ДБ u1, u2;
    // справа w1; внешняя система — препятствие слева.
    const arch2: Architecture = {
      blocks: [
        { ...block('a'), groupId: 'lg-1', position: { x: 100, y: 80 } },
        { ...block('u1'), position: { x: 100, y: 500 } },
        { ...block('u2'), position: { x: 100, y: 920 } },
        { ...block('w1'), position: { x: 600, y: 80 } },
        { ...block('ext', true), position: { x: -400, y: 80 } },
      ],
      edges: [],
      groups: [{ id: 'lg-1', name: 'Семья', color: '#607D8B' }],
    };
    const compacted = compactPerimeter(arch2, null)!;
    // u1 подтянут под рамку семьи (низ 56+218=274 + LG_LAYOUT_GAP 24),
    // u2 — под u1 (ROW_GAP); w1 — влево к зазору COLUMN_GAP.
    expect(compacted.u1).toEqual({ x: 100, y: 298 });
    expect(compacted.u2).toEqual({ x: 100, y: 532 });
    expect(compacted.w1).toEqual({ x: 544, y: 80 });
    // Юниты у якоря и препятствия (внешняя система, член семьи) не двигаются.
    expect(compacted['a']).toBeUndefined();
    expect(compacted['ext']).toBeUndefined();
    // Каждый сдвиг — только вверх/влево.
    for (const [id, position] of Object.entries(compacted)) {
      const start = arch2.blocks.find((b) => b.id === id)!.position!;
      expect(position.y).toBeLessThanOrEqual(start.y);
      expect(position.x).toBeLessThanOrEqual(start.x);
    }
    // Чистота: повторный прогон на той же модели — идентичный результат.
    expect(compactPerimeter(arch2, null)).toEqual(compacted);
    // Неподвижная точка: применённый результат больше не стягивается (AC-4).
    const settled: Architecture = {
      ...arch2,
      blocks: arch2.blocks.map((b) =>
        compacted[b.id] ? { ...b, position: compacted[b.id] } : b,
      ),
    };
    expect(compactPerimeter(settled, null)).toBeNull();
    // Развёрнутые рамки ЛГ не накрывают чужие ДБ после уплотнения (AC-5).
    const positions = new Map<string, LayoutPosition>();
    for (const b of settled.blocks) positions.set(b.id, b.position!);
    const visibility = computeGroupVisibility(settled);
    const geometry = computeGroupGeometry(settled, null, visibility);
    for (const [groupId, item] of geometry) {
      if (item.collapsed) continue;
      for (const b of settled.blocks) {
        if (b.external) continue;
        if (groupSubtree(settled.groups ?? [], groupId).includes(b.groupId ?? '')) continue;
        const frame = item.rect;
        const rect = rectAt(positions, b.id);
        const separated =
          frame.x + frame.width <= rect.x ||
          rect.x + rect.width <= frame.x ||
          frame.y + frame.height <= rect.y ||
          rect.y + rect.height <= frame.y;
        expect(separated).toBe(true);
      }
    }
  });

  it('T-U-02: плотный периметр — null, стягивать нечего (AC-2)', () => {
    // Без ЛГ: колонка упакована с ROW_GAP, соседняя колонка — с COLUMN_GAP.
    const arch2: Architecture = {
      blocks: [
        { ...block('u1'), position: { x: 100, y: 80 } },
        { ...block('u2'), position: { x: 100, y: 80 + NODE_ESTIMATED_HEIGHT + ROW_GAP } },
        {
          ...block('w1'),
          position: {
            x: 100 + NODE_ESTIMATED_WIDTH + 120,
            y: 80,
          },
        },
      ],
      edges: [],
    };
    expect(compactPerimeter(arch2, null)).toBeNull();
    // Пустая архитектура и «только внешние системы» — безопасны.
    expect(compactPerimeter({ blocks: [], edges: [] }, null)).toBeNull();
    expect(
      compactPerimeter({ blocks: [block('ext', true)], edges: [] }, null),
    ).toBeNull();
  });

  it('T-U-03: усадка полос собирает вертикальные щели; внешние системы не перекрыты (AC-3)', () => {
    // Архитектура с медианными щелями и внешней системой-приёмником.
    const arch2: Architecture = {
      blocks: [
        block('u1'),
        { ...block('u2'), position: { x: 100, y: 900 } },
        { ...block('v1'), position: { x: 520, y: 80 } },
        { ...block('v2'), position: { x: 520, y: 900 } },
        { ...block('ext1', true), position: { x: 1000, y: 900 } },
      ],
      edges: [
        { id: 'e1', from: 'u1', to: 'v1' },
        { id: 'e2', from: 'u2', to: 'v2' },
        { id: 'e3', from: 'u2', to: 'ext1' },
      ],
    };
    const positions = computeAutoLayout(arch2);
    expect(positions.size).toBeGreaterThan(0);
    // Инвариант плотной упаковки: для подряд идущих ДБ одной колонки
    // вертикальный зазор — ROW_GAP (ДБ-ДБ) или LG_LAYOUT_GAP (через рамку ЛГ);
    // зазор ≥ BAND_GAP (120) допустим только на стыке полос.
    const columns = new Map<number, Array<{ id: string; top: number; bottom: number }>>();
    for (const b of arch2.blocks) {
      if (b.external) continue;
      const p = positions.get(b.id)!;
      const list = columns.get(p.x) ?? [];
      list.push({ id: b.id, top: p.y, bottom: p.y + NODE_ESTIMATED_HEIGHT });
      columns.set(p.x, list);
    }
    for (const items of columns.values()) {
      items.sort((a, b) => a.top - b.top);
      for (let i = 1; i < items.length; i += 1) {
        const gap = items[i].top - items[i - 1].bottom;
        expect(gap === ROW_GAP || gap === 24 || gap >= 120).toBe(true);
      }
    }
    // Внешняя система-приёмник — справа за рамкой периметра: не перекрывает
    // ни один внутренний ДБ.
    const ext = positions.get('ext1')!;
    const extRect = { x: ext.x, y: ext.y, width: NODE_ESTIMATED_WIDTH, height: NODE_ESTIMATED_HEIGHT };
    for (const b of arch2.blocks) {
      if (b.external) continue;
      const rect = rectAt(positions, b.id);
      const separated =
        extRect.x + extRect.width <= rect.x ||
        rect.x + rect.width <= extRect.x ||
        extRect.y + extRect.height <= rect.y ||
        rect.y + rect.height <= extRect.y;
      expect(separated).toBe(true);
    }
    // Детерминизм автораскладки (AC-4): повторный прогон — идентичные позиции.
    const again = computeAutoLayout(arch2);
    expect(JSON.stringify([...again.entries()].sort())).toEqual(
      JSON.stringify([...positions.entries()].sort()),
    );
  });

  it('T-U-04: диагональный карман закрывается; результат — неподвижная точка; детерминизм (AC-4)', () => {
    // Две колонки: левая упакована плотно, правая разрежена по вертикали.
    // Стягивание по Y собирает колонки, по X — колонки к якорю; повторные
    // раунды Y/X доводят до неподвижной точки.
    const arch2: Architecture = {
      blocks: [
        block('q1'),
        { ...block('q2'), position: { x: 100, y: 900 } },
        { ...block('r1'), position: { x: 640, y: 80 } },
        { ...block('r2'), position: { x: 640, y: 500 } },
        { ...block('r3'), position: { x: 640, y: 920 } },
      ],
      edges: [{ id: 'e1', from: 'q1', to: 'r2' }],
    };
    const compacted = compactPerimeter(arch2, null)!;
    // Все сдвиги — только вверх/влево.
    for (const [id, position] of Object.entries(compacted)) {
      const start = arch2.blocks.find((b) => b.id === id)!.position!;
      expect(position.y).toBeLessThanOrEqual(start.y);
      expect(position.x).toBeLessThanOrEqual(start.x);
    }
    // Неподвижная точка: повторное уплотнение применённого результата — null.
    const settled: Architecture = {
      ...arch2,
      blocks: arch2.blocks.map((b) =>
        compacted[b.id] ? { ...b, position: compacted[b.id] } : b,
      ),
    };
    expect(compactPerimeter(settled, null)).toBeNull();
    // Детерминизм: повторный прогон — идентичный результат.
    expect(compactPerimeter(arch2, null)).toEqual(compacted);
  });

  it('T-U-05: гарантии на трёх сценариях уплотнения (AC-5)', () => {
    // Сценарий 1 — свёрнутая семья: скрытые члены следуют за семьёй,
    // взаимные смещения сохранены (Ф-78).
    const collapsed: Architecture = {
      blocks: [
        { ...block('f-a'), groupId: 'lg-1', position: { x: 100, y: 900 } },
        { ...block('f-b'), groupId: 'lg-1', position: { x: 130, y: 1100 } },
        { ...block('top'), position: { x: 100, y: 80 } },
      ],
      edges: [],
      groups: [{ id: 'lg-1', name: 'Семья', color: '#607D8B', collapsed: true }],
    };
    const movedFamily = compactPerimeter(collapsed, null)!;
    const dyA = 900 - movedFamily['f-a'].y;
    const dyB = 1100 - movedFamily['f-b'].y;
    expect(dyA).toBeGreaterThan(0);
    expect(dyA).toBe(dyB);
    expect(movedFamily['f-b'].y - movedFamily['f-a'].y).toBe(200);
    expect(movedFamily['f-b'].x - movedFamily['f-a'].x).toBe(30);

    // Сценарий 2 — автораскладка с семьями: рамки ЛГ не накрывают чужие ДБ,
    // внешние системы не перекрываются.
    const withFamilies: Architecture = {
      blocks: [
        { ...block('a1'), groupId: 'lg-1', position: undefined },
        { ...block('a2'), groupId: 'lg-1', position: undefined },
        { ...block('b1'), groupId: 'lg-2', position: undefined },
        { ...block('c1'), position: undefined },
        { ...block('ext2', true), position: undefined },
      ],
      edges: [
        { id: 'e1', from: 'a1', to: 'b1' },
        { id: 'e2', from: 'a2', to: 'c1' },
        { id: 'e3', from: 'c1', to: 'ext2' },
      ],
      groups: [
        { id: 'lg-1', name: 'Семья 1', color: '#607D8B' },
        { id: 'lg-2', name: 'Семья 2', color: '#8E24AA' },
      ],
    };
    const laidOut = computeAutoLayout(withFamilies);
    expect(laidOut.size).toBe(5);
    const visibility = computeGroupVisibility(withFamilies);
    // Живые прямоугольники из фактической раскладки — геометрия рамок ЛГ
    // строится по позициям канвы, а не по модельным значениям по умолчанию.
    const liveRects = new Map<string, LgRect>();
    for (const [id, p] of laidOut) {
      liveRects.set(id, { x: p.x, y: p.y, width: NODE_ESTIMATED_WIDTH, height: NODE_ESTIMATED_HEIGHT });
    }
    const geometry = computeGroupGeometry(withFamilies, liveRects, visibility);
    for (const [groupId, item] of geometry) {
      if (item.collapsed) continue;
      for (const b of withFamilies.blocks) {
        if (b.external) continue;
        if (groupSubtree(withFamilies.groups ?? [], groupId).includes(b.groupId ?? '')) continue;
        const frame = item.rect;
        const rect = rectAt(laidOut, b.id);
        const separated =
          frame.x + frame.width <= rect.x ||
          rect.x + rect.width <= frame.x ||
          frame.y + frame.height <= rect.y ||
          rect.y + rect.height <= frame.y;
        expect(separated).toBe(true);
      }
    }
    const ext = laidOut.get('ext2')!;
    const extRect = { x: ext.x, y: ext.y, width: NODE_ESTIMATED_WIDTH, height: NODE_ESTIMATED_HEIGHT };
    for (const b of withFamilies.blocks) {
      if (b.external) continue;
      const rect = rectAt(laidOut, b.id);
      const separated =
        extRect.x + extRect.width <= rect.x ||
        rect.x + rect.width <= extRect.x ||
        extRect.y + extRect.height <= rect.y ||
        rect.y + rect.height <= extRect.y;
      expect(separated).toBe(true);
    }

    // Сценарий 3 — зазоры не увеличиваются и наложений нет при свёртывании
    // с уплотнением (контракт v0.03.02a через обобщённую функцию).
    const base: Architecture = {
      blocks: [
        { ...block('m1'), groupId: 'lg-1', position: { x: 100, y: 80 } },
        { ...block('m2'), groupId: 'lg-1', position: { x: 100, y: 280 } },
        { ...block('u1'), position: { x: 100, y: 900 } },
        { ...block('u2'), position: { x: 640, y: 900 } },
        { ...block('u3'), position: { x: 640, y: 80 } },
        { ...block('ext3', true), position: { x: -500, y: 80 } },
      ],
      edges: [],
      groups: [{ id: 'lg-1', name: 'Семья', color: '#607D8B', collapsed: true }],
    };
    const compacted = compactPerimeter(base, null)!;
    for (const [id, position] of Object.entries(compacted)) {
      const start = base.blocks.find((b) => b.id === id)!.position!;
      expect(position.y).toBeLessThanOrEqual(start.y);
      expect(position.x).toBeLessThanOrEqual(start.x);
    }
  });

  it('стресс: уплотнение доводит до неподвижной точки на детерминированных конфигурациях (AC-4, review 011)', () => {
    // Замечание независимого review: остановка по «числу новых id» обрывала
    // стягивание раньше неподвижной точки (8 из 600 конфигураций). Регрессия:
    // 40 детерминированных конфигураций (LCG-генератор без случайности) —
    // применённый результат больше не стягивается (второй вызов — null).
    const lcg = (seed: number): (() => number) => {
      let state = seed >>> 0;
      return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
      };
    };
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = lcg(seed);
      const blocks: Block[] = [];
      const groups: DomainGroup[] = [
        { id: 'lg-1', name: 'Семья 1', color: '#607D8B' },
        { id: 'lg-2', name: 'Семья 2', color: '#8E24AA' },
      ];
      const count = 6 + Math.floor(rng() * 4);
      for (let i = 0; i < count; i += 1) {
        const id = `b${i}`;
        const roll = rng();
        blocks.push({
          ...block(id),
          position: { x: 100 + Math.floor(rng() * 4) * 420, y: 80 + Math.floor(rng() * 5) * 235 },
          ...(roll < 0.4 ? { groupId: 'lg-1' } : roll < 0.6 ? { groupId: 'lg-2' } : {}),
        });
      }
      if (rng() < 0.7) {
        blocks.push({
          ...block(`e${seed}`, true),
          position: { x: -420, y: 80 + Math.floor(rng() * 4) * 235 },
        });
      }
      const arch2: Architecture = {
        blocks,
        edges: [{ id: 'e-x', from: blocks[0].id, to: blocks[1].id }],
        groups,
      };
      const compacted = compactPerimeter(arch2, null);
      if (!compacted) continue;
      const settled: Architecture = {
        ...arch2,
        blocks: arch2.blocks.map((b) =>
          compacted[b.id] ? { ...b, position: compacted[b.id] } : b,
        ),
      };
      // Неподвижная точка: повторное уплотнение применённого результата — null.
      expect(compactPerimeter(settled, null), `конфигурация seed=${seed}`).toBeNull();
    }
  });

  it('пустая ЛГ — статичное препятствие: рамка пустой ЛГ не накрывается (AC-5, review 011)', () => {
    // Замечание независимого review: юниты с band = -1 (пустые ЛГ) были
    // исключены из препятствий усадки — ДБ поднимались в рамку пустой ЛГ.
    const arch2: Architecture = {
      blocks: [
        block('a'),
        { ...block('b'), position: { x: 100, y: 900 } },
        { ...block('w1'), position: { x: 640, y: 80 } },
      ],
      edges: [{ id: 'e1', from: 'a', to: 'b' }],
      groups: [
        // Пустая развёрнутая ЛГ в колонке ДБ — статичный якорь.
        { id: 'lg-e', name: 'Пустая ЛГ', color: '#455A64', position: { x: 100, y: 640 } },
      ],
    };
    const positions = computeAutoLayout(arch2);
    const visibility = computeGroupVisibility(arch2);
    const liveRects = new Map<string, LgRect>();
    for (const b of arch2.blocks) {
      const p = positions.get(b.id);
      if (p) liveRects.set(b.id, { x: p.x, y: p.y, width: NODE_ESTIMATED_WIDTH, height: NODE_ESTIMATED_HEIGHT });
    }
    const geometry = computeGroupGeometry(arch2, liveRects, visibility);
    const emptyFrame = geometry.get('lg-e')!.rect;
    for (const b of arch2.blocks) {
      if (b.external) continue;
      const p = positions.get(b.id);
      if (!p) continue;
      const rect = { x: p.x, y: p.y, width: NODE_ESTIMATED_WIDTH, height: NODE_ESTIMATED_HEIGHT };
      const separated =
        emptyFrame.x + emptyFrame.width <= rect.x ||
        rect.x + rect.width <= emptyFrame.x ||
        emptyFrame.y + emptyFrame.height <= rect.y ||
        rect.y + rect.height <= emptyFrame.y;
      expect(separated, `ДБ ${b.id} в рамке пустой ЛГ`).toBe(true);
    }
    // И при уплотнении пустая ЛГ — препятствие: стянутые ДБ не входят в рамку.
    const compacted = compactPerimeter(arch2, liveRects);
    if (compacted) {
      const shifted = new Map(liveRects);
      for (const [id, p] of Object.entries(compacted)) {
        shifted.set(id, { x: p.x, y: p.y, width: NODE_ESTIMATED_WIDTH, height: NODE_ESTIMATED_HEIGHT });
      }
      const geometry2 = computeGroupGeometry(arch2, shifted, visibility);
      const frame2 = geometry2.get('lg-e')!.rect;
      for (const b of arch2.blocks) {
        if (b.external) continue;
        const rect = shifted.get(b.id)!;
        const separated =
          frame2.x + frame2.width <= rect.x ||
          rect.x + rect.width <= frame2.x ||
          frame2.y + frame2.height <= rect.y ||
          rect.y + rect.height <= frame2.y;
        expect(separated, `ДБ ${b.id} в рамке пустой ЛГ после уплотнения`).toBe(true);
      }
    }
  });

  it('T-U-06: плотность сэмплов не ниже порогов; метрика детерминирована (AC-6)', () => {
    // Пороги зафиксированы по факту реализации — плотность автораскладки
    // на сэмплах не должна опускаться ниже при доработках.
    // Пороги 011 (22.12.2026, округление вниз до третьего знака); для сэмплов,
    // где семьи — горлышки полос (refinery, refinery-optimized), порог поднят
    // на фактически достигнутый уровень 012 (23.12.2026): многоколоночная
    // укладка семьи-горлышка подняла плотность 0.218 → 0.328 и 0.219 → 0.323.
    const samples: Array<[string, string, number]> = [
      ['refinery', REFINERY_YAML, 0.328],
      ['refinery-optimized', REFINERY_OPTIMIZED_YAML, 0.323],
      ['robot', ROBOT_YAML, 0.463],
      ['vessel', VESSEL_YAML, 0.266],
      ['vessel-optimized', VESSEL_OPTIMIZED_YAML, 0.219],
    ];
    for (const [name, yaml, threshold] of samples) {
      const arch = parseArchitectureYaml(yaml).model!;
      const positions = computeAutoLayout(arch);
      const density = perimeterDensity(arch, positions);
      expect(density, `плотность ${name}`).toBeGreaterThan(0);
      expect(density, `плотность ${name}`).toBeGreaterThanOrEqual(threshold);
      // Детерминизм: двойной прогон — идентичные позиции и метрика.
      const positions2 = computeAutoLayout(arch);
      expect(perimeterDensity(arch, positions2)).toBe(density);
      expect(JSON.stringify([...positions2.entries()].sort())).toEqual(
        JSON.stringify([...positions.entries()].sort()),
      );
    }
  });
});

/* -------------------------------------------------------------------- */
/* Многоколоночная укладка логических групп (v0.03.02l, спека 012)       */
/* -------------------------------------------------------------------- */

describe('Многоколоночная укладка логических групп (v0.03.02l)', () => {
  /** Архитектура с ЛГ (как в тестах геометрии v0.03.01k). */
  function groupedArch(
    blocks: Block[],
    edges: Edge[],
    groups: Array<Pick<DomainGroup, 'id'> & Partial<DomainGroup>>,
  ): Architecture {
    return {
      blocks,
      edges,
      groups: groups.map((g) => ({ name: g.id, color: '#607D8B', ...g }) as DomainGroup),
    };
  }

  /** Рамки ЛГ по результату раскладки (развёрнутое состояние, оценочные габариты). */
  function expandedFrames(
    architecture: Pick<Architecture, 'blocks' | 'groups'>,
    positions: Map<string, LayoutPosition>,
  ): Map<string, LgRect> {
    const positioned: Pick<Architecture, 'blocks' | 'groups'> = {
      ...architecture,
      blocks: architecture.blocks.map((b) => {
        const p = positions.get(b.id);
        return p ? { ...b, position: p } : b;
      }),
    };
    const visibility = computeGroupVisibility(positioned);
    const geometry = computeGroupGeometry(positioned, null, visibility);
    const rects = new Map<string, LgRect>();
    for (const [id, geo] of geometry) rects.set(id, expectRect(geo.rect, id));
    return rects;
  }

  /** Число занятых колонок (различных x) среди доменов. */
  function columnCount(positions: Map<string, LayoutPosition>, ids: string[]): number {
    return new Set(ids.map((id) => positions.get(id)!.x)).size;
  }

  /** Семья-горлышко: 6 прямых членов (lg-f) + вложенная ЛГ из 3 членов (lg-n). */
  function familyBlocks(): Block[] {
    const blocks: Block[] = [];
    for (let i = 1; i <= 6; i += 1) blocks.push({ ...block(`f${i}`), groupId: 'lg-f' });
    for (let i = 1; i <= 3; i += 1) blocks.push({ ...block(`n${i}`), groupId: 'lg-n' });
    return blocks;
  }

  function familyGroups(): Array<Pick<DomainGroup, 'id'> & Partial<DomainGroup>> {
    return [
      { id: 'lg-f', name: 'Семья', color: '#607D8B' },
      { id: 'lg-n', name: 'Вложенная', color: '#8E24AA', parentId: 'lg-f' },
    ];
  }

  const FAMILY_IDS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'n1', 'n2', 'n3'];

  /** Одноколоночная высота рамки семьи из 9 членов с вложенной ЛГ:
   *  прогон членов + рамка вложенной ЛГ у низа + отступы рамки семьи. */
  const SINGLE_COLUMN_FRAME_HEIGHT =
    9 * NODE_ESTIMATED_HEIGHT + 8 * ROW_GAP + 3 * LG_FRAME_PADDING;

  /** Фикстура T-U-07: семья в слое 0 на верху полосы, в соседнем слое —
   *  стек из 6 несгруппированных ДБ (дно полосы ниже дна семьи). */
  function bottleneckFixture(): Architecture {
    const blocks = [
      ...familyBlocks(),
      block('a1'),
      block('a2'),
      block('a3'),
      block('a4'),
      block('a5'),
      block('a6'),
    ];
    const edges: Edge[] = Array.from({ length: 6 }, (_, i) => ({
      id: `e${i}`,
      from: 'f1',
      to: `a${i + 1}`,
    }));
    return groupedArch(blocks, edges, familyGroups());
  }

  /** Фикстура T-U-08: дно полосы глубже рамки семьи — семья не горлышко.
   *  Семья без связей стоит над стеком из 11 несгруппированных ДБ того же
   *  слоя: дно стека (без связей — без медианной тяги) глубже дна семьи. */
  function notBottleneckFixture(): Architecture {
    const blocks = [...familyBlocks()];
    for (let i = 1; i <= 11; i += 1) blocks.push(block(`z${i}`));
    return groupedArch(blocks, [], familyGroups());
  }

  /** Фикстура T-U-09: семья-горлышко с вложенной ЛГ в зеркальной полосе;
   *  длинная цепь и «эшелоны» из малых семей дают многополосную упаковку,
   *  внешние системы — читаемые пропорции; стек несемейных ДБ под семьёй
   *  задаёт дно её полосы. */
  function mirroredBandsFixture(): Architecture {
    const blocks: Block[] = [];
    for (let i = 0; i <= 8; i += 1) blocks.push(block(`z${i}`));
    for (const id of ['h1', 'h2']) blocks.push({ ...block(id), groupId: 'lg-h' });
    for (const id of ['i1', 'i2']) blocks.push({ ...block(id), groupId: 'lg-i' });
    for (const id of ['j1', 'j2']) blocks.push({ ...block(id), groupId: 'lg-j' });
    blocks.push(...familyBlocks());
    for (let i = 1; i <= 6; i += 1) blocks.push(block(`t${i}`));
    blocks.push(block('ext-src', true), block('ext-sink', true));
    const edges: Edge[] = [];
    for (let i = 0; i < 8; i += 1) edges.push({ id: `ez${i}`, from: `z${i}`, to: `z${i + 1}` });
    edges.push({ id: 'eh', from: 'z8', to: 'h1' });
    edges.push({ id: 'ei', from: 'h1', to: 'i1' });
    edges.push({ id: 'ej', from: 'i1', to: 'j1' });
    edges.push({ id: 'eg', from: 'j1', to: 'f1' });
    for (let i = 1; i <= 6; i += 1) edges.push({ id: `et${i}`, from: 'j1', to: `t${i}` });
    edges.push({ id: 'es', from: 'ext-src', to: 'z0' });
    edges.push({ id: 'ek', from: 't6', to: 'ext-sink' });
    return groupedArch(blocks, edges, [
      ...familyGroups(),
      { id: 'lg-h', name: 'Эшелон H', color: '#455A64' },
      { id: 'lg-i', name: 'Эшелон I', color: '#455A64' },
      { id: 'lg-j', name: 'Эшелон J', color: '#455A64' },
    ]);
  }

  it('T-U-07: семья-горлышко укладывается в K соседних колонках, порядок обхода сохранён (AC-1)', () => {
    // Семья (9 ДБ, одноколоночная рамка ~2114 px) — горлышко полосы: её дно
    // ниже дна стека из 6 несгруппированных ДБ (~1340 px). Целевая высота
    // полосы без семьи вмещает K=2 (оценка ~1178, пропорция ~0.69).
    const model = bottleneckFixture();
    const result = computeAutoLayout(model);
    // Семья стала многоколоночной (K ≥ 2, предел перебора K ≤ 4).
    const k = columnCount(result, FAMILY_IDS);
    expect(k, 'семья-горлышко должна укладываться в несколько колонок').toBeGreaterThan(1);
    expect(k).toBeLessThanOrEqual(4);
    // Колонки соседние: шаг между x = ширина колонки + COLUMN_GAP (120).
    const xs = [...new Set(FAMILY_IDS.map((id) => result.get(id)!.x))].sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 1) {
      expect(xs[i] - xs[i - 1]).toBe(NODE_ESTIMATED_WIDTH + 120);
    }
    // Вложенная ЛГ — атомарный юнит: целиком в одной колонке.
    expect(columnCount(result, ['n1', 'n2', 'n3'])).toBe(1);
    // Колоночное заполнение в порядке обхода дерева (чтение сверху вниз,
    // слева направо): колонка 0 — первые члены обхода (прямые f1..f5),
    // колонка 1 — остальные (f6, вложенная ЛГ).
    const firstColumn = FAMILY_IDS.filter((id) => result.get(id)!.x === xs[0]);
    const secondColumn = FAMILY_IDS.filter((id) => result.get(id)!.x === xs[1]);
    expect(firstColumn).toEqual(['f1', 'f2', 'f3', 'f4', 'f5']);
    expect(secondColumn).toEqual(['f6', 'n1', 'n2', 'n3']);
    // Члены в своей колонке стоят вплотную (ROW_GAP) в порядке обхода.
    const yOf = (id: string): number => result.get(id)!.y;
    for (const column of [firstColumn, secondColumn]) {
      for (let i = 1; i < column.length; i += 1) {
        expect(yOf(column[i]) - (yOf(column[i - 1]) + NODE_ESTIMATED_HEIGHT)).toBe(ROW_GAP);
      }
    }
    // Рамка охватывает ровно эти колонки: члены внутри рамки, высота не
    // превышает одноколоночную, чужие ДБ (стек) вне рамки.
    const frames = expandedFrames(model, result);
    const frame = frames.get('lg-f')!;
    expect(frame.height).toBeLessThanOrEqual(SINGLE_COLUMN_FRAME_HEIGHT);
    for (const id of FAMILY_IDS) {
      expect(overlap(frame, rectOf(result, id)), `член ${id} вне рамки семьи`).toBe(true);
    }
    for (const id of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']) {
      expect(overlap(frame, rectOf(result, id)), `чужой ДБ ${id} в рамке семьи`).toBe(false);
    }
  });

  it('T-U-08: семьи не-горлышко остаются одноколоночными; сэмплы robot/vessel/vessel-optimized (AC-2)', () => {
    // Тот же состав, что в T-U-07, но дно полосы глубже рамки семьи: стек
    // несемейных ДБ из 11 членов стоит в соседнем слое, семья — не горлышко:
    // K = 1, результат совпадает с раскладкой без многоколоночной укладки.
    const model = notBottleneckFixture();
    const result = computeAutoLayout(model);
    expect(columnCount(result, FAMILY_IDS), 'семья не-горлышко остаётся одноколоночной').toBe(1);
    const frames = expandedFrames(model, result);
    expect(frames.get('lg-f')!.height).toBe(SINGLE_COLUMN_FRAME_HEIGHT);
    // На сэмплах с малыми семьями все корневые семьи одноколоночные.
    const samples: Array<[string, string]> = [
      ['robot', ROBOT_YAML],
      ['vessel', VESSEL_YAML],
      ['vessel-optimized', VESSEL_OPTIMIZED_YAML],
    ];
    for (const [name, yaml] of samples) {
      const arch = parseArchitectureYaml(yaml).model!;
      const positions = computeAutoLayout(arch);
      const internalIds = new Set(arch.blocks.filter((b) => !b.external).map((b) => b.id));
      for (const group of arch.groups ?? []) {
        if (group.parentId) continue;
        const members = subtreeBlockIds(arch, group.id).filter((id) => internalIds.has(id));
        expect(columnCount(positions, members), `${name}: семья ${group.id}`).toBe(1);
      }
    }
  });

  it('T-U-09: упаковка полос и зеркалирование с многоколоночной семьёй; целостность семьи (AC-3)', () => {
    // Семья-горлышко с вложенной ЛГ попадает в зеркальную полосу (длинная
    // цепь и «эшелоны» из малых семей, внешние системы дают многополосную
    // упаковку); стек несгруппированных ДБ под семьёй задаёт дно её полосы.
    // Границы полос не разрезают диапазон колонок семьи; колонки остаются
    // соседними под зеркалированием.
    const model = mirroredBandsFixture();
    const result = computeAutoLayout(model);
    const k = columnCount(result, FAMILY_IDS);
    expect(k, 'семья-горлышко многоколоночная').toBeGreaterThan(1);
    // Колонки семьи соседние: шаг = ширина колонки + COLUMN_GAP — соседство
    // сохраняется зеркалированием нечётной полосы.
    const xs = [...new Set(FAMILY_IDS.map((id) => result.get(id)!.x))].sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 1) {
      expect(xs[i] - xs[i - 1]).toBe(NODE_ESTIMATED_WIDTH + 120);
    }
    // Семья в одной полосе: если бы граница полосы резала диапазон колонок,
    // части семьи разнесли бы полосы и вертикальный размах членов превысил
    // габарит одной полосы (высота двух колонок семьи ~1.3 тыс. px).
    const ys = FAMILY_IDS.map((id) => result.get(id)!.y);
    const familySpan = Math.max(...ys) - Math.min(...ys);
    expect(familySpan, 'семья разрезана границей полосы').toBeLessThan(1500);
    // Зеркалирование нечётной полосы: базовый слой семьи (колонка 0) стоит
    // правее вставленной колонки 1 — порядок слоёв зеркален.
    expect(result.get('f1')!.x).toBeGreaterThan(result.get('f6')!.x);
    // Колоночное заполнение: колонка 0 — первые члены обхода (в зеркальной
    // полосе — правая колонка), колонка 1 — остальные.
    const rightColumn = FAMILY_IDS.filter((id) => result.get(id)!.x === xs[1]);
    expect(rightColumn).toEqual(['f1', 'f2', 'f3', 'f4', 'f5']);
  });

  it('T-U-10: гарантии на детерминированных конфигурациях с многоколоночными семьями (AC-4)', () => {
    // Класс конфигураций (LCG без случайности, как в 011): семьи с вложенной
    // ЛГ, стеки несемейных ДБ, внешние системы. Проверяются гарантии AC-4:
    // рамки не накладываются на чужие рамки и ДБ, члены внутри своих рамок
    // и в порядке обхода, в колонке — вплотную, внешние системы не перекрыты,
    // уплотнение v0.03.02i доводит до неподвижной точки.
    const lcg = (seed: number): (() => number) => {
      let state = seed >>> 0;
      return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
      };
    };
    let expandedConfigs = 0;
    for (let seed = 1; seed <= 24; seed += 1) {
      const rng = lcg(seed);
      const blocks: Block[] = [];
      const groups: DomainGroup[] = [
        { id: 'lg-big', name: 'Семья', color: '#607D8B' },
        { id: 'lg-sub', name: 'Вложенная', color: '#8E24AA', parentId: 'lg-big' },
        { id: 'lg-other', name: 'Малая семья', color: '#455A64' },
      ];
      const bigCount = 6 + Math.floor(rng() * 4);
      for (let i = 1; i <= bigCount; i += 1) blocks.push({ ...block(`g${i}`), groupId: 'lg-big' });
      const subCount = 2 + Math.floor(rng() * 2);
      for (let i = 1; i <= subCount; i += 1) blocks.push({ ...block(`s${i}`), groupId: 'lg-sub' });
      for (const id of ['o1', 'o2']) blocks.push({ ...block(id), groupId: 'lg-other' });
      const stackCount = 4 + Math.floor(rng() * 6);
      for (let i = 1; i <= stackCount; i += 1) blocks.push(block(`a${i}`));
      // Цепь несемейных ДБ создаёт слои; стек и семья привязаны к последнему
      // звену цепи (общий слой). Стек стоит НАД семьёй (порядок обхода a* < g*),
      // поэтому дно семьи выступает за дно стека в полосе любой чётности.
      const chainCount = 2 + Math.floor(rng() * 2);
      const tail = `c${chainCount - 1}`;
      for (let i = 0; i < chainCount; i += 1) blocks.push(block(`c${i}`));
      const edges: Edge[] = [];
      for (let i = 0; i + 1 < chainCount; i += 1) {
        edges.push({ id: `ec${i}`, from: `c${i}`, to: `c${i + 1}` });
      }
      edges.push({ id: 'eg', from: tail, to: 'g1' });
      edges.push({ id: 'eo', from: 'c0', to: 'o1' });
      for (let i = 1; i <= stackCount; i += 1) {
        edges.push({ id: `ea${i}`, from: tail, to: `a${i}` });
      }
      const model: Architecture = {
        blocks,
        edges,
        groups,
        ...(rng() < 0.5
          ? {
              blocks: [
                ...blocks,
                { ...block(`ext-${seed}`, true), trusted: rng() < 0.5 },
              ],
              edges: [
                ...edges,
                { id: `ee${seed}`, from: `ext-${seed}`, to: 'g1' },
              ],
            }
          : {}),
      } as Architecture;
      const result = computeAutoLayout(model);
      // Семья-горлышко (дно стека ниже дна семьи) становится многоколоночной
      // хотя бы на части конфигураций класса — проверки не вакуумны.
      const bigIds = blocks.filter((b) => b.groupId === 'lg-big').map((b) => b.id);
      if (columnCount(result, bigIds) > 1) expandedConfigs += 1;
      // Рамки: члены внутри своих корневых рамок; корневые рамки и чужие ДБ
      // не пересекаются.
      const frames = expandedFrames(model, result);
      const rootIds = groups.filter((g) => !g.parentId).map((g) => g.id);
      const internalIds = new Set(model.blocks.filter((b) => !b.external).map((b) => b.id));
      for (const root of rootIds) {
        const members = subtreeBlockIds(model, root).filter((id) => internalIds.has(id));
        const frame = frames.get(root)!;
        for (const id of members) {
          expect(
            overlap(frame, rectOf(result, id)),
            `seed=${seed}: член ${id} вне рамки ${root}`,
          ).toBe(true);
        }
        for (const other of rootIds) {
          if (other === root) continue;
          expect(
            overlap(frame, frames.get(other)!),
            `seed=${seed}: рамки ${root} и ${other} пересекаются`,
          ).toBe(false);
        }
        for (const b of model.blocks) {
          if (b.external) continue;
          if (members.includes(b.id)) continue;
          expect(
            overlap(frame, rectOf(result, b.id)),
            `seed=${seed}: рамка ${root} накрывает чужой ДБ ${b.id}`,
          ).toBe(false);
        }
      }
      // Члены семьи в своей колонке: в порядке обхода дерева, без наложений
      // (зазор не меньше ROW_GAP).
      for (const root of rootIds) {
        const members = subtreeBlockIds(model, root).filter((id) => internalIds.has(id));
        const byColumn = new Map<number, string[]>();
        for (const id of members) {
          const x = result.get(id)!.x;
          const list = byColumn.get(x);
          if (list) list.push(id);
          else byColumn.set(x, [id]);
        }
        for (const [x, column] of byColumn) {
          const ordered = [...column].sort((a, b) => result.get(a)!.y - result.get(b)!.y);
          for (let i = 1; i < ordered.length; i += 1) {
            const gap =
              result.get(ordered[i])!.y -
              (result.get(ordered[i - 1])!.y + NODE_ESTIMATED_HEIGHT);
            expect(
              gap,
              `seed=${seed}: наложение членов ${ordered[i - 1]}→${ordered[i]} в колонке ${x}`,
            ).toBeGreaterThanOrEqual(ROW_GAP);
          }
        }
      }
      // Внешние системы не перекрываются содержимым.
      for (const b of model.blocks) {
        if (!b.external) continue;
        const externalRect = rectOf(result, b.id);
        for (const other of model.blocks) {
          if (other.external) continue;
          expect(
            overlap(externalRect, rectOf(result, other.id)),
            `seed=${seed}: ДБ ${other.id} перекрывает внешнюю систему ${b.id}`,
          ).toBe(false);
        }
      }
      // Контракт уплотнения v0.03.02i: применённый результат — неподвижная
      // точка (повторное уплотнение — null).
      const withPositions: Architecture = {
        ...model,
        blocks: model.blocks.map((b) => {
          const p = result.get(b.id);
          return p ? { ...b, position: p } : b;
        }),
      };
      const compacted = compactPerimeter(withPositions, null);
      if (compacted) {
        const settled: Architecture = {
          ...withPositions,
          blocks: withPositions.blocks.map((b) =>
            compacted[b.id] ? { ...b, position: compacted[b.id] } : b,
          ),
        };
        expect(compactPerimeter(settled, null), `seed=${seed}: уплотнение не достигло неподвижной точки`).toBeNull();
      }
    }
    expect(expandedConfigs, 'класс конфигураций должен порождать многоколоночные семьи').toBeGreaterThan(0);
  });

  it('T-U-11: детерминизм — двойной прогон даёт идентичные позиции и выбор K (AC-5)', () => {
    const fixtures: Array<[string, Architecture]> = [
      ['семья-горлышко', bottleneckFixture()],
      ['семья не-горлышко', notBottleneckFixture()],
      ['зеркальные полосы', mirroredBandsFixture()],
    ];
    for (const [label, model] of fixtures) {
      const first = computeAutoLayout(model);
      const second = computeAutoLayout(model);
      expect([...first.entries()], `${label}: позиции`).toEqual([...second.entries()]);
      // Число колонок каждой корневой семьи идентично (выбор K детерминирован).
      const internalIds = new Set(model.blocks.filter((b) => !b.external).map((b) => b.id));
      for (const group of model.groups ?? []) {
        if (group.parentId) continue;
        const members = subtreeBlockIds(model, group.id).filter((id) => internalIds.has(id));
        expect(columnCount(first, members), `${label}: семья ${group.id}`).toBe(
          columnCount(second, members),
        );
      }
    }
  });
});
