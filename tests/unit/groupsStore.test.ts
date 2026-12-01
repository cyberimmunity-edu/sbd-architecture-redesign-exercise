/**
 * Тесты операций ЛГ в хранилище — v0.02.03, Ф-70…Ф-76: создание/правка/
 * удаление групп (одна операция истории), включение/исключение ДБ,
 * свёртывание всех, раскрытие при подсветке (без истории), каскады.
 * Используется минимальный собственный проект — независимо от примеров.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { useSkibStore } from '@/store/projectStore';
import { LG_DEFAULT_COLOR, MAX_DOMAIN_GROUPS, MAX_LG_DEPTH } from '@/engine/types';
import type { Block } from '@/engine/types';

const B = (id: string, x: number, y: number): Block => ({
  id,
  name: id.toUpperCase(),
  cost: 1,
  position: { x, y },
});

function project() {
  return useSkibStore.getState().project;
}

describe('Операции ЛГ (v0.02.03)', () => {
  beforeEach(() => {
    useSkibStore.getState().resetProject();
    useSkibStore.setState({ past: [], future: [], validation: null, selection: null });
    useSkibStore.getState().loadState({
      architecture: {
        blocks: [B('dom-a', 60, 60), B('dom-b', 400, 60), B('dom-c', 760, 60)],
        edges: [],
      },
      security: {
        goals: [{ id: 'g-1', name: 'Цель' }],
        functions: [{ id: 'fn-1', name: 'Функция', cost: 1 }],
      },
      assignments: [],
      meta: {},
    });
    useSkibStore.setState({ past: [], future: [] });
  });

  it('создание ЛГ из выделенных ДБ: члены, имя, цвет, выбор — один шаг истории', () => {
    const store = useSkibStore.getState();
    const before = JSON.stringify(project().architecture.blocks.map((b) => [b.id, b.name]));
    const id = store.createGroup({ name: 'Контур', color: '#1E88E5', memberIds: ['dom-a', 'dom-b'] });
    expect(id).toBe('lg-1');
    const groups = project().architecture.groups ?? [];
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ id: 'lg-1', name: 'Контур', color: '#1E88E5' });
    expect(project().architecture.blocks.find((b) => b.id === 'dom-a')?.groupId).toBe('lg-1');
    expect(project().architecture.blocks.find((b) => b.id === 'dom-b')?.groupId).toBe('lg-1');
    expect(project().architecture.blocks.find((b) => b.id === 'dom-c')?.groupId).toBeUndefined();
    expect(useSkibStore.getState().selection).toEqual({ kind: 'group', id: 'lg-1' });
    // Одна операция истории: Ctrl+Z снимает группу и членство.
    expect(useSkibStore.getState().past).toHaveLength(1);
    useSkibStore.getState().undo();
    expect((project().architecture.groups ?? [])).toHaveLength(0);
    expect(project().architecture.blocks.find((b) => b.id === 'dom-a')?.groupId).toBeUndefined();
    // Имена блоков не пострадали.
    expect(JSON.stringify(project().architecture.blocks.map((b) => [b.id, b.name]))).toBe(before);
    useSkibStore.getState().redo();
    expect((project().architecture.groups ?? [])[0]?.name).toBe('Контур');
  });

  it('создание без имени — «Новая ЛГ»; повтор — с суффиксом (2)', () => {
    const store = useSkibStore.getState();
    const id1 = store.createGroup({ memberIds: ['dom-a'] });
    const id2 = store.createGroup({ memberIds: ['dom-b'] });
    const groups = project().architecture.groups ?? [];
    expect(groups.find((g) => g.id === id1)?.name).toBe('Новая ЛГ');
    expect(groups.find((g) => g.id === id2)?.name).toBe('Новая ЛГ (2)');
    expect(groups.find((g) => g.id === id1)?.color).toBe(LG_DEFAULT_COLOR);
  });

  it('вложенность: 3 уровня разрешены, четвёртый запрещён (П-71)', () => {
    const store = useSkibStore.getState();
    const parent = store.createGroup({ name: 'Родитель', memberIds: ['dom-a'] });
    expect(parent).not.toBeNull();
    const child = useSkibStore.getState().createGroup({ name: 'Потомок', memberIds: ['dom-b'], parentId: parent! });
    expect(child).not.toBeNull();
    expect((project().architecture.groups ?? []).find((g) => g.id === child)?.parentId).toBe(parent);
    // Третий уровень разрешён (MAX_LG_DEPTH = 3: уровни 0..2).
    const grand = useSkibStore.getState().createGroup({ name: 'Внук', memberIds: ['dom-c'], parentId: child! });
    expect(grand).not.toBeNull();
    // Четвёртый уровень запрещён.
    expect(useSkibStore.getState().createGroup({ name: 'Правнук', parentId: grand! })).toBeNull();
    expect(MAX_LG_DEPTH).toBe(3);
  });

  it('лимит числа ЛГ (20)', () => {
    const store = useSkibStore.getState();
    for (let i = 0; i < MAX_DOMAIN_GROUPS; i++) {
      expect(store.createGroup({ name: `ЛГ ${i + 1}` })).not.toBeNull();
    }
    expect(useSkibStore.getState().createGroup({ name: 'ещё' })).toBeNull();
  });

  it('переименование и цвет: одна операция истории', () => {
    const store = useSkibStore.getState();
    const id = store.createGroup({ memberIds: ['dom-a'] });
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().updateGroup(id!, { name: 'Движение', color: '#8E24AA' });
    const group = (project().architecture.groups ?? []).find((g) => g.id === id)!;
    expect(group.name).toBe('Движение');
    expect(group.color).toBe('#8E24AA');
    expect(useSkibStore.getState().past).toHaveLength(1);
    useSkibStore.getState().undo();
    expect((project().architecture.groups ?? []).find((g) => g.id === id)?.name).toBe('Новая ЛГ');
  });

  it('свёртывание/развёртывание — операция истории; «все» — один шаг, включая вложенные', () => {
    const store = useSkibStore.getState();
    const id = store.createGroup({ memberIds: ['dom-a', 'dom-b'] });
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().updateGroup(id!, { collapsed: true });
    expect((project().architecture.groups ?? []).find((g) => g.id === id)?.collapsed).toBe(true);
    useSkibStore.getState().undo();
    expect((project().architecture.groups ?? []).find((g) => g.id === id)?.collapsed).toBe(false);

    useSkibStore.getState().createGroup({ name: 'Вторая', memberIds: ['dom-c'] });
    // Вложенная ЛГ: «свернуть/развернуть все» накрывает и её (v0.03.01h).
    const nested = useSkibStore.getState().createGroup({ name: 'Вложенная', parentId: id! });
    expect(nested).not.toBeNull();
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().setAllGroupsCollapsed(true);
    expect((project().architecture.groups ?? []).every((g) => g.collapsed)).toBe(true);
    expect((project().architecture.groups ?? []).find((g) => g.id === nested)?.parentId).toBe(id);
    expect(useSkibStore.getState().past).toHaveLength(1);
    useSkibStore.getState().setAllGroupsCollapsed(false);
    expect((project().architecture.groups ?? []).every((g) => !g.collapsed)).toBe(true);
  });

  it('включение/исключение ДБ (Ф-74): пакет, один шаг истории, якорь опустевания', () => {
    const store = useSkibStore.getState();
    const id = store.createGroup({ memberIds: ['dom-a'] });
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().setDomainsGroup(['dom-b', 'dom-c'], id!);
    expect(project().architecture.blocks.find((b) => b.id === 'dom-b')?.groupId).toBe(id);
    expect(useSkibStore.getState().past).toHaveLength(1);
    // Исключение всех — группа остаётся с якорем position.
    useSkibStore.getState().setDomainsGroup(['dom-a', 'dom-b', 'dom-c'], null);
    expect((project().architecture.groups ?? []).find((g) => g.id === id)?.position).toBeDefined();
    expect(project().architecture.blocks.find((b) => b.id === 'dom-a')?.groupId).toBeUndefined();
    useSkibStore.getState().undo();
    expect(project().architecture.blocks.find((b) => b.id === 'dom-b')?.groupId).toBe(id);
  });

  it('удаление ЛГ (Ф-73): ДБ несгруппированы, вложенные ЛГ удаляются', () => {
    const store = useSkibStore.getState();
    const parent = store.createGroup({ name: 'Родитель', memberIds: ['dom-a'] })!;
    const child = useSkibStore.getState().createGroup({ name: 'Потомок', memberIds: ['dom-b'], parentId: parent })!;
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().deleteGroup(parent);
    expect(project().architecture.groups ?? []).toHaveLength(0);
    expect(project().architecture.blocks.find((b) => b.id === 'dom-a')?.groupId).toBeUndefined();
    expect(project().architecture.blocks.find((b) => b.id === 'dom-b')?.groupId).toBeUndefined();
    expect(useSkibStore.getState().selection).toBeNull();
    expect(useSkibStore.getState().past).toHaveLength(1);
    useSkibStore.getState().undo();
    expect((project().architecture.groups ?? []).find((g) => g.id === child)).toBeDefined();
    expect(project().architecture.blocks.find((b) => b.id === 'dom-b')?.groupId).toBe(child);
  });

  it('удаление домена: опустевшая ЛГ остаётся с якорем (v0.02.03)', () => {
    const store = useSkibStore.getState();
    const id = store.createGroup({ memberIds: ['dom-a'] })!;
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().deleteDomain('dom-a');
    const group = (project().architecture.groups ?? []).find((g) => g.id === id);
    expect(group).toBeDefined();
    expect(group?.position).toBeDefined();
    expect(project().architecture.blocks.find((b) => b.id === 'dom-a')).toBeUndefined();
  });

  it('раскрытие при подсветке (Ф-76): без истории, свёрнутые предки раскрываются', () => {
    const store = useSkibStore.getState();
    const parent = store.createGroup({ name: 'Родитель', memberIds: ['dom-a'] })!;
    const child = useSkibStore.getState().createGroup({ name: 'Потомок', memberIds: ['dom-b'], parentId: parent })!;
    useSkibStore.getState().updateGroup(parent, { collapsed: true });
    useSkibStore.getState().updateGroup(child, { collapsed: true });
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().revealDomains(['dom-b']);
    const groups = project().architecture.groups ?? [];
    expect(groups.find((g) => g.id === parent)?.collapsed).toBe(false);
    expect(groups.find((g) => g.id === child)?.collapsed).toBe(false);
    // Подсветка не является операцией правки — истории нет.
    expect(useSkibStore.getState().past).toHaveLength(0);
  });

  it('свёртывание через setGroupCollapsed по умолчанию не двигает ДБ (флаг уплотнения выкл); одна операция истории', () => {
    const store = useSkibStore.getState();
    const id = store.createGroup({ memberIds: ['dom-a', 'dom-b'] })!;
    useSkibStore.setState({ past: [], future: [] });
    // Без opts.compact (переключатель «Уплотнение» выкл — по умолчанию):
    // члены скрыты, позиции не меняются — ручное размещение сохраняется.
    useSkibStore.getState().setGroupCollapsed(id, true);
    expect((project().architecture.groups ?? []).find((g) => g.id === id)?.collapsed).toBe(true);
    expect(project().architecture.blocks.find((b) => b.id === 'dom-a')?.position).toEqual({ x: 60, y: 60 });
    expect(project().architecture.blocks.find((b) => b.id === 'dom-b')?.position).toEqual({ x: 400, y: 60 });
    expect(useSkibStore.getState().past).toHaveLength(1);
    useSkibStore.getState().undo();
    expect((project().architecture.groups ?? []).find((g) => g.id === id)?.collapsed).toBe(false);
  });

  it('развёртывание с автораздвижением (v0.03.01j): сдвиг поддерева в той же операции истории', () => {
    const store = useSkibStore.getState();
    const lg1 = store.createGroup({ name: 'ЛГ 1', memberIds: ['dom-a'] })!;
    store.createGroup({ name: 'ЛГ 2', memberIds: ['dom-b'] })!;
    // Рамки ЛГ 1 (36..384) и ЛГ 2 (376..724) накладываются на 8 px:
    // разворачивание обязано раздвинуть поддерево без ручного переноса.
    useSkibStore.getState().setGroupCollapsed(lg1, true);
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().setGroupCollapsed(lg1, false);
    expect((project().architecture.groups ?? []).find((g) => g.id === lg1)?.collapsed).toBe(false);
    // Свободнее влево (24 px): рамка ЛГ 1 отходит от рамки ЛГ 2.
    expect(project().architecture.blocks.find((b) => b.id === 'dom-a')?.position).toEqual({ x: 36, y: 60 });
    // Одна операция истории: Ctrl+Z возвращает и флаг, и прежнюю позицию.
    expect(useSkibStore.getState().past).toHaveLength(1);
    useSkibStore.getState().undo();
    expect((project().architecture.groups ?? []).find((g) => g.id === lg1)?.collapsed).toBe(true);
    expect(project().architecture.blocks.find((b) => b.id === 'dom-a')?.position).toEqual({ x: 60, y: 60 });
  });

  it('декомпозиция: потомки наследуют ЛГ, группы сохраняются', () => {
    const store = useSkibStore.getState();
    const id = store.createGroup({ memberIds: ['dom-a'] })!;
    useSkibStore.setState({ past: [], future: [] });
    const result = useSkibStore.getState().decomposeBlock({
      blockId: 'dom-a',
      children: [
        { name: 'A.1', cost: 2 },
        { name: 'A.2', cost: 2 },
      ],
      edgeAssignments: [],
    });
    expect(result.ok).toBe(true);
    const groups = project().architecture.groups ?? [];
    expect(groups.find((g) => g.id === id)).toBeDefined();
    // Идентификаторы потомков: <id родителя>-<n> (dom-a-1, dom-a-2).
    const children = project().architecture.blocks.filter((b) => b.id.startsWith('dom-a-'));
    expect(children).toHaveLength(2);
    for (const child of children) {
      expect(child.groupId).toBe(id);
    }
  });
});

describe('Перенос ЛГ и уплотнение при свёртывании (v0.03.02a)', () => {
  const B = (id: string, x: number, y: number): Block => ({
    id,
    name: id.toUpperCase(),
    cost: 1,
    position: { x, y },
  });

  function project() {
    return useSkibStore.getState().project;
  }

  beforeEach(() => {
    useSkibStore.getState().resetProject();
    useSkibStore.setState({ past: [], future: [], validation: null, selection: null });
    useSkibStore.getState().loadState({
      architecture: {
        blocks: [B('dom-a', 60, 60), B('dom-b', 400, 60), B('dom-c', 60, 900), B('dom-d', 760, 60)],
        edges: [],
      },
      security: {
        goals: [{ id: 'g-1', name: 'Цель' }],
        functions: [{ id: 'fn-1', name: 'Функция', cost: 1 }],
      },
      assignments: [],
      meta: {},
    });
    useSkibStore.setState({ past: [], future: [] });
  });

  it('reparentGroup: ЛГ вкладывается в другую — вложенная ЛГ, один шаг истории', () => {
    const store = useSkibStore.getState();
    const outer = store.createGroup({ name: 'Внешняя', memberIds: ['dom-a'] })!;
    const inner = store.createGroup({ name: 'Внутренняя', memberIds: ['dom-b'] })!;
    useSkibStore.setState({ past: [], future: [] });
    const ok = useSkibStore.getState().reparentGroup(inner, outer);
    expect(ok).toBe(true);
    const groups = project().architecture.groups ?? [];
    expect(groups.find((g) => g.id === inner)?.parentId).toBe(outer);
    // Члены не изменились; выбор — на перенесённой ЛГ.
    expect(project().architecture.blocks.find((b) => b.id === 'dom-b')?.groupId).toBe(inner);
    expect(useSkibStore.getState().selection).toEqual({ kind: 'group', id: inner });
    expect(useSkibStore.getState().past).toHaveLength(1);
    useSkibStore.getState().undo();
    expect((project().architecture.groups ?? []).find((g) => g.id === inner)?.parentId).toBeUndefined();
  });

  it('reparentGroup: запрет самовложения и превышения глубины — модель не меняется', () => {
    const store = useSkibStore.getState();
    const outer = store.createGroup({ name: 'Внешняя', memberIds: ['dom-a'] })!;
    const inner = store.createGroup({ name: 'Внутренняя', memberIds: ['dom-b'], parentId: outer })!;
    const deep = store.createGroup({ name: 'Глубокая', memberIds: ['dom-d'], parentId: inner })!;
    const other = store.createGroup({ name: 'Отдельная', memberIds: ['dom-c'] })!;
    useSkibStore.setState({ past: [], future: [] });
    // Внешнюю во внутреннюю (своё поддерево) — нельзя.
    expect(useSkibStore.getState().reparentGroup(outer, inner)).toBe(false);
    // Отдельную под самую глубокую ЛГ (глубина 2) — глубина 3 — нельзя.
    expect(useSkibStore.getState().reparentGroup(other, deep)).toBe(false);
    // Глубокую — на верхний уровень (вынос вложенной) — можно.
    expect(useSkibStore.getState().reparentGroup(deep, null)).toBe(true);
    expect((project().architecture.groups ?? []).find((g) => g.id === deep)?.parentId).toBeUndefined();
    expect(useSkibStore.getState().past).toHaveLength(1);
  });

  it('свёртывание ЛГ уплотняет периметр при opts.compact: плашка подтягивается к содержимому, один шаг истории', () => {
    const store = useSkibStore.getState();
    // Семья в нижней части колонки; сверху — несгруппированный ДБ (dom-b).
    const family = store.createGroup({ name: 'Семья', memberIds: ['dom-c'] })!;
    useSkibStore.setState({ past: [], future: [] });
    // Явный флаг уплотнения (переключатель «Уплотнение» на канве).
    useSkibStore.getState().setGroupCollapsed(family, true, null, { compact: true });
    // Плашка семьи подтянута вверх: dom-b (60..230) + зазор 24 → y=254.
    expect(project().architecture.blocks.find((b) => b.id === 'dom-c')?.position).toEqual({
      x: 60,
      y: 254,
    });
    expect(useSkibStore.getState().past).toHaveLength(1);
    // Ctrl+Z возвращает и флаг, и позицию.
    useSkibStore.getState().undo();
    expect((project().architecture.groups ?? []).find((g) => g.id === family)?.collapsed).toBe(false);
    expect(project().architecture.blocks.find((b) => b.id === 'dom-c')?.position).toEqual({ x: 60, y: 900 });
  });

  it('«Свернуть все ЛГ» уплотняет при opts.compact: плашки стягиваются в ряд, одна операция истории', () => {
    const store = useSkibStore.getState();
    store.createGroup({ name: 'ЛГ 1', memberIds: ['dom-a'] });
    store.createGroup({ name: 'ЛГ 2', memberIds: ['dom-b'] });
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().setAllGroupsCollapsed(true, { compact: true });
    const positions = new Map(
      project().architecture.blocks.map((b) => [b.id, b.position]),
    );
    // Плашки ЛГ (члены на y=60) остаются на верхней границе контента;
    // свободный ДБ dom-c подтягивается под плашку ЛГ-1 (низ 106 + 24).
    expect(positions.get('dom-a')).toEqual({ x: 60, y: 60 });
    expect(positions.get('dom-c')).toEqual({ x: 60, y: 130 });
    expect(useSkibStore.getState().past).toHaveLength(1);
    // Ctrl+Z возвращает позиции и флаги.
    useSkibStore.getState().undo();
    expect(project().architecture.blocks.find((b) => b.id === 'dom-c')?.position).toEqual({ x: 60, y: 900 });
    expect((project().architecture.groups ?? []).every((g) => !g.collapsed)).toBe(true);
  });

  it('«Свернуть все ЛГ» без opts.compact не двигает ДБ (v0.03.02a: флаг выкл — по умолчанию)', () => {
    const store = useSkibStore.getState();
    store.createGroup({ name: 'ЛГ 1', memberIds: ['dom-a'] });
    useSkibStore.setState({ past: [], future: [] });
    useSkibStore.getState().setAllGroupsCollapsed(true);
    const positions = new Map(
      project().architecture.blocks.map((b) => [b.id, b.position]),
    );
    // Все позиции остаются на местах; члены скрыты, флаги установлены.
    expect(positions.get('dom-a')).toEqual({ x: 60, y: 60 });
    expect(positions.get('dom-c')).toEqual({ x: 60, y: 900 });
    expect((project().architecture.groups ?? []).every((g) => g.collapsed)).toBe(true);
    expect(useSkibStore.getState().past).toHaveLength(1);
  });
});
