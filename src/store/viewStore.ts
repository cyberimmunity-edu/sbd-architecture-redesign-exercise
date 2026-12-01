/**
 * Хранилище настроек вида канвы — v0.01.02, свёрнутые порты — v0.01.03,
 * подсветка домена из таблиц ДВБ — v0.01.04, краткая подсветка критичных
 * доменов цели — v0.01.09, вмещение доменов цели — v0.01.10,
 * мультивыбор доменов и раскрытие ЛГ при подсветке — v0.02.03.
 *
 * Настройки вида (показ стрелок-связей, фокус на внутреннем периметре,
 * свёрнутые порты стрелок, подсветка из таблиц, краткая подсветка доменов,
 * режим рамки выделения, уплотнение периметра при свёртывании ЛГ и буфер
 * обмена — v0.03.02a)
 * не входят в модель проекта: они не влияют на расчёты стоимости и доверия,
 * не пишутся в историю операций (Ф-21) и не сохраняются в localStorage
 * (Ф-22). Сознательно сбрасываются при перезагрузке страницы — диаграмма
 * всегда стартует в полном виде, скрытые связи невозможно забыть между
 * сеансами.
 *
 * Свёрнутые порты (v0.01.03): пользователь сворачивает стрелки порта
 * кнопкой «−» у порта домена; свёрнутые стрелки не отображаются, пока
 * он явно не откроет их кнопкой «+» или не сменит режим вида — смена
 * режима (кнопки «Стрелки» и «Периметр») возвращает все стрелки.
 *
 * Подсветка из таблиц (v0.01.04): наведение на строку домена в таблице
 * «Расширенный анализ ДВБ» подсвечивает домен на диаграмме и в
 * мини-навигаторе; клик по строке отправляет канве событие
 * FOCUS_NODE_EVENT — фокус на домене (в центр, с укрупнением) и выбор.
 *
 * Краткая подсветка критичных доменов цели (v0.01.09): клик по цели
 * безопасности в левой панели подсвечивает все критичные для неё домены
 * (голубое кольцо, остальные домены приглушены — как при подсветке
 * стрелок) на FLASH_DURATION_MS, затем подсветка гаснет сама.
 *
 * Вмещение обеспечивающих доменов цели (v0.01.10): тот же клик по цели
 * отправляет канве событие FOCUS_RECT_EVENT — масштаб подбирается так,
 * чтобы все критичные домены цели помещались в видимую область диаграммы.
 * Клик по функции безопасности подсвечивает домен её размещения и центрирует
 * его (FOCUS_NODE_EVENT).
 */

import { create } from 'zustand';
import type { Edge } from '@xyflow/react';
import type { SizeMode } from '../engine/sizing';
import type { RoutePoint, RouteRect, RouteSide } from '../engine/edgeRouting';
import { useSkibStore } from './projectStore';

/** Выбор объекта в режиме ДП (П-10): ДП, линия жизни, стрелка или блок. */
export type SeqSelection =
  | { kind: 'sequence' }
  | { kind: 'lifeline'; id: string }
  | { kind: 'arrow'; id: string }
  | { kind: 'block'; id: string };

/** Режим работы инструмента (Ф-37, v0.02.01): ДАП или ДП. */
export type AppMode = 'architecture' | 'sequence';

/** Ключ свёрнутого порта: `${blockId}:in` или `${blockId}:out`. */
export type PortKey = string;

/** Событие канвы «фокус на домене» (деталь — blockId) — v0.01.04. */
export const FOCUS_NODE_EVENT = 'skib-focus-node';

/**
 * Событие канвы «вместить домены в видимую область» (деталь — список blockId)
 * — v0.01.10: клик по цели безопасности подгоняет масштаб так, чтобы все
 * критичные для неё домены помещались в видимую область диаграммы.
 */
export const FOCUS_RECT_EVENT = 'skib-focus-rect';

/** Длительность краткой подсветки критичных доменов цели (v0.01.09), мс. */
export const FLASH_DURATION_MS = 2200;

/** Цикл режимов размеров доменов (v0.01.08): выкл → стоимость → блок. */
export const SIZE_MODE_CYCLE: SizeMode[] = ['off', 'cost', 'block'];

/** Содержимое буфера обмена канвы (v0.03.02a): вырезанные ДБ или ЛГ.
 *  «Вырезание» не меняет модель (без записи в историю) — перенос происходит
 *  при вставке одной операцией истории (setDomainsGroup / reparentGroup). */
export type LgClipboard =
  | { kind: 'blocks'; ids: string[] }
  | { kind: 'group'; id: string };

export interface ViewState {
  /** Показ стрелок-связей на канве (v0.01.02). */
  showEdges: boolean;
  /** Фокус на внутреннем периметре: внешние системы и их связи скрыты (v0.01.02). */
  focusInternal: boolean;
  /** Свёрнутые порты стрелок (v0.01.03): ключ порта → свёрнут. */
  collapsedPorts: Record<PortKey, boolean>;
  /** Домен, подсвеченный из таблиц правой панели (v0.01.04): наведение на строку. */
  highlightedDomainId: string | null;
  /** Режим автоматических размеров доменов (v0.01.08). */
  sizeMode: SizeMode;
  /** Критичные домены цели, кратко подсвеченные кликом по ЦБ (v0.01.09):
   *  голубое кольцо на канве и в мини-навигаторе, остальные домены приглушены. */
  flashDomainIds: ReadonlySet<string> | null;
  /** Режим работы: «Архитектура политики» или «Диаграммы последовательности»
   *  (Ф-37, v0.02.01). Не пишется в историю и localStorage — сбрасывается
   *  при перезагрузке страницы, как настройки вида. */
  mode: AppMode;
  /** Активная ДП в режиме ДП (v0.02.01). */
  activeSequenceId: string | null;
  /** Выбранный объект ДП (П-10). */
  seqSelection: SeqSelection | null;
  /** Опция «Цвета из ДАП» (Ф-59, П-11): окраска канвы ДП по модели доверия.
   *  По умолчанию выключена; между сеансами не сохраняется; переключение
   *  режимов состояние опции сохраняет в рамках сеанса. */
  seqColorsFromDap: boolean;
  /** Выделенные стрелки для команд блоков (Shift/Ctrl, Ф-46). */
  seqSelectedArrows: string[];
  /** Мультивыбор доменов ДАП (Ctrl-клик и рамка выбора, v0.02.03, Ф-74):
   *  идентификаторы блоков; команды ЛГ применяются ко всему набору.
   *  Не сохраняется и в историю не пишется — настройки вида. */
  domainSelection: string[];
  /** Режим рамки выделения (v0.03.02a): перетаскивание по канве выделяет
   *  ДБ (пакетный мультивыбор) вместо панорамирования. Настройка вида:
   *  сбрасывается при перезагрузке. */
  boxSelect: boolean;
  /** Уплотнение периметра при свёртывании ЛГ (v0.03.02a): включено —
   *  видимые юниты стягиваются в освободившиеся пустоты (площадь периметра
   *  минимизируется, ручное размещение сбрасывается); выключено (по
   *  умолчанию) — свёртывание только скрывает членов, позиции ДБ остаются
   *  на местах. Настройка вида: сбрасывается при перезагрузке. */
  compactOnCollapse: boolean;
  /** Буфер обмена канвы (v0.03.02a): вырезанные ДБ или ЛГ — ссылка,
   *  модель не меняется; вставка — одна операция истории. */
  clipboard: LgClipboard | null;
  setMode: (mode: AppMode) => void;
  setActiveSequence: (id: string | null) => void;
  setSeqSelection: (selection: SeqSelection | null) => void;
  toggleSeqColors: () => void;
  setSeqSelectedArrows: (ids: string[]) => void;
  /** Задать мультивыбор доменов ДАП (v0.02.03). */
  setDomainSelection: (ids: string[]) => void;
  /** Переключить режим рамки выделения (v0.03.02a). */
  toggleBoxSelect: () => void;
  /** Переключить уплотнение периметра при свёртывании ЛГ (v0.03.02a). */
  toggleCompactOnCollapse: () => void;
  /** Вырезать выделенные ДБ в буфер обмена (v0.03.02a) — ссылка на набор,
   *  модель не меняется. */
  cutDomains: (ids: string[]) => void;
  /** Вырезать ЛГ в буфер обмена (v0.03.02a): вставка в другую ЛГ создаёт
   *  вложенную ЛГ, на канву — перенос на верхний уровень. */
  cutGroup: (id: string) => void;
  /** Очистить буфер обмена (после вставки или отмены). */
  clearClipboard: () => void;
  toggleShowEdges: () => void;
  toggleFocusInternal: () => void;
  /** Свернуть/развернуть стрелки порта (v0.01.03). */
  togglePort: (key: PortKey) => void;
  /** Развернуть все свёрнутые порты (v0.01.03). */
  expandAllPorts: () => void;
  /** Установить/снять подсветку домена из таблицы (v0.01.04). */
  setHighlightedDomain: (id: string | null) => void;
  /** Кратко подсветить домены (v0.01.09): клик по цели безопасности —
   *  критичные для неё домены подсвечиваются на FLASH_DURATION_MS,
   *  затем подсветка гаснет сама; повторный клик перезапускает отсчёт. */
  flashDomains: (ids: string[]) => void;
  /** Переключить режим размеров доменов по циклу (v0.01.08). */
  cycleSizeMode: () => void;
  /** Задать режим размеров напрямую (v0.01.08). */
  setSizeMode: (mode: SizeMode) => void;
}

/** Кэш трассировки канвы (v0.03.01j): прямоугольники, концы стрелок и
 *  готовые ломаные последнего прохода — для частичной перетрассировки
 *  (пересчитываются только затронутые стрелки). */
export interface RoutingCacheData {
  rects: Map<string, RouteRect>;
  specs: Map<string, { from: string; to: string }>;
  paths: Map<string, RoutePoint[]>;
  sides: Map<string, RouteSide>;
}

/** Кэши производительности ДАП (v0.03.01j): трассировка, измеренные
 *  габариты доменов (переживают скрытие внутри свёрнутых ЛГ), прежние
 *  объекты стрелок (точечное обновление). Не входят в модель проекта,
 *  не сохраняются — служебные данные рендера. */
export interface CanvasPerfState {
  routingCache: RoutingCacheData | null;
  setRoutingCache: (cache: RoutingCacheData | null) => void;
  measuredSizes: Map<string, { width: number; height: number }>;
  trackMeasuredSizes: (sizes: Map<string, { width: number; height: number }>) => void;
  prevEdges: Map<string, Edge> | null;
  setPrevEdges: (edges: Map<string, Edge> | null) => void;
}

/** Таймер гашения краткой подсветки (v0.01.09) — вне состояния zustand. */
let flashTimer: ReturnType<typeof setTimeout> | null = null;

export const useViewStore = create<ViewState & CanvasPerfState>((set, get) => ({
  showEdges: true,
  focusInternal: false,
  collapsedPorts: {},
  highlightedDomainId: null,
  sizeMode: 'off',
  flashDomainIds: null,
  mode: 'architecture',
  activeSequenceId: null,
  seqSelection: null,
  seqColorsFromDap: false,
  seqSelectedArrows: [],
  domainSelection: [],
  boxSelect: false,
  compactOnCollapse: false,
  clipboard: null,
  setMode: (mode) =>
    set({
      mode,
      // Смена режима сбрасывает выбор объектов ДП/ДАП (объекты могут исчезнуть).
      ...(mode === 'sequence' ? { seqSelection: null, seqSelectedArrows: [] } : { selection: undefined }),
    }),
  setActiveSequence: (id) => set({ activeSequenceId: id, seqSelection: null, seqSelectedArrows: [] }),
  setSeqSelection: (selection) =>
    set({ seqSelection: selection, seqSelectedArrows: selection ? get().seqSelectedArrows : [] }),
  toggleSeqColors: () => set({ seqColorsFromDap: !get().seqColorsFromDap }),
  setSeqSelectedArrows: (ids) => set({ seqSelectedArrows: ids }),
  setDomainSelection: (ids) => set({ domainSelection: ids }),
  toggleBoxSelect: () => set({ boxSelect: !get().boxSelect }),
  toggleCompactOnCollapse: () => set({ compactOnCollapse: !get().compactOnCollapse }),
  cutDomains: (ids) => set({ clipboard: ids.length > 0 ? { kind: 'blocks', ids } : null }),
  cutGroup: (id) => set({ clipboard: { kind: 'group', id } }),
  clearClipboard: () => set({ clipboard: null }),
  toggleShowEdges: () =>
    // Смена режима вида возвращает свёрнутые стрелки (v0.01.03).
    set({ showEdges: !get().showEdges, collapsedPorts: {} }),
  toggleFocusInternal: () =>
    set({ focusInternal: !get().focusInternal, collapsedPorts: {} }),
  togglePort: (key) =>
    set({
      collapsedPorts: { ...get().collapsedPorts, [key]: !get().collapsedPorts[key] },
    }),
  expandAllPorts: () => set({ collapsedPorts: {} }),
  setHighlightedDomain: (id) => {
    // Ф-76: подсвечиваемый ДБ внутри свёрнутой ЛГ — ЛГ раскрывается,
    // иначе подсветка и фокус были бы невозможны (без истории операций).
    if (id) useSkibStore.getState().revealDomains([id]);
    set({ highlightedDomainId: id });
  },
  flashDomains: (ids) => {
    // Ф-76: краткая подсветка критичных доменов цели также раскрывает
    // свёрнутые ЛГ-предки (без записи в историю операций).
    useSkibStore.getState().revealDomains(ids);
    if (flashTimer) clearTimeout(flashTimer);
    // Пустой набор (у цели нет критичных доменов) — подсветки нет: иначе
    // были бы приглушены все домены диаграммы без единого выделенного.
    if (ids.length === 0) {
      flashTimer = null;
      set({ flashDomainIds: null });
      return;
    }
    set({ flashDomainIds: new Set(ids) });
    flashTimer = setTimeout(() => {
      flashTimer = null;
      set({ flashDomainIds: null });
    }, FLASH_DURATION_MS);
  },
  cycleSizeMode: () => {
    const current = SIZE_MODE_CYCLE.indexOf(get().sizeMode);
    const next = SIZE_MODE_CYCLE[(current + 1) % SIZE_MODE_CYCLE.length];
    set({ sizeMode: next });
  },
  setSizeMode: (mode) => set({ sizeMode: mode }),
  routingCache: null,
  setRoutingCache: (cache) => set({ routingCache: cache }),
  measuredSizes: new Map(),
  trackMeasuredSizes: (sizes) => set({ measuredSizes: sizes }),
  prevEdges: null,
  setPrevEdges: (edges) => set({ prevEdges: edges }),
}));
