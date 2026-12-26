/**
 * Хранилище настроек оформления — v0.02.02.
 *
 * Четыре переключателя и раскладка тулбаров:
 * - раскладка тулбаров: порядок групп (перетаскивание за рукоятку) и скрытие
 *   отдельных групп (кнопка ≡ или правый клик по зоне тулбаров);
 * - «Только значки»: подписи кнопок тулбаров скрыты, название кнопки
 *   показывается во всплывающей подсказке при наведении;
 * - «Скрывать тулбары автоматически»: верхняя зона сворачивается в тонкую
 *   полоску и разворачивается при наведении — поле редактирования крупнее;
 * - «Автоскрытие боковых панелей»: левая и правая панели сворачиваются
 *   в узкие рейки и разворачиваются при наведении; выключенное состояние —
 *   фиксированное отображение, как раньше.
 *
 * v0.03.02p (спецификация 015, Issue #35): свёрнутые секции боковых панелей
 * (pool, goals, inspector, summary, dvb, advisor) — независимое состояние
 * каждой секции; по умолчанию все раскрыты. Это настройка рабочего места,
 * не модели: не пишется в историю операций (ФТ-2), как остальные поля.
 *
 * Настройки не входят в модель проекта (как настройки вида в viewStore):
 * они не влияют на расчёты и не пишутся в историю операций (Ф-21). В отличие
 * от настроек вида они сохраняются в localStorage (ключ skib-appearance-v1) —
 * это рабочее место пользователя, как и ширины панелей (autoSaveId v0.01.05)
 * и тема (skib-theme).
 */

import { create } from 'zustand';

/** Идентификаторы тулбаров верхней зоны (v0.02.02). */
export type ToolbarId = 'edit' | 'mode' | 'io' | 'validate' | 'settings';

/** Режим отображения длинных названий на канве. */
export type CanvasLabelMode = 'wrap' | 'ellipsis';

/** Порядок тулбаров по умолчанию. */
export const DEFAULT_TOOLBAR_ORDER: ToolbarId[] = ['edit', 'mode', 'io', 'validate', 'settings'];

/** Идентификаторы сворачиваемых секций боковых панелей (v0.03.02p, 015). */
export type SectionId = 'pool' | 'goals' | 'inspector' | 'summary' | 'dvb' | 'advisor';

/** Полный список секций — для валидации данных хранилища. */
export const SECTION_IDS: readonly SectionId[] = ['pool', 'goals', 'inspector', 'summary', 'dvb', 'advisor'];

const STORAGE_KEY = 'skib-appearance-v1';

function isToolbarId(value: unknown): value is ToolbarId {
  return (
    value === 'edit' || value === 'mode' || value === 'io' || value === 'validate' || value === 'settings'
  );
}

function isSectionId(value: unknown): value is SectionId {
  return (SECTION_IDS as readonly string[]).includes(value as string);
}

/**
 * Полный порядок тулбаров: известные идентификаторы в заданном порядке
 * (без дубликатов), потерянные группы дописываются в конец в порядке
 * умолчания. Единое правило для перетаскивания (setToolbarOrder) и
 * восстановления из localStorage (hydrate, Б-1 аудита 24.12): частичный
 * или устаревший сохранённый порядок иначе бесшумно скрывает тулбары
 * из TopBar (рендер идёт строго по toolbarOrder).
 */
function normalizeToolbarOrder(order: ToolbarId[]): ToolbarId[] {
  const known: ToolbarId[] = [];
  for (const id of order) {
    if (DEFAULT_TOOLBAR_ORDER.includes(id) && !known.includes(id)) known.push(id);
  }
  return [...known, ...DEFAULT_TOOLBAR_ORDER.filter((id) => !known.includes(id))];
}

function readStored(): Partial<{
  toolbarOrder: ToolbarId[];
  toolbarHidden: ToolbarId[];
  iconOnly: boolean;
  autoHideToolbars: boolean;
  autoHidePanels: boolean;
  collapsedSections: SectionId[];
  canvasLabelMode: CanvasLabelMode;
}> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const order = Array.isArray(parsed.toolbarOrder)
      ? parsed.toolbarOrder.filter(isToolbarId)
      : undefined;
    const hidden = Array.isArray(parsed.toolbarHidden)
      ? parsed.toolbarHidden.filter(isToolbarId)
      : undefined;
    const collapsed = Array.isArray(parsed.collapsedSections)
      ? parsed.collapsedSections.filter(isSectionId)
      : undefined;
    return {
      ...(order ? { toolbarOrder: order } : {}),
      ...(hidden ? { toolbarHidden: hidden } : {}),
      ...(typeof parsed.iconOnly === 'boolean' ? { iconOnly: parsed.iconOnly } : {}),
      ...(typeof parsed.autoHideToolbars === 'boolean' ? { autoHideToolbars: parsed.autoHideToolbars } : {}),
      ...(typeof parsed.autoHidePanels === 'boolean' ? { autoHidePanels: parsed.autoHidePanels } : {}),
      ...(collapsed ? { collapsedSections: collapsed } : {}),
      ...(parsed.canvasLabelMode === 'wrap' || parsed.canvasLabelMode === 'ellipsis'
        ? { canvasLabelMode: parsed.canvasLabelMode }
        : {}),
    };
  } catch {
    // Хранилище недоступно или данные повреждены — настройки по умолчанию.
    return null;
  }
}

function writeStored(state: {
  toolbarOrder: ToolbarId[];
  toolbarHidden: ToolbarId[];
  iconOnly: boolean;
  autoHideToolbars: boolean;
  autoHidePanels: boolean;
  collapsedSections: SectionId[];
  canvasLabelMode: CanvasLabelMode;
}): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        toolbarOrder: state.toolbarOrder,
        toolbarHidden: state.toolbarHidden,
        iconOnly: state.iconOnly,
        autoHideToolbars: state.autoHideToolbars,
        autoHidePanels: state.autoHidePanels,
        collapsedSections: state.collapsedSections,
        canvasLabelMode: state.canvasLabelMode,
      }),
    );
  } catch {
    // Хранилище недоступно — настройки действуют до перезагрузки.
  }
}

export interface AppearanceState {
  /** Порядок тулбаров (перетаскивание за рукоятку, v0.02.02). */
  toolbarOrder: ToolbarId[];
  /** Скрытые тулбары (меню ≡ или правый клик, v0.02.02). */
  toolbarHidden: ToolbarId[];
  /** «Только значки»: подписи кнопок скрыты, название — в подсказке. */
  iconOnly: boolean;
  /** Автоскрытие тулбаров: верхняя зона сворачивается без наведения. */
  autoHideToolbars: boolean;
  /** Автоскрытие боковых панелей: рейки вместо фиксированных панелей. */
  autoHidePanels: boolean;
  /** Свёрнутые секции боковых панелей (015, v0.03.02p); пусто = все раскрыты. */
  collapsedSections: SectionId[];
  /** Перенос полных названий или однострочное сокращение на канве. */
  canvasLabelMode: CanvasLabelMode;
  /** Гидратация из localStorage выполнена (защита от сброса первым set). */
  hydrated: boolean;
  hydrate: () => void;
  setToolbarOrder: (order: ToolbarId[]) => void;
  toggleToolbar: (id: ToolbarId) => void;
  showAllToolbars: () => void;
  resetLayout: () => void;
  toggleIconOnly: () => void;
  toggleAutoHideToolbars: () => void;
  toggleAutoHidePanels: () => void;
  toggleSection: (id: SectionId) => void;
  /** Прямая установка состояния секции (v0.03.02p, ревью PR #40): синк
   *  свёрнутости секции с соответствующей resizable-панелью левой панели
   *  (перетаскивание разделителя до упора сворачивает панель — секция
   *  должна следовать за ней). Идемпотентно: запись только при изменении. */
  setSection: (id: SectionId, collapsed: boolean) => void;
  setCanvasLabelMode: (mode: CanvasLabelMode) => void;
}

export const useAppearanceStore = create<AppearanceState>((set, get) => ({
  toolbarOrder: DEFAULT_TOOLBAR_ORDER,
  toolbarHidden: [],
  iconOnly: false,
  autoHideToolbars: false,
  autoHidePanels: false,
  collapsedSections: [],
  canvasLabelMode: 'wrap',
  hydrated: false,
  hydrate: () => {
    const stored = readStored();
    set({
      hydrated: true,
      ...(stored ?? {}),
      // Б-1 (аудит 24.12): частичный/устаревший порядок из хранилища
      // нормализуется тем же правилом, что и setToolbarOrder, — потерянные
      // группы дописываются в конец, иначе они молча исчезают из UI.
      ...(stored?.toolbarOrder ? { toolbarOrder: normalizeToolbarOrder(stored.toolbarOrder) } : {}),
    });
  },
  setToolbarOrder: (order) => {
    // Полный порядок всегда покрывает все тулбары (правило выше — общее
    // с hydrate): неизвестные идентификаторы и дубликаты отбрасываются,
    // потерянные группы дописываются в конец в порядке умолчания.
    set({ toolbarOrder: normalizeToolbarOrder(order) });
    writeStored(get());
  },
  toggleToolbar: (id) => {
    const hidden = get().toolbarHidden;
    set({
      toolbarHidden: hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id],
    });
    writeStored(get());
  },
  showAllToolbars: () => {
    set({ toolbarHidden: [] });
    writeStored(get());
  },
  resetLayout: () => {
    set({ toolbarOrder: DEFAULT_TOOLBAR_ORDER, toolbarHidden: [] });
    writeStored(get());
  },
  toggleIconOnly: () => {
    set({ iconOnly: !get().iconOnly });
    writeStored(get());
  },
  toggleAutoHideToolbars: () => {
    set({ autoHideToolbars: !get().autoHideToolbars });
    writeStored(get());
  },
  toggleAutoHidePanels: () => {
    set({ autoHidePanels: !get().autoHidePanels });
    writeStored(get());
  },
  toggleSection: (id) => {
    // Секции независимы (AC-2): меняется только запрошенная.
    const collapsed = get().collapsedSections;
    set({
      collapsedSections: collapsed.includes(id)
        ? collapsed.filter((s) => s !== id)
        : [...collapsed, id],
    });
    writeStored(get());
  },
  setSection: (id, collapsed) => {
    const current = get().collapsedSections;
    const has = current.includes(id);
    if (collapsed === has) return; // идемпотентно: без лишних записей
    set({
      collapsedSections: collapsed ? [...current, id] : current.filter((s) => s !== id),
    });
    writeStored(get());
  },
  setCanvasLabelMode: (mode) => {
    set({ canvasLabelMode: mode });
    writeStored(get());
  },
}));
