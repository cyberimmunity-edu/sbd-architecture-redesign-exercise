/**
 * Тесты хранилища настроек оформления — v0.02.02: раскладка тулбаров
 * (порядок, скрытие), «Только значки», автоскрытие тулбаров и боковых
 * панелей; сохранение в localStorage (skib-appearance-v1) и гидратация
 * с защитой от повреждённых данных и неизвестных идентификаторов тулбаров.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAppearanceStore, DEFAULT_TOOLBAR_ORDER, SECTION_IDS, type ToolbarId } from '@/store/appearanceStore';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

const KEY = 'skib-appearance-v1';

function installWindow(storage: MemoryStorage | null) {
  (globalThis as unknown as { window: unknown }).window = storage
    ? { localStorage: storage }
    : undefined;
}

function resetStore() {
  useAppearanceStore.setState({
    toolbarOrder: [...DEFAULT_TOOLBAR_ORDER],
    toolbarHidden: [],
    iconOnly: false,
    autoHideToolbars: false,
    autoHidePanels: false,
    collapsedSections: [],
    canvasLabelMode: 'wrap',
    hydrated: false,
  });
}

describe('Хранилище настроек оформления (v0.02.02)', () => {
  beforeEach(() => {
    resetStore();
    installWindow(new MemoryStorage());
  });

  afterEach(() => {
    installWindow(null);
  });

  it('Порядок тулбаров: перетаскивание задаёт новый порядок; неполный порядок дополняется', () => {
    const order: ToolbarId[] = ['validate', 'settings', 'io', 'mode', 'edit'];
    useAppearanceStore.getState().setToolbarOrder(order);
    expect(useAppearanceStore.getState().toolbarOrder).toEqual(order);
    // Частичный порядок (потеря группы при сбое перетаскивания) дополняется.
    useAppearanceStore.getState().setToolbarOrder(['mode', 'edit']);
    const after = useAppearanceStore.getState().toolbarOrder;
    expect(after.slice(0, 2)).toEqual(['mode', 'edit']);
    expect(after).toHaveLength(DEFAULT_TOOLBAR_ORDER.length);
    expect(new Set(after)).toEqual(new Set(DEFAULT_TOOLBAR_ORDER));
  });

  it('Скрытие тулбаров: toggle, «Показать все», «Сбросить раскладку»', () => {
    useAppearanceStore.getState().toggleToolbar('io');
    expect(useAppearanceStore.getState().toolbarHidden).toEqual(['io']);
    useAppearanceStore.getState().toggleToolbar('io');
    expect(useAppearanceStore.getState().toolbarHidden).toEqual([]);
    useAppearanceStore.getState().toggleToolbar('edit');
    useAppearanceStore.getState().toggleToolbar('settings');
    useAppearanceStore.getState().showAllToolbars();
    expect(useAppearanceStore.getState().toolbarHidden).toEqual([]);
    useAppearanceStore.getState().setToolbarOrder(['settings', 'io', 'mode', 'edit', 'validate']);
    useAppearanceStore.getState().toggleToolbar('mode');
    useAppearanceStore.getState().resetLayout();
    expect(useAppearanceStore.getState().toolbarOrder).toEqual(DEFAULT_TOOLBAR_ORDER);
    expect(useAppearanceStore.getState().toolbarHidden).toEqual([]);
  });

  it('Переключатели оформления: значки, автоскрытие тулбаров и панелей', () => {
    expect(useAppearanceStore.getState().iconOnly).toBe(false);
    useAppearanceStore.getState().toggleIconOnly();
    expect(useAppearanceStore.getState().iconOnly).toBe(true);
    useAppearanceStore.getState().toggleAutoHideToolbars();
    expect(useAppearanceStore.getState().autoHideToolbars).toBe(true);
    useAppearanceStore.getState().toggleAutoHidePanels();
    expect(useAppearanceStore.getState().autoHidePanels).toBe(true);
    // Всё сохранено в localStorage.
    const stored = JSON.parse(
      (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage.getItem(KEY)!,
    );
    expect(stored).toMatchObject({ iconOnly: true, autoHideToolbars: true, autoHidePanels: true });
  });

  it('Режим названий канвы: wrap по умолчанию, выбор сохраняется и восстанавливается', () => {
    expect(useAppearanceStore.getState().canvasLabelMode).toBe('wrap');
    useAppearanceStore.getState().setCanvasLabelMode('ellipsis');
    const storage = (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage;
    expect(JSON.parse(storage.getItem(KEY)!)).toMatchObject({ canvasLabelMode: 'ellipsis' });
    resetStore();
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().canvasLabelMode).toBe('ellipsis');
  });

  it('Гидратация: настройки восстанавливаются из localStorage', () => {
    const storage = (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage;
    storage.setItem(
      KEY,
      JSON.stringify({
        toolbarOrder: ['validate', 'io', 'mode', 'edit', 'settings'],
        toolbarHidden: ['io'],
        iconOnly: true,
        autoHideToolbars: true,
        autoHidePanels: true,
        canvasLabelMode: 'ellipsis',
      }),
    );
    useAppearanceStore.getState().hydrate();
    const state = useAppearanceStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.toolbarOrder[0]).toBe('validate');
    expect(state.toolbarHidden).toEqual(['io']);
    expect(state.iconOnly).toBe(true);
    expect(state.autoHideToolbars).toBe(true);
    expect(state.autoHidePanels).toBe(true);
    expect(state.canvasLabelMode).toBe('ellipsis');
  });

  it('Гидратация: повреждённые данные и неизвестные тулбары отбрасываются', () => {
    const storage = (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage;
    // Не-JSON — настройки по умолчанию.
    storage.setItem(KEY, '{broken json');
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().toolbarOrder).toEqual(DEFAULT_TOOLBAR_ORDER);
    expect(useAppearanceStore.getState().iconOnly).toBe(false);
    // Неизвестные идентификаторы и не-булевы значения отфильтровываются.
    resetStore();
    storage.setItem(
      KEY,
      JSON.stringify({
        toolbarOrder: ['io', 'hacker', 42],
        toolbarHidden: ['mode', 'nope'],
        iconOnly: 'yes',
        autoHidePanels: 1,
      }),
    );
    useAppearanceStore.getState().hydrate();
    const state = useAppearanceStore.getState();
    // Б-1: частичный порядок нормализуется до полного ('io' — первый),
    // неизвестные идентификаторы отброшены.
    expect(state.toolbarOrder).toEqual(['io', 'edit', 'mode', 'validate', 'settings']);
    expect(state.toolbarHidden).toEqual(['mode']);
    expect(state.iconOnly).toBe(false);
    expect(state.autoHidePanels).toBe(false);
  });

  it('Б-1: частичный toolbarOrder из старой версии дополняется до полного, пользовательский порядок сохранён', () => {
    const storage = (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage;
    // Данные, записанные версией с двумя тулбарами (например, до появления
    // «Режима»/«Валидации»/«Настроек»): без нормализации последние три
    // группы молча исчезали из TopBar (рендер строго по toolbarOrder).
    storage.setItem(KEY, JSON.stringify({ toolbarOrder: ['io', 'edit'] }));
    useAppearanceStore.getState().hydrate();
    const state = useAppearanceStore.getState();
    // Сохранённый пользовательский порядок сохранён, потерянные группы —
    // в конце в порядке умолчания.
    expect(state.toolbarOrder).toEqual(['io', 'edit', 'mode', 'validate', 'settings']);
    // Повторная запись после нормализации остаётся полной (идемпотентность).
    useAppearanceStore.getState().setToolbarOrder(state.toolbarOrder);
    expect(JSON.parse(storage.getItem(KEY)!).toolbarOrder).toEqual([
      'io',
      'edit',
      'mode',
      'validate',
      'settings',
    ]);
    // Пустой массив в хранилище — отдаётся полный порядок по умолчанию.
    resetStore();
    storage.setItem(KEY, JSON.stringify({ toolbarOrder: [] }));
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().toolbarOrder).toEqual(DEFAULT_TOOLBAR_ORDER);
    // Полный сохранённый порядок с дубликатом — дубликат отброшен,
    // обратная совместимость: относительный порядок не изменился.
    resetStore();
    storage.setItem(
      KEY,
      JSON.stringify({ toolbarOrder: ['settings', 'io', 'io', 'mode', 'edit', 'validate'] }),
    );
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().toolbarOrder).toEqual([
      'settings',
      'io',
      'mode',
      'edit',
      'validate',
    ]);
  });

  it('Старая запись без canvasLabelMode сохраняет режим wrap по умолчанию', () => {
    const storage = (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage;
    storage.setItem(KEY, JSON.stringify({ iconOnly: true, autoHidePanels: true }));
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().canvasLabelMode).toBe('wrap');
    expect(useAppearanceStore.getState().iconOnly).toBe(true);
  });

  it('Неизвестный режим названий из старой/повреждённой записи безопасно заменяется значением по умолчанию', () => {
    const storage = (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage;
    storage.setItem(KEY, JSON.stringify({ canvasLabelMode: 'multiline-always' }));
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().canvasLabelMode).toBe('wrap');
  });

  it('Недоступный localStorage не блокирует гидратацию и изменение режима', () => {
    const brokenStorage = {
      getItem: () => { throw new Error('storage denied'); },
      setItem: () => { throw new Error('storage denied'); },
    } as unknown as MemoryStorage;
    installWindow(brokenStorage);
    expect(() => useAppearanceStore.getState().hydrate()).not.toThrow();
    expect(() => useAppearanceStore.getState().setCanvasLabelMode('ellipsis')).not.toThrow();
    expect(useAppearanceStore.getState().canvasLabelMode).toBe('ellipsis');
  });

  it('Без window (SSR/тестовая среда): хранилище не падает и отдаёт умолчания', () => {
    installWindow(null);
    expect(() => useAppearanceStore.getState().hydrate()).not.toThrow();
    expect(useAppearanceStore.getState().toolbarOrder).toEqual(DEFAULT_TOOLBAR_ORDER);
    expect(() => useAppearanceStore.getState().toggleIconOnly()).not.toThrow();
    expect(useAppearanceStore.getState().iconOnly).toBe(true);
  });

  /* ---- Сворачивание секций боковых панелей (v0.03.02p, спецификация 015, AC-2/AC-4) ---- */

  it('T-U-01: секции независимы — toggleSection меняет только свою секцию', () => {
    expect(useAppearanceStore.getState().collapsedSections).toEqual([]);
    // Свернули пул — цели не тронуты.
    useAppearanceStore.getState().toggleSection('pool');
    expect(useAppearanceStore.getState().collapsedSections).toEqual(['pool']);
    // Свернули цели — пул остался свёрнутым, список растёт.
    useAppearanceStore.getState().toggleSection('goals');
    expect(useAppearanceStore.getState().collapsedSections).toEqual(['pool', 'goals']);
    // Правая панель не зависит от левой.
    useAppearanceStore.getState().toggleSection('advisor');
    expect(useAppearanceStore.getState().collapsedSections).toEqual(['pool', 'goals', 'advisor']);
    // Повторный toggle разворачивает только свою секцию.
    useAppearanceStore.getState().toggleSection('goals');
    expect(useAppearanceStore.getState().collapsedSections).toEqual(['pool', 'advisor']);
    useAppearanceStore.getState().toggleSection('pool');
    useAppearanceStore.getState().toggleSection('advisor');
    expect(useAppearanceStore.getState().collapsedSections).toEqual([]);
  });

  it('T-U-02: collapsedSections сохраняется в localStorage и гидратируется', () => {
    useAppearanceStore.getState().toggleSection('inspector');
    useAppearanceStore.getState().toggleSection('summary');
    // Записано в хранилище вместе с остальными настройками.
    const stored = JSON.parse(
      (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage.getItem(KEY)!,
    );
    expect(stored).toMatchObject({ collapsedSections: ['inspector', 'summary'] });
    // Гидратация восстанавливает состояние секций.
    resetStore();
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().collapsedSections).toEqual(['inspector', 'summary']);
  });

  it('T-U-03: повреждённые/отсутствующие/устаревшие данные — секции раскрыты, ошибок нет', () => {
    const storage = (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage;
    // Не-JSON — умолчания, не падает.
    storage.setItem(KEY, '{broken json');
    expect(() => useAppearanceStore.getState().hydrate()).not.toThrow();
    expect(useAppearanceStore.getState().collapsedSections).toEqual([]);
    // Устаревшая запись без collapsedSections — секции раскрыты, остальные настройки живы.
    resetStore();
    storage.setItem(KEY, JSON.stringify({ iconOnly: true }));
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().collapsedSections).toEqual([]);
    expect(useAppearanceStore.getState().iconOnly).toBe(true);
    // Неизвестные идентификаторы секций отбрасываются, известные сохраняются.
    resetStore();
    storage.setItem(KEY, JSON.stringify({ collapsedSections: ['dvb', 'ghost-section', 42] }));
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().collapsedSections).toEqual(['dvb']);
    // Не-массив игнорируется.
    resetStore();
    storage.setItem(KEY, JSON.stringify({ collapsedSections: 'all' }));
    useAppearanceStore.getState().hydrate();
    expect(useAppearanceStore.getState().collapsedSections).toEqual([]);
  });

  it('T-U-04: setSection — прямая установка для синка с resizable-панелями (идемпотентна)', () => {
    // Установка уже совпадающего состояния не меняет ни стор, ни хранилище.
    useAppearanceStore.getState().setSection('pool', false);
    expect(useAppearanceStore.getState().collapsedSections).toEqual([]);
    // Свернули панель целей перетаскиванием разделителя — секция следует за ней.
    useAppearanceStore.getState().setSection('goals', true);
    expect(useAppearanceStore.getState().collapsedSections).toEqual(['goals']);
    // Повторная установка того же состояния — без дублирования и записи.
    useAppearanceStore.getState().setSection('goals', true);
    expect(useAppearanceStore.getState().collapsedSections).toEqual(['goals']);
    // Разворачивание панели — секция разворачивается, соседи не тронуты.
    useAppearanceStore.getState().setSection('pool', true);
    useAppearanceStore.getState().setSection('goals', false);
    expect(useAppearanceStore.getState().collapsedSections).toEqual(['pool']);
    // Запись прошла в localStorage (persistence, как у toggleSection).
    const stored = JSON.parse(
      (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage.getItem(KEY)!,
    );
    expect(stored).toMatchObject({ collapsedSections: ['pool'] });
  });
});
