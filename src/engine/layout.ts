/**
 * Автоматическая раскладка доменов безопасности — v0.01.07, ЛГ — v0.03.01m.
 *
 * Принцип приблиён к Graphviz (dot): слоёная раскладка слева направо
 * с минимизацией пересечений и выравниванием доменов по связям.
 *
 * Алгоритм (детерминированный, без случайности):
 * 1. Слой домена = длина самого длинного пути от источников до домена
 *    по внутренним стрелкам (волны Кана); циклы разрываются детерминированно
 *    — как dot с обратными дугами: стрелка цикла от «позднего» домена к
 *    «раннему» рисуется встречной, а слои не раздуваются.
 *    1б (v0.03.01m): поддерево каждой корневой ЛГ выравнивается на один
 *    слой (максимальный в поддереве) — семья стоит одной колонкой, рамка
 *    ЛГ минимальной площади, без пустого места внутри.
 * 2. Порядок в слое минимизирует пересечения стрелок: серия проходов
 *    барицентров вниз и вверх (как median/barycenter в dot); после каждого
 *    прохода считается число пересечений и сохраняется лучший порядок.
 * 3. Поперечные координаты — не жёсткой решёткой, а выравниванием
 *    по связям (упрощённый метод Брандеса–Кёпфа из dot): четыре варианта
 *    однократного выравнивания (к предшественникам / к преемникам, каждый
 *    с верхней/нижней медианой), итоговая координата — медиана
 *    вариантов, затем разрешение наложений. Стрелки между соседними слоями
 *    выходят короткими и по возможности параллельными, ромбы — симметричными.
 * 4. Серпантинная упаковка слоёв в полосы (v0.03.01i): слои образуют ленту
 *    слева направо; когда лента вытягивается в длину (много слоёв, мало
 *    доменов в слое) и диаграмма теряет читаемость, лента заворачивается
 *    в несколько горизонтальных полос — полосы складываются по вертикали,
 *    нечётные рисуются зеркально («змейкой», как разворот строки текста),
 *    поэтому связи на стыке полос остаются короткими. Число слоёв в полосе
 *    выбирается КРИТЕРИЕМ МИНИМИЗАЦИИ ПЛОЩАДИ ПЕРИМЕТРА (v0.03.02a):
 *    среди кандидатов с читаемой пропорцией — минимальная площадь
 *    охватывающего прямоугольника (с боками под внешние системы); при
 *    равной площади — пропорция ближе к целевой, затем меньше полос.
 *    Кандидатов с читаемой пропорцией нет — прежний критерий пропорции.
 *    Ленты из трёх и менее слоёв не заворачиваются — поведение прежнее.
 * 5. Логические группы учитываются геометрией (v0.03.01k):
 *    а) ЛГ-смежность — в каждой колонке члены одной ЛГ (поддерево её
 *    верхней группы) стоят подряд, не перемешиваясь с чужими доменами;
 *    б) уплотнение — члены одного юнита в колонке ставятся вплотную
 *    (зазор ROW_GAP), медианы соседних колонок не растягивают рамку ЛГ —
 *    площадь рамки минимальна при данной структуре потоков;
 *    в) разрешение наложений — охватывающие прямоугольники ЛГ (рамки
 *    считаются развёрнутыми) разводятся сдвигом поддерева вниз, если
 *    пересекают рамку другой ЛГ или чужой ДБ; полная вложенность (рамки
 *    предков и потомков, члены своего поддерева) наложением не считается.
 * 6. Внешние системы ставятся по обе стороны рамки периметра:
 *    преимущественно источники (стрелки в систему) — слева, преимущественно
 *    приёмники — справа; при равенстве доверенная внешняя система слева,
 *    недоверенная справа. По вертикали внешняя система тянется к средней
 *    вертикали связанных с ней доменов, совпадающие позиции раздвигаются.
 * 7. Габариты узлов берутся из sizes (измеренные размеры узлов канвы);
 *    без них — оценка 300×170 (NODE_ESTIMATED_*).
 *
 * 8. Уплотнение периметра при свёртывании ЛГ (v0.03.02a, compactAfterCollapse):
 *    свёртывание скрывает ДБ внутри ЛГ, но остальные домены остаются на
 *    местах — в периметре остаются пустоты, площадь не уменьшается.
 *    compactAfterCollapse стягивает видимые юниты (семьи ЛГ целиком —
 *    рамки, свёрнутые плашки и скрытые члены следуют за своей ЛГ;
 *    несгруппированные ДБ — сами) вверх и влево, закрывая пустоты с
 *    зазорами ROW_GAP/COLUMN_GAP, не увеличивая зазоры и не пересекая
 *    внешние системы. Вызывается из projectStore при свёртывании ЛГ
 *    (setGroupCollapsed, setAllGroupsCollapsed) — одна операция истории
 *    со свёртыванием; Ctrl+Z возвращает прежний вид.
 *
 * 9. Компактность периметра (v0.03.02i, спецификация 011):
 *    а) усадка полос (shrinkBands) — заключительная стадия автораскладки
 *    после разрешения наложений: юниты (корневые семьи ЛГ целиком,
 *    несгруппированные ДБ) стягиваются вверх к верху полосы, собирая щели
 *    от сдвигов вниз и медианного разрежения; предыдущие полосы —
 *    препятствия, порядок и зазоры сохраняются;
 *    б) обобщённое уплотнение (compactPerimeter) — то же стягивание
 *    вверх/влево на любой диаграмме, без требования свёрнутых ЛГ,
 *    многопроходное (чередование Y/X до неподвижной точки, лимит
 *    COMPACT_ROUNDS); compactAfterCollapse сохраняет контракт v0.03.02a
 *    и делегирует обобщённой функции;
 *    в) метрика плотности периметра (perimeterDensity) — порог регрессии
 *    в тестах сэмплов.
 *
 * 10. Многоколоночная укладка семей-горлышек (v0.03.02l, спецификация 012):
 *     семья, задающая дно своей полосы одноколоночной рамкой («бутылочное
 *     горлышко»), укладывается в K соседних колонок (K = 2…4) колоночным
 *     заполнением в порядке обхода дерева ЛГ; вложенные ЛГ — атомарные
 *     юниты (целиком в одной колонке). Выбор K селективный и
 *     детерминированный: кандидат — только семья-горлышко; K — минимальное,
 *     при котором высота рамки укладывается в целевую высоту полосы без
 *     семьи, а пропорция рамки остаётся читаемой. После переразмещения
 *     полосы пересобираются критерием v0.03.02a с ограничением
 *     целостности семьи (границы полос не разрезают диапазон колонок).
 *     resolveGroupOverlaps, shrinkBands, compactPerimeter и их контракты
 *     не меняются: многоколоночная семья — обычный корневой юнит.
 *
 * Функция чистая: архитектура не изменяется, возвращается новый словарь
 * позиций. Ручная раскладка не теряется — применение раскладки оформлено
 * как операция с историей (applyAutoLayout в projectStore), Ctrl+Z возвращает
 * прежние позиции.
 */

import type { Architecture } from './types';
import { FRAME_PADDING, NODE_ESTIMATED_HEIGHT, NODE_ESTIMATED_WIDTH } from './trust';
import {
  blockRect,
  computeGroupGeometry,
  computeGroupVisibility,
  groupAncestors,
  groupSubtree,
  LG_FRAME_PADDING,
  subtreeBlockIds,
  type LgRect,
} from './groups';

/** Зазор между колонками слоёв, px. */
const COLUMN_GAP = 120;
/** Зазор между доменами одного слоя по вертикали, px. */
export const ROW_GAP = 64;
/** Зазор между полосами слоёв по вертикали (v0.03.01i), px. */
const BAND_GAP = 120;
/** Зазор между рамками разных ЛГ и чужими ДБ при раскладке (v0.03.01k), px. */
const LG_LAYOUT_GAP = 24;
/** Предохранительный предел проходов разрешения наложений ЛГ (v0.03.01k). */
const LG_RESOLVE_PASSES = 12;
/** Целевое отношение ширины диаграммы к высоте при упаковке полос
 *  (v0.03.01i): слегка альбомное — под типовой экран. */
const TARGET_ASPECT = 1.6;
/** Минимальное число слоёв, при котором лента может заворачиваться
 *  в полосы (v0.03.01i); короткие ленты не заворачиваются. */
const MIN_LAYERS_FOR_BANDS = 4;
/** Координата левого верхнего угла области раскладки, px. */
const ORIGIN = 80;
/** Отступ внешних систем от рамки периметра, px (с каждой стороны). */
const EXTERNAL_GAP = 90;
/** Число проходов минимизации пересечений (вниз + вверх = один проход). */
const ORDER_SWEEPS = 6;
/** Границы «читаемой» пропорции кандидатов полос (v0.03.02a): кандидаты
 *  вне диапазона не рассматриваются критерием площади — полоска или
 *  вытянутый столб плохо читаются, даже если площадь минимальна. */
const READABLE_RATIO_MIN = 0.6;
const READABLE_RATIO_MAX = 2.4;
/** Допуск равенства площадей (v0.03.02a): площади в пределах 5% от минимума
 *  считаются равными — между ними выбирается пропорция ближе к целевой. */
const AREA_TOLERANCE = 1.05;
/** Лимит чередующихся раундов Y/X при уплотнении (v0.03.02i): диагональные
 *  «карманы» закрываются повторными проходами; движение только вверх/влево
 *  ограничено якорем, поэтому цикл сходится — лимит лишь страхует. */
const COMPACT_ROUNDS = 4;

/** Позиция узла канвы. */
export interface LayoutPosition {
  x: number;
  y: number;
}

/** Габариты узла для раскладки. */
export interface LayoutSize {
  width: number;
  height: number;
}

/** Опции раскладки: измеренные размеры узлов канвы (если известны). */
export interface AutoLayoutOptions {
  /** Реальные габариты узлов; отсутствие — оценка 300×170. */
  sizes?: Map<string, LayoutSize>;
}

/** Число пересечений стрелок между соседними слоями при данном порядке. */
function countCrossings(
  layers: number[],
  columns: Map<number, string[]>,
  layerOf: Map<string, number>,
  successors: Map<string, string[]>,
  rowOf: Map<string, number>,
): number {
  let total = 0;
  for (let i = 0; i < layers.length - 1; i += 1) {
    const fromLayer = layers[i];
    const pairs: Array<[number, number]> = [];
    for (const u of columns.get(fromLayer) ?? []) {
      for (const v of successors.get(u) ?? []) {
        if (layerOf.get(v) === fromLayer + 1) {
          pairs.push([rowOf.get(u) ?? 0, rowOf.get(v) ?? 0]);
        }
      }
    }
    for (let a = 0; a < pairs.length; a += 1) {
      for (let b = a + 1; b < pairs.length; b += 1) {
        const [ra, rb] = pairs[a];
        const [sa, sb] = pairs[b];
        if ((ra - sa) * (rb - sb) < 0) total += 1;
      }
    }
  }
  return total;
}

/**
 * Автоматическая раскладка: позиции для каждого блока архитектуры
 * (внутренние домены — слоями внутри периметра, внешние системы —
 * по сторонам рамки). Возвращает пустой словарь для пустой архитектуры.
 */
export function computeAutoLayout(
  architecture: Pick<Architecture, 'blocks' | 'edges' | 'groups'>,
  options?: AutoLayoutOptions,
): Map<string, LayoutPosition> {
  const positions = new Map<string, LayoutPosition>();
  const internal = architecture.blocks.filter((b) => !b.external);
  const externals = architecture.blocks.filter((b) => b.external);
  if (internal.length === 0) {
    // Внутренних доменов нет: рамки периметра не существует — внешние
    // системы не перемещаем, чтобы не разрушать ручную раскладку.
    return positions;
  }

  const sizeOf = (id: string): LayoutSize =>
    options?.sizes?.get(id) ?? { width: NODE_ESTIMATED_WIDTH, height: NODE_ESTIMATED_HEIGHT };

  const internalIds = new Set(internal.map((b) => b.id));
  const externalIds = new Set(externals.map((b) => b.id));
  // Предшественники и преемники — только между внутренними доменами:
  // они управляют слоями, порядком и выравниванием.
  const incoming = new Map<string, string[]>();
  const successors = new Map<string, string[]>();
  for (const block of internal) {
    incoming.set(block.id, []);
    successors.set(block.id, []);
  }
  for (const edge of architecture.edges) {
    if (edge.from === edge.to) continue;
    const inc = incoming.get(edge.to);
    if (inc && internalIds.has(edge.from)) inc.push(edge.from);
    const succ = successors.get(edge.from);
    if (succ && internalIds.has(edge.to)) succ.push(edge.to);
  }
  const sortedIds = internal.map((b) => b.id).sort();

  // Ключ «юнита» раскладки (v0.03.01k): верхняя ЛГ цепочки предков или сам
  // домен (несгруппированный). Члены одного юнита держатся вместе в колонках
  // — рамки ЛГ не перемешиваются с чужими доменами.
  const groupsAll = architecture.groups ?? [];
  const knownGroupIds = new Set(groupsAll.map((g) => g.id));
  const rootGroupOfBlock = new Map<string, string>();
  for (const block of internal) {
    if (!block.groupId || !knownGroupIds.has(block.groupId)) continue;
    const chain = groupAncestors(groupsAll, block.groupId);
    rootGroupOfBlock.set(block.id, chain.length > 0 ? chain[chain.length - 1] : block.groupId);
  }
  const unitOf = (id: string): string => rootGroupOfBlock.get(id) ?? `blk:${id}`;

  // 1. Слой = длина самого длинного пути от источников; циклы разрываются
  //    детерминированно (как dot с обратными дугами): раз в волне нет
  //    готовых узлов, размещается узел с наибольшим числом уже размещённых
  //    предшественников — его входящие стрелки от неразмещённых доменов
  //    станут единственными «обратными дугами» цикла, а слои не раздуваются.
  const layerOf = new Map<string, number>();
  const remaining = new Set(internalIds);
  let wave = 0;
  while (remaining.size > 0) {
    const ready = [...remaining]
      .filter((id) => (incoming.get(id) ?? []).every((pred) => !remaining.has(pred)))
      .sort((a, b) => a.localeCompare(b));
    let batch = ready;
    if (batch.length === 0) {
      // Цикл: разрываем на узле с наибольшим числом размещённых
      // предшественников; при равенстве — с наименьшим числом неразмещённых,
      // далее по идентификатору (детерминизм).
      const scored = [...remaining].map((id) => {
        const preds = incoming.get(id) ?? [];
        const done = preds.filter((pred) => !remaining.has(pred)).length;
        return { id, done, pending: preds.length - done };
      });
      scored.sort((a, b) => b.done - a.done || a.pending - b.pending || a.id.localeCompare(b.id));
      batch = [scored[0].id];
    }
    for (const id of batch) {
      layerOf.set(id, wave);
      remaining.delete(id);
    }
    wave += 1;
  }

  // 1б. Свёртка ЛГ в один слой (v0.03.01m): поддерево каждой КОРНЕВОЙ ЛГ
  //     (семья — корень с вложенными ЛГ) выравнивается на максимальный слой
  //     своих членов. Раньше слои членов определялись только потоками, члены
  //     одной ЛГ расходились по разным колонкам, рамка охватывала несколько
  //     колонок с пустым местом внутри (охват — от крайней до крайней),
  //     периметр растягивался и навигация усложнялась. Теперь семья стоит
  //     одной колонкой (члены — вплотную, стадия 3), площадь рамки
  //     минимальна: ширина = колонка + отступы рамки. Стрелки из внешних
  //     доменов в свёрнутую семью удлиняются (несколько колонок) —
  //     приемлемая цена за компактность; обратные дуги циклов не
  //     добавляются: выравнивание только ВПРАВО (на max).
  if (rootGroupOfBlock.size > 0) {
    for (const group of groupsAll) {
      // Только корни семьи: вложенные выравниваются вместе с корнем
      // (рамка потомка остаётся внутри рамки предка).
      if (group.parentId && knownGroupIds.has(group.parentId)) continue;
      const members = subtreeBlockIds(
        { blocks: architecture.blocks, groups: groupsAll },
        group.id,
      ).filter((id) => internalIds.has(id));
      if (members.length === 0) continue;
      const target = Math.max(...members.map((id) => layerOf.get(id) ?? 0));
      for (const id of members) layerOf.set(id, target);
    }
  }

  // 2. Порядок в колонках: старт — по идентификатору (детерминизм),
  //    затем проходы барицентров вниз/вверх; сохраняется порядок
  //    с наименьшим числом пересечений стрелок.
  const columns = new Map<number, string[]>();
  for (const id of sortedIds) {
    const layer = layerOf.get(id) ?? 0;
    const column = columns.get(layer);
    if (column) column.push(id);
    else columns.set(layer, [id]);
  }
  let layers = [...columns.keys()].sort((a, b) => a - b);
  const rowOf = new Map<string, number>();
  const setRows = (): void => {
    for (const ids of columns.values()) {
      ids.forEach((id, index) => rowOf.set(id, index));
    }
  };
  setRows();

  const barycenter = (id: string, neighbors: string[]): number => {
    if (neighbors.length === 0) return rowOf.get(id) ?? 0; // без соседей — на месте
    let sum = 0;
    for (const from of neighbors) sum += rowOf.get(from) ?? 0;
    return sum / neighbors.length;
  };

  const sweepOnce = (): void => {
    // Вниз: колонка упорядочивается по средней строке предшественников.
    for (const layer of layers) {
      if (layer === layers[0]) continue;
      const ordered = [...(columns.get(layer) ?? [])].sort((a, b) => {
        const diff = barycenter(a, incoming.get(a) ?? []) - barycenter(b, incoming.get(b) ?? []);
        return diff !== 0 ? diff : a.localeCompare(b);
      });
      columns.set(layer, ordered);
      ordered.forEach((id, index) => rowOf.set(id, index));
    }
    // Вверх: колонка упорядочивается по средней строке преемников.
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      const layer = layers[i];
      if (i === layers.length - 1) continue;
      const ordered = [...(columns.get(layer) ?? [])].sort((a, b) => {
        const diff = barycenter(a, successors.get(a) ?? []) - barycenter(b, successors.get(b) ?? []);
        return diff !== 0 ? diff : a.localeCompare(b);
      });
      columns.set(layer, ordered);
      ordered.forEach((id, index) => rowOf.set(id, index));
    }
  };

  let bestCrossings = countCrossings(layers, columns, layerOf, successors, rowOf);
  let bestColumns = new Map([...columns.entries()].map(([k, v]) => [k, [...v]]));
  for (let sweep = 0; sweep < ORDER_SWEEPS && bestCrossings > 0; sweep += 1) {
    sweepOnce();
    const crossings = countCrossings(layers, columns, layerOf, successors, rowOf);
    if (crossings < bestCrossings) {
      bestCrossings = crossings;
      bestColumns = new Map([...columns.entries()].map(([k, v]) => [k, [...v]]));
    }
  }
  for (const [layer, ids] of bestColumns) columns.set(layer, ids);
  setRows();

  // 2б. ЛГ-смежность в колонке (v0.03.01k): члены одной ЛГ — всё поддерево
  //     верхней группы — стоят в колонке подряд; иначе рамки ЛГ чередуются
  //     с чужими доменами и накладываются друг на друга. Юниты упорядочиваются
  //     по средней «строке» членов (барицентр юнита — продолжение проходов
  //     барицентров); при равенстве — юнит, начавшийся выше, затем ключ
  //     (детерминизм).
  //     Порядок внутри юнита — обход дерева ЛГ (v0.03.01m): прямые члены
  //     корня, затем поддерево каждой вложенной ЛГ сплошным прогоном
  //     (рекурсивно). Порядок барицентров перемешивал прогон семьи, вложенная
  //     рамка охватывала чужой член своей семьи между своими, и разрешение
  //     наложений (стадия 3в) раздвигало семью — внутри рамок оставалось
  //     пустое место, площадь росла.
  const dfsRankOf = new Map<string, number>();
  if (rootGroupOfBlock.size > 0) {
    let rank = 0;
    const walk = (groupId: string): void => {
      for (const id of internal
        .filter((b) => b.groupId === groupId)
        .map((b) => b.id)
        .sort()) {
        rank += 1;
        dfsRankOf.set(id, rank);
      }
      for (const child of groupsAll
        .filter((g) => g.parentId === groupId)
        .map((g) => g.id)
        .sort()) {
        walk(child);
      }
    };
    for (const root of groupsAll
      .filter((g) => !g.parentId || !knownGroupIds.has(g.parentId))
      .map((g) => g.id)
      .sort()) {
      walk(root);
    }
  }
  if (rootGroupOfBlock.size > 0) {
    for (const layer of layers) {
      const ids = columns.get(layer) ?? [];
      if (ids.length <= 1) continue;
      const stats = new Map<string, { sum: number; count: number; first: number }>();
      ids.forEach((id, row) => {
        const unit = unitOf(id);
        const entry = stats.get(unit);
        if (entry) {
          entry.sum += row;
          entry.count += 1;
        } else {
          stats.set(unit, { sum: row, count: 1, first: row });
        }
      });
      const units = [...stats.keys()].sort((a, b) => {
        const ua = stats.get(a)!;
        const ub = stats.get(b)!;
        const diff = ua.sum / ua.count - ub.sum / ub.count;
        return diff !== 0 ? diff : ua.first - ub.first || a.localeCompare(b);
      });
      const ordered: string[] = [];
      for (const unit of units) {
        const members = ids.filter((id) => unitOf(id) === unit);
        // Внутри юнита — обход дерева ЛГ: вложенная ЛГ — сплошной прогон,
        // её рамка не содержит чужих членов своей семьи.
        members.sort((a, b) => {
          const ra = dfsRankOf.get(a) ?? Number.MAX_SAFE_INTEGER;
          const rb = dfsRankOf.get(b) ?? Number.MAX_SAFE_INTEGER;
          return ra - rb || a.localeCompare(b);
        });
        ordered.push(...members);
      }
      columns.set(layer, ordered);
    }
    setRows();
  }

  // 3. Поперечные координаты (v0.01.07, упрощённый метод Брандеса–Кёпфа):
  //    четыре варианта однократного выравнивания — к предшественникам слева
  //    направо и к преемникам справа налево, каждый с верхней/нижней медианой —
  //    без обратной связи; итоговая поперечная координата узла — медиана
  //    четырёх вариантов (как в dot), затем разрешение наложений с сохранением
  //    порядка колонки. Ромб ложится симметрично, цепочка — в одну строку.
  const variantYs = new Map<string, number[]>();
  const medianCenter = (centers: number[], pick: 'upper' | 'lower'): number => {
    const sorted = [...centers].sort((a, b) => a - b);
    if (sorted.length % 2 === 1) return sorted[(sorted.length - 1) / 2];
    return pick === 'upper' ? sorted[sorted.length / 2] : sorted[sorted.length / 2 - 1];
  };
  // Один вариант: колонки обходятся в одну сторону (без обратной связи);
  // узел тянется к медиане вертикалей уже размещённых соседей, наложения
  // разрешаются с сохранением порядка строки.
  const buildVariant = (alignTo: 'preds' | 'succs', pick: 'upper' | 'lower'): void => {
    const ys = new Map<string, number>();
    const orderedColumns = alignTo === 'preds' ? layers : [...layers].reverse();
    for (const layer of orderedColumns) {
      const ids = columns.get(layer) ?? [];
      // Базовая линия колонки — сетка строк (для узлов без размещённых соседей).
      let baselineY = ORIGIN;
      const baselines = new Map<string, number>();
      for (const id of ids) {
        baselines.set(id, baselineY);
        baselineY += sizeOf(id).height + ROW_GAP;
      }
      let prevBottom = -Infinity;
      for (const id of ids) {
        const height = sizeOf(id).height;
        const neighborIds = alignTo === 'preds' ? (incoming.get(id) ?? []) : (successors.get(id) ?? []);
        const placedCenters: number[] = [];
        for (const neighbor of neighborIds) {
          const neighborY = ys.get(neighbor);
          if (neighborY !== undefined) {
            placedCenters.push(neighborY + sizeOf(neighbor).height / 2);
          }
        }
        const desired = placedCenters.length > 0
          ? medianCenter(placedCenters, pick) - height / 2
          : baselines.get(id) ?? ORIGIN;
        const y = Math.max(desired, prevBottom + ROW_GAP);
        ys.set(id, y);
        prevBottom = y + height;
      }
    }
    for (const [id, y] of ys) {
      const list = variantYs.get(id);
      if (list) list.push(y);
      else variantYs.set(id, [y]);
    }
  };
  buildVariant('preds', 'lower');
  buildVariant('preds', 'upper');
  buildVariant('succs', 'lower');
  buildVariant('succs', 'upper');
  const crossOf = new Map<string, number>();
  for (const layer of layers) {
    for (const id of columns.get(layer) ?? []) {
      const values = [...(variantYs.get(id) ?? [ORIGIN])].sort((a, b) => a - b);
      const mid = values.length % 2 === 1
        ? values[(values.length - 1) / 2]
        : (values[values.length / 2 - 1] + values[values.length / 2]) / 2;
      crossOf.set(id, mid);
    }
  }
  // Финальное разрешение наложений: медианы сохраняют порядок колонок
  // (каждый вариант сохраняет порядок — средние двух упорядоченных списков
  // тоже), остаётся гарантировать минимальный зазор. Члены одного юнита
  // ставятся вплотную (v0.03.01k): тяга медиан соседних колонок не раздвигает
  // члены ЛГ — площадь рамки минимальна при данной структуре потоков.
  for (const layer of layers) {
    let prevBottom = -Infinity;
    let prevUnit: string | null = null;
    for (const id of columns.get(layer) ?? []) {
      const height = sizeOf(id).height;
      const unit = unitOf(id);
      const desired = unit === prevUnit ? -Infinity : crossOf.get(id) ?? ORIGIN;
      const cross = Math.max(desired, prevBottom + ROW_GAP);
      crossOf.set(id, cross);
      prevBottom = cross + height;
      prevUnit = unit;
    }
  }

  // Нормировка поперечных координат: верх области раскладки — ORIGIN
  // (медианы могли увести верхний край выше области).
  let minCross = Infinity;
  for (const cross of crossOf.values()) minCross = Math.min(minCross, cross);
  if (Number.isFinite(minCross) && minCross !== ORIGIN) {
    const shift = ORIGIN - minCross;
    for (const [id, cross] of crossOf) crossOf.set(id, cross + shift);
  }

  // Стороны внешних систем не зависят от позиций (только потоки стрелок
  // и доверие) — нужны заранее для оценки пропорций при упаковке полос.
  const outDegree = new Map<string, number>();
  const inDegree = new Map<string, number>();
  for (const edge of architecture.edges) {
    // Исходящие из внешней системы (источники) и входящие в неё (приёмники).
    if (externalIds.has(edge.from) && internalIds.has(edge.to)) {
      outDegree.set(edge.from, (outDegree.get(edge.from) ?? 0) + 1);
    }
    if (externalIds.has(edge.to) && internalIds.has(edge.from)) {
      inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1);
    }
  }
  const leftGroup: string[] = [];
  const rightGroup: string[] = [];
  for (const block of [...externals].sort((a, b) => a.id.localeCompare(b.id))) {
    const out = outDegree.get(block.id) ?? 0;
    const inc = inDegree.get(block.id) ?? 0;
    const toLeft = out > inc || (out === inc && (block.trusted ?? false));
    (toLeft ? leftGroup : rightGroup).push(block.id);
  }
  const externalMaxWidth =
    externals.length > 0 ? Math.max(...externals.map((b) => sizeOf(b.id).width)) : 0;
  // Боковой запас под внешние системы (каждая занятая сторона рамки).
  const sideExtent =
    (leftGroup.length > 0 ? EXTERNAL_GAP + FRAME_PADDING + externalMaxWidth : 0) +
    (rightGroup.length > 0 ? EXTERNAL_GAP + FRAME_PADDING + externalMaxWidth : 0);

  // 3б. Серпантинная упаковка слоёв в полосы (v0.03.01i): слои образуют
  //    ленту слева направо; длинная лента (много слоёв, мало доменов
  //    в слое) заворачивается в несколько горизонтальных полос — ширина
  //    диаграммы становится сопоставима с высотой. Нечётные полосы
  //    рисуются зеркально («змейкой»), чтобы связи на стыке полос были
  //    короткими. Число слоёв в полосе — перебором: пропорция ближе всего
  //    к целевой; при равенстве побеждает меньше полос (меньше стыков).
  //    Габариты и выбор числа слоёв вынесены в локальные функции (v0.03.02l):
  //    фаза B многоколоночных семей пересчитывает их по тем же правилам
  //    после переразмещения, критерий v0.03.02a не меняется.
  const columnWidth = new Map<number, number>();
  const computeColumnWidth = (): void => {
    for (const layer of layers) {
      columnWidth.set(layer, Math.max(...(columns.get(layer) ?? []).map((id) => sizeOf(id).width), 1));
    }
  };
  computeColumnWidth();
  const layerBottom = (layer: number): number => {
    let bottom = ORIGIN;
    for (const id of columns.get(layer) ?? []) {
      bottom = Math.max(bottom, (crossOf.get(id) ?? ORIGIN) + sizeOf(id).height);
    }
    return bottom;
  };
  // Габариты диаграммы при заданном числе слоёв в полосе.
  const bandBounds = (size: number): { width: number; height: number } => {
    const count = Math.ceil(layers.length / size);
    let width = 0;
    let height = 0;
    for (let b = 0; b < count; b += 1) {
      const bandLayers = layers.slice(b * size, (b + 1) * size);
      let w = 0;
      let bottom = ORIGIN;
      for (const layer of bandLayers) {
        w += (columnWidth.get(layer) ?? 0) + COLUMN_GAP;
        bottom = Math.max(bottom, layerBottom(layer));
      }
      width = Math.max(width, w - COLUMN_GAP);
      height += bottom - ORIGIN + (b + 1 < count ? BAND_GAP : 0);
    }
    return { width, height };
  };
  const bandRatio = (size: number): number => {
    const { width, height } = bandBounds(size);
    return (width + sideExtent) / Math.max(height, 1);
  };
  const bandMetrics = (
    size: number,
  ): { area: number; deviation: number; ratio: number } => {
    const { width, height } = bandBounds(size);
    const ratio = (width + sideExtent) / Math.max(height, 1);
    return {
      area: (width + sideExtent) * Math.max(height, 1),
      deviation: Math.abs(Math.log(ratio) - Math.log(TARGET_ASPECT)),
      ratio,
    };
  };
  // Выбор числа слоёв в полосе — критерий минимизации площади (v0.03.02a):
  // кандидат — число слоёв в полосе; метрики — площадь охватывающего
  // прямоугольника (с боками под внешние системы) и отклонение пропорции
  // от целевой. Читаемая пропорция ограничивает кандидатов: диаграмма-
  // полоска или вытянутый столб имеют минимальную площадь, но плохо
  // читаются. sizeAllowed — ограничение допустимых кандидатов (v0.03.02l,
  // спека 012: целостность многоколоночных семей поверх критерия площади).
  const chooseBandSize = (sizeAllowed: (size: number) => boolean): number => {
    const candidates: Array<{ size: number; area: number; deviation: number }> = [];
    for (let size = 1; size <= layers.length; size += 1) {
      if (!sizeAllowed(size)) continue;
      const metrics = bandMetrics(size);
      candidates.push({ size, area: metrics.area, deviation: metrics.deviation });
    }
    if (candidates.length === 0) return layers.length;
    const readable = candidates.filter((candidate) => {
      const ratio = bandRatio(candidate.size);
      return ratio >= READABLE_RATIO_MIN && ratio <= READABLE_RATIO_MAX;
    });
    if (readable.length > 0) {
      // Минимальная площадь; площади в пределах AREA_TOLERANCE от минимума
      // считаются равными — между ними пропорция ближе к целевой, затем
      // больше слоёв в полосе (меньше стыков).
      const minArea = Math.min(...readable.map((candidate) => candidate.area));
      const near = readable.filter(
        (candidate) => candidate.area <= minArea * AREA_TOLERANCE,
      );
      near.sort((a, b) => a.deviation - b.deviation || b.size - a.size);
      return near[0].size;
    }
    // Читаемых допустимых кандидатов нет — прежний критерий: пропорция
    // ближе всего к целевой; при равенстве побеждает меньше полос.
    let bestSize = layers.length;
    let bestDeviation = bandMetrics(bestSize).deviation;
    for (let size = bestSize - 1; size >= 1; size -= 1) {
      if (!sizeAllowed(size)) continue;
      const deviation = bandMetrics(size).deviation;
      if (deviation < bestDeviation - 1e-9) {
        bestDeviation = deviation;
        bestSize = size;
      }
    }
    return bestSize;
  };
  let bandSize = layers.length; // одна лента — прежнее поведение
  if (layers.length >= MIN_LAYERS_FOR_BANDS) {
    bandSize = chooseBandSize(() => true);
  }
  let bandCount = Math.ceil(layers.length / bandSize);
  // Полоса каждого слоя (v0.03.02i): для усадки полос — якорь и препятствия.
  const bandIndexOfLayer = new Map<number, number>();
  // Смещения полос по поперечной оси, высоты и ширины полос.
  const bandOffset: number[] = [];
  const bandHeight: number[] = [];
  const bandWidth: number[] = [];
  const rebuildBandStructures = (): void => {
    bandCount = Math.ceil(layers.length / bandSize);
    bandIndexOfLayer.clear();
    layers.forEach((layer, index) => bandIndexOfLayer.set(layer, Math.floor(index / bandSize)));
    bandOffset.length = 0;
    bandHeight.length = 0;
    bandWidth.length = 0;
    let crossOffset = 0;
    for (let b = 0; b < bandCount; b += 1) {
      const bandLayers = layers.slice(b * bandSize, (b + 1) * bandSize);
      let bottom = ORIGIN;
      let w = 0;
      for (const layer of bandLayers) {
        bottom = Math.max(bottom, layerBottom(layer));
        w += (columnWidth.get(layer) ?? 0) + COLUMN_GAP;
      }
      bandOffset.push(crossOffset);
      bandHeight.push(bottom - ORIGIN);
      bandWidth.push(w - COLUMN_GAP);
      crossOffset += bottom - ORIGIN + BAND_GAP;
    }
  };
  // Размещение слоёв по полосам (позиции канвы); зеркалирование нечётных
  // полос («змейкой») — связь на стыке короткая.
  const placeIntoBands = (): void => {
    for (let b = 0; b < bandCount; b += 1) {
      const bandLayers = layers.slice(b * bandSize, (b + 1) * bandSize);
      const mirrored = b % 2 === 1;
      const top = ORIGIN + bandOffset[b];
      let localX = 0;
      for (const layer of bandLayers) {
        const width = columnWidth.get(layer) ?? 0;
        const layerX = ORIGIN + (mirrored ? bandWidth[b] - localX - width : localX);
        for (const id of columns.get(layer) ?? []) {
          const raw = crossOf.get(id) ?? ORIGIN;
          // Зеркалирование внутри полосы: ly' = h − ly − height, где ly —
          // локальная поперечная координата от верха полосы.
          const cross = mirrored
            ? top + bandHeight[b] + ORIGIN - raw - sizeOf(id).height
            : raw + bandOffset[b];
          positions.set(id, { x: layerX, y: cross });
        }
        localX += width + COLUMN_GAP;
      }
    }
  };
  rebuildBandStructures();
  placeIntoBands();

  // Переразмещение семей по планам фазы B (v0.03.02l): колонки 1..K−1
  // становятся НОВЫМИ слоями, вставленными в общий порядок справа от
  // базового слоя семьи (входящие стрелки колонки 0 не удлиняются);
  // члены вставленных колонок стягиваются вплотную от общей верхней
  // границы семьи (T = min crossOf членов) в порядке обхода дерева —
  // каждая колонка остаётся жёсткой копией прогона фазы A (стадия 3
  // ставила членов юнита вплотную с ROW_GAP). Возвращает диапазоны
  // слотов колонок многоколоночных семей — для ограничения целостности
  // при пересборке полос.
  const applyFamilyColumns = (
    plans: FamilyColumnPlan[],
  ): Array<{ from: number; to: number }> => {
    const planByLayer = new Map<number, FamilyColumnPlan>();
    for (const plan of plans) planByLayer.set(plan.baseLayer, plan);
    const movedIds = new Set<string>();
    for (const plan of plans) {
      for (let c = 1; c < plan.k; c += 1) {
        for (const id of plan.columnMembers[c]) movedIds.add(id);
      }
    }
    const slotOfLayer = new Map<number, number>();
    const newLayers: number[] = [];
    const newColumns = new Map<number, string[]>();
    for (const layer of layers) {
      const slot = newLayers.length;
      slotOfLayer.set(layer, slot);
      const plan = planByLayer.get(layer);
      newColumns.set(slot, (columns.get(layer) ?? []).filter((id) => !movedIds.has(id)));
      newLayers.push(slot);
      if (plan) {
        for (let c = 1; c < plan.k; c += 1) {
          newColumns.set(newLayers.length, plan.columnMembers[c]);
          newLayers.push(newLayers.length);
        }
      }
    }
    for (const plan of plans) {
      const top = Math.min(...plan.columnMembers.flat().map((id) => crossOf.get(id) ?? ORIGIN));
      for (let c = 1; c < plan.k; c += 1) {
        let y = top;
        for (const id of plan.columnMembers[c]) {
          crossOf.set(id, y);
          y += sizeOf(id).height + ROW_GAP;
        }
      }
    }
    columns.clear();
    for (const [slot, ids] of newColumns) columns.set(slot, ids);
    layerOf.clear();
    rowOf.clear();
    for (const [slot, ids] of columns) {
      ids.forEach((id, index) => {
        layerOf.set(id, slot);
        rowOf.set(id, index);
      });
    }
    layers = newLayers;
    return plans.map((plan) => {
      const from = slotOfLayer.get(plan.baseLayer)!;
      return { from, to: from + plan.k - 1 };
    });
  };

  // 3б-бис. Многоколоночные семьи-горлышки (v0.03.02l, спецификация 012):
  //     фаза B плана. Семья, задающая дно своей полосы одноколоночной рамкой,
  //     укладывается в K соседних колонок (K = 2…4, минимальное подходящее) —
  //     высота полосы перестаёт определяться семьёй. Отбор кандидатов,
  //     выбор K и распределение членов — planFamilyColumns (детерминированы,
  //     снимок критерия — на разбивке и координатах фазы A); переразмещение
  //     членов и вставка колонок — applyFamilyColumns. Затем упаковка полос
  //     выполняется заново по новым габаритам с ограничением целостности
  //     семьи (кандидаты bandSize, разрезающие диапазон колонок семьи,
  //     отсекаются); стадия 1б/2/3 не пересчитываются. Дальше — существующие
  //     стадии 3в/3г/4/5 без правок: многоколоночная семья — обычный
  //     корневой юнит (правила препятствий рассчитаны на рамки в нескольких
  //     колонках — как до v0.03.01m).
  const familyPlans = planFamilyColumns({
    architecture,
    sizeOf,
    internalIds,
    rootGroupOf: rootGroupOfBlock,
    layerOf,
    columns,
    layers,
    crossOf,
    bandSize,
    bandOffset,
    bandHeight,
    columnWidth,
  });
  if (familyPlans.length > 0) {
    const familyRanges = applyFamilyColumns(familyPlans);
    computeColumnWidth();
    bandSize =
      layers.length >= MIN_LAYERS_FOR_BANDS
        ? chooseBandSize((size) =>
            familyRanges.every(
              (range) => Math.floor(range.from / size) === Math.floor(range.to / size),
            ),
          )
        : layers.length;
    rebuildBandStructures();
    placeIntoBands();
  }

  // 3в. Разрешение наложений рамок ЛГ (v0.03.01k): слоёная раскладка не
  //     гарантирует непересечения охватывающих прямоугольников ЛГ (рамка
  //     охватывает члены в нескольких колонках). Рамки разных ЛГ и чужие
  //     ДБ разводятся сдвигом поддерева вниз; полная вложенность разрешена.
  resolveGroupOverlaps(architecture, positions, sizeOf);

  // 3г. Усадка полос (v0.03.02i): сдвиги вниз из 3в и медианное разрежение
  //     оставляют в полосах вертикальные щели и «подвалы». Юниты каждой
  //     полосы (корневые семьи ЛГ целиком и несгруппированные ДБ) стягиваются
  //     вверх к верху полосы; юниты предыдущих полос и статичные якоря
  //     (пустые ЛГ) — препятствия. Порядок доменов, зазоры (не увеличиваются)
  //     и непересечение рамок сохраняются; внешние системы размещаются после.
  shrinkBands(
    architecture,
    positions,
    sizeOf,
    (id) => bandIndexOfLayer.get(layerOf.get(id) ?? 0) ?? 0,
    (band) => ORIGIN + (bandOffset[band] ?? 0),
    bandCount,
  );

  // 4. Внешние системы по сторонам рамки: источники стрелок — слева,
  //    приёмники — справа; при равенстве доверенная — слева.
  const bounds = frameRect(positions, internalIds, sizeOf);
  const neighborsOfExternal = new Map<string, string[]>();
  for (const edge of architecture.edges) {
    const push = (id: string, other: string) => {
      const list = neighborsOfExternal.get(id);
      if (list) list.push(other);
      else neighborsOfExternal.set(id, [other]);
    };
    if (internalIds.has(edge.from) && externalIds.has(edge.to)) push(edge.to, edge.from);
    if (internalIds.has(edge.to) && externalIds.has(edge.from)) push(edge.from, edge.to);
  }
  const desiredY = (id: string): number => {
    const neighbors = neighborsOfExternal.get(id) ?? [];
    const height = sizeOf(id).height;
    if (neighbors.length === 0) return ORIGIN;
    let sum = 0;
    for (const neighbor of neighbors) {
      const position = positions.get(neighbor);
      sum += (position ? position.y : ORIGIN) + sizeOf(neighbor).height / 2;
    }
    return Math.max(ORIGIN, sum / neighbors.length - height / 2);
  };
  const placeExternals = (ids: string[], sideX: number): void => {
    ids.sort((a, b) => desiredY(a) - desiredY(b) || a.localeCompare(b));
    let lastBottom = -Infinity;
    for (const id of ids) {
      const height = sizeOf(id).height;
      const y = Math.max(desiredY(id), lastBottom + ROW_GAP);
      positions.set(id, { x: sideX, y });
      lastBottom = y + height;
    }
  };
  if (leftGroup.length > 0) {
    const width = Math.max(...leftGroup.map((id) => sizeOf(id).width));
    placeExternals(
      leftGroup,
      bounds.minX - FRAME_PADDING - EXTERNAL_GAP - width,
    );
  }
  if (rightGroup.length > 0) {
    placeExternals(rightGroup, bounds.maxRight + FRAME_PADDING + EXTERNAL_GAP);
  }

  // 5. Нормировка: при внешних системах слева вся диаграмма сдвигается
  //    так, чтобы левый край остался в области раскладки (≥ ORIGIN).
  let minX = Infinity;
  for (const position of positions.values()) minX = Math.min(minX, position.x);
  if (minX < ORIGIN) {
    const shift = ORIGIN - minX;
    for (const [id, position] of positions) {
      positions.set(id, { x: position.x + shift, y: position.y });
    }
  }

  return positions;
}

/** Границы внутренних доменов (для позиционирования внешних систем). */
function frameRect(
  positions: Map<string, LayoutPosition>,
  internalIds: Set<string>,
  sizeOf: (id: string) => LayoutSize,
): { minX: number; maxRight: number } {
  let minX = Infinity;
  let maxRight = -Infinity;
  for (const id of internalIds) {
    const position = positions.get(id);
    if (!position) continue;
    minX = Math.min(minX, position.x);
    maxRight = Math.max(maxRight, position.x + sizeOf(id).width);
  }
  if (!Number.isFinite(minX)) {
    minX = ORIGIN;
    maxRight = ORIGIN + NODE_ESTIMATED_WIDTH;
  }
  return { minX, maxRight };
}

/* -------------------------------------------------------------------- */
/* Многоколоночная укладка семей-горлышек (v0.03.02l, спека 012)         */
/* -------------------------------------------------------------------- */

/** Атомарный юнит семьи при многоколоночной укладке (спека 012): прямой
 *  ДБ-член или поддерево вложенной ЛГ целиком (вложенная ЛГ не делится —
 *  уточнение 23.12.2026). */
interface FamilyUnit {
  /** ДБ юнита в порядке обхода (у прямого члена — один id). */
  memberIds: string[];
  /** Вложенная ЛГ (юнит-поддерево) или null — прямой ДБ-член. */
  groupId: string | null;
}

/** План многоколоночной укладки семьи-горлышка (спека 012, фаза B). */
interface FamilyColumnPlan {
  /** Корневая ЛГ семьи. */
  rootId: string;
  /** Базовый слой семьи на разбивке фазы A (колонка 0 остаётся в нём). */
  baseLayer: number;
  /** Число колонок (2 ≤ K ≤ 4). */
  k: number;
  /** Члены по колонкам в порядке обхода дерева ЛГ (колоночное заполнение). */
  columnMembers: string[][];
}

/** Контекст фазы A для отбора семей-горлышек (спека 012). */
interface FamilyPlanningContext {
  architecture: Pick<Architecture, 'blocks' | 'edges' | 'groups'>;
  sizeOf: (id: string) => LayoutSize;
  internalIds: Set<string>;
  /** Корневая ЛГ блока (юнит раскладки); нет — несгруппированный ДБ. */
  rootGroupOf: Map<string, string>;
  layerOf: Map<string, number>;
  columns: Map<number, string[]>;
  layers: number[];
  /** Поперечные координаты фазы A (стадия 3, нормировка к ORIGIN). */
  crossOf: Map<string, number>;
  bandSize: number;
  bandOffset: number[];
  bandHeight: number[];
  columnWidth: Map<number, number>;
}

/**
 * Отбор семей-горлышек и выбор числа колонок (v0.03.02l, спека 012:
 * фазы «отбор кандидатов» и «выбор K» плана, снимок на фазе A).
 *
 * Кандидат — корневая семья, чья ФАКТИЧЕСКАЯ одноколоночная рамка
 * (computeGroupGeometry: union прямых членов и рамок вложенных ЛГ +
 * LG_FRAME_PADDING) на разбивке и координатах фазы A СТРОГО выступает за
 * «дно полосы без семьи» — максимум низов чужих юнитов полосы (другие
 * семьи и несгруппированные ДБ); нет чужих юнитов — верх полосы. Семьи
 * из 1–2 членов и пустые ЛГ — не кандидаты. K —
 * минимальное из 2…4, при котором (а) оценённая высота рамки не превышает
 * * целевой высоты полосы без семьи (дно полосы без семьи минус верх
 * полосы) и (б) пропорция рамки читаемая (READABLE_RATIO_MIN…MAX);
 * подходящего K нет — семья остаётся одноколоночной.
 *
 * Оценка габаритов при K колонках — union-семантика computeGroupGeometry:
 * колонка семьи — жёсткая копия непрерывного прогона членов фазы A
 * (стадия 3 ставила членов юнита вплотную с ROW_GAP, поэтому охваты
 * атомарных юнитов переносятся сдвигом), рамка = union охватов колонок
 * с отступом LG_FRAME_PADDING с каждой стороны; распределение юнитов по
 * колонкам — колоночное заполнение в порядке обхода дерева с балансировкой
 * (цель — totalHeight / K). Все сравнения детерминированы; одна
 * расширяющаяся семья на базовый слой (первая по идентификатору) —
 * иначе колонки второй семьи разорвали бы соседство первой.
 *
 * Чистая функция: контекст не изменяется. Снимок критерия фиксируется
 * на фазе A; повторный отбор в той же операции автораскладки не
 * выполняется (детерминированный лимит — одна фаза B, см. план 012).
 */
function planFamilyColumns(ctx: FamilyPlanningContext): FamilyColumnPlan[] {
  const groups = ctx.architecture.groups ?? [];
  if (groups.length === 0) return [];
  const expandedArch: Pick<Architecture, 'blocks' | 'groups'> = {
    ...ctx.architecture,
    groups: groups.map((g) => ({ ...g, collapsed: false })),
  };
  const visibility = computeGroupVisibility(expandedArch);
  // Геометрия в «сыром» поперечном пространстве (crossOf без сдвига полос
  // и зеркалирования): высоты и ширины рамок инвариантны к зеркалированию,
  // а критерий горлышка и цели K выражаются через raw-координаты (низ
  // зеркальной полосы = C0 − raw, см. placeIntoBands).
  const rawRects = new Map<string, LgRect>();
  for (const [id, cross] of ctx.crossOf) {
    const size = ctx.sizeOf(id);
    rawRects.set(id, { x: 0, y: cross, width: size.width, height: size.height });
  }
  const geometry = computeGroupGeometry(expandedArch, rawRects, visibility);

  // Низы блоков каждой полосы на позициях фазы A и их корневые семьи:
  // «дно полосы без семьи» для кандидата — максимум низов ЧУЖИХ юнитов
  // (другие семьи и несгруппированные ДБ); нет чужих юнитов — верх полосы
  // (глубина 0). Низ в размещённых координатах: чётная полоса — raw +
  // сдвиг полосы; зеркальная — C0 − raw (см. placeIntoBands).
  const bandCount = Math.ceil(ctx.layers.length / ctx.bandSize);
  const bandTopOf = (band: number): number => ORIGIN + (ctx.bandOffset[band] ?? 0);
  const bandBlockBottoms = new Map<number, Array<{ root: string | null; bottom: number }>>();
  for (let band = 0; band < bandCount; band += 1) {
    const mirrored = band % 2 === 1;
    const bandTop = bandTopOf(band);
    // Константа зеркала: y' = C0 − raw (см. placeIntoBands).
    const mirrorC0 = bandTop + (ctx.bandHeight[band] ?? 0) + ORIGIN;
    const entries: Array<{ root: string | null; bottom: number }> = [];
    for (const layer of ctx.layers.slice(band * ctx.bandSize, (band + 1) * ctx.bandSize)) {
      for (const id of ctx.columns.get(layer) ?? []) {
        const raw = ctx.crossOf.get(id) ?? ORIGIN;
        const bottom = mirrored
          ? mirrorC0 - raw
          : raw + ctx.sizeOf(id).height + (ctx.bandOffset[band] ?? 0);
        entries.push({ root: ctx.rootGroupOf.get(id) ?? null, bottom });
      }
    }
    bandBlockBottoms.set(band, entries);
  }
  // Дно полосы без семьи-кандидата: максимум низов чужих блоков полосы.
  const bandFloorWithout = (band: number, rootId: string): number => {
    let floor = bandTopOf(band);
    for (const entry of bandBlockBottoms.get(band) ?? []) {
      if (entry.root === rootId) continue; // члены семьи-кандидата — не «чужие»
      floor = Math.max(floor, entry.bottom);
    }
    return floor;
  };

  // Структура семей: прямые ДБ-члены и дети-ЛГ (по id — детерминизм).
  const knownGroupIds = new Set(groups.map((g) => g.id));
  const directBlocks = new Map<string, string[]>();
  for (const block of ctx.architecture.blocks) {
    if (block.external) continue;
    if (!block.groupId || !knownGroupIds.has(block.groupId)) continue;
    const list = directBlocks.get(block.groupId);
    if (list) list.push(block.id);
    else directBlocks.set(block.groupId, [block.id]);
  }
  for (const list of directBlocks.values()) list.sort((a, b) => a.localeCompare(b));
  const childGroups = new Map<string, string[]>();
  for (const group of groups) {
    if (!group.parentId || !knownGroupIds.has(group.parentId)) continue;
    const list = childGroups.get(group.parentId);
    if (list) list.push(group.id);
    else childGroups.set(group.parentId, [group.id]);
  }
  for (const list of childGroups.values()) list.sort((a, b) => a.localeCompare(b));
  // Атомарные юниты семьи в порядке обхода дерева: прямые члены, затем
  // поддерево каждой вложенной ЛГ целиком (конкатенация = прогон семьи).
  const atomicUnitsOf = (rootId: string): FamilyUnit[] => {
    const units: FamilyUnit[] = [];
    for (const id of directBlocks.get(rootId) ?? []) {
      units.push({ memberIds: [id], groupId: null });
    }
    for (const child of childGroups.get(rootId) ?? []) {
      units.push({
        memberIds: subtreeBlockIds(expandedArch, child).filter((id) => ctx.internalIds.has(id)),
        groupId: child,
      });
    }
    return units;
  };
  // Высота прогона юнита при вплотной укладке (фаза A: члены юнита стоят
  // вплотную с ROW_GAP — стадия 3).
  const unitRunHeight = (unit: FamilyUnit): number => {
    let sum = 0;
    for (const id of unit.memberIds) sum += ctx.sizeOf(id).height;
    return sum + Math.max(unit.memberIds.length - 1, 0) * ROW_GAP;
  };
  // Колоночное заполнение с балансировкой: границы колонок — по кумулятивной
  // высоте прогонов юнитов (цель — total / K на колонку); юниты атомарны
  // (не делятся между колонками). Детерминировано: границы — первые индексы,
  // чья кумулятивная высота достигает доли r/K (остаток колонок — не пустые).
  const distributeUnits = (units: FamilyUnit[], k: number): FamilyUnit[][] => {
    const heights = units.map(unitRunHeight);
    // prefixEnd[i] — кумулятивная высота прогона первых i юнитов (с зазорами).
    const prefixEnd: number[] = [0];
    for (let i = 1; i <= units.length; i += 1) {
      prefixEnd.push(prefixEnd[i - 1] + heights[i - 1] + (i > 1 ? ROW_GAP : 0));
    }
    const total = prefixEnd[units.length];
    const bounds: number[] = [0];
    for (let r = 1; r < k; r += 1) {
      const ideal = (total * r) / k;
      let b = bounds[r - 1] + 1;
      const cap = units.length - (k - r);
      while (b < cap && prefixEnd[b] < ideal - 1e-6) b += 1;
      bounds.push(b);
    }
    bounds.push(units.length);
    const columnUnits: FamilyUnit[][] = [];
    for (let r = 0; r < k; r += 1) {
      columnUnits.push(units.slice(bounds[r], bounds[r + 1]));
    }
    return columnUnits;
  };
  // Оценка габаритов рамки при данном распределении: колонки стягиваются
  // от общей верхней границы T; охват юнита переносится сдвигом (жёсткая
  // копия прогона фазы A); рамка = union охватов колонок + отступ.
  const estimateFrameAt = (
    columnUnits: FamilyUnit[][],
    baseLayerWidth: number,
  ): { height: number; width: number } | null => {
    const memberIds = columnUnits.flat().flatMap((unit) => unit.memberIds);
    if (memberIds.length === 0) return null;
    const top = Math.min(...memberIds.map((id) => ctx.crossOf.get(id) ?? ORIGIN));
    let coverTop = Infinity;
    let coverBottom = -Infinity;
    let maxUnitWidth = 0;
    for (const column of columnUnits) {
      let y = top;
      for (const unit of column) {
        const memberMin = Math.min(...unit.memberIds.map((id) => ctx.crossOf.get(id) ?? ORIGIN));
        if (unit.groupId) {
          const rect = geometry.get(unit.groupId)?.rect;
          if (!rect) return null;
          coverTop = Math.min(coverTop, y + rect.y - memberMin);
          coverBottom = Math.max(coverBottom, y + rect.y + rect.height - memberMin);
          maxUnitWidth = Math.max(maxUnitWidth, rect.width);
        } else {
          const size = ctx.sizeOf(unit.memberIds[0]);
          coverTop = Math.min(coverTop, y);
          coverBottom = Math.max(coverBottom, y + size.height);
          maxUnitWidth = Math.max(maxUnitWidth, size.width);
        }
        y += unitRunHeight(unit) + ROW_GAP;
      }
    }
    // Ширина: (K−1) шагов колонок базового слоя (чужие юниты слоя могут
    // быть шире — консервативная оценка) + охват самого широкого юнита.
    const height = coverBottom - coverTop + LG_FRAME_PADDING * 2;
    const width =
      (columnUnits.length - 1) * (baseLayerWidth + COLUMN_GAP) +
      maxUnitWidth +
      LG_FRAME_PADDING * 2;
    return { height, width };
  };

  // Отбор кандидатов и выбор K по корневым ЛГ (по возрастанию id).
  const plans: FamilyColumnPlan[] = [];
  for (const rootId of groups
    .filter((g) => !g.parentId || !knownGroupIds.has(g.parentId))
    .map((g) => g.id)
    .sort((a, b) => a.localeCompare(b))) {
    const members = subtreeBlockIds(expandedArch, rootId).filter((id) => ctx.internalIds.has(id));
    // Семьи из 1–2 членов и пустые ЛГ — не кандидаты (граничные случаи спеки).
    if (members.length < 3) continue;
    const layer = ctx.layerOf.get(members[0]);
    if (layer === undefined) continue;
    // Семья свернута в один слой (стадия 1б) — иначе не кандидат.
    let sameLayer = true;
    for (const id of members) {
      if (ctx.layerOf.get(id) !== layer) {
        sameLayer = false;
        break;
      }
    }
    if (!sameLayer) continue;
    const layerIndex = ctx.layers.indexOf(layer);
    if (layerIndex < 0) continue;
    const band = Math.floor(layerIndex / ctx.bandSize);
    const cover = geometry.get(rootId)?.rect;
    if (!cover) continue;
    const bandTop = bandTopOf(band);
    const mirrored = band % 2 === 1;
    const mirrorC0 = bandTop + (ctx.bandHeight[band] ?? 0) + ORIGIN;
    const frameBottom = mirrored
      ? mirrorC0 - cover.y
      : cover.y + cover.height + (ctx.bandOffset[band] ?? 0);
    const floor = bandFloorWithout(band, rootId);
    // Горлышко: рамка СТРОГО выступает за дно полосы без семьи-кандидата.
    if (!(frameBottom > floor)) continue;
    const targetHeight = floor - bandTop;
    const units = atomicUnitsOf(rootId);
    const maxK = Math.min(4, units.length);
    let chosen = 1;
    for (let k = 2; k <= maxK; k += 1) {
      const columnUnits = distributeUnits(units, k);
      const estimate = estimateFrameAt(columnUnits, ctx.columnWidth.get(layer) ?? 0);
      if (!estimate) continue;
      if (estimate.height > targetHeight) continue;
      const ratio = estimate.width / Math.max(estimate.height, 1);
      if (ratio < READABLE_RATIO_MIN || ratio > READABLE_RATIO_MAX) continue;
      chosen = k;
      break;
    }
    if (chosen < 2) continue;
    const columnUnits = distributeUnits(units, chosen);
    plans.push({
      rootId,
      baseLayer: layer,
      k: chosen,
      columnMembers: columnUnits.map((column) => column.flatMap((unit) => unit.memberIds)),
    });
  }
  // Одна расширяющаяся семья на базовый слой (первая по идентификатору):
  // колонки второй семьи из того же слоя разорвали бы соседство колонок
  // первой. Отброшенная семья остаётся одноколоночной до следующей
  // операции автораскладки.
  const claimedLayers = new Set<number>();
  const result: FamilyColumnPlan[] = [];
  for (const plan of plans) {
    if (claimedLayers.has(plan.baseLayer)) continue;
    claimedLayers.add(plan.baseLayer);
    result.push(plan);
  }
  return result;
}

/** Элемент прохода разрешения наложений: рамка ЛГ или несгруппированный ДБ. */
interface ResolveItem {
  id: string;
  /** id ЛГ; null — несгруппированный ДБ (двигается сам). */
  group: string | null;
  /** Корневая ЛГ двигает всё поддерево; вложенная — только своё. */
  root: boolean;
  /** С непустым поддеревом двигается; пустая ЛГ — статичный якорь. */
  movable: boolean;
}

/**
 * Разрешение наложений рамок ЛГ после слоёной раскладки (v0.03.01k).
 *
 * Охватывающий прямоугольник ЛГ строится по членам в нескольких колонках,
 * поэтому рамки разных ЛГ (и рамка поверх чужого ДБ) могут пересекаться,
 * хотя сами домены пересечений не имеют. Размещение — сверху вниз по
 * текущим позициям: уже размещённый элемент — препятствие для следующих,
 * ещё не размещённый уступит сам при своём размещении (пуш против позиций,
 * которые ещё изменятся в этом же проходе, даёт взаимные «догонялки» семей
 * и расходимость). Подвижные единицы:
 *
 * 1. рамка-КОРЕНЬ («семья») — переезжает со всем поддеревом (вложенные
 *    рамки и члены едут вместе с корнем — жёсткая вложенность, как при
 *    переносе родителя, Ф-78); соперничает с другими корнями,
 *    несгруппированными ДБ и статичными якорями;
 * 2. рамка вложенной ЛГ — соперничает только с рамками соседей и членами
 *    своей семьи вне своего поддерева (конфликт с чужой семьёй —
 *    ответственность её корня; выросший от сдвига потомка охват предка
 *    гасится на следующем проходе — семья переедет целиком);
 * 3. несгруппированный ДБ — двигается сам.
 *
 * Каждый элемент сдвигается вниз на минимальную величину, уводящую его
 * прямоугольник из всех наложений по вертикали (с зазором LG_LAYOUT_GAP);
 * полная вложенность (рамки предков и потомков, члены своего поддерева)
 * наложением не считается. Пустые ЛГ (нет членов — двигать нечего) —
 * статичные якоря-препятствия. Раскладка считается для развёрнутого
 * состояния всех ЛГ: свёрнутая плашка встаёт в угол охвата членов и при
 * последующем разворачивании соседей не перекрывает. Сдвиги только вниз,
 * координаты растут монотонно — проходы сходятся; предохранительный
 * предел — LG_RESOLVE_PASSES. Позиции изменяются на месте (positions —
 * внутренний словарь computeAutoLayout). Экспортируется для тестов
 * (tests/unit/layout.test.ts).
 */
export function resolveGroupOverlaps(
  architecture: Pick<Architecture, 'blocks' | 'edges' | 'groups'>,
  positions: Map<string, LayoutPosition>,
  sizeOf: (id: string) => LayoutSize,
): void {
  const groups = architecture.groups ?? [];
  if (groups.length === 0) return;

  // Видимость и геометрия для развёрнутого состояния всех ЛГ.
  const expandedArch: Pick<Architecture, 'blocks' | 'groups'> = {
    ...architecture,
    groups: groups.map((g) => ({ ...g, collapsed: false })),
  };
  const visibility = computeGroupVisibility(expandedArch);
  const liveRects = new Map<string, LgRect>();
  for (const [id, position] of positions) {
    const size = sizeOf(id);
    liveRects.set(id, { x: position.x, y: position.y, width: size.width, height: size.height });
  }

  // Поддеревья каждой ЛГ: блоки (сдвиг, исключения) и группы (исключения),
  // цепочка предков (рамки предков — не препятствие для потомка).
  const subtreeBlocksOf = new Map<string, Set<string>>();
  const subtreeGroupsOf = new Map<string, Set<string>>();
  const ancestorsOf = new Map<string, Set<string>>();
  for (const group of groups) {
    subtreeBlocksOf.set(group.id, new Set(subtreeBlockIds(expandedArch, group.id)));
    subtreeGroupsOf.set(group.id, new Set(groupSubtree(groups, group.id)));
    ancestorsOf.set(group.id, new Set(groupAncestors(groups, group.id)));
  }
  const knownGroupIds = new Set(groups.map((g) => g.id));
  const groupedBlocks = new Set(
    architecture.blocks
      .filter((b) => b.groupId && knownGroupIds.has(b.groupId))
      .map((b) => b.id),
  );

  // Корень семьи для каждой ЛГ и каждого сгруппированного ДБ (чужие семьи
  // друг с другом не соперничают на уровне вложенных рамок — накрываются
  // конфликтом корней, см. правила препятствий ниже).
  const familyRootOfGroup = new Map<string, string>();
  for (const group of groups) {
    const chain = groupAncestors(groups, group.id);
    familyRootOfGroup.set(group.id, chain.length > 0 ? chain[chain.length - 1] : group.id);
  }
  const familyRootOfBlock = new Map<string, string>();
  for (const block of architecture.blocks) {
    if (!block.groupId || !knownGroupIds.has(block.groupId)) continue;
    familyRootOfBlock.set(block.id, familyRootOfGroup.get(block.groupId)!);
  }

  // Сдвиг блоков вниз на dy (позиции + живые рамки).
  const shiftDown = (ids: Iterable<string>, dy: number): void => {
    for (const id of ids) {
      const position = positions.get(id);
      if (position) positions.set(id, { x: position.x, y: position.y + dy });
      const rect = liveRects.get(id);
      if (rect) liveRects.set(id, { ...rect, y: rect.y + dy });
    }
  };

  for (let pass = 0; pass < LG_RESOLVE_PASSES; pass += 1) {
    let geometry = computeGroupGeometry(expandedArch, liveRects, visibility);
    const rectOf = (item: ResolveItem): LgRect =>
      item.group ? geometry.get(item.id)!.rect : liveRects.get(item.id)!;

    // Элементы: рамки ЛГ (корневые и вложенные; пустые — статичные якоря)
    // и все внутренние ДБ (несгруппированные двигаются, сгруппированные —
    // статичные препятствия внутри своих семей). Порядок: сверху вниз,
    // затем слева направо, затем id (детерминизм).
    const items: ResolveItem[] = [];
    for (const group of groups) {
      items.push({
        id: group.id,
        group: group.id,
        root: !group.parentId,
        movable: subtreeBlocksOf.get(group.id)!.size > 0,
      });
    }
    for (const block of architecture.blocks) {
      if (block.external) continue;
      if (!liveRects.has(block.id)) continue;
      const grouped = groupedBlocks.has(block.id);
      items.push({ id: block.id, group: null, root: false, movable: !grouped });
    }
    items.sort((a, b) => {
      const ra = rectOf(a);
      const rb = rectOf(b);
      return ra.y - rb.y || ra.x - rb.x || a.id.localeCompare(b.id);
    });

    let pushed = false;
    // Размещение сверху вниз: уже размещённые элементы — препятствия,
    // ещё не размещённые уступят сами, когда до них дойдёт очередь.
    // Пуш против позиций, которые ещё изменятся в этом же проходе,
    // даёт взаимные догонялки семей — расходимость.
    const placed = new Set<ResolveItem>();
    for (const item of items) {
      if (!item.movable) continue;
      const itemRect = rectOf(item);
      const ownBlocks = item.group ? subtreeBlocksOf.get(item.group)! : null;
      const ownGroups = item.group ? subtreeGroupsOf.get(item.group)! : null;
      const itemAncestors = item.group ? ancestorsOf.get(item.group)! : null;
      let required = 0;
      const myRoot = item.group ? familyRootOfGroup.get(item.id) : undefined;
      for (const other of items) {
        if (other === item) continue;
        // Ещё не размещённый подвижный элемент — не препятствие: при своём
        // размещении он уступит всем уже размещённым. Исключение —
        // несгруппированный ДБ для рамки-корня: рамка уступает чужому ДБ
        // (он стоит в своём слоте потока, охват ЛГ — искусственный), а не
        // наоборот; циклов это не создаёт — ДБ не двигает семьи.
        if (
          other.movable &&
          !placed.has(other) &&
          !(item.root && other.group === null)
        ) {
          continue;
        }
        /* Правила препятствий.
         *
         * Рамка-КОРЕНЬ отвечает за внешний контур семьи: соперничает
         * с рамками других КОРНЕЙ, несгруппированными ДБ и якорями;
         * свои члены и свои вложенные рамки — своя вложенность, чужие
         * вложенные рамки сидят внутри своих корней (накрываются
         * конфликтом корней).
         *
         * Вложенная рамка соперничает только с элементами СВОЕЙ семьи
         * (рамки соседей и чужие ДБ вне своего поддерева): конфликт
         * с чужой семьей — ответственность её корня; иначе вырастающий
         * охват предка запускает встречные пуши семей — расходимся.
         *
         * Несгруппированный ДБ соперничает с корневыми рамками
         * (вложенные сидят внутри своих корней) и другими ДБ.
         */
        if (item.group) {
          if (other.group === null) {
            // ДБ: корень отвечает за внешний контур (несгруппированные и
            // чужие члены накрываются конфликтом корней); вложенная рамка
            // соперничает только с членами своей семьи вне своего поддерева.
            const otherRoot = familyRootOfBlock.get(other.id);
            if (item.root) {
              if (otherRoot === myRoot) continue; // свой член — своя вложенность
            } else {
              if (otherRoot !== myRoot) continue; // чужие ДБ — не соперники
              if (ownBlocks!.has(other.id)) continue; // свои члены
            }
          } else {
            if (familyRootOfGroup.get(other.id) !== myRoot) {
              if (!item.root || !other.root) continue; // только корень с корнем
            }
            if (ownGroups!.has(other.id) || itemAncestors!.has(other.id)) continue;
          }
        } else {
          // Несгруппированный ДБ: чужие/свои вложенные рамки и сгруппированные
          // ДБ накрываются рамкой их корня.
          if (other.group !== null && !other.root) continue;
          if (other.group === null && familyRootOfBlock.has(other.id)) continue;
        }
        const rect = rectOf(other);
        const overlapsY =
          itemRect.y < rect.y + rect.height + LG_LAYOUT_GAP &&
          itemRect.y + itemRect.height + LG_LAYOUT_GAP > rect.y;
        const overlapsX =
          itemRect.x < rect.x + rect.width && itemRect.x + itemRect.width > rect.x;
        if (overlapsY && overlapsX) {
          required = Math.max(required, rect.y + rect.height + LG_LAYOUT_GAP - itemRect.y);
        }
      }
      if (required > 0) {
        // Корневая ЛГ переезжает со всем поддеревом (семья жёстко), вложенная
        // — только со своим; ДБ — сам.
        shiftDown(ownBlocks ?? [item.id], required);
        pushed = true;
        // Рамки предков выросшего охвата пересчитываются до проверки
        // следующих элементов прохода.
        geometry = computeGroupGeometry(expandedArch, liveRects, visibility);
      }
      placed.add(item);
    }
    if (!pushed) break;
  }
}

/* -------------------------------------------------------------------- */
/* Усадка полос при автоматической раскладке (v0.03.02i)                    */
/* -------------------------------------------------------------------- */

/** Юнит усадки полос: корневая семья ЛГ (рамка) или несгруппированный ДБ. */
interface ShrinkUnit {
  /** Стабильный ключ (детерминизм сортировки): «fam:<id>» или «blk:<id>». */
  key: string;
  /** Охват юнита: рамка развёрнутой семьи или прямоугольник ДБ. */
  rect: LgRect;
  /** Номер полосы; -1 — статичный якорь (пустая ЛГ), препятствие для всех. */
  band: number;
  /** Юнит сдвигается (у пустой семьи двигать нечего). */
  movable: boolean;
  /** id ДБ, чьи позиции сдвигаются вместе с юнитом (у семьи — всё поддерево). */
  shiftIds: string[];
}

/**
 * Усадка полос после слоёной раскладки (v0.03.02i, спецификация 011, Ц-3).
 *
 * Разрешение наложений рамок ЛГ (3в) сдвигает семьи только вниз, а медианное
 * выравнивание оставляет вертикальные разрежения — в полосах остаются щели
 * и «подвалы», периметр раздувается. Функция стягивает юниты каждой полосы
 * вверх: корневые семьи ЛГ целиком (со всем поддеревом) и несгруппированные
 * ДБ ставятся максимально близко к верху полосы (якорь) и уже размещённым
 * юнитам с перекрытием по горизонтали. Юниты предыдущих полос и пустые ЛГ
 * (статичные якоря) — препятствия; движение только вверх; зазоры — ROW_GAP
 * между ДБ и LG_LAYOUT_GAP с участием рамок, зазоры не увеличиваются.
 * Порядок доменов в колонках сохраняется: юниты не меняются местами по
 * вертикали (ход вверх не переводит юнит через размещённый выше).
 *
 * Позиции изменяются на месте (positions — внутренний словарь
 * computeAutoLayout). Вызывается до размещения внешних систем — они ставятся
 * по границам уже усаженного содержимого.
 */
function shrinkBands(
  architecture: Pick<Architecture, 'blocks' | 'groups'>,
  positions: Map<string, LayoutPosition>,
  sizeOf: (id: string) => LayoutSize,
  bandOf: (id: string) => number,
  bandTop: (band: number) => number,
  bandCount: number,
): void {
  const groups = architecture.groups ?? [];
  // Геометрия — для развёрнутого состояния всех ЛГ (раскладка считается
  // развёрнутой; скрытых ДБ на этой стадии нет).
  const expandedArch: Pick<Architecture, 'blocks' | 'groups'> =
    groups.length > 0
      ? { ...architecture, groups: groups.map((g) => ({ ...g, collapsed: false })) }
      : architecture;
  const visibility = computeGroupVisibility(expandedArch);
  const liveRects = new Map<string, LgRect>();
  for (const [id, position] of positions) {
    const size = sizeOf(id);
    liveRects.set(id, { x: position.x, y: position.y, width: size.width, height: size.height });
  }
  const geometry =
    groups.length > 0 ? computeGroupGeometry(expandedArch, liveRects, visibility) : null;

  const knownGroups = new Map(groups.map((g) => [g.id, g]));
  const units: ShrinkUnit[] = [];
  const unitOfBlock = new Map<string, ShrinkUnit>();
  for (const group of groups) {
    const isRoot = !group.parentId || !knownGroups.has(group.parentId);
    if (!isRoot) continue;
    const members = subtreeBlockIds(expandedArch, group.id).filter((id) => positions.has(id));
    const rect = geometry?.get(group.id)?.rect;
    if (!rect) continue;
    const unit: ShrinkUnit = {
      key: `fam:${group.id}`,
      rect: { ...rect },
      band: members.length > 0 ? bandOf(members[0]) : -1,
      movable: members.length > 0,
      shiftIds: members,
    };
    units.push(unit);
    for (const id of members) unitOfBlock.set(id, unit);
  }
  for (const block of architecture.blocks) {
    if (block.external) continue;
    if (unitOfBlock.has(block.id)) continue;
    if (!positions.has(block.id)) continue;
    const rect = liveRects.get(block.id)!;
    const unit: ShrinkUnit = {
      key: `blk:${block.id}`,
      rect: { ...rect },
      band: bandOf(block.id),
      movable: true,
      shiftIds: [block.id],
    };
    units.push(unit);
    unitOfBlock.set(block.id, unit);
  }
  if (units.length === 0) return;

  const shiftUp = (unit: ShrinkUnit, dy: number): void => {
    unit.rect = { ...unit.rect, y: unit.rect.y - dy };
    for (const id of unit.shiftIds) {
      const position = positions.get(id);
      if (position) positions.set(id, { x: position.x, y: position.y - dy });
      const live = liveRects.get(id);
      if (live) liveRects.set(id, { ...live, y: live.y - dy });
    }
  };

  // Статичные якоря — пустые ЛГ (band = -1, двигать нечего): препятствия
  // для юнитов ВСЕХ полос, как в resolveGroupOverlaps — иначе усадка
  // поднимает ДБ в рамку пустой ЛГ (review 011, дефект 2).
  const anchors = units.filter((u) => u.band === -1);
  for (let band = 0; band < bandCount; band += 1) {
    const anchor = bandTop(band);
    const inBand = units.filter((u) => u.band === band);
    const above = units.filter((u) => u.band >= 0 && u.band < band);
    const ordered = [...inBand].sort(
      (a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x || a.key.localeCompare(b.key),
    );
    for (const unit of ordered) {
      if (!unit.movable) continue;
      let required = anchor;
      const consider = (other: ShrinkUnit): void => {
        // Перекрытие по горизонтали — соперничество по вертикали.
        if (
          !(
            unit.rect.x < other.rect.x + other.rect.width &&
            unit.rect.x + unit.rect.width > other.rect.x
          )
        ) {
          return;
        }
        const frames = other.key.startsWith('fam:') || unit.key.startsWith('fam:');
        const gap = frames ? LG_LAYOUT_GAP : ROW_GAP;
        required = Math.max(required, other.rect.y + other.rect.height + gap);
      };
      for (const other of above) consider(other);
      for (const other of anchors) consider(other);
      for (const other of ordered) {
        if (other === unit) continue;
        if (other.rect.y <= unit.rect.y) consider(other);
      }
      const target = Math.max(anchor, required);
      if (target < unit.rect.y) shiftUp(unit, unit.rect.y - target);
    }
  }
}

/* -------------------------------------------------------------------- */
/* Уплотнение периметра при свёртывании ЛГ (v0.03.02a)                    */
/* -------------------------------------------------------------------- */

/** Юнит уплотнения: семья ЛГ целиком или несгруппированный ДБ. */
interface CompactUnit {
  /** Стабильный ключ (детерминизм сортировки): «fam:<id>» или «blk:<id>». */
  key: string;
  /** Охват юнита: рамка развёрнутой семьи, свёрнутая плашка или прямоугольник ДБ
   *  (для столкновений — рамки учитываются с отступом). */
  rect: LgRect;
  /** Охват СОДЕРЖИМОГО юнита без отступа рамки (члены семьи, плашка, ДБ):
   *  якорь стягивания — верх/лево исходного периметра контента, чтобы
   *  отступ рамки соседа не тянул содержимое выше исходной границы. */
  anchorRect: LgRect;
  /** Юнит сдвигается (у пустой семьи двигать нечего). */
  movable: boolean;
  /** id ДБ, чьи позиции сдвигаются вместе с юнитом (у семьи — всё поддерево,
   *  включая скрытые: скрытые ДБ сохраняют смещение для развёртывания). */
  shiftIds: string[];
}

/**
 * Обобщённое уплотнение периметра (v0.03.02i).
 *
 * Развитие compactAfterCollapse (v0.03.02a): работает на ЛЮБОЙ диаграмме —
 * не требует свёрнутых ЛГ и скрытых ДБ, поэтому закрывает пустоты, созданные
 * самой раскладкой или ручными операциями, а не только свёртыванием.
 * Семантика юнитов и зазоров прежняя:
 *
 * 1. юнит — корневая ЛГ целиком (рамка развёрнутой семьи, свёрнутая плашка;
 *    скрытые члены следуют за юнитом — семья восстанавливается со своими
 *    взаимными смещениями, как при переносе ЛГ целиком, Ф-78) или
 *    несгруппированный видимый ДБ; вложенные рамки входят в охват своего
 *    корня и отдельно не двигаются;
 * 2. стягивание многопроходное (v0.03.02i): чередование осей Y и X до
 *    неподвижной точки, лимит COMPACT_ROUNDS раундов — диагональные
 *    «карманы», не закрываемые одним проходом Y→X, закрываются повторными;
 *    по каждой оси юниты в порядке возрастания координаты ставятся максимально
 *    близко к якорю и уже размещённым, с которыми пересекаются по
 *    перпендикулярной оси; зазоры — ROW_GAP между ДБ, LG_LAYOUT_GAP с
 *    участием рамок, COLUMN_GAP по горизонтали; существующие зазоры
 *    НЕ увеличиваются (юнит не двигается, если требуемая позиция дальше
 *    текущей); движение только вверх/влево;
 * 3. верхняя/левая граница исходного периметра контента — якорь: выше/левее
 *    исходного охвата внутренних ДБ юниты не поднимаются, площадь периметра
 *    только уменьшается;
 * 4. внешние системы — статичные препятствия: стянутые юниты не
 *    накладываются на них; пустые ЛГ (двигать нечего) — статичные якоря.
 *
 * Чистая функция: архитектура не изменяется. Возвращает новые позиции
 * только для сдвинутых ДБ (id → позиция) или null, если сдвигать было
 * нечего. Вызывается из projectStore (команда «Уплотнить», свёртывание ЛГ).
 */
export function compactPerimeter(
  architecture: Pick<Architecture, 'blocks' | 'edges' | 'groups'>,
  liveRects?: Map<string, LgRect> | null,
): Record<string, { x: number; y: number }> | null {
  const groups = architecture.groups ?? [];
  const visibility = computeGroupVisibility(architecture);

  const rectOfBlock = (id: string): LgRect => {
    const live = liveRects?.get(id);
    if (live) return live;
    const block = architecture.blocks.find((b) => b.id === id);
    return blockRect(block ?? { id, position: undefined }, null);
  };

  const knownGroups = new Map(groups.map((g) => [g.id, g]));
  // Юниты: корневые ЛГ (развёрнутые и свёрнутые — плашка тоже двигается,
  // иначе «свернуть все ЛГ» оставило бы плашки раскиданными по старой
  // раскладке) и несгруппированные видимые ДБ. Скрытые семьи и скрытые
  // ДБ отдельно не двигаются: скрытые члены следуют за своей корневой ЛГ.
  const units: CompactUnit[] = [];
  const unitOfBlock = new Map<string, CompactUnit>();
  const geometry =
    groups.length > 0 ? computeGroupGeometry(architecture, liveRects ?? null, visibility) : null;
  for (const group of groups) {
    const isRoot = !group.parentId || !knownGroups.has(group.parentId);
    if (!isRoot) continue;
    const visible =
      visibility.visibleExpanded.has(group.id) || visibility.visibleCollapsed.has(group.id);
    if (!visible) continue;
    const members = subtreeBlockIds(architecture, group.id);
    const rect = geometry?.get(group.id)?.rect;
    if (!rect) continue;
    // Охват содержимого: у свёрнутой семьи — плашка, у развёрнутой — охват
    // членов без отступа рамки (рамка выступает за контент на LG_FRAME_PADDING
    // и не должна задавать границу исходного периметра для якоря).
    const collapsed = visibility.visibleCollapsed.has(group.id);
    const anchorRect =
      collapsed || members.length === 0
        ? rect
        : {
            x: rect.x + LG_FRAME_PADDING,
            y: rect.y + LG_FRAME_PADDING,
            width: Math.max(rect.width - LG_FRAME_PADDING * 2, 1),
            height: Math.max(rect.height - LG_FRAME_PADDING * 2, 1),
          };
    const unit: CompactUnit = {
      key: `fam:${group.id}`,
      rect,
      anchorRect,
      movable: members.length > 0,
      shiftIds: members,
    };
    units.push(unit);
    for (const id of members) unitOfBlock.set(id, unit);
  }
  for (const block of architecture.blocks) {
    if (block.external) continue;
    if (visibility.hiddenBlocks.has(block.id)) continue;
    if (unitOfBlock.has(block.id)) continue;
    const rect = rectOfBlock(block.id);
    const unit: CompactUnit = {
      key: `blk:${block.id}`,
      rect,
      anchorRect: rect,
      movable: true,
      shiftIds: [block.id],
    };
    units.push(unit);
    unitOfBlock.set(block.id, unit);
  }
  if (units.length === 0) return null;
  // Внешние системы — статичные препятствия: стянутые юниты не накладываются
  // на них (как при автораздвижении, planExpandShift). Границу периметра
  // (якорь стягивания) они не задают — стоят за рамкой.
  const obstacles: CompactUnit[] = architecture.blocks
    .filter((b) => b.external)
    .map((b, index) => ({
      key: `ext:${b.id}-${index}`,
      rect: rectOfBlock(b.id),
      anchorRect: rectOfBlock(b.id),
      movable: false,
      shiftIds: [],
    }));

  // Сдвиг юнита: прямоугольник (рамка/плашка/ДБ), живые прямоугольники
  // видимых членов и итоговые позиции — одним приращением по оси.
  const moved = new Map<string, { x: number; y: number }>();
  const shiftUnit = (unit: CompactUnit, dx: number, dy: number): void => {
    unit.rect = { ...unit.rect, x: unit.rect.x + dx, y: unit.rect.y + dy };
    unit.anchorRect = { ...unit.anchorRect, x: unit.anchorRect.x + dx, y: unit.anchorRect.y + dy };
    for (const id of unit.shiftIds) {
      const position = moved.get(id) ?? rectOfBlock(id);
      moved.set(id, { x: position.x + dx, y: position.y + dy });
    }
  };

  const perpendOverlap = (a: LgRect, b: LgRect, axis: 'y' | 'x'): boolean => {
    if (axis === 'y') return a.x < b.x + b.width && a.x + a.width > b.x;
    return a.y < b.y + b.height && a.y + a.height > b.y;
  };
  const axisStart = (rect: LgRect, axis: 'y' | 'x'): number => (axis === 'y' ? rect.y : rect.x);
  const axisEnd = (rect: LgRect, axis: 'y' | 'x'): number =>
    axis === 'y' ? rect.y + rect.height : rect.x + rect.width;
  // Зазор по оси: ДБ-ДБ — как в слоёной раскладке, с участием рамок ЛГ —
  // как в разрешении наложений; по горизонтали — зазор колонок.
  const gapFor = (axis: 'y' | 'x', framesInvolved: boolean): number => {
    if (axis === 'x') return COLUMN_GAP;
    return framesInvolved ? LG_LAYOUT_GAP : ROW_GAP;
  };
  /** В паре участвует рамка ЛГ (или внешняя система) — зазор рамочный. */
  const framesInvolved = (a: CompactUnit, b: CompactUnit): boolean =>
    a.key.startsWith('fam:') || b.key.startsWith('fam:') || b.key.startsWith('ext:');

  // Проход по оси возвращает true, если хотя бы один юнит сдвинулся:
  // цикл раундов идёт до НЕПОДВИЖНОЙ ТОЧКИ (ни одного движения в раунде),
  // а не до «отсутствия новых сдвинутых id» — иначе глубокие диагональные
  // карманы обрываются до полного стягивания (review 011, дефект 1).
  const compactAxis = (axis: 'y' | 'x'): boolean => {
    // Якорь — исходная верхняя/левая граница КОНТЕНТА внутренних юнитов
    // (охват членов без отступа рамки; внешние системы стоят за рамкой
    // и границу не задают): выше/левее исходного периметра юниты не
    // поднимаются — площадь периметра только уменьшается.
    let anchor = Infinity;
    for (const unit of units) {
      anchor = Math.min(anchor, axisStart(unit.anchorRect, axis));
    }
    if (!Number.isFinite(anchor)) return false;
    let changed = false;
    const all = [...units, ...obstacles];
    const otherAxis: 'y' | 'x' = axis === 'y' ? 'x' : 'y';
    const ordered = [...all].sort((a, b) => {
      const diff = axisStart(a.rect, axis) - axisStart(b.rect, axis);
      if (diff !== 0) return diff;
      const diff2 = axisStart(a.rect, otherAxis) - axisStart(b.rect, otherAxis);
      if (diff2 !== 0) return diff2;
      return a.key.localeCompare(b.key);
    });
    for (const unit of ordered) {
      if (!unit.movable) continue;
      const start = axisStart(unit.rect, axis);
      let required = anchor;
      for (const other of ordered) {
        if (other === unit) continue;
        // Размещённые (координата меньше текущей) и статичные юниты —
        // препятствия; ещё не размещённые подвижные уступят сами при
        // своей обработке (как в resolveGroupOverlaps).
        const otherStart = axisStart(other.rect, axis);
        const isPlacedOrStatic = !other.movable || otherStart < start;
        if (!isPlacedOrStatic) continue;
        if (!perpendOverlap(unit.rect, other.rect, axis)) continue;
        const otherEnd = axisEnd(other.rect, axis);
        required = Math.max(required, otherEnd + gapFor(axis, framesInvolved(unit, other)));
      }
      // Цель — максимально близко к якорю и размещённым. Ход вверх/влево
      // не может создать пересечений с юнитами дальше по оси: исходные
      // прямоугольники не накладываются, а ход уводит юнит от них; с
      // размещёнными расходятся через required. Зазоры не увеличиваются
      // (юнит не двигается, если требуемая позиция дальше текущей).
      const target = Math.max(anchor, required);
      if (target < start) {
        const delta = start - target;
        shiftUnit(unit, axis === 'x' ? -delta : 0, axis === 'y' ? -delta : 0);
        changed = true;
      }
    }
    return changed;
  };

  // Многопроходное стягивание (v0.03.02i): Y и X чередуются до неподвижной
  // точки (в раунде не сдвинулся ни один юнит) или до лимита раундов.
  // Движение только вверх/влево ограничено якорем — цикл сходится; лимит
  // страхует от вырожденных конфигураций.
  for (let round = 0; round < COMPACT_ROUNDS; round += 1) {
    const movedY = compactAxis('y');
    const movedX = compactAxis('x');
    if (!movedY && !movedX) break;
  }

  if (moved.size === 0) return null;
  return Object.fromEntries(moved);
}

/**
 * Уплотнение периметра после свёртывания ЛГ (v0.03.02a, контракт сохранён).
 *
 * Свёртывание ЛГ скрывает её ДБ, но остальные домены остаются на местах —
 * в периметре остаются пустоты, площадь рамки целевой системы почти не
 * уменьшается (просьба: «минимизация площади периметра целевой системы
 * в том числе при схлопывании логических групп»). Функция стягивает
 * видимые юниты ВВЕРХ и ВЛЕВО, закрывая пустоты (детали — compactPerimeter,
 * v0.03.02i: многопроходное стягивание, обобщение на развёрнутые диаграммы).
 * Возвращает null, если свёртывание ничего не скрыло (площадь не может
 * уменьшиться) — вызов из projectStore при свёртывании ЛГ
 * (setGroupCollapsed, setAllGroupsCollapsed) в одной операции истории.
 */
export function compactAfterCollapse(
  architecture: Pick<Architecture, 'blocks' | 'edges' | 'groups'>,
  liveRects?: Map<string, LgRect> | null,
): Record<string, { x: number; y: number }> | null {
  const groups = architecture.groups ?? [];
  if (groups.length === 0) return null;
  const visibility = computeGroupVisibility(architecture);
  // Периметр может уменьшиться, только если свёртывание что-то скрыло.
  if (visibility.hiddenBlocks.size === 0) return null;
  return compactPerimeter(architecture, liveRects);
}

/* -------------------------------------------------------------------- */
/* Метрика плотности периметра (v0.03.02i)                                 */
/* -------------------------------------------------------------------- */

/**
 * Плотность периметра целевой системы (v0.03.02i, спецификация 011, Ц-4):
 * сумма площадей видимых внутренних ДБ, делённая на площадь рамки периметра
 * (охват видимых внутренних ДБ плюс FRAME_PADDING с каждой стороны).
 * Рамки ЛГ в числителе не суммируются — они перекрываются с членами.
 * Чистая функция, детерминирована; 0 для пустой архитектуры. Используется
 * тестами сэмплов как порог регрессии компактности.
 */
export function perimeterDensity(
  architecture: Pick<Architecture, 'blocks' | 'groups'>,
  positions: Map<string, LayoutPosition>,
  sizeOf?: (id: string) => LayoutSize,
): number {
  const size = (id: string): LayoutSize =>
    sizeOf?.(id) ?? { width: NODE_ESTIMATED_WIDTH, height: NODE_ESTIMATED_HEIGHT };
  const visibility = computeGroupVisibility(architecture);
  let contentArea = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const block of architecture.blocks) {
    if (block.external) continue;
    if (visibility.hiddenBlocks.has(block.id)) continue;
    const position = positions.get(block.id);
    if (!position) continue;
    const { width, height } = size(block.id);
    contentArea += width * height;
    minX = Math.min(minX, position.x);
    minY = Math.min(minY, position.y);
    maxX = Math.max(maxX, position.x + width);
    maxY = Math.max(maxY, position.y + height);
  }
  if (contentArea === 0) return 0;
  const frameArea =
    (maxX - minX + FRAME_PADDING * 2) * (maxY - minY + FRAME_PADDING * 2);
  return contentArea / frameArea;
}
