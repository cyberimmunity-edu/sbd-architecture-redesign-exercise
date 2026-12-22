/**
 * Хранилище проекта — раздел 8.2 ТЗ (zustand 5). Все мутации проходят через
 * commit() с сохранением снимка в историю операций (Ф-21, глубина 100).
 * Автосохранение в localStorage (Ф-22, ключ skib-lab-state-v1).
 * Слой store не выполняет бизнес-расчётов — они в src/engine.
 */

import { create } from 'zustand';
import type {
  Assignment,
  Block,
  Edge,
  ImportMessage,
  Project,
  SecurityFunction,
  SecuritySpec,
  SeqArrow,
  SeqBlock,
  SequenceDiagram,
  SystemMeta,
} from '../engine/types';
import {
  HISTORY_LIMIT,
  LG_DEFAULT_COLOR,
  LG_NAME_LIMIT,
  MAX_DOMAIN_GROUPS,
  MAX_DOMAINS,
  MAX_EDGES,
  MAX_LG_DEPTH,
  MAX_LIFELINES,
  MAX_SEQ_ARROWS,
  MAX_SEQ_BLOCKS,
  MAX_SEQUENCES,
  SEQ_TEXT_LIMIT,
  STORAGE_KEY,
  SYSTEM_NAME_LIMIT,
  emptyProject,
} from '../engine/types';
import type { DomainGroup } from '../engine/types';
import { decompose } from '../engine/decompose';
import type { DecomposeInput } from '../engine/decompose';
import { goalDistribution } from '../engine/coverage';
import { snapExternalsOutside } from '../engine/trust';
import { compactAfterCollapse, compactPerimeter } from '../engine/layout';
import {
  blocksRectAnchor,
  canReparentGroup,
  depthAllowed,
  groupAncestors,
  groupSubtree,
  normalizeGroupColor,
  planExpandShift,
  uniqueGroupName,
  type LgRect,
} from '../engine/groups';
import {
  canonicalInternalName,
  cleanBlocksAfterArrowRemoval,
  defaultGroupName,
  defaultLoopName,
  firstFreeColor,
  isConsecutive,
  joinBlockAtInsert,
  normalizeName,
  renumberArchitecture,
  uniqueSequenceName,
} from '../engine/sequence';

/** Выбор объекта интерфейса: домен, карточка функции, стрелка,
 *  цель безопасности или логическая группа (v0.02.03). */
export type Selection = { kind: 'domain' | 'card' | 'edge' | 'goal' | 'group'; id: string };

interface Snapshot {
  architecture: Project['architecture'];
  security: Project['security'];
  assignments: Assignment[];
  sequences: SequenceDiagram[];
}

/** Источник сообщений панели валидации: файл при загрузке или проверка диаграммы (v0.01.08). */
export interface ValidationState {
  errors: ImportMessage[];
  warnings: ImportMessage[];
  file?: string;
  /** «diagram» — кнопка «Проверить»; заголовки панели другие (v0.01.08). */
  context?: 'import' | 'diagram';
}

interface SkibStore {
  project: Project;
  selection: Selection | null;
  validation: ValidationState | null;
  past: Snapshot[];
  future: Snapshot[];
  hydrated: boolean;

  hydrate: () => void;
  setSelection: (selection: Selection | null) => void;
  setValidation: (validation: ValidationState | null) => void;

  loadArchitecture: (architecture: Project['architecture'], source?: string) => CascadeResult;
  loadSecurity: (security: SecuritySpec, source?: string) => void;
  loadState: (project: Project) => void;
  placeFunction: (functionId: string, blockId: string) => void;
  unplaceFunction: (functionId: string) => void;
  addDomain: (position?: { x: number; y: number }) => string | null;
  addExternalDomain: (position?: { x: number; y: number }) => string | null;
  /** Сброс карточки на свободное место канвы (v0.01.06): создаётся новый
   *  домен безопасности с функцией внутри — одной операцией с историей. */
  dropFunctionAsNewDomain: (
    functionId: string,
    position: { x: number; y: number },
  ) => string | null;
  updateDomain: (
    id: string,
    patch: Partial<Pick<Block, 'name' | 'cost' | 'trusted' | 'forceTrusted'>>,
  ) => void;
  deleteDomain: (id: string) => void;
  addEdge: (from: string, to: string) => string | null;
  updateEdge: (id: string, patch: Partial<Pick<Edge, 'label'>>) => void;
  deleteEdge: (id: string) => void;
  decomposeBlock: (input: DecomposeInput) => { ok: boolean; errors?: string[] };
  updatePositions: (positions: Record<string, { x: number; y: number }>) => void;
  /** Применение автоматической раскладки — операция с историей (v0.01.03). */
  applyAutoLayout: (positions: Record<string, { x: number; y: number }>) => void;
  /** Команда «Уплотнить» (v0.03.02i, спецификация 011): стягивание видимых
   *  юнитов (семьи ЛГ целиком, несгруппированные ДБ) вверх/влево на любой
   *  диаграмме — не требует свёрнутых ЛГ. Одна операция истории: Ctrl+Z
   *  возвращает прежний вид. Возвращает true, если позиции изменились;
   *  плотный периметр — false без записи в историю (AC-2). */
  compactPerimeterNow: (liveRects?: Map<string, LgRect> | null) => boolean;
  undo: () => void;
  redo: () => void;
  resetProject: () => void;

  /* ---- Логические группы (ЛГ) — v0.02.03, Ф-70…Ф-76 ---- */
  /** Создание ЛГ (Ф-70): имя (по умолчанию «Новая ЛГ», уникализируется),
   *  цвет из палитры (по умолчанию серый, П-15), члены-ДБ, родительская ЛГ
   *  (вложенность до MAX_LG_DEPTH, Ф-71). Возвращает id или null (лимит
   *  20 ЛГ или превышение глубины). Одна операция истории. */
  createGroup: (input: {
    name?: string;
    color?: string;
    memberIds?: string[];
    parentId?: string | null;
  }) => string | null;
  /** Правка имени/цвета ЛГ (Ф-70) и якоря пустой ЛГ (v0.02.03b:
   *  перетаскивание пустой рамки). Имя уникализируется, цвет приводится
   *  к палитре. Одна операция истории. */
  updateGroup: (
    id: string,
    patch: Partial<Pick<DomainGroup, 'name' | 'color' | 'collapsed' | 'position'>>,
  ) => void;
  /** Свёртывание/развёртывание одной ЛГ с автораздвижением (Ф-72,
   *  v0.03.01j): при разворачивании план сдвига поддерева (planExpandShift)
   *  применяется в той же операции истории — рамка не накладывается
   *  на соседей, ручное перемещение не требуется. liveRects — живые
   *  прямоугольники канвы (точные габариты; null — оценочные).
   *  v0.03.02a: при свёртывании периметр уплотняется (compactAfterCollapse)
   *  в той же операции истории — пустоты после скрытых ДБ закрываются,
   *  площадь периметра минимизируется (критерий v0.03.02a). Уплотнение —
   *  опциональное (opts.compact, по умолчанию выключено, v0.03.02a): без него
   *  ручное размещение блоков сохраняется — свёртывание только скрывает
   *  членов (рамка периметра следует за видимым содержимым).
   *  Флаг берётся из настроек вида канвы (viewStore.compactOnCollapse).
   *  Отдельный параметр вместо чтения viewStore — без циклического импорта
   *  store'ов. */
  setGroupCollapsed: (
    id: string,
    collapsed: boolean,
    liveRects?: Map<string, LgRect> | null,
    opts?: { compact?: boolean },
  ) => void;
  /** Удаление ЛГ (Ф-73): ДБ остаются, становятся несгруппированными;
   *  вложенные ЛГ удаляются тоже, их ДБ — несгруппированными.
   *  Одна операция истории. */
  deleteGroup: (id: string) => void;
  /** Включение ДБ в ЛГ или исключение (groupId = null) — перетаскивание
   *  и команды для нескольких выбранных ДБ (Ф-74). Одна операция истории.
   *  Опустевшая ЛГ получает якорь position для отображения пустой рамки. */
  setDomainsGroup: (blockIds: string[], groupId: string | null) => void;
  /** Свернуть/развернуть все ЛГ одной операцией истории (Ф-72).
   *  opts.compact (v0.03.02a) — уплотнение периметра при свёртывании;
   *  по умолчанию выключено (ручное размещение сохраняется). */
  setAllGroupsCollapsed: (collapsed: boolean, opts?: { compact?: boolean }) => void;
  /** Название целевой системы (v0.03.02a): правка плашки в правом верхнем
   *  углу рамки периметра (клик по плашке — инлайн-ввод). Пустая строка —
   *  название не задано (плашка показывает заполнитель); описание
   *  сохраняется. Лимит SYSTEM_NAME_LIMIT. Одна операция истории. */
  setSystemName: (name: string) => void;
  /** Перенос ЛГ под нового родителя (v0.03.02a: вставка вырезанной ЛГ в
   *  другую ЛГ создаёт вложенную ЛГ, на канву — верхний уровень). ДБ и
   *  вложенные ЛГ следуют за ЛГ (жёсткая вложенность, Ф-78). Ограничения:
   *  не вкладывать в саму себя/своё поддерево, глубина поддерева — не глубже
   *  MAX_LG_DEPTH (canReparentGroup). Одна операция истории. Возвращает
   *  успех (false — ЛГ или родитель не найдены, ограничение нарушено). */
  reparentGroup: (id: string, parentId: string | null) => boolean;
  /** Раскрытие свёрнутых ЛГ-предков перечисленных ДБ (Ф-76) — без записи
   *  в историю (подсветка не является операцией правки), сохраняется в
   *  автосохранение. */
  revealDomains: (blockIds: string[]) => void;

  /* ---- Режим «Диаграммы последовательности» (v0.02.01) ---- */
  /** Создание ДП (имя по умолчанию «Новая ДП» уникализируется; имя можно задать —
   *  например, имя наброшенной ЦБ, Ф-65); возвращает id или null (лимит 20). */
  createSequence: (name?: string) => string | null;
  /** «Очистить ДП» (Ф-66): линии жизни, стрелки и блоки активной ДП
   *  удаляются; одна операция истории. */
  clearSequence: (id: string) => void;
  /** Набрасывание ЦБ на канву (Ф-65): если ДП ещё нет — создаётся ДП с
   *  именем ЦБ и линиями жизни критичных доменов; один шаг истории. */
  createSequenceFromGoal: (goalId: string) => { ok: boolean; seqId?: string; added?: number; error?: string };
  /** Добавление критичных доменов ЦБ в существующую ДП (Ф-65); один шаг истории. */
  addGoalDomains: (seqId: string, goalId: string) => { ok: boolean; added?: number; error?: string };
  /** Удаление ДП — одна операция истории. */
  deleteSequence: (id: string) => void;
  /** Переименование ДП (до 60 символов). */
  renameSequence: (id: string, name: string) => void;
  /** Добавление линии жизни из набора доменов ДАП (П-12): домен вне ДАП недобавляем.
   *  index — место вставки между существующими линиями жизни (v0.02.02):
   *  зазор между линиями index-1 и index; по умолчанию — в конец. */
  addLifeline: (seqId: string, blockId: string, index?: number) => string | null;
  /** Убрать линию жизни: удаляются её стрелки, блоки чистятся (одна операция). */
  removeLifeline: (seqId: string, blockId: string) => void;
  /** Порядок линий жизни (перетаскивание — без истории, П-7). */
  reorderLifelines: (seqId: string, from: number, to: number) => void;
  /** Новая стрелка ДП (from == to — self). index — место вставки по вертикали
   *  (v0.03.01d, «по месту опускания»): зазор между стрелками index-1 и index;
   *  по умолчанию — в конец. Одна операция истории. */
  addSeqArrow: (seqId: string, from: string, to: string, index?: number) => string | null;
  /** Правка стрелки (v0.03.01d): подпись (до 60 символов, П-5) и/или концы
   *  from/to (номера позиций «2->15» → «1->15»/«2->16»); новый конец обязан
   *  быть линией жизни своей ДП, self-стрелка допустима. Одна операция истории. */
  updateSeqArrow: (
    seqId: string,
    arrowId: string,
    patch: { label?: string | undefined; from?: string; to?: string },
  ) => void;
  /** Удаление стрелки — одна операция истории. */
  deleteSeqArrow: (seqId: string, arrowId: string) => void;
  /** Перенос стрелки по вертикали (без истории); блоки следуют за стрелками (П-6). */
  moveSeqArrow: (seqId: string, arrowId: string, toIndex: number) => void;
  /** Создание блока из подряд идущих стрелок (П-13): group ≥ 2, loop ≥ 1, cond — с границей else. */
  createSeqBlock: (
    seqId: string,
    kind: 'group' | 'loop' | 'cond',
    arrowIds: string[],
    extra?: { name?: string; thenLabel?: string; elseLabel?: string; elseIndex?: number },
  ) => { ok: boolean; error?: string; id?: string };
  /** Правка имени/цвета/условия/подписей веток блока. */
  updateSeqBlock: (
    seqId: string,
    blockId: string,
    patch: Partial<Pick<SeqBlock, 'name' | 'color' | 'thenLabel' | 'elseLabel' | 'elseFrom'>>,
  ) => void;
  /** Разгруппировать (без подтверждения): стрелки остаются. */
  ungroupSeqBlock: (seqId: string, blockId: string) => void;
  /** «Покинуть блок» (инспектор стрелки): стрелка выходит из состава блока;
   *  опустевшая ветка «иначе» оставляет блок без else, опустевшая ветка
   *  «то» распускает блок, группа из одной стрелки распускается (5.4). */
  leaveSeqBlock: (seqId: string, blockId: string, arrowId: string) => void;
  /** Удалить блок вместе со стрелками (одна операция истории). */
  deleteSeqBlockWithArrows: (seqId: string, blockId: string) => void;
  /** Замена всех ДП (импорт sequences.yaml, одна операция истории). */
  replaceSequences: (sequences: SequenceDiagram[]) => void;
  /** Добавление одной ДП (импорт PlantUML, одна операция истории). */
  addSequenceFromPuml: (diagram: SequenceDiagram) => string | null;
  /** Добавление нескольких ДП (импорт многодиаграммного PlantUML,
   *  v0.03.01e) — одна операция истории; имена уникализируются; null —
   *  превышение лимита ДП. Возвращает id добавленных. */
  addSequencesFromPuml: (diagrams: SequenceDiagram[]) => string[] | null;
  /** «Добавить недостающие связи в ДАП» (Ф-50, П-4): глобально, атомарно, один шаг истории. */
  addMissingEdgesToDap: () => { ok: boolean; added?: number; error?: string };
}

/** Глубокий снимок состояния для истории операций (включая ДП — v0.02.01). */
function snapshot(project: Project): Snapshot {
  return {
    architecture: structuredClone(project.architecture),
    security: structuredClone(project.security),
    assignments: structuredClone(project.assignments),
    sequences: structuredClone(project.sequences ?? []),
  };
}

/** Свободный идентификатор вида <prefix><n>. */
function nextId(prefix: string, existing: Set<string>): string {
  let n = 1;
  while (existing.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

/** Итог каскада ДП при замене ДАП — источник W-009 (5.6). */
export interface CascadeResult {
  removedLifelines: number;
  removedArrows: number;
}

/** Число внутренних блоков архитектуры. */
function internalCount(blocks: Block[]): number {
  return blocks.filter((b) => !b.external).length;
}

/**
 * Каскад по всем ДП при замене ДАП (5.6): домен, отсутствующий в новой
 * архитектуре, снимается из линий жизни; его стрелки удаляются; блоки
 * чистятся. Возвращает счётчики для W-009.
 */
function cascadeSequences(
  sequences: SequenceDiagram[],
  blockIds: Set<string>,
): CascadeResult & { sequences: SequenceDiagram[] } {
  let removedLifelines = 0;
  let removedArrows = 0;
  const next = sequences.map((seq) => {
    const lifelines = seq.lifelines.filter((id) => blockIds.has(id));
    removedLifelines += seq.lifelines.length - lifelines.length;
    const arrows = seq.arrows.filter(
      (a) => lifelines.includes(a.from) && lifelines.includes(a.to),
    );
    removedArrows += seq.arrows.length - arrows.length;
    const remaining = arrows.map((a) => a.id);
    const blocks = cleanBlocksAfterArrowRemoval(seq.blocks, remaining);
    return { ...seq, lifelines, arrows, blocks };
  });
  return { sequences: next, removedLifelines, removedArrows };
}

/** Хелпер мутации одной ДП с записью в историю. */
function updateSequence(
  set: (state: Partial<SkibStore>) => void,
  get: () => SkibStore,
  seqId: string,
  mutate: (seq: SequenceDiagram) => SequenceDiagram | null,
): void {
  const { project, past } = get();
  const sequences = project.sequences ?? [];
  const seq = sequences.find((s) => s.id === seqId);
  if (!seq) return;
  const next = mutate(seq);
  if (!next) return;
  set({
    past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
    future: [],
    project: { ...project, sequences: sequences.map((s) => (s.id === seqId ? next : s)) },
  });
  scheduleSave(get().project);
}

/** Тот же хелпер без записи в историю (перемещения, П-7). */
function updateSequenceSilent(
  set: (state: Partial<SkibStore>) => void,
  get: () => SkibStore,
  seqId: string,
  mutate: (seq: SequenceDiagram) => SequenceDiagram | null,
): void {
  const { project } = get();
  const sequences = project.sequences ?? [];
  const seq = sequences.find((s) => s.id === seqId);
  if (!seq) return;
  const next = mutate(seq);
  if (!next) return;
  set({
    project: { ...project, sequences: sequences.map((s) => (s.id === seqId ? next : s)) },
  });
  scheduleSave(get().project);
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

/** Отложенная запись проекта в localStorage — не позднее 1 с после операции (Ф-22). */
function scheduleSave(project: Project): void {
  if (typeof window === 'undefined') return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          architecture: project.architecture,
          security: project.security,
          assignments: project.assignments,
          meta: project.meta,
          // ДП сохраняются в составе проекта (Ф-22, v0.02.01).
          ...(project.sequences && project.sequences.length > 0
            ? { sequences: project.sequences }
            : {}),
        }),
      );
    } catch {
      // Переполнение localStorage не должно ломать работу (НФ-5).
    }
  }, 300);
}

export const useSkibStore = create<SkibStore>((set, get) => ({
  project: emptyProject(),
  selection: null,
  validation: null,
  past: [],
  future: [],
  hydrated: false,

  /** Восстановление сеанса при повторном открытии страницы (Ф-22, НФ-6). */
  hydrate: () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw) as Partial<Project>;
        if (data.architecture && data.security && Array.isArray(data.assignments)) {
          const restored = {
            architecture: snapExternalsOutside(data.architecture),
            security: data.security,
            assignments: data.assignments,
            meta: data.meta ?? {},
            // ДП восстанавливаются из автосохранения (Ф-22, v0.02.01).
            ...(Array.isArray(data.sequences) ? { sequences: data.sequences } : { sequences: [] }),
          };
          set({
            project: restored,
            past: [],
            future: [],
          });
        }
      }
    } catch {
      // Повреждённое локальное состояние игнорируется — старт с пустого проекта.
    }
    set({ hydrated: true });
  },

  setSelection: (selection) => set({ selection }),

  setValidation: (validation) => set({ validation }),

  /** Загрузка архитектуры (Ф-1, Ф-3): замена, размещения сбрасываются в пул.
   *  Внешние системы с координатами внутри периметра выносятся за рамку (3.5).
   *  v0.02.01: внутренние домены перенумеровываются (Ф-34); ДП каскадируются
   *  по новой архитектуре (5.6) — счётчики для W-009 возвращаются вызывающему. */
  loadArchitecture: (architecture, source) => {
    const { project, past } = get();
    const renumbered = renumberArchitecture(snapExternalsOutside(architecture));
    const blockIds = new Set(renumbered.blocks.map((b) => b.id));
    const cascade = cascadeSequences(project.sequences ?? [], blockIds);
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        architecture: renumbered,
        security: project.security,
        assignments: [],
        meta: { ...project.meta, source: source ?? project.meta.source },
        sequences: cascade.sequences,
      },
      selection: null,
    });
    scheduleSave(get().project);
    return { removedLifelines: cascade.removedLifelines, removedArrows: cascade.removedArrows };
  },

  /** Загрузка security.yaml (Ф-2): пул перечитывается, совместимые размещения сохраняются. */
  loadSecurity: (security, source) => {
    const { project, past } = get();
    const functionIds = new Set(security.functions.map((fn) => fn.id));
    const blockIds = new Set(project.architecture.blocks.map((b) => b.id));
    const assignments = project.assignments.filter(
      (a) => functionIds.has(a.function) && blockIds.has(a.block),
    );
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        architecture: project.architecture,
        security,
        assignments,
        meta: { ...project.meta, source: source ?? project.meta.source },
      },
      selection: null,
    });
    scheduleSave(get().project);
  },

  /** Полная замена проекта из state.yaml (Ф-4, Ф-25).
   *  Внешние системы выносятся за рамку периметра, если попали внутрь (3.5).
   *  v0.02.01: внутренние домены перенумеровываются (Ф-34); sequences
   *  заменяются данными файла (7.4, уже согласованы с его архитектурой). */
  loadState: (project) => {
    const { past } = get();
    const normalized = {
      ...project,
      architecture: renumberArchitecture(snapExternalsOutside(project.architecture)),
      sequences: project.sequences ?? [],
    };
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(get().project)],
      future: [],
      project: normalized,
      selection: null,
    });
    scheduleSave(normalized);
  },

  /** Размещение или перемещение функции — всегда перемещение, не копирование (3.2).
   *  Функции размещаются только во внутренних доменах: внешние системы
   *  не входят в ДВБ (3.5 v0.01.01) — попытка игнорируется. */
  placeFunction: (functionId, blockId) => {
    const { project, past } = get();
    if (!project.security.functions.some((fn) => fn.id === functionId)) return;
    const target = project.architecture.blocks.find((b) => b.id === blockId);
    if (!target || target.external) return;
    const assignments: Assignment[] = [
      ...project.assignments.filter((a) => a.function !== functionId),
      { function: functionId, block: blockId },
    ];
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, assignments },
    });
    scheduleSave(get().project);
  },

  /** Кнопка «Убрать» — возврат функции в пул (Ф-10). */
  unplaceFunction: (functionId) => {
    const { project, past } = get();
    const assignments = project.assignments.filter((a) => a.function !== functionId);
    if (assignments.length === project.assignments.length) return;
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, assignments },
    });
    scheduleSave(get().project);
  },

  /** «+ Домен» (Ф-13): C_блока по умолчанию 1; добавляется в конец списка
   *  и получает очередной номер — «NN. Новый домен» (Ф-31, v0.02.01). */
  addDomain: (position) => {
    const { project, past } = get();
    if (project.architecture.blocks.length >= MAX_DOMAINS) return null;
    const ids = new Set(project.architecture.blocks.map((b) => b.id));
    const id = nextId('dom-', ids);
    const block: Block = {
      id,
      name: canonicalInternalName('Новый домен', internalCount(project.architecture.blocks)),
      cost: 1,
      position: position ?? { x: 120, y: 120 },
    };
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { ...project.architecture, blocks: [...project.architecture.blocks, block] },
      },
      selection: { kind: 'domain', id },
    });
    scheduleSave(get().project);
    return id;
  },

  /** «+ Внешняя система» (3.5 v0.01.01): недоверенная по умолчанию, C_блока = 0
   *  (стоимость внешних систем не определяется и не отображается). */
  addExternalDomain: (position) => {
    const { project, past } = get();
    if (project.architecture.blocks.length >= MAX_DOMAINS) return null;
    const ids = new Set(project.architecture.blocks.map((b) => b.id));
    const id = nextId('ext-', ids);
    const block: Block = {
      id,
      name: 'Внешняя система',
      cost: 0,
      external: true,
      trusted: false,
      position: position ?? { x: 120, y: 120 },
    };
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { ...project.architecture, blocks: [...project.architecture.blocks, block] },
      },
      selection: { kind: 'domain', id },
    });
    scheduleSave(get().project);
    return id;
  },

  /** Сброс карточки на свободное место канвы (v0.01.06): создаётся новый
   *  домен безопасности (Ф-13, «NN. Новый домен», C_блока = 1) с функцией внутри.
   *  Одна операция истории: Ctrl+Z убирает и домен, и размещение.
   *  Размещать функции во внешние системы нельзя (3.5 v0.01.01) — внешние
   *  системы отсекаются на уровне канвы до вызова действия. */
  dropFunctionAsNewDomain: (functionId, position) => {
    const { project, past } = get();
    const fn = project.security.functions.find((f) => f.id === functionId);
    if (!fn) return null;
    if (project.architecture.blocks.length >= MAX_DOMAINS) return null;
    const ids = new Set(project.architecture.blocks.map((b) => b.id));
    const id = nextId('dom-', ids);
    const block: Block = {
      id,
      name: canonicalInternalName('Новый домен', internalCount(project.architecture.blocks)),
      cost: 1,
      position: position ?? { x: 120, y: 120 },
    };
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { ...project.architecture, blocks: [...project.architecture.blocks, block] },
        assignments: [...project.assignments, { function: functionId, block: id }],
      },
      selection: { kind: 'domain', id },
    });
    scheduleSave(get().project);
    return id;
  },

  /** Правка имени, стоимости, доверенности внешней системы и принудительного
   *  ввода внутреннего домена в ДВБ (Ф-21, v0.01.06).
   *  v0.02.01: имя нормализуется — внутренний домен получает канонический
   *  префикс своей позиции (введённый пользователем «NN. » заменяется);
   *  у внешней системы префикс удаляется (Ф-31…Ф-35). */
  updateDomain: (id, patch) => {
    const { project, past } = get();
    if (!project.architecture.blocks.some((b) => b.id === id)) return;
    const normalizedPatch = { ...patch };
    if (patch.name !== undefined) {
      const target = project.architecture.blocks.find((b) => b.id === id)!;
      if (target.external) {
        normalizedPatch.name = normalizeName(patch.name, null);
      } else {
        let index = 0;
        for (const b of project.architecture.blocks) {
          if (b.id === id) break;
          if (!b.external) index += 1;
        }
        normalizedPatch.name = normalizeName(patch.name, index);
      }
    }
    const blocks = project.architecture.blocks.map((b) =>
      b.id === id ? { ...b, ...normalizedPatch } : b,
    );
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, architecture: { ...project.architecture, blocks } },
    });
    scheduleSave(get().project);
  },

  /** Удаление домена (Ф-15): стрелки удаляются, функции возвращаются в пул.
   *  v0.02.01: каскад в той же операции истории — домен снимается из линий
   *  жизни всех ДП, его стрелки ДП удаляются, блоки чистятся (5.6); после
   *  удаления внутренние домены перенумеровываются без разрывов (Ф-32).
   *  v0.02.03: опустевшая от удаления ЛГ получает якорь position — пустая
   *  рамка остаётся на прежнем месте. */
  deleteDomain: (id) => {
    const { project, past } = get();
    if (!project.architecture.blocks.some((b) => b.id === id)) return;
    // Якорь для опустевшей ЛГ: охват членов до удаления.
    const formerGroupId = project.architecture.blocks.find((b) => b.id === id)?.groupId;
    let emptyAnchor: { x: number; y: number } | null = null;
    if (formerGroupId) {
      emptyAnchor =
        blocksRectAnchor(
          project.architecture.blocks.filter((b) => b.groupId === formerGroupId),
        ) ?? null;
    }
    const blocks = renumberArchitecture({
      ...project.architecture,
      blocks: project.architecture.blocks.filter((b) => b.id !== id),
    }).blocks;
    const edges = project.architecture.edges.filter(
      (e) => e.from !== id && e.to !== id,
    );
    const assignments = project.assignments.filter((a) => a.block !== id);
    const cascade = cascadeSequences(project.sequences ?? [], new Set(blocks.map((b) => b.id)));
    const groups = project.architecture.groups ?? [];
    const nextGroups =
      formerGroupId && emptyAnchor
        ? groups.map((g) => (g.id === formerGroupId ? { ...g, position: emptyAnchor! } : g))
        : groups;
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { blocks, edges, groups: nextGroups },
        assignments,
        sequences: cascade.sequences,
      },
      selection: null,
    });
    scheduleSave(get().project);
  },

  /** Новая стрелка из порта в порт (Ф-14). */
  addEdge: (from, to) => {
    const { project, past } = get();
    if (from === to) return null;
    if (
      !project.architecture.blocks.some((b) => b.id === from) ||
      !project.architecture.blocks.some((b) => b.id === to)
    ) {
      return null;
    }
    if (project.architecture.edges.length >= MAX_EDGES) return null;
    const duplicate = project.architecture.edges.some(
      (e) => e.from === from && e.to === to,
    );
    if (duplicate) return null;
    const ids = new Set(project.architecture.edges.map((e) => e.id));
    const id = nextId('e-', ids);
    const edge: Edge = { id, from, to };
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { ...project.architecture, edges: [...project.architecture.edges, edge] },
      },
      selection: { kind: 'edge', id },
    });
    scheduleSave(get().project);
    return id;
  },

  /** Правка подписи стрелки (Ф-14, Ф-21). */
  updateEdge: (id, patch) => {
    const { project, past } = get();
    const edges = project.architecture.edges.map((e) =>
      e.id === id ? { ...e, ...patch } : e,
    );
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, architecture: { ...project.architecture, edges } },
    });
    scheduleSave(get().project);
  },

  /** Удаление стрелки: Delete или инспектор (Ф-14). */
  deleteEdge: (id) => {
    const { project, past } = get();
    const edges = project.architecture.edges.filter((e) => e.id !== id);
    if (edges.length === project.architecture.edges.length) return;
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, architecture: { ...project.architecture, edges } },
      selection: null,
    });
    scheduleSave(get().project);
  },

  /** Декомпозиция (Ф-16): транзакционная — при отказе модель не меняется.
   *  v0.02.01: дочерние домены добавляются в конец и нумеруются со
   *  следующего номера; затем инвариант восстанавливается полной
   *  перенумерацией (Ф-33). */
  decomposeBlock: (input) => {
    const { project, past } = get();
    if (project.architecture.blocks.length + input.children.length > MAX_DOMAINS) {
      return { ok: false, errors: [`Достигнут лимит доменов (${MAX_DOMAINS})`] };
    }
    const result = decompose(project, input);
    if (!result.ok) {
      return { ok: false, errors: result.errors };
    }
    const renumbered = {
      ...result.project,
      architecture: renumberArchitecture(result.project.architecture),
    };
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: renumbered,
      selection: null,
    });
    scheduleSave(renumbered);
    return { ok: true };
  },

  /** Перемещение узлов канвы — без записи в историю (Ф-21 не требует). */
  updatePositions: (positions) => {
    const { project } = get();
    const blocks = project.architecture.blocks.map((b) =>
      positions[b.id] ? { ...b, position: positions[b.id] } : b,
    );
    set({ project: { ...project, architecture: { ...project.architecture, blocks } } });
    scheduleSave(get().project);
  },

  /** Автоматическая раскладка (v0.01.03): замена позиций всех блоков —
   *  с записью в историю операций: Ctrl+Z возвращает ручную раскладку.
   *  Позиции попадают в автосохранение (Ф-22) и восстанавливаются
   *  при следующем открытии — ручная конфигурация не теряется. */
  applyAutoLayout: (positions) => {
    const { project, past } = get();
    const blocks = project.architecture.blocks.map((b) =>
      positions[b.id] ? { ...b, position: positions[b.id] } : b,
    );
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, architecture: { ...project.architecture, blocks } },
    });
    scheduleSave(get().project);
  },

  /** Команда «Уплотнить» (v0.03.02i, спецификация 011): обобщённое
   *  уплотнение compactPerimeter — стягивание видимых юнитов вверх/влево
   *  с многопроходным чередованием осей; одна операция истории. Плотный
   *  периметр (двигать нечего) — false без записи в историю: история
   *  не растёт пустыми шагами (AC-2), Ctrl+Z не делает холостой ход. */
  compactPerimeterNow: (liveRects = null) => {
    const { project, past } = get();
    const compacted = compactPerimeter(project.architecture, liveRects);
    if (!compacted) return false;
    const blocks = project.architecture.blocks.map((b) =>
      compacted[b.id] ? { ...b, position: compacted[b.id] } : b,
    );
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, architecture: { ...project.architecture, blocks } },
    });
    scheduleSave(get().project);
    return true;
  },

  /** Отмена операции (Ф-21, НФ-10). */
  undo: () => {
    const { past, future, project } = get();
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    set({
      past: past.slice(0, -1),
      future: [...future.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      project: { ...previous, meta: project.meta },
      selection: null,
    });
    scheduleSave(get().project);
  },

  /** Повтор операции (Ф-21, НФ-10). */
  redo: () => {
    const { past, future, project } = get();
    if (future.length === 0) return;
    const next = future[future.length - 1];
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: future.slice(0, -1),
      project: { ...next, meta: project.meta },
      selection: null,
    });
    scheduleSave(get().project);
  },

  /** Сброс проекта (Ф-23): очистка localStorage и возврат к пустому состоянию.
   *  v0.02.01: sequences очищаются (5.6). */
  resetProject: () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // игнорируется
      }
    }
    set({
      project: emptyProject(),
      selection: null,
      validation: null,
      past: [],
      future: [],
    });
  },

  /* ---------------------------------------------------------------- */
  /* Логические группы (ЛГ) — v0.02.03, Ф-70…Ф-76                       */
  /* ---------------------------------------------------------------- */

  /** Создание ЛГ (Ф-70, Ф-71): члены-ДБ, имя, цвет, родительская ЛГ.
   *  Лимиты: не более MAX_DOMAIN_GROUPS ЛГ, глубина вложенности до
   *  MAX_LG_DEPTH (П-71). Опустевшие от переноса членов ЛГ получают якорь
   *  position. Одна операция истории. */
  createGroup: (input) => {
    const { project, past } = get();
    const groups = project.architecture.groups ?? [];
    if (groups.length >= MAX_DOMAIN_GROUPS) return null;
    const existingIds = new Set(project.architecture.blocks.map((b) => b.id));
    const memberIds = [...new Set((input.memberIds ?? []).filter((id) => existingIds.has(id)))];
    const known = groups.some((g) => g.id === input.parentId);
    const parentId = input.parentId && known ? input.parentId : null;
    if (!depthAllowed(groups, parentId)) return null;
    const ids = new Set(groups.map((g) => g.id));
    const id = nextId('lg-', ids);
    const base = (input.name ?? '').trim().slice(0, LG_NAME_LIMIT) || 'Новая ЛГ';
    const group: DomainGroup = {
      id,
      name: uniqueGroupName(groups, base),
      color: normalizeGroupColor(input.color),
      collapsed: false,
      ...(parentId ? { parentId } : {}),
      // Якорь для будущего опустевания: центр охвата членов.
      ...(memberIds.length > 0
        ? {
            // Якорь на случай будущего опустевания ЛГ: верхний левый угол охвата членов.
            position: blocksRectAnchor(
              project.architecture.blocks.filter((b) => memberIds.includes(b.id)),
            ) ?? undefined,
          }
        : {}),
    };
    const blocks = project.architecture.blocks.map((b) =>
      memberIds.includes(b.id) ? { ...b, groupId: id } : b,
    );
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { ...project.architecture, blocks, groups: [...groups, group] },
      },
      selection: { kind: 'group', id },
    });
    scheduleSave(get().project);
    return id;
  },

  /** Свёртывание/развёртывание одной ЛГ с автораздвижением (v0.03.01j).
   *  Разворачивание: рамка ЛГ не должна накладываться на соседей — план
   *  сдвига поддерева (planExpandShift) применяется в той же операции
   *  истории. Свёртывание (v0.03.02a): уплотнение периметра
   *  (compactAfterCollapse) — только по opts.compact (переключатель
   *  «Уплотнение» канвы; по умолчанию выключено — ручное размещение
   *  блоков сохраняется). Одна операция истории. */
  setGroupCollapsed: (id, collapsed, liveRects = null, opts) => {
    const { project, past } = get();
    const groups = project.architecture.groups ?? [];
    const current = groups.find((g) => g.id === id);
    if (!current) return;
    if ((current.collapsed ?? false) === collapsed) return;
    // План автораздвижения — по развёрнутому состоянию (флаг подменяется
    // внутри planExpandShift); позиции видимых ДБ поддерева — новые.
    const plan = collapsed ? null : planExpandShift(project.architecture, id, liveRects);
    const nextGroups = groups.map((g) => (g.id === id ? { ...g, collapsed } : g));
    // Свёртывание (v0.03.02a): уплотнение периметра по флагу «Уплотнение»
    // ПОСЛЕ свёртывания — в той же операции истории (один шаг Ctrl+Z).
    const compacted =
      collapsed && (opts?.compact ?? false)
        ? compactAfterCollapse(
            { ...project.architecture, groups: nextGroups },
            liveRects,
          )
        : null;
    const positions = compacted ?? plan?.positions;
    const blocks = positions
      ? project.architecture.blocks.map((b) =>
          positions[b.id] ? { ...b, position: positions[b.id] } : b,
        )
      : project.architecture.blocks;
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { ...project.architecture, groups: nextGroups, blocks },
      },
    });
    scheduleSave(get().project);
  },

  /** Правка имени/цвета/свёрнутости ЛГ (Ф-70, Ф-72). Одна операция истории. */
  updateGroup: (id, patch) => {
    const { project, past } = get();
    const groups = project.architecture.groups ?? [];
    if (!groups.some((g) => g.id === id)) return;
    const nextGroups = groups.map((g) => {
      if (g.id !== id) return g;
      const next = { ...g };
      if (patch.name !== undefined) {
        const base = patch.name.trim().slice(0, LG_NAME_LIMIT);
        if (base.length > 0) next.name = uniqueGroupName(groups, base);
      }
      if (patch.color !== undefined) next.color = normalizeGroupColor(patch.color);
      if (patch.collapsed !== undefined) next.collapsed = patch.collapsed;
      if (patch.position !== undefined) next.position = patch.position;
      return next;
    });
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, architecture: { ...project.architecture, groups: nextGroups } },
    });
    scheduleSave(get().project);
  },

  /** Удаление ЛГ (Ф-73): поддерево ЛГ удаляется, все его ДБ становятся
   *  несгруппированными; ДБ не удаляются. Одна операция истории. */
  deleteGroup: (id) => {
    const { project, past } = get();
    const groups = project.architecture.groups ?? [];
    if (!groups.some((g) => g.id === id)) return;
    const removed = new Set(groupSubtree(groups, id));
    const nextGroups = groups.filter((g) => !removed.has(g.id));
    const blocks = project.architecture.blocks.map((b) =>
      b.groupId && removed.has(b.groupId) ? (() => {
        const { groupId: _dropped, ...rest } = b;
        return rest;
      })() : b,
    );
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, architecture: { ...project.architecture, blocks, groups: nextGroups } },
      selection: null,
    });
    scheduleSave(get().project);
  },

  /** Включение/исключение ДБ (Ф-74): пакетная правка groupId. Опустевшая
   *  ЛГ получает якорь position (охват членов до переноса). Одна операция
   *  истории. Якорь хранится и у непустой ЛГ, но геометрией не используется,
   *  пока у ЛГ есть члены. */
  setDomainsGroup: (blockIds, groupId) => {
    const { project, past } = get();
    const groups = project.architecture.groups ?? [];
    if (groupId !== null && !groups.some((g) => g.id === groupId)) return;
    const wanted = new Set(blockIds);
    if (wanted.size === 0) return;
    // Якорь опустевания для каждой прежней группы переносимых ДБ:
    // охват членов до переноса — пустая рамка остаётся на прежнем месте.
    const anchors = new Map<string, { x: number; y: number }>();
    for (const block of project.architecture.blocks) {
      if (!wanted.has(block.id) || !block.groupId || block.groupId === groupId) continue;
      if (anchors.has(block.groupId)) continue;
      const anchor = blocksRectAnchor(
        project.architecture.blocks.filter((b) => b.groupId === block.groupId),
      );
      if (anchor) anchors.set(block.groupId, anchor);
    }
    const nextGroups = groups.map((g) =>
      anchors.has(g.id) ? { ...g, position: anchors.get(g.id) } : g,
    );
    const blocks = project.architecture.blocks.map((b) => {
      if (!wanted.has(b.id)) return b;
      if (groupId === null) {
        const { groupId: _dropped, ...rest } = b;
        return rest;
      }
      return { ...b, groupId };
    });
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { ...project.architecture, blocks, groups: nextGroups },
      },
    });
    scheduleSave(get().project);
  },

  /** Свернуть/развернуть все ЛГ (Ф-72) — одна операция истории.
   *  Разворачивание (v0.03.01j): после снятия флагов рамки могут накладываться
   *  друг на друга — план сдвига применяется последовательно по ЛГ (в порядке
   *  массива — верхний уровень раньше вложенных), всё в той же операции.
   *  Свёртывание (v0.03.02a): уплотнение периметра после установки флагов —
   *  только по opts.compact (переключатель «Уплотнение»; по умолчанию
   *  выключено — ручное размещение блоков сохраняется). */
  setAllGroupsCollapsed: (collapsed, opts) => {
    const { project, past } = get();
    const groups = project.architecture.groups ?? [];
    if (groups.length === 0) return;
    if (groups.every((g) => (g.collapsed ?? false) === collapsed)) return;
    let architecture = project.architecture;
    let positions: Record<string, { x: number; y: number }> | null = null;
    if (!collapsed) {
      // 1. Все флаги сняты — геометрия каждой ЛГ считается развёрнутой.
      architecture = {
        ...architecture,
        groups: groups.map((g) => ({ ...g, collapsed: false })),
      };
      // 2. Последовательное раздвижение: план каждой ЛГ учитывает уже
      // применённые сдвиги предыдущих; предки исключены из препятствий
      // внутри planExpandShift, порядок массива детерминирован.
      const merged: Record<string, { x: number; y: number }> = {};
      for (const group of architecture.groups ?? []) {
        const plan = planExpandShift(architecture, group.id, null);
        if (!plan) continue;
        architecture = {
          ...architecture,
          blocks: architecture.blocks.map((b) =>
            plan.positions[b.id] ? { ...b, position: plan.positions[b.id] } : b,
          ),
        };
        Object.assign(merged, plan.positions);
      }
      if (Object.keys(merged).length > 0) positions = merged;
    } else {
      // Свёртывание (v0.03.02a): уплотнение периметра по флагу «Уплотнение»
      // ПОСЛЕ свёртывания — пустоты после скрытых ДБ закрываются, плашки ЛГ
      // стягиваются к оставшемуся содержимому (критерий площади v0.03.02a);
      // выключено — позиции не меняются.
      architecture = {
        ...architecture,
        groups: groups.map((g) => ({ ...g, collapsed: true })),
      };
      if (opts?.compact ?? false) {
        const compacted = compactAfterCollapse(architecture, null);
        if (compacted) positions = compacted;
      }
    }
    const nextGroups = (architecture.groups ?? []).map((g) =>
      g.id && g.collapsed === collapsed ? g : { ...g, collapsed },
    );
    const blocks = positions
      ? architecture.blocks.map((b) => (positions![b.id] ? { ...b, position: positions![b.id] } : b))
      : architecture.blocks;
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { ...architecture, groups: nextGroups, blocks },
      },
    });
    scheduleSave(get().project);
  },

  /** Название целевой системы (v0.03.02a): плашка в правом верхнем углу
   *  рамки периметра. Пустое название — плашка-заполнитель; описание
   *  сохраняется. Одна операция истории (Ctrl+Z возвращает прежнее). */
  setSystemName: (name) => {
    const { project, past } = get();
    const trimmed = name.trim().slice(0, SYSTEM_NAME_LIMIT);
    const description = project.architecture.system?.description;
    if (trimmed === (project.architecture.system?.name ?? '')) return;
    const system: SystemMeta | undefined =
      trimmed || description
        ? {
            ...(trimmed ? { name: trimmed } : {}),
            ...(description ? { description } : {}),
          }
        : undefined;
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: {
        ...project,
        architecture: { ...project.architecture, ...(system ? { system } : { system: undefined }) },
      },
    });
    scheduleSave(get().project);
  },

  /** Раскрытие свёрнутых ЛГ-предков перечисленных ДБ (Ф-76): подсветка ДБ
   *  из таблиц и карточек целей видит домен целиком. Без записи в историю
   *  (подсветка не меняет модель проекта), но сохраняется в автосохранение. */
  revealDomains: (blockIds) => {
    const { project } = get();
    const groups = project.architecture.groups ?? [];
    if (groups.length === 0) return;
    const wanted = new Set(blockIds);
    const expand = new Set<string>();
    for (const block of project.architecture.blocks) {
      if (!wanted.has(block.id) || !block.groupId) continue;
      // Цепочка предков от корня: раскрываем каждый свёрнутый.
      for (const id of groupAncestors(groups, block.groupId).reverse().concat(block.groupId)) {
        const group = groups.find((g) => g.id === id);
        if (group?.collapsed) expand.add(id);
      }
    }
    if (expand.size === 0) return;
    const nextGroups = groups.map((g) => (expand.has(g.id) ? { ...g, collapsed: false } : g));
    set({ project: { ...project, architecture: { ...project.architecture, groups: nextGroups } } });
    scheduleSave(get().project);
  },

  /** Перенос ЛГ под нового родителя (v0.03.02a): вставка вырезанной ЛГ
   *  в другую ЛГ создаёт вложенную ЛГ; parentId = null — верхний уровень.
   *  Ограничения — canReparentGroup (самопод вложенность, глубина поддерева).
   *  Позиции не меняются: рамка родителя охватывает потомка по построению
   *  (computeGroupGeometry). Одна операция истории. */
  reparentGroup: (id, parentId) => {
    const { project, past } = get();
    const groups = project.architecture.groups ?? [];
    if (!canReparentGroup(groups, id, parentId)) return false;
    const nextGroups = groups.map((g) => {
      if (g.id !== id) return g;
      const { parentId: _dropped, ...rest } = g;
      return parentId ? { ...rest, parentId } : rest;
    });
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, architecture: { ...project.architecture, groups: nextGroups } },
      selection: { kind: 'group', id },
    });
    scheduleSave(get().project);
    return true;
  },

  /* ---------------------------------------------------------------- */
  /* Действия режима «Диаграммы последовательности» (v0.02.01)          */
  /* ---------------------------------------------------------------- */

  /** «Создать ДП» (Ф-39, Ф-65): имя по умолчанию «Новая ДП» или заданное
   *  (например, имя ЦБ) с уникализацией; лимит 20 ДП (Ф-58). */
  createSequence: (name) => {
    const { project, past } = get();
    const sequences = project.sequences ?? [];
    if (sequences.length >= MAX_SEQUENCES) return null;
    const id = nextId('seq-', new Set(sequences.map((s) => s.id)));
    const trimmed = (name ?? '').trim();
    const base = trimmed.length > 0 ? trimmed.slice(0, SEQ_TEXT_LIMIT) : undefined;
    const diagram: SequenceDiagram = {
      id,
      name: uniqueSequenceName(sequences, base),
      lifelines: [],
      arrows: [],
      blocks: [],
    };
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, sequences: [...sequences, diagram] },
    });
    scheduleSave(get().project);
    return id;
  },

  /** «Очистить ДП» (Ф-66): содержимое ДП (линии жизни, стрелки, блоки)
   *  удаляется целиком — одна операция истории. */
  clearSequence: (id) => {
    updateSequence(set, get, id, (seq) => {
      if (seq.lifelines.length === 0 && seq.arrows.length === 0 && seq.blocks.length === 0) {
        return null; // нечего очищать — история не пишется
      }
      return { ...seq, lifelines: [], arrows: [], blocks: [] };
    });
  },

  /** Набрасывание ЦБ на канву (Ф-65): при отсутствии ДП создаётся ДП с
   *  именем ЦБ и критичными доменами; один шаг истории (Ctrl+Z отменяет
   *  целиком); лимиты ДП и линий жизни соблюдаются. */
  createSequenceFromGoal: (goalId) => {
    const { project, past } = get();
    const sequences = project.sequences ?? [];
    if (sequences.length >= MAX_SEQUENCES) {
      return { ok: false, error: `Достигнут лимит ДП (${MAX_SEQUENCES})` };
    }
    const goal = project.security.goals.find((g) => g.id === goalId);
    if (!goal) return { ok: false, error: 'Цель не найдена' };
    const critical = goalDistribution(project, goalId)
      .criticalDomains.map((row) => row.id)
      .filter((id) => project.architecture.blocks.some((b) => b.id === id))
      .slice(0, MAX_LIFELINES);
    const id = nextId('seq-', new Set(sequences.map((s) => s.id)));
    const diagram: SequenceDiagram = {
      id,
      name: uniqueSequenceName(sequences, goal.name.trim().slice(0, SEQ_TEXT_LIMIT) || undefined),
      lifelines: critical,
      arrows: [],
      blocks: [],
    };
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, sequences: [...sequences, diagram] },
    });
    scheduleSave(get().project);
    return { ok: true, seqId: id, added: critical.length };
  },

  /** Добавление критичных доменов ЦБ в существующую ДП (Ф-65): дубликаты
   *  пропускаются, лимит линий жизни соблюдается; один шаг истории. */
  addGoalDomains: (seqId, goalId) => {
    const { project } = get();
    const seq = (project.sequences ?? []).find((s) => s.id === seqId);
    if (!seq) return { ok: false, error: 'ДП не найдена' };
    const goal = project.security.goals.find((g) => g.id === goalId);
    if (!goal) return { ok: false, error: 'Цель не найдена' };
    const incoming = goalDistribution(project, goalId)
      .criticalDomains.map((row) => row.id)
      .filter((id) => !seq.lifelines.includes(id));
    if (incoming.length === 0) return { ok: true, added: 0 };
    const capacity = MAX_LIFELINES - seq.lifelines.length;
    if (capacity <= 0) {
      return { ok: false, error: `Достигнут лимит линий жизни ДП (${MAX_LIFELINES})` };
    }
    const add = incoming.slice(0, capacity);
    updateSequence(set, get, seqId, (current) => ({
      ...current,
      lifelines: [...current.lifelines, ...add],
    }));
    return { ok: true, added: add.length };
  },

  /** «Удалить ДП» (Ф-39) — одна операция истории. */
  deleteSequence: (id) => {
    const { project, past } = get();
    const sequences = project.sequences ?? [];
    if (!sequences.some((s) => s.id === id)) return;
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, sequences: sequences.filter((s) => s.id !== id) },
    });
    scheduleSave(get().project);
  },

  /** Переименование ДП (до 60 символов, Ф-58). */
  renameSequence: (id, name) => {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > SEQ_TEXT_LIMIT) return;
    updateSequence(set, get, id, (seq) => ({ ...seq, name: trimmed }));
  },

  /** Перетаскивание домена из набора на канву → линия жизни (Ф-38, П-12).
   *  Домен вне ДАП недобавляем; повторное добавление блокируется; лимит MAX_LIFELINES.
   *  v0.02.02: index — вставка между существующими линиями жизни (ближайший
   *  зазор по месту сброса); без index — в конец списка. */
  addLifeline: (seqId, blockId, index) => {
    const { project } = get();
    const seq = (project.sequences ?? []).find((s) => s.id === seqId);
    const block = project.architecture.blocks.find((b) => b.id === blockId);
    if (!seq || !block) return null;
    if (seq.lifelines.includes(blockId)) return null;
    if (seq.lifelines.length >= MAX_LIFELINES) return null;
    let newId: string | null = null;
    updateSequence(set, get, seqId, (current) => {
      newId = blockId;
      const lifelines = [...current.lifelines];
      const at =
        index === undefined || index < 0 || index > lifelines.length
          ? lifelines.length
          : index;
      lifelines.splice(at, 0, blockId);
      return { ...current, lifelines };
    });
    return newId;
  },

  /** «Убрать из ДП» (Ф-40): линия жизни и её стрелки удаляются, блоки
   *  чистятся — одна операция истории. */
  removeLifeline: (seqId, blockId) => {
    updateSequence(set, get, seqId, (seq) => {
      if (!seq.lifelines.includes(blockId)) return null;
      const lifelines = seq.lifelines.filter((id) => id !== blockId);
      const arrows = seq.arrows.filter((a) => a.from !== blockId && a.to !== blockId);
      const remaining = arrows.map((a) => a.id);
      return {
        ...seq,
        lifelines,
        arrows,
        blocks: cleanBlocksAfterArrowRemoval(seq.blocks, remaining),
      };
    });
  },

  /** Перетаскивание заголовка по горизонтали меняет порядок линий жизни
   *  (П-7); стрелки следуют; не пишется в историю, сохраняется автосохранением. */
  reorderLifelines: (seqId, from, to) => {
    updateSequenceSilent(set, get, seqId, (seq) => {
      if (from === to || from < 0 || to < 0 || from >= seq.lifelines.length) return null;
      const lifelines = [...seq.lifelines];
      const [moved] = lifelines.splice(from, 1);
      lifelines.splice(Math.min(to, lifelines.length), 0, moved);
      return { ...seq, lifelines };
    });
  },

  /** Новая стрелка (Ф-42): направленность любая; from == to — self; лимит 100.
   *  v0.03.01d: index — вставка «по месту опускания» (зазор между стрелками
   *  index-1 и index), некорректный индекс — в конец; одна операция истории.
   *  v0.03.01e: стрелка, опущенная в зазор внутри рамки блока, входит в его
   *  состав (П-13) — без этого экспорт давал файл, отвергаемый импортом
   *  (E-605 «не из подряд идущих стрелок»). */
  addSeqArrow: (seqId, from, to, index) => {
    const { project } = get();
    const seq = (project.sequences ?? []).find((s) => s.id === seqId);
    if (!seq) return null;
    if (!seq.lifelines.includes(from) || !seq.lifelines.includes(to)) return null;
    if (seq.arrows.length >= MAX_SEQ_ARROWS) return null;
    let created: string | null = null;
    updateSequence(set, get, seqId, (current) => {
      const id = nextId('a-', new Set(current.arrows.map((a) => a.id)));
      created = id;
      const arrows = [...current.arrows];
      const at =
        index === undefined || index < 0 || index > arrows.length
          ? arrows.length
          : index;
      arrows.splice(at, 0, { id, from, to });
      // Зазор внутри рамки блока — стрелка входит в состав блока (joinBlockAtInsert).
      const blocks = joinBlockAtInsert(current.blocks, arrows, at, id) ?? current.blocks;
      return { ...current, arrows, blocks };
    });
    return created;
  },

  /** Правка стрелки (v0.03.01d): подпись и/или концы. Конец применяется
   *  только если это линия жизни своей ДП (П-12); self допустим. Подпись
   *  длиннее 60 символов не применяется. Одна операция истории. */
  updateSeqArrow: (seqId, arrowId, patch) => {
    updateSequence(set, get, seqId, (seq) => {
      let changed = false;
      const arrows = seq.arrows.map((a) => {
        if (a.id !== arrowId) return a;
        let next = a;
        if (patch.from !== undefined && patch.from !== a.from && seq.lifelines.includes(patch.from)) {
          next = { ...next, from: patch.from };
        }
        if (patch.to !== undefined && patch.to !== a.to && seq.lifelines.includes(patch.to)) {
          next = { ...next, to: patch.to };
        }
        if (patch.label !== undefined) {
          const trimmed = patch.label.trim();
          if (trimmed.length === 0) {
            const { label: _omit, ...rest } = next;
            next = rest as SeqArrow;
          } else if (trimmed.length <= SEQ_TEXT_LIMIT) {
            next = { ...next, label: trimmed };
          }
        }
        if (next !== a) changed = true;
        return next;
      });
      if (!changed) return null; // без изменений — история не пишется
      return { ...seq, arrows };
    });
  },

  /** Удаление стрелки (Delete или инспектор, Ф-45): блоки чистятся (5.4). */
  deleteSeqArrow: (seqId, arrowId) => {
    updateSequence(set, get, seqId, (seq) => {
      const arrows = seq.arrows.filter((a) => a.id !== arrowId);
      if (arrows.length === seq.arrows.length) return null;
      return {
        ...seq,
        arrows,
        blocks: cleanBlocksAfterArrowRemoval(seq.blocks, arrows.map((a) => a.id)),
      };
    });
  },

  /** Перенос стрелки по вертикали (Ф-44): вставка перед/после соседней по
   *  позиции; автонумерация пересчитывается сразу; не пишется в историю.
   *  Стрелка, вышедшая за границу блока, автоматически его покидает (П-6);
   *  внутрь чужого блока вставка невозможна — позиция сдвигается к границе. */
  moveSeqArrow: (seqId, arrowId, toIndex) => {
    updateSequenceSilent(set, get, seqId, (seq) => {
      const from = seq.arrows.findIndex((a) => a.id === arrowId);
      if (from < 0) return null;
      const arrows = [...seq.arrows];
      const [moved] = arrows.splice(from, 1);
      // Запрещённые интервалы вставки: внутри чужих блоков.
      const order = arrows.map((a) => a.id);
      const ownBlocks = seq.blocks.filter((b) => b.arrows.includes(arrowId));
      const foreignSpans: Array<[number, number]> = [];
      for (const block of seq.blocks) {
        if (block.arrows.includes(arrowId)) continue;
        const positions = block.arrows
          .map((id) => order.indexOf(id))
          .filter((p) => p >= 0)
          .sort((a, b) => a - b);
        if (positions.length > 0) foreignSpans.push([positions[0], positions[positions.length - 1]]);
      }
      let target = Math.max(0, Math.min(toIndex > from ? toIndex - 1 : toIndex, arrows.length));
      // Внутри своего условного блока стрелка переставляется в пределах своей ветки (5.4).
      const ownCond = ownBlocks.find((b) => b.kind === 'cond');
      if (ownCond) {
        const branchStart = ownCond.elseFrom && ownCond.arrows.includes(ownCond.elseFrom)
          ? order.indexOf(ownCond.elseFrom)
          : -1;
        const inElse = branchStart >= 0 && order.indexOf(arrowId) >= branchStart;
        const blockStart = Math.min(...ownCond.arrows.map((id) => order.indexOf(id)).filter((p) => p >= 0));
        const blockEnd = Math.max(...ownCond.arrows.map((id) => order.indexOf(id)).filter((p) => p >= 0));
        if (target > blockStart && target <= blockEnd + 1) {
          // Вставка в пределах блока: зажимаем к ветке.
          if (inElse) target = Math.max(target, branchStart);
          else target = Math.min(target, branchStart >= 0 ? branchStart : blockEnd + 1);
        }
      }
      for (const [start, end] of foreignSpans) {
        if (target > start && target <= end) {
          // К ближайшей границе чужого блока.
          target = target - start <= end + 1 - target ? start : end + 1;
        }
      }
      arrows.splice(target, 0, moved);
      // Обслуживание блоков: стрелка, вышедшая за границу блока, покидает его.
      const newOrder = arrows.map((a) => a.id);
      const newIdx = newOrder.indexOf(arrowId);
      let blocks = seq.blocks.map((block) => {
        if (!block.arrows.includes(arrowId)) return block;
        const positions = block.arrows
          .map((id) => newOrder.indexOf(id))
          .filter((p) => p >= 0)
          .sort((a, b) => a - b);
        if (positions.length > 0 && positions[positions.length - 1] - positions[0] + 1 === positions.length) {
          return block; // блок остался подряд идущим
        }
        return { ...block, arrows: block.arrows.filter((id) => id !== arrowId) };
      });
      blocks = cleanBlocksAfterArrowRemoval(blocks, newOrder);
      return { ...seq, arrows, blocks, ...(newIdx >= 0 ? {} : {}) };
    });
  },

  /** Создание блока (Ф-46, П-13): только из подряд идущих стрелок без
   *  пересечений с существующими блоками; group ≥ 2, loop ≥ 1, cond ≥ 2
   *  (обе ветки непусты — П-14); лимит 10 блоков. */
  createSeqBlock: (seqId, kind, arrowIds, extra) => {
    const { project } = get();
    const seq = (project.sequences ?? []).find((s) => s.id === seqId);
    if (!seq) return { ok: false, error: 'ДП не найдена' };
    if (seq.blocks.length >= MAX_SEQ_BLOCKS) {
      return { ok: false, error: `Достигнут лимит блоков ДП (${MAX_SEQ_BLOCKS})` };
    }
    if (!isConsecutive(seq, arrowIds)) {
      return { ok: false, error: 'Блок можно создать только из подряд идущих стрелок' };
    }
    if (seq.blocks.some((b) => arrowIds.some((id) => b.arrows.includes(id)))) {
      return { ok: false, error: 'Стрелка уже входит в другой блок' };
    }
    if (kind === 'group' && arrowIds.length < 2) {
      return { ok: false, error: 'Группа должна содержать не менее двух стрелок' };
    }
    if (arrowIds.length === 0) {
      return { ok: false, error: 'Блок не может быть пустым' };
    }
    const name = (
      extra?.name ??
      (kind === 'cond' ? 'условие' : kind === 'loop' ? defaultLoopName(seq) : defaultGroupName(seq))
    ).trim();
    if (name.length === 0 || name.length > SEQ_TEXT_LIMIT) {
      return { ok: false, error: `Имя блока должно быть от 1 до ${SEQ_TEXT_LIMIT} символов` };
    }
    let elseFrom: string | undefined;
    if (kind === 'cond') {
      const elseIndex = extra?.elseIndex ?? -1;
      if (elseIndex < 1 || elseIndex >= arrowIds.length) {
        return { ok: false, error: 'Обе ветки условного блока должны быть непустыми' };
      }
      elseFrom = arrowIds[elseIndex];
      const thenLabel = (extra?.thenLabel ?? '').trim();
      const elseLabel = (extra?.elseLabel ?? '').trim();
      if (thenLabel.length === 0 || elseLabel.length === 0 || thenLabel.length > SEQ_TEXT_LIMIT || elseLabel.length > SEQ_TEXT_LIMIT) {
        return { ok: false, error: `Подписи веток должны быть от 1 до ${SEQ_TEXT_LIMIT} символов` };
      }
      const blockId = nextId('g-', new Set(seq.blocks.map((b) => b.id)));
      updateSequence(set, get, seqId, (current) => ({
        ...current,
        blocks: [
          ...current.blocks,
          {
            id: blockId,
            kind,
            name,
            color: '',
            arrows: [...arrowIds],
            thenLabel,
            elseLabel,
            elseFrom: elseFrom!,
          },
        ],
      }));
      return { ok: true, id: blockId };
    }
    const blockId = nextId('g-', new Set(seq.blocks.map((b) => b.id)));
    updateSequence(set, get, seqId, (current) => ({
      ...current,
      blocks: [
        ...current.blocks,
        { id: blockId, kind, name, color: firstFreeColor(seq), arrows: [...arrowIds] },
      ],
    }));
    return { ok: true, id: blockId };
  },

  /** Правка имени/цвета/условия/подписей веток блока (5.4). */
  updateSeqBlock: (seqId, blockId, patch) => {
    updateSequence(set, get, seqId, (seq) => {
      const blocks = seq.blocks.map((block) => {
        if (block.id !== blockId) return block;
        const next = { ...block, ...patch };
        if (next.name.trim().length === 0 || next.name.trim().length > SEQ_TEXT_LIMIT) {
          return block;
        }
        next.name = next.name.trim();
        // Граница else должна быть внутри блока и не первой стрелкой (П-14).
        if (next.kind === 'cond' && patch.elseFrom !== undefined) {
          const idx = next.arrows.indexOf(patch.elseFrom);
          if (idx < 1) return block;
        }
        return next;
      });
      return { ...seq, blocks };
    });
  },

  /** «Разгруппировать» — блок удаляется, стрелки остаются (без подтверждения). */
  ungroupSeqBlock: (seqId, blockId) => {
    updateSequence(set, get, seqId, (seq) => {
      if (!seq.blocks.some((b) => b.id === blockId)) return null;
      return { ...seq, blocks: seq.blocks.filter((b) => b.id !== blockId) };
    });
  },

  /** «Покинуть блок» (5.4): состав блока сокращается на стрелку; правила
   *  роспуска — как при автоматическом выходе за границу блока. */
  leaveSeqBlock: (seqId, blockId, arrowId) => {
    updateSequence(set, get, seqId, (seq) => {
      const block = seq.blocks.find((b) => b.id === blockId);
      if (!block || !block.arrows.includes(arrowId)) return null;
      const remaining = block.arrows.filter((id) => id !== arrowId);
      if (remaining.length === 0) {
        return { ...seq, blocks: seq.blocks.filter((b) => b.id !== blockId) };
      }
      if (block.kind === 'cond') {
        const elseIndex = block.elseFrom ? remaining.indexOf(block.elseFrom) : -1;
        if (block.elseFrom && elseIndex === -1) {
          // Ветка «иначе» опустела — блок без else (П-14).
          return {
            ...seq,
            blocks: seq.blocks.map((b) =>
              b.id === blockId
                ? { ...b, arrows: remaining, elseFrom: undefined, elseLabel: undefined }
                : b,
            ),
          };
        }
        if (block.elseFrom && elseIndex === 0) {
          // Ветка «то» опустела — блок распускается.
          return { ...seq, blocks: seq.blocks.filter((b) => b.id !== blockId) };
        }
        return {
          ...seq,
          blocks: seq.blocks.map((b) => (b.id === blockId ? { ...b, arrows: remaining } : b)),
        };
      }
      if (block.kind === 'group' && remaining.length < 2) {
        return { ...seq, blocks: seq.blocks.filter((b) => b.id !== blockId) };
      }
      return {
        ...seq,
        blocks: seq.blocks.map((b) => (b.id === blockId ? { ...b, arrows: remaining } : b)),
      };
    });
  },

  /** «Удалить блок со стрелками» — одна операция истории. */
  deleteSeqBlockWithArrows: (seqId, blockId) => {
    updateSequence(set, get, seqId, (seq) => {
      const block = seq.blocks.find((b) => b.id === blockId);
      if (!block) return null;
      const removed = new Set(block.arrows);
      const arrows = seq.arrows.filter((a) => !removed.has(a.id));
      return {
        ...seq,
        arrows,
        blocks: seq.blocks.filter((b) => b.id !== blockId),
      };
    });
  },

  /** Замена всех ДП данными sequences.yaml (7.1) — одна операция истории. */
  replaceSequences: (sequences) => {
    const { project, past } = get();
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, sequences },
    });
    scheduleSave(get().project);
  },

  /** Добавление одной ДП из PlantUML (7.2) — одна операция истории; лимит 20. */
  addSequenceFromPuml: (diagram) => {
    const { project, past } = get();
    const sequences = project.sequences ?? [];
    if (sequences.length >= MAX_SEQUENCES) return null;
    if (diagram.lifelines.length > MAX_LIFELINES || diagram.arrows.length > MAX_SEQ_ARROWS) {
      return null;
    }
    const id = nextId('seq-', new Set(sequences.map((s) => s.id)));
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, sequences: [...sequences, { ...diagram, id }] },
    });
    scheduleSave(get().project);
    return id;
  },

  /** Добавление нескольких ДП из многодиаграммного PlantUML (v0.03.01e,
   *  7.2) — одна операция истории: Ctrl+Z отменяет все ДП сразу; имена
   *  уникализируются; лимит ДП проверяется до применения — при нехватке
   *  операция отклоняется целиком. */
  addSequencesFromPuml: (diagrams) => {
    const { project, past } = get();
    const sequences = project.sequences ?? [];
    if (diagrams.length === 0) return [];
    if (sequences.length + diagrams.length > MAX_SEQUENCES) return null;
    if (
      diagrams.some(
        (d) => d.lifelines.length > MAX_LIFELINES || d.arrows.length > MAX_SEQ_ARROWS,
      )
    ) {
      return null;
    }
    const ids = new Set(sequences.map((s) => s.id));
    const added: SequenceDiagram[] = [];
    let names = sequences;
    for (const diagram of diagrams) {
      const id = nextId('seq-', ids);
      ids.add(id);
      const name = uniqueSequenceName(names, diagram.name || 'Новая ДП');
      names = [...names, { ...diagram, id, name }];
      added.push({ ...diagram, id, name });
    }
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, sequences: [...sequences, ...added] },
    });
    scheduleSave(get().project);
    return added.map((d) => d.id);
  },

  /** «Добавить недостающие связи в ДАП» (Ф-50, П-4): все расхождения E-601
   *  по всем ДП глобально; дубликаты пропускаются; атомарно при нехватке
   *  MAX_EDGES; одна операция истории (Ctrl+Z отменяет все добавленные связи). */
  addMissingEdgesToDap: () => {
    const { project, past } = get();
    const sequences = project.sequences ?? [];
    const edgeSet = new Set(project.architecture.edges.map((e) => `${e.from}>${e.to}`));
    const pairs: Array<{ from: string; to: string }> = [];
    for (const seq of sequences) {
      for (const arrow of seq.arrows) {
        if (arrow.from === arrow.to) continue;
        const key = `${arrow.from}>${arrow.to}`;
        if (!edgeSet.has(key) && !pairs.some((p) => `${p.from}>${p.to}` === key)) {
          pairs.push({ from: arrow.from, to: arrow.to });
        }
      }
    }
    if (pairs.length === 0) return { ok: true, added: 0 };
    if (project.architecture.edges.length + pairs.length > MAX_EDGES) {
      return { ok: false, error: `Превышен лимит стрелок ДАП (${MAX_EDGES}): операция отклонена целиком` };
    }
    const ids = new Set(project.architecture.edges.map((e) => e.id));
    const edges = [...project.architecture.edges];
    for (const pair of pairs) {
      const id = nextId('e-', ids);
      ids.add(id);
      edges.push({ id, from: pair.from, to: pair.to });
    }
    set({
      past: [...past.slice(-HISTORY_LIMIT + 1), snapshot(project)],
      future: [],
      project: { ...project, architecture: { ...project.architecture, edges } },
    });
    scheduleSave(get().project);
    return { ok: true, added: pairs.length };
  },
}));

/** Селектор: функция по идентификатору. */
export function selectFunction(
  security: SecuritySpec,
  id: string,
): SecurityFunction | undefined {
  return security.functions.find((fn) => fn.id === id);
}
