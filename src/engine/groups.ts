/**
 * Логические группы ДБ (ЛГ) на ДАП — v0.02.03, Ф-70…Ф-76, по аналогии
 * с группами Flying Logic. Все функции чистые: архитектура не изменяется.
 *
 * Модель: у блока — groupId (одна ЛГ), у ЛГ — parentId (вложенность до
 * MAX_LG_DEPTH). Прямоугольник развёрнутой ЛГ охватывает свои ДБ и вложенные
 * ЛГ (вычисляется из позиций, не хранится); свёрнутая ЛГ отображается
 * небольшим блоком в левом верхнем углу охватывающего прямоугольника.
 *
 * Видимость: ЛГ отображается, когда развёрнута вся цепочка её предков;
 * ДБ скрыт, если хотя бы один его предок-ЛГ свёрнут. Связи скрытых ДБ
 * переносятся на ближайшую к корню свёрнутую ЛГ (Ф-72): все связи ведут
 * только к прямоугольнику ЛГ или от него; связи между ДБ одной свёрнутой
 * ЛГ не отображаются вовсе. В развёрнутой ЛГ связи проходят сквозь границу
 * ЛГ к ДБ и от них (рамка — не препятствие трассировки).
 *
 * Цвета ЛГ (П-15): палитра LG_COLORS без красного, жёлтого и зелёного —
 * эти цвета зарезервированы под уровни доверия ДБ; по умолчанию серый.
 */

import type { Architecture, Block, DomainGroup } from './types';
import { LG_DEFAULT_COLOR, LG_COLORS, MAX_LG_DEPTH } from './types';

/** Прямоугольник на канве (px, координаты потока). */
export interface LgRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Габариты ДБ для геометрии ЛГ (измеренные или оценочные). */
export type BlockSize = { width: number; height: number };

/** Отступ рамки ЛГ вокруг охватывающего прямоугольника членов, px. */
export const LG_FRAME_PADDING = 24;
/** Размер рамки свёрнутой ЛГ и пустой ЛГ, px. */
export const LG_COLLAPSED_WIDTH = 230;
export const LG_COLLAPSED_HEIGHT = 46;
/** Оценочные габариты скрытого ДБ (совпадают с оценкой рамки периметра). */
export const LG_HIDDEN_BLOCK_WIDTH = 300;
export const LG_HIDDEN_BLOCK_HEIGHT = 170;

/* ------------------------------------------------------------------ */
/* Вложенность                                                         */
/* ------------------------------------------------------------------ */

/** Карта «id ЛГ → глубина» (верхний уровень — 0). Циклы дают глубину 0. */
export function groupDepths(groups: DomainGroup[]): Map<string, number> {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const depths = new Map<string, number>();
  for (const group of groups) {
    const seen = new Set<string>([group.id]);
    let depth = 0;
    let parent = group.parentId ? byId.get(group.parentId) : undefined;
    while (parent && !seen.has(parent.id)) {
      depth += 1;
      seen.add(parent.id);
      parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    }
    depths.set(group.id, depth);
  }
  return depths;
}

/** Цепочка предков ЛГ (от ближайшего к корню), без самой группы. */
export function groupAncestors(groups: DomainGroup[], id: string): string[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const chain: string[] = [];
  const seen = new Set<string>([id]);
  let current = byId.get(id);
  while (current?.parentId && !seen.has(current.parentId)) {
    chain.push(current.parentId);
    seen.add(current.parentId);
    current = byId.get(current.parentId);
  }
  return chain;
}

/** Поддерево ЛГ (сама группа и все её потомки). */
export function groupSubtree(groups: DomainGroup[], id: string): string[] {
  const result = [id];
  let changed = true;
  while (changed) {
    changed = false;
    for (const group of groups) {
      if (group.parentId && result.includes(group.parentId) && !result.includes(group.id)) {
        result.push(group.id);
        changed = true;
      }
    }
  }
  return result;
}

/** Глубина, которую получила бы новая ЛГ с родителем parentId (0 — корень). */
export function depthUnderParent(groups: DomainGroup[], parentId: string | null): number {
  if (!parentId) return 0;
  const depths = groupDepths(groups);
  return (depths.get(parentId) ?? 0) + 1;
}

/** Проверка допустимой глубины при создании/переносе ЛГ (Ф-71). */
export function depthAllowed(groups: DomainGroup[], parentId: string | null): boolean {
  return depthUnderParent(groups, parentId) < MAX_LG_DEPTH;
}

/**
 * Допустим ли перенос ЛГ (с ДБ и вложенными ЛГ) под нового родителя
 * (v0.03.02a: вырезание и вставка ЛГ для создания вложенных ЛГ).
 * Правила: ЛГ и новый родитель существуют; ЛГ не вкладывается в саму себя
 * или своё поддерево; самая глубокая ЛГ переносимого поддерева после
 * переноса остаётся в пределах MAX_LG_DEPTH. null — на верхний уровень
 * (перенос всегда допустим для существующей ЛГ).
 */
export function canReparentGroup(
  groups: DomainGroup[],
  id: string,
  newParentId: string | null,
): boolean {
  const byId = new Map(groups.map((g) => [g.id, g]));
  if (!byId.has(id)) return false;
  if (newParentId === null) return true;
  if (!byId.has(newParentId) || newParentId === id) return false;
  // Новый родитель внутри поддерева переносимой ЛГ — цикл вложенности.
  if (groupSubtree(groups, id).includes(newParentId)) return false;
  // Глубина самого глубокого члена поддерева относительно переносимой ЛГ.
  const depths = groupDepths(groups);
  const ownDepth = depths.get(id) ?? 0;
  let relativeDepth = 0;
  for (const groupId of groupSubtree(groups, id)) {
    relativeDepth = Math.max(relativeDepth, (depths.get(groupId) ?? 0) - ownDepth);
  }
  // Глубина ЛГ после переноса: глубина нового родителя + 1 (+ собственная
  // относительная глубина); валидные глубины — 0…MAX_LG_DEPTH − 1.
  return depthUnderParent(groups, newParentId) + relativeDepth < MAX_LG_DEPTH;
}

/* ------------------------------------------------------------------ */
/* Членство                                                            */
/* ------------------------------------------------------------------ */

/** Прямые члены-ДБ каждой ЛГ (из блоков, неизвестные группы игнорируются). */
export function groupBlockMembers(arch: Pick<Architecture, 'blocks' | 'groups'>): Map<string, string[]> {
  const groupIds = new Set((arch.groups ?? []).map((g) => g.id));
  const map = new Map<string, string[]>();
  for (const id of groupIds) map.set(id, []);
  for (const block of arch.blocks) {
    if (!block.groupId) continue;
    const list = map.get(block.groupId);
    if (list) list.push(block.id);
  }
  return map;
}

/** Прямые члены-ДБ одной ЛГ. */
export function blocksOfGroup(arch: Pick<Architecture, 'blocks'>, groupId: string): string[] {
  return arch.blocks.filter((b) => b.groupId === groupId).map((b) => b.id);
}

/** Число прямых ДБ-членов ЛГ. */
export function groupMemberCount(arch: Pick<Architecture, 'blocks'>, groupId: string): number {
  return blocksOfGroup(arch, groupId).length;
}

/** Все ДБ поддерева ЛГ (прямые члены и члены вложенных ЛГ на любой глубине). */
export function subtreeBlockIds(
  arch: Pick<Architecture, 'blocks' | 'groups'>,
  groupId: string,
): string[] {
  const ids = new Set(groupSubtree(arch.groups ?? [], groupId));
  return arch.blocks.filter((b) => b.groupId && ids.has(b.groupId)).map((b) => b.id);
}

/** Якорь пустой ЛГ: левый верхний угол охвата позиций перечисленных ДБ; null — список пуст. */
export function blocksRectAnchor(
  blocks: Pick<Block, 'id' | 'position'>[],
): { x: number; y: number } | null {
  const cover = unionRects(blocks.map((b) => blockRect(b, null)));
  return cover ? { x: cover.x, y: cover.y } : null;
}

/** ЛГ пуста: нет ни прямых ДБ, ни вложенных ЛГ. */
export function isGroupEmpty(
  arch: Pick<Architecture, 'blocks' | 'groups'>,
  groupId: string,
): boolean {
  const groups = arch.groups ?? [];
  const hasBlocks = arch.blocks.some((b) => b.groupId === groupId);
  if (hasBlocks) return false;
  return !groups.some((g) => g.parentId === groupId);
}

/* ------------------------------------------------------------------ */
/* Цвета и имена (П-15)                                                */
/* ------------------------------------------------------------------ */

/** Цвет входит в палитру ЛГ (красный/жёлтый/зелёный в неё не входят). */
export function isAllowedGroupColor(color: string | undefined): boolean {
  if (!color) return false;
  return (LG_COLORS as readonly string[]).includes(color);
}

/** Цвет ЛГ, приведённый к палитре: недопустимый заменяется серым. */
export function normalizeGroupColor(color: string | undefined): string {
  return isAllowedGroupColor(color) ? (color as string) : LG_DEFAULT_COLOR;
}

/** Уникальное имя ЛГ: «База», «База (2)», «База (3)»… */
export function uniqueGroupName(groups: DomainGroup[], base: string): string {
  const taken = new Set(groups.map((g) => g.name));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} (${n})`)) n += 1;
  return `${base} (${n})`;
}

/* ------------------------------------------------------------------ */
/* Видимость и перенос связей (Ф-72)                                   */
/* ------------------------------------------------------------------ */

export interface GroupVisibility {
  /** ЛГ, отображаемые как развёрнутая рамка (все предки развёрнуты). */
  visibleExpanded: Set<string>;
  /** ЛГ, отображаемые свёрнутым блоком (сама свёрнута, предки развёрнуты). */
  visibleCollapsed: Set<string>;
  /** ДБ, скрытые внутри свёрнутых ЛГ (своей или предков). */
  hiddenBlocks: Set<string>;
  /** Для каждого скрытого ДБ — ближайшая к корню видимая свёрнутая ЛГ. */
  collapsedTarget: Map<string, string>;
}

/**
 * Видимость ЛГ и ДБ при текущих флагах collapsed. Чистая функция; циклы
 * parentId (возможны только из повреждённого файла) разрываются защитно.
 */
export function computeGroupVisibility(arch: Pick<Architecture, 'blocks' | 'groups'>): GroupVisibility {
  const groups = arch.groups ?? [];
  const byId = new Map(groups.map((g) => [g.id, g]));
  const depths = groupDepths(groups);
  const ordered = [...groups].sort((a, b) => (depths.get(a.id) ?? 0) - (depths.get(b.id) ?? 0));

  const visibleExpanded = new Set<string>();
  const visibleCollapsed = new Set<string>();
  // Свёрнутый предок, под которым лежит ЛГ (null — цепочка развёрнута).
  const collapsedCover = new Map<string, string | null>();

  for (const group of ordered) {
    const cover = group.parentId ? collapsedCover.get(group.parentId) ?? null : null;
    if (cover) {
      // ЛГ скрыта внутри свёрнутого предка.
      collapsedCover.set(group.id, cover);
      continue;
    }
    if (group.collapsed) {
      visibleCollapsed.add(group.id);
      collapsedCover.set(group.id, group.id);
    } else {
      visibleExpanded.add(group.id);
      collapsedCover.set(group.id, null);
    }
  }

  const hiddenBlocks = new Set<string>();
  const collapsedTarget = new Map<string, string>();
  for (const block of arch.blocks) {
    if (!block.groupId || !byId.has(block.groupId)) continue;
    // Ближайший к корню свёрнутый предок цепочки (включая свою ЛГ):
    // предки упорядочены от корня, поэтому берём последний свёрнутый.
    const chain = [...groupAncestors(groups, block.groupId).reverse(), block.groupId];
    let target: string | null = null;
    for (const id of chain) {
      if (visibleCollapsed.has(id)) target = id;
    }
    if (target) {
      hiddenBlocks.add(block.id);
      collapsedTarget.set(block.id, target);
    }
  }

  return { visibleExpanded, visibleCollapsed, hiddenBlocks, collapsedTarget };
}

/** Перенос конца связи на свёрнутую ЛГ; null — связь целиком скрыта (Ф-72). */
export function remapEdgeEnd(
  blockId: string,
  visibility: GroupVisibility,
): string | null {
  if (!visibility.hiddenBlocks.has(blockId)) return blockId;
  return visibility.collapsedTarget.get(blockId) ?? null;
}

export interface RemappedEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  /** Оба конца скрыты одной и той же свёрнутой ЛГ — связь не отображается. */
  internal: boolean;
}

/**
 * Перенос связей на рамки свёрнутых ЛГ (Ф-72): конец скрытого ДБ ведёт
 * к ближайшей видимой свёрнутой ЛГ; связи между членами одной свёрнутой
 * ЛГ помечаются internal и не отображаются.
 */
export function remapEdgesForDisplay(
  edges: Pick<import('./types').Edge, 'id' | 'from' | 'to' | 'label'>[],
  visibility: GroupVisibility,
): RemappedEdge[] {
  const result: RemappedEdge[] = [];
  for (const edge of edges) {
    const from = remapEdgeEnd(edge.from, visibility);
    const to = remapEdgeEnd(edge.to, visibility);
    if (from === null || to === null) continue;
    result.push({
      id: edge.id,
      from,
      to,
      ...(edge.label ? { label: edge.label } : {}),
      internal: from === to,
    });
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Геометрия рамок                                                     */
/* ------------------------------------------------------------------ */

/** Охватывающий прямоугольник набора прямоугольников; null — набор пуст. */
export function unionRects(rects: LgRect[]): LgRect | null {
  if (rects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const rect of rects) {
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.width);
    maxY = Math.max(maxY, rect.y + rect.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Прямоугольник ДБ по позиции и габаритам (с оценочными по умолчанию). */
export function blockRect(
  block: Pick<Block, 'id' | 'position'>,
  sizes: Map<string, BlockSize> | null,
): LgRect {
  const size = sizes?.get(block.id) ?? {
    width: LG_HIDDEN_BLOCK_WIDTH,
    height: LG_HIDDEN_BLOCK_HEIGHT,
  };
  const position = block.position ?? { x: 0, y: 0 };
  return { x: position.x, y: position.y, width: size.width, height: size.height };
}

export interface GroupGeometry {
  /** Прямоугольник отображения: развёрнутая рамка, свёрнутый блок или пустая ЛГ. */
  rect: LgRect;
  /** ЛГ отображается свёрнутым блоком. */
  collapsed: boolean;
  /** ЛГ пуста (нет ДБ и вложенных ЛГ). */
  empty: boolean;
}

/**
 * Прямоугольники видимых ЛГ. Развёрнутая рамка охватывает прямые ДБ-члены
 * и РАМКИ ПРЯМЫХ ВЛОЖЕННЫХ ЛГ (развёрнутые — их рамки, свёрнутые — их блоки)
 * с отступом LG_FRAME_PADDING (v0.03.01j: раньше рамки вложенных ЛГ не
 * включались в охват родителя — вложенная ЛГ визуально выглядела отдельной,
 * но двигалась вместе с родителем; см. Ф-78); свёрнутая ЛГ — блок
 * LG_COLLAPSED_* в левом верхнем углу охватывающего прямоугольника членов;
 * пустая ЛГ — блок в якоре group.position. ЛГ под свёрнутым предком не
 * вычисляются (они скрыты). Члены берутся из переданных прямоугольников
 * (живые позиции канвы) или из позиций модели с оценочными габаритами.
 */
export function computeGroupGeometry(
  arch: Pick<Architecture, 'blocks' | 'groups'>,
  liveRects: Map<string, LgRect> | null,
  visibility: GroupVisibility,
): Map<string, GroupGeometry> {
  const groups = arch.groups ?? [];
  const depths = groupDepths(groups);
  const blockMembers = groupBlockMembers(arch);
  // Прямые дети каждой ЛГ (parentId → id детей): рамки детей входят в охват
  // родителя (v0.03.01j — см. выше).
  const childrenOf = new Map<string, string[]>();
  for (const group of groups) {
    if (!group.parentId) continue;
    const list = childrenOf.get(group.parentId);
    if (list) list.push(group.id);
    else childrenOf.set(group.parentId, [group.id]);
  }
  // От листьев к корню: рамки детей готовы к моменту расчёта родителя.
  const ordered = [...groups]
    .filter((g) => visibility.visibleExpanded.has(g.id) || visibility.visibleCollapsed.has(g.id))
    .sort((a, b) => (depths.get(b.id) ?? 0) - (depths.get(a.id) ?? 0));

  const rectsByGroup = new Map<string, LgRect>();
  const result = new Map<string, GroupGeometry>();
  for (const group of ordered) {
    const collapsed = visibility.visibleCollapsed.has(group.id);
    if (collapsed) {
      // Свёрнутая ЛГ: якорь — левый верхний угол охвата всех ДБ поддерева
      // (включая скрытые ДБ вложенных ЛГ); живых прямоугольников у скрытых
      // ДБ нет — позиции модели с оценочными габаритами.
      const ids = subtreeBlockIds(arch, group.id);
      const memberRects = ids.flatMap((id) => {
        const block = arch.blocks.find((b) => b.id === id);
        return block ? [blockRect(block, null)] : [];
      });
      const cover = unionRects(memberRects);
      const rect: LgRect = {
        x: cover ? cover.x : group.position?.x ?? 80,
        y: cover ? cover.y : group.position?.y ?? 80,
        width: LG_COLLAPSED_WIDTH,
        height: LG_COLLAPSED_HEIGHT,
      };
      result.set(group.id, { rect, collapsed: true, empty: cover === null });
      rectsByGroup.set(group.id, rect);
      continue;
    }
    const memberRects = [
      ...(blockMembers.get(group.id) ?? []).flatMap((id) => {
        const live = liveRects?.get(id);
        if (live) return [live];
        const block = arch.blocks.find((b) => b.id === id);
        return block ? [blockRect(block, null)] : [];
      }),
      // Рамки прямых вложенных ЛГ (v0.03.01j): развёрнутые — их рамки,
      // свёрнутые — их блоки; вложенные обрабатываются раньше родителя.
      ...(childrenOf.get(group.id) ?? []).flatMap((childId) => {
        const rect = rectsByGroup.get(childId);
        return rect ? [rect] : [];
      }),
    ];
    const cover = unionRects(memberRects);
    if (!cover) {
      // Пустая развёрнутая ЛГ: небольшой блок в якоре group.position.
      const rect = {
        x: group.position?.x ?? 80,
        y: group.position?.y ?? 80,
        width: LG_COLLAPSED_WIDTH,
        height: LG_COLLAPSED_HEIGHT,
      };
      result.set(group.id, { rect, collapsed: false, empty: true });
      rectsByGroup.set(group.id, rect);
      continue;
    }
    const rect = {
      x: cover.x - LG_FRAME_PADDING,
      y: cover.y - LG_FRAME_PADDING,
      width: cover.width + LG_FRAME_PADDING * 2,
      height: cover.height + LG_FRAME_PADDING * 2,
    };
    result.set(group.id, { rect, collapsed: false, empty: false });
    rectsByGroup.set(group.id, rect);
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Автораздвижение при разворачивании ЛГ (v0.03.01j)                    */
/* ------------------------------------------------------------------ */

/** Зазор между рамкой разворачиваемой ЛГ и соседями при автораздвижении, px. */
export const LG_EXPAND_GAP = 16;

/** План автораздвижения разворачиваемой ЛГ: жёсткий сдвиг поддерева. */
export interface ExpandShiftPlan {
  /** Смещение поддерева ЛГ (px). */
  dx: number;
  dy: number;
  /** Новые позиции видимых ДБ поддерева (id → позиция). */
  positions: Record<string, { x: number; y: number }>;
}

/**
 * Наложение прямоугольников с зазором (строгая проверка: касание — не наложение).
 */
function rectsOverlap(a: LgRect, b: LgRect, gap: number): boolean {
  return (
    a.x - gap < b.x + b.width &&
    a.x + a.width + gap > b.x &&
    a.y - gap < b.y + b.height &&
    a.y + a.height + gap > b.y
  );
}

/**
 * План автораздвижения при разворачивании ЛГ (v0.03.01j): если развёрнутая
 * рамка накладывается на соседей — видимые развёрнутые рамки других ЛГ,
 * свёрнутые блоки ЛГ, видимые ДБ вне поддерева — поддерево ЛГ целиком
 * (видимые ДБ + вложенные рамки следуют за своими членами) смещается
 * в сторону свободного места. Сдвиг — минимальный из четырёх направлений
 * (вправо, вниз, влево, вверх), полностью уводящий рамку из всех наложений
 * по своей оси; единственное жёсткое ограничение — сдвиг не накладывает
 * поддерево на внешние системы. Без наложений — null (позиции не меняются).
 * Чистая функция: модель не изменяется. liveRects — живые габариты канвы
 * (null — оценочные по позициям модели).
 */
export function planExpandShift(
  arch: Pick<Architecture, 'blocks' | 'groups'>,
  groupId: string,
  liveRects: Map<string, LgRect> | null,
): ExpandShiftPlan | null {
  const groups = arch.groups ?? [];
  const target = groups.find((g) => g.id === groupId);
  if (!target) return null;
  // Развёрнутое состояние ЛГ: видимость и геометрия считаются так, как их
  // покажет канва после разворачивания (флаг свёрнутости подменяется локально).
  const expandedGroups = groups.map((g) => (g.id === groupId ? { ...g, collapsed: false } : g));
  const expandedArch = { ...arch, groups: expandedGroups };
  const visibility = computeGroupVisibility(expandedArch);
  const geometry = computeGroupGeometry(expandedArch, liveRects, visibility);
  const frame = geometry.get(groupId);
  if (!frame || frame.collapsed) return null;
  const subtree = new Set(groupSubtree(groups, groupId));
  // Рамки предков — не препятствия: они охватывают развёрнутую ЛГ по
  // построению (computeGroupGeometry) и всегда «накладываются» на неё.
  const ancestors = new Set(groupAncestors(groups, groupId));
  // ДБ поддерева ЛГ (для препятствий — один проход по группам).
  const subtreeBlockSet = new Set<string>();
  for (const id of subtree) {
    for (const blockId of subtreeBlockIds(arch, id)) subtreeBlockSet.add(blockId);
  }

  // Прямоугольники видимых ДБ поддерева: сдвигаются вместе с рамкой
  // (модельные позиции — у только что скрытых ДБ живых прямоугольников нет).
  const movedIds = subtreeBlockIds(expandedArch, groupId).filter(
    (id) => !visibility.hiddenBlocks.has(id),
  );
  const blockById = new Map(arch.blocks.map((b) => [b.id, b]));
  const movedRects = new Map<string, LgRect>();
  for (const id of movedIds) {
    const live = liveRects?.get(id);
    const block = blockById.get(id);
    if (live) movedRects.set(id, live);
    else if (block) movedRects.set(id, blockRect(block, null));
  }

  // Препятствия: развёрнутые рамки и свёрнутые блоки других ЛГ (кроме
  // рамок предков и рамок поддерева), видимые ДБ вне поддерева
  // (внешние системы — вне периметра, не препятствие).
  const obstacles: LgRect[] = [];
  for (const [otherId, other] of geometry) {
    if (subtree.has(otherId) || ancestors.has(otherId)) continue;
    obstacles.push(other.rect);
  }
  for (const block of arch.blocks) {
    if (block.external || visibility.hiddenBlocks.has(block.id)) continue;
    if (block.groupId && subtreeBlockSet.has(block.id)) continue;
    const live = liveRects?.get(block.id);
    obstacles.push(live ?? blockRect(block, null));
  }

  const gap = LG_EXPAND_GAP;
  const overlapped = obstacles.filter((rect) => rectsOverlap(frame.rect, rect, gap));
  if (overlapped.length === 0) return null;

  // Перекрытие по перпендикулярной оси: для горизонтального сдвига —
  // пересечение диапазонов Y (с зазором).
  const yOverlap = (rect: LgRect): boolean =>
    frame.rect.y - gap < rect.y + rect.height &&
    frame.rect.y + frame.rect.height + gap > rect.y;
  const xOverlap = (rect: LgRect): boolean =>
    frame.rect.x - gap < rect.x + rect.width &&
    frame.rect.x + frame.rect.width + gap > rect.x;

  // Минимальный сдвиг по каждой из четырёх сторон: рамка полностью выходит
  // из зоны каждого наложения по своей оси.
  let right = 0;
  let left = 0;
  let down = 0;
  let up = 0;
  for (const rect of overlapped) {
    if (yOverlap(rect)) {
      right = Math.max(right, rect.x + rect.width + gap - frame.rect.x);
      left = Math.min(left, rect.x - gap - (frame.rect.x + frame.rect.width));
    }
    if (xOverlap(rect)) {
      down = Math.max(down, rect.y + rect.height + gap - frame.rect.y);
      up = Math.min(up, rect.y - gap - (frame.rect.y + frame.rect.height));
    }
  }
  const candidates: Array<{ dx: number; dy: number; distance: number; order: number }> = [
    { dx: right, dy: 0, distance: right, order: 0 },
    { dx: 0, dy: down, distance: down, order: 1 },
    { dx: left, dy: 0, distance: -left, order: 2 },
    { dx: 0, dy: up, distance: -up, order: 3 },
  ].filter((candidate) => candidate.distance > 0);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.distance - b.distance || a.order - b.order);

  // Единственное жёсткое ограничение — внешние системы: сдвинутое поддерево
  // не накладывается на них (периметр сам охватывает внутренние ДБ, поэтому
  // «выход за периметр» — не ограничение, а его штатный рост). Если
  // минимальный сдвиг приводит к наложению на внешнюю систему, берётся
  // следующий по величине; если такого нет — минимальный (крайний случай).
  const externalRects: LgRect[] = [];
  for (const block of arch.blocks) {
    if (!block.external) continue;
    const live = liveRects?.get(block.id);
    externalRects.push(live ?? blockRect(block, null));
  }
  const hitsExternal = (candidate: { dx: number; dy: number }): boolean =>
    externalRects.some((rect) =>
      [...movedRects.values()].some((moved) =>
        rectsOverlap(
          {
            x: moved.x + candidate.dx,
            y: moved.y + candidate.dy,
            width: moved.width,
            height: moved.height,
          },
          rect,
          gap,
        ),
      ),
    );
  const chosen = candidates.find((candidate) => !hitsExternal(candidate)) ?? candidates[0];
  const dx = chosen.dx;
  const dy = chosen.dy;
  if (dx === 0 && dy === 0) return null;

  const positions: Record<string, { x: number; y: number }> = {};
  for (const [id, rect] of movedRects) {
    positions[id] = { x: rect.x + dx, y: rect.y + dy };
  }
  return { dx, dy, positions };
}

/* ------------------------------------------------------------------ */
/* Перемещение ЛГ целиком и ограничение периметром (v0.02.03b)          */
/* ------------------------------------------------------------------ */

/**
 * Рамка периметра по живым прямоугольникам внутренних ДБ: охват с отступом.
 * Совпадает с видимой пунктирной рамкой периметра (FRAME_PADDING в trust.ts).
 */
export function frameFromRects(rects: LgRect[], padding: number): LgRect | null {
  const cover = unionRects(rects);
  if (!cover) return null;
  return {
    x: cover.x - padding,
    y: cover.y - padding,
    width: cover.width + padding * 2,
    height: cover.height + padding * 2,
  };
}

/**
 * Приращение перетаскивания, при котором охват набора прямоугольников
 * остаётся в границах рамки (ДБ не покидают периметр системы — v0.02.03b).
 * bounds = null (переносятся все внутренние ДБ) — приращение без ограничения.
 */
export function clampDragDelta(
  delta: { x: number; y: number },
  rects: LgRect[],
  bounds: LgRect | null,
): { x: number; y: number } {
  if (!bounds || rects.length === 0) return delta;
  const cover = unionRects(rects);
  if (!cover) return delta;
  const minX = bounds.x - cover.x;
  const maxX = bounds.x + bounds.width - (cover.x + cover.width);
  const minY = bounds.y - cover.y;
  const maxY = bounds.y + bounds.height - (cover.y + cover.height);
  return {
    x: Math.max(minX, Math.min(delta.x, maxX)),
    y: Math.max(minY, Math.min(delta.y, maxY)),
  };
}

/* ------------------------------------------------------------------ */
/* Нормализация при разборе файлов (W-010…W-012)                       */
/* ------------------------------------------------------------------ */

export type GroupIssueKind = 'unknownRef' | 'badColor' | 'cycle';

export interface GroupIssue {
  kind: GroupIssueKind;
  /** id группы или блока с проблемой. */
  id: string;
  /** Ссылка, которую не удалось разрешить (для unknownRef). */
  ref?: string;
  /** Путь в файле данных для сообщения валидации (например, blocks[2].group). */
  path?: string;
}

export interface NormalizedGroups {
  architecture: Architecture;
  issues: GroupIssue[];
}

/**
 * Защитная нормализация групп из файла: неизвестные ссылки на группы
 * удаляются (блок остаётся несгруппированным, ЛГ — верхнего уровня),
 * цвета вне палитры заменяются серым, циклы parentId разрываются.
 * Порядок ссылок не изменяется; группы без проблем сохраняются как есть.
 */
export function normalizeGroups(architecture: Architecture): NormalizedGroups {
  const issues: GroupIssue[] = [];
  const rawGroups = architecture.groups ?? [];
  const byId = new Map<string, DomainGroup>();
  const duplicateIds = new Set<string>();
  for (const group of rawGroups) {
    if (byId.has(group.id)) duplicateIds.add(group.id);
    else byId.set(group.id, group);
  }
  if (rawGroups.length === 0 && !architecture.blocks.some((b) => b.groupId)) {
    // Файл без ЛГ — модель возвращается без изменений (обратная совместимость).
    return { architecture, issues };
  }

  // 1. Ссылки: parentId на существующую группу, без дубликатов.
  const groups: DomainGroup[] = rawGroups.map((group, index) => {
    if (duplicateIds.has(group.id)) return group; // сообщит валидатор E-101
    let parentId: string | undefined = group.parentId;
    if (parentId && !byId.has(parentId)) {
      issues.push({ kind: 'unknownRef', id: group.id, ref: parentId, path: `groups[${index}].parent` });
      parentId = undefined;
    }
    let color = group.color;
    if (color === undefined) {
      // Цвет не задан — серый по умолчанию без предупреждения.
      color = LG_DEFAULT_COLOR;
    } else if (!isAllowedGroupColor(color)) {
      issues.push({ kind: 'badColor', id: group.id, path: `groups[${index}].color` });
      color = LG_DEFAULT_COLOR;
    }
    // Исходный parentId не переносится: при удалённой ссылке ключ не пишется.
    const { parentId: _rawParent, ...rest } = group;
    return {
      ...rest,
      ...(parentId ? { parentId } : {}),
      color,
    };
  });

  // 2. Циклы parentId: у каждого участника цикла связь с родителем разрывается.
  const broken = new Set<string>();
  for (const group of groups) {
    const seen = new Set<string>([group.id]);
    let current = group;
    while (current.parentId && byId.has(current.parentId)) {
      if (seen.has(current.parentId)) {
        // current — первая вершина возврата в пройденное множество.
        if (!broken.has(current.id)) {
          broken.add(current.id);
          issues.push({ kind: 'cycle', id: current.id });
        }
        break;
      }
      seen.add(current.parentId);
      current = byId.get(current.parentId)!;
    }
  }

  // 3. Ссылки блоков на несуществующие группы.
  const blocks: Block[] = architecture.blocks.map((block, index) => {
    if (!block.groupId) return block;
    if (!byId.has(block.groupId) || duplicateIds.has(block.groupId)) {
      issues.push({ kind: 'unknownRef', id: block.id, ref: block.groupId, path: `blocks[${index}].group` });
      const { groupId: _dropped, ...rest } = block;
      return rest;
    }
    return block;
  });

  return {
    architecture: {
      ...architecture,
      blocks,
      // Секция сохраняется только при наличии групп (файлы без ЛГ не меняются).
      ...(rawGroups.length > 0
        ? { groups: groups.map((g) => (broken.has(g.id) ? { ...g, parentId: undefined } : g)) }
        : {}),
    },
    issues,
  };
}
