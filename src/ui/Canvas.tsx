'use client';

/**
 * Канва — зона «Канва» раздела 5.1: React Flow, узлы-домены, стрелки,
 * масштабирование и панорамирование. Создание стрелки перетаскиванием
 * от порта к порту — Ф-14; удаление выбранной стрелки клавишей Delete — НФ-10.
 * Рамка периметра целевой системы (3.5 v0.01.01) охватывает внутренние домены;
 * внешние системы рисуются вне рамки, при попытке перенести их внутрь —
 * выносятся вправо с предупреждением. Цвета стрелок — по целостности потоков:
 * зелёные из доверенных источников, красные — низкоцелостные.
 * Читаемость стрелок (v0.01.01): при наведении на стрелку или домен (а также
 * при выделении) связанные стрелки подчёркиваются и выводятся над узлами,
 * остальные приглушаются; подписи — на непрозрачной плашке с контуром цвета
 * стрелки, длинные сокращаются (полный текст — на активной стрелке);
 * параллельные стрелки одной пары узлов разведены по кривизне дуги.
 * Вид канвы (v0.01.02): кнопки «Стрелки» (скрыть/показать стрелки-связи) и
 * «Периметр» (фокус на внутреннем периметре — внешние системы и их связи
 * скрываются). Настройки вида не влияют на расчёты стоимости и доверия.
 * Вид канвы (v0.01.03): кнопка «Раскладка» — автоматическая раскладка доменов
 * по слоям связей внутри периметра (как во Flying Logic); кнопки «+/−» у
 * портов домена сворачивают стрелки порта (свёрнутые не отображаются до
 * явного открытия или смены режима); мини-навигатор слева снизу (как в Archi);
 * кнопки масштаба с видимыми иконками справа снизу, включая «вместить»;
 * Вид канвы (пан/зум) и ручные позиции доменов запоминаются в localStorage.
 * Стрелки с обходом доменов (v0.01.04): форма стрелок рассчитывается
 * в src/engine/edgeRouting.ts (решётка A* вокруг доменов) — стрелки идут
 * по свободным сторонам, а не сквозь блоки; при перемещении домена
 * форма перестраивается. Читаемость стрелок (v0.01.05): сглаживание формы
 * (срез углов Чейкина + кубические кривые) и развязка портов — стрелки
 * с общим портом расходятся веером (computeEdgeFans), чтобы линии
 * не сливались в неразличимый пучок.
 * Централизованная трассировка (v0.01.07): формы всех стрелок канвы
 * рассчитываются здесь, последовательно по идентификаторам — клетки
 * коридоров прежних стрелок дорожают (мягкая развязка, как splines=true
 * в Graphviz), линии расходятся параллельными дорожками вместо слияния
 * в пучки; встречные стрелки (приёмник левее источника) выходят из левого
 * порта источника и входят в правый порт приёмника. Автоматическая
 * раскладка (v0.01.07) учитывает измеренные габариты узлов.
 * Связь с таблицей ДВБ (v0.01.04): наведение
 * на строку в «Расширенном анализе ДВБ» подсвечивает домен на диаграмме
 * и в мини-навигаторе (viewStore.highlightedDomainId); клик по строке —
 * фокус на домене (в центр, с укрупнением) и выбор — FocusController
 * ловит событие skib-focus-node и вызывает setCenter; выделение узла
 * синхронизировано с хранилищем (selected-флаги узлов). Клик по цели
 * безопасности подгоняет масштаб под все критичные для неё домены
 * (событие skib-focus-rect, v0.01.10); клик по функции — фокус на домене
 * её размещения.
 * Сброс карточки на свободное место канвы (v0.01.06): сразу создаётся новый
 * домен безопасности с этой функцией внутри (dropFunctionAsNewDomain — одна
 * операция с историей); сброс на внешний системный блок отклоняется
 * с подсказкой. Для координат сброса канва обёрнута в ReactFlowProvider
 * (screenToFlowPosition пересчитывает экранные координаты в координаты модели).
 * Логические группы (ЛГ, v0.02.03, Ф-70…Ф-76): рамки ЛГ — узлы типа «lgframe»
 * под доменами (положение выводится из позиций ДБ — computeGroupGeometry);
 * мультивыбор ДБ (Ctrl-клик и рамка выбора Shift — selectionKeyCode) живёт
 * в viewStore.domainSelection и не теряется при синхронизации с хранилищем;
 * перетаскивание ДБ внутрь/из рамки включает/исключает ДБ (центр узла —
 * самая глубокая ЛГ под курсором, Ф-74); связи скрытых ДБ свёрнутых ЛГ
 * переносятся на рамку ЛГ (remapEdgesForDisplay, Ф-72), внутренние связи
 * свёрнутой ЛГ не отображаются, рамки развёрнутых ЛГ — не препятствие
 * трассировки (связи идут сквозь границу); контекстные меню (правый клик
 * по домену, рамке и канве) — команды ЛГ; Delete удаляет выбранную ЛГ
 * (ДБ остаются, Ф-73); подсветка/фокус скрытого ДБ раскрывает его ЛГ
 * (revealDomains, Ф-76). Меню ЛГ продублировано в тулбаре «Правка» (TopBar).
 * Пакетные операции с ЛГ (v0.03.02a): кнопка «Рамка» включает режим рамки
 * выделения (selectionOnDrag — перетаскивание по канве выделяет ДБ);
 * буфер обмена — вырезание (контекстное меню или Ctrl+X/C) выделенных ДБ
 * или ЛГ и вставка (контекстное меню рамки ЛГ/канвы или Ctrl+V): несколько
 * ДБ переносятся в ЛГ одной операцией истории, вырезанная ЛГ вкладывается
 * в другую ЛГ (вложенная ЛГ) или выносится на верхний уровень
 * (reparentGroup — ограничение глубины MAX_LG_DEPTH и запрет вложенности
 * в своё поддерево — canReparentGroup). Масштаб канвы ограничен
 * MIN_CANVAS_ZOOM (v0.03.02a: 0.08 вместо 0.25 — крупные диаграммы
 * вмещаются на экран кнопкой «вместить»).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  getViewportForBounds,
  MiniMap,
  MarkerType,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type NodeProps,
  type Viewport,
} from '@xyflow/react';
import { Button } from '@/components/ui/button';
import {
  BoxSelect,
  ChevronsDownUp,
  ChevronsUpDown,
  Crosshair,
  Network,
  Plus,
  Scaling,
  Shrink,
  Waypoints,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useSkibStore } from '../store/projectStore';
import { FOCUS_NODE_EVENT, FOCUS_RECT_EVENT, useViewStore } from '../store/viewStore';
import { recalcCosts } from '../engine/cost';
import { recalcCoverage } from '../engine/coverage';
import { computeAutoLayout } from '../engine/layout';
import {
  blockRect,
  canReparentGroup,
  computeGroupGeometry,
  computeGroupVisibility,
  clampDragDelta,
  frameFromRects,
  groupDepths,
  groupSubtree,
  remapEdgesForDisplay,
  subtreeBlockIds,
  type GroupGeometry,
  type LgRect,
} from '../engine/groups';
import {
  routeEdges,
  type RoutePoint,
  type RouteRect,
} from '../engine/edgeRouting';
import { domainSizeFactors, sizeForFactor } from '../engine/sizing';
import type { RoutingCacheData } from '../store/viewStore';
import { depthAllowed } from '../engine/groups';
import { LG_COLORS, MAX_DOMAIN_GROUPS, MAX_LG_DEPTH, SYSTEM_NAME_LIMIT } from '../engine/types';
import {
  frameBounds,
  FRAME_PADDING,
  isInsideFrame,
  NODE_ESTIMATED_HEIGHT,
  NODE_ESTIMATED_WIDTH,
} from '../engine/trust';
import { MAX_DOMAINS } from '../engine/types';
import type { Block, Status } from '../engine/types';
import { DomainNode, type DomainFlowNode, type DomainNodeData } from './DomainNode';
import {
  GroupFrameNode,
  type GroupFrameFlowNode,
  type GroupFrameNodeData,
} from './GroupFrameNode';
import { LG_DIALOG_EVENT } from './GroupDialog';
import { CanvasContextMenu, type ContextMenuEntry } from './CanvasContextMenu';
import { CanvasControls } from './CanvasControls';
import { RoutingEdge, type RoutingEdgeData } from './RoutingEdge';
import { ru } from '../i18n/ru';
import { HIGHLIGHT_COLOR, TRUST_COLORS } from './status';
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from './canvasZoom';
import { canvasBackgroundColor, canvasGridColor, edgeLabelColor, minimapBackgroundColor, minimapMaskColor, useSkibTheme } from './theme';

/** Данные рамки периметра целевой системы.
 *  systemName (v0.03.02a) — название целевой системы: плашка в правом
 *  верхнем углу рамки; onSystemNameChange — правка (инлайн-ввод по клику). */
export interface PerimeterNodeData extends Record<string, unknown> {
  label: string;
  width: number;
  height: number;
  /** Название целевой системы (пустое — заполнитель). */
  systemName?: string;
  /** Сохранение названия (одна операция истории). */
  onSystemNameChange?: (name: string) => void;
}

/** Тип рамки периметра. */
export type PerimeterFlowNode = Node<PerimeterNodeData, 'perimeter'>;

/** Узлы канвы: домены, рамка периметра и рамки ЛГ (v0.02.03). */
export type CanvasNode = DomainFlowNode | PerimeterFlowNode | GroupFrameFlowNode;

const nodeTypes = { domain: DomainNode, perimeter: PerimeterNode, lgframe: GroupFrameNode } as const;
const edgeTypes = { routing: RoutingEdge } as const;

/**
 * Фокус на домене по событию FOCUS_NODE_EVENT (v0.01.04) — клик по строке
 * в таблице «Расширенный анализ ДВБ» или по функции безопасности (v0.01.10):
 * диаграмма центрируется на домене, укрупняется (но не отдаляется, если
 * пользователь уже ближе) и домен выделяется.
 * Вмещение доменов по событию FOCUS_RECT_EVENT (v0.01.10) — клик по цели
 * безопасности: масштаб подбирается так, чтобы все перечисленные домены
 * (критичные для цели) помещались в видимую область диаграммы.
 * Хук useReactFlow действует только внутри ReactFlowProvider.
 */
function FocusController() {
  const { setCenter, setViewport, getNodes, getZoom } = useReactFlow();
  useEffect(() => {
    const focusNode = (id: string, attempt = 0): void => {
      if (!id) return;
      const node = getNodes().find((n) => n.id === id);
      if (!node) {
        // Ф-76 (v0.02.03): домен внутри свёрнутой ЛГ — раскрываем её
        // (revealDomains без записи в историю) и повторяем после монтажа узла.
        if (attempt < 2) {
          useSkibStore.getState().revealDomains([id]);
          window.setTimeout(() => focusNode(id, attempt + 1), 90);
        }
        return;
      }
      const width = node.measured?.width ?? 240;
      const height = node.measured?.height ?? 120;
      // Центр домена: все узлы канвы — верхнего уровня, позиция абсолютная.
      const x = node.position.x + width / 2;
      const y = node.position.y + height / 2;
      const zoom = Math.min(Math.max(getZoom(), 1.25), 2);
      void setCenter(x, y, { zoom, duration: 420 });
    };
    const fitDomains = (ids: string[]): void => {
      const nodes = getNodes().filter((node) => ids.includes(node.id));
      if (nodes.length === 0) return;
      // Охватывающий прямоугольник перечисленных доменов (measured — точные
      // габариты, без них — оценка из движка).
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const node of nodes) {
        const width = node.measured?.width ?? NODE_ESTIMATED_WIDTH;
        const height = node.measured?.height ?? NODE_ESTIMATED_HEIGHT;
        minX = Math.min(minX, node.position.x);
        minY = Math.min(minY, node.position.y);
        maxX = Math.max(maxX, node.position.x + width);
        maxY = Math.max(maxY, node.position.y + height);
      }
      // Размер видимой области — сам контейнер канвы.
      const container = document.querySelector<HTMLElement>('.react-flow');
      const width = container?.clientWidth ?? 0;
      const height = container?.clientHeight ?? 0;
      if (width < 40 || height < 40) return;
      const viewport = getViewportForBounds(
        { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
        width,
        height,
        MIN_CANVAS_ZOOM,
        MAX_CANVAS_ZOOM,
        0.12,
      );
      void setViewport(viewport, { duration: 420 });
    };
    const handleFocusNode = (event: Event) => {
      focusNode((event as CustomEvent<string>).detail);
    };
    const handleFocusRect = (event: Event) => {
      const ids = (event as CustomEvent<string[]>).detail;
      if (Array.isArray(ids) && ids.length > 0) fitDomains(ids);
    };
    window.addEventListener(FOCUS_NODE_EVENT, handleFocusNode);
    window.addEventListener(FOCUS_RECT_EVENT, handleFocusRect);
    return () => {
      window.removeEventListener(FOCUS_NODE_EVENT, handleFocusNode);
      window.removeEventListener(FOCUS_RECT_EVENT, handleFocusRect);
    };
  }, [setCenter, setViewport, getNodes, getZoom]);
  return null;
}

/** Подписи стрелок длиннее этого предела сокращаются; полный текст — на активной стрелке. */
const EDGE_LABEL_LIMIT = 28;

/* Запоминание вида канвы (v0.01.03): пан/зум сохраняются в localStorage и
   восстанавливаются при следующем открытии — ручная конфигурация не теряется. */
const VIEWPORT_KEY = 'skib-viewport-v1';

function readStoredViewport(): Viewport | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(VIEWPORT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Viewport>;
    if (
      typeof parsed.x === 'number' &&
      typeof parsed.y === 'number' &&
      typeof parsed.zoom === 'number' &&
      parsed.zoom > 0
    ) {
      return { x: parsed.x, y: parsed.y, zoom: parsed.zoom };
    }
  } catch {
    // Повреждённый вид игнорируется — канва откроется «вместить».
  }
  return null;
}

function saveViewport(viewport: Viewport): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VIEWPORT_KEY, JSON.stringify(viewport));
  } catch {
    // Переполнение хранилища не должно ломать работу (НФ-5).
  }
}

function truncateLabel(label: string): string {
  return `${label.slice(0, EDGE_LABEL_LIMIT - 1).trimEnd()}…`;
}

/* Данные активного жеста перетаскивания (v0.02.03b, Ф-78) — модульная
   переменная: канва в приложении одна; хук-правила (react-hooks/immutability)
   запрещают мутировать ref, читаемый в эффектах. Содержит стартовые позиции
   переносимых ДБ, ограничение периметра и итоговое приращение жеста. */
interface DragGesture {
  /** «domain» — одиночный ДБ или мультивыбор; «group» — ЛГ целиком. */
  kind: 'domain' | 'group';
  /** Идентификатор ЛГ (для kind «group»). */
  groupId?: string;
  /** Узел-якорь жеста (домен или рамка ЛГ). */
  anchorId: string;
  /** Стартовая позиция якоря. */
  anchorStart: { x: number; y: number };
  /** Переносимые ДБ: для «group» — всё поддерево ЛГ. */
  movedIds: string[];
  /** Члены, видимые на канве (у скрытых — только фиксация при завершении). */
  liveIds: Set<string>;
  /** Стартовые позиции переносимых ДБ. */
  startPositions: Map<string, { x: number; y: number }>;
  /** Стартовые прямоугольники переносимых ДБ (для ограничения периметром). */
  startRects: LgRect[];
  /** Рамка периметра на старте жеста; null — переносится вся система. */
  clampBounds: LgRect | null;
  /** Стартовые позиции вложенных рамок ЛГ (следуют за членами при
   *  переносе ЛГ целиком — v0.02.03b, Ф-78). */
  nestedFrames: Map<string, { x: number; y: number }>;
  /** Итоговое ограниченное приращение (обновляется в onNodeDrag). */
  lastDelta: { x: number; y: number };
}

let activeDragGesture: DragGesture | null = null;



/** Стартовые прямоугольники внутренних ДБ (живые или оценочные). */
function internalStartRects(blocks: Block[], liveRects: Map<string, LgRect>): Map<string, LgRect> {
  const rects = new Map<string, LgRect>();
  for (const block of blocks) {
    if (block.external) continue;
    const live = liveRects.get(block.id);
    if (live) {
      rects.set(block.id, live);
      continue;
    }
    rects.set(block.id, blockRect(block, null));
  }
  return rects;
}

/** Рамка периметра на старте жеста; null — переносятся все внутренние ДБ. */
function dragClampBounds(
  blocks: Block[],
  liveRects: Map<string, LgRect>,
  movedIds: string[],
): LgRect | null {
  const allInternal = internalStartRects(blocks, liveRects);
  const coversAll = [...allInternal.keys()].every((id) => movedIds.includes(id));
  return coversAll ? null : frameFromRects([...allInternal.values()], FRAME_PADDING);
}

/** Рамка периметра целевой системы — неинтерактивный узел под доменами.
 *  Плашка названия системы (v0.03.02a) — правый верхний угол, в полосе
 *  отступа FRAME_PADDING над содержимым: клик — инлайн-правка (Enter или
 *  потеря фокуса — сохранить, Escape — отменить), пустое название —
 *  заполнитель. Плашка интерактивна (pointer-events: auto поверх
 *  прозрачной для курсора рамки), тело рамки — нет (v0.03.02a). */
function PerimeterNode({ data }: NodeProps<PerimeterFlowNode>) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const name = data.systemName ?? '';
  const commit = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed !== name) data.onSystemNameChange?.(trimmed);
  };
  return (
    <div
      className="pointer-events-none flex h-full w-full items-start justify-start rounded-lg"
      style={{
        border: '2px dashed rgba(113, 113, 122, 0.55)',
        background: 'rgba(113, 113, 122, 0.05)',
      }}
      aria-label={data.label}
    >
      <span
        className="absolute left-3 top-1.5 rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
        style={{ transform: 'translateY(-2px)' }}
      >
        {data.label}
      </span>
      {/* Плашка названия целевой системы (v0.03.02a): клик — правка;
          браузерное меню по правому клику гасится. */}
      <div
        className="nopan absolute right-3 top-1.5 flex max-w-[min(480px,calc(100%-160px))] items-center rounded-md border border-border bg-popover/95 px-2 py-0.5 shadow-sm"
        style={{ transform: 'translateY(-2px)', pointerEvents: 'auto', cursor: 'text' }}
        data-testid="system-name-plate"
        title={name ? ru.canvas.systemPlateTitle(name) : ru.canvas.systemPlateEmptyTitle}
        onClick={(event) => {
          event.stopPropagation();
          if (!editing) {
            setDraft(name);
            setEditing(true);
          }
        }}
        onContextMenu={(event) => event.preventDefault()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        {editing ? (
          <input
            className="w-[280px] bg-transparent text-[11px] font-medium text-foreground outline-none"
            value={draft}
            maxLength={SYSTEM_NAME_LIMIT}
            autoFocus
            data-testid="system-name-input"
            aria-label={ru.canvas.systemNameAria}
            placeholder={ru.canvas.systemNamePlaceholder}
            onChange={(event) => setDraft(event.target.value)}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Enter') commit();
              else if (event.key === 'Escape') setEditing(false);
            }}
            onBlur={commit}
          />
        ) : (
          <span
            className={`truncate text-[11px] font-medium ${
              name ? 'text-foreground' : 'italic text-muted-foreground/70'
            }`}
          >
            {name || ru.canvas.systemNamePlaceholder}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Сигнатура отображаемых данных домен-узла (v0.03.01j): всё, что рендерит
 * DomainNode. Колбэки не входят — они пересоздаются на каждую сборку memo,
 * но ведут себя одинаково (замыкаются на те же хранилища). Выделение и
 * измеренные габариты не входят — это живое состояние React Flow,
 * сохраняемое отдельно.
 */
function domainNodeSignature(node: CanvasNode): string {
  const data = node.data as DomainNodeData;
  // Узел периметра: данные — label/width/height, стоимости нет. Размер —
  // в сигнатуре обязательно: рамка периметра сжимается при свёртывании ЛГ.
  if (!data.cost) {
    return [
      node.id,
      node.position.x,
      node.position.y,
      data.label ?? '-',
      // Название системы в сигнатуре: плашка периметра обновляется при правке.
      data.systemName ?? '-',
      data.width ?? '-',
      data.height ?? '-',
    ].join('|');
  }
  const cost = data.cost;
  // Статусы целей карточек — из goalStatusOf: индикаторы «светофора» на
  // карточках меняются вместе с покрытием целей (recalcCoverage).
  const functions = data.functions
    .map((fn) => `${fn.id}:${data.goalStatusOf(fn).join('')}`)
    .join(',');
  const size = data.size;
  return [
    node.id,
    node.position.x,
    node.position.y,
    data.name,
    data.blockCost,
    cost.blockCost,
    cost.functionsCost,
    cost.edgeCount,
    cost.multiplier,
    cost.trustCoefficient,
    cost.domainCost,
    data.status,
    data.trustClass,
    data.external ? 1 : 0,
    data.externalTrusted ? 1 : 0,
    data.forceTrusted ? 1 : 0,
    functions,
    data.portCounts.in,
    data.portCounts.out,
    size ? `${size.width}x${size.height}` : '-',
    data.selectedCardId ?? '-',
  ].join('|');
}

function CanvasInner() {
  const project = useSkibStore((s) => s.project);
  const selection = useSkibStore((s) => s.selection);
  const setSelection = useSkibStore((s) => s.setSelection);
  const placeFunction = useSkibStore((s) => s.placeFunction);
  const unplaceFunction = useSkibStore((s) => s.unplaceFunction);
  // Создание элементов из канвы (v0.03.02k, спецификация 014, Issue #27):
  // те же store-команды, что и тулбар «Правка» — новых мутаций нет (ФТ-5).
  const addDomain = useSkibStore((s) => s.addDomain);
  const addExternalDomain = useSkibStore((s) => s.addExternalDomain);
  const dropFunctionAsNewDomain = useSkibStore((s) => s.dropFunctionAsNewDomain);
  const addEdgeToStore = useSkibStore((s) => s.addEdge);
  const deleteEdge = useSkibStore((s) => s.deleteEdge);
  const updatePositions = useSkibStore((s) => s.updatePositions);
  const applyAutoLayout = useSkibStore((s) => s.applyAutoLayout);
  // Команда «Уплотнить» (v0.03.02i, спецификация 011): обобщённое уплотнение.
  const compactPerimeterNow = useSkibStore((s) => s.compactPerimeterNow);
  /** «+ Внешняя система» из канвы (v0.03.02k, спецификация 014): позиция за
   *  правой границей периметра — конвенция ToolApp.handleAddExternal (3.5);
   *  без периметра — позиция по умолчанию. */
  const handleCanvasAddExternal = useCallback(() => {
    const frame = frameBounds(useSkibStore.getState().project.architecture);
    const position = frame
      ? { x: frame.x + frame.width + 80, y: frame.y + 40 }
      : { x: 200, y: 160 };
    addExternalDomain(position);
  }, [addExternalDomain]);
  // Логические группы (v0.02.03, Ф-70…Ф-76).
  const updateGroup = useSkibStore((s) => s.updateGroup);
  const deleteGroup = useSkibStore((s) => s.deleteGroup);
  const setDomainsGroup = useSkibStore((s) => s.setDomainsGroup);
  // Свёртывание/развёртывание с автораздвижением (v0.03.01j, Ф-72).
  const setGroupCollapsed = useSkibStore((s) => s.setGroupCollapsed);
  // Название целевой системы (v0.03.02a): плашка на рамке периметра.
  const setSystemName = useSkibStore((s) => s.setSystemName);
  // Мультивыбор доменов ДАП (v0.02.03, Ф-74): Ctrl-клик и рамка выбора.
  const domainSelection = useViewStore((s) => s.domainSelection);
  const setDomainSelection = useViewStore((s) => s.setDomainSelection);
  // Пакетные операции с ЛГ (v0.03.02a): режим рамки выделения, буфер обмена
  // (вырезание/вставка ДБ и ЛГ), перенос ЛГ под родителя (вложенные ЛГ);
  // уплотнение периметра при свёртывании — опция вида (по умолчанию выкл —
  // ручное размещение сохраняется).
  const boxSelect = useViewStore((s) => s.boxSelect);
  const toggleBoxSelect = useViewStore((s) => s.toggleBoxSelect);
  const compactOnCollapse = useViewStore((s) => s.compactOnCollapse);
  const toggleCompactOnCollapse = useViewStore((s) => s.toggleCompactOnCollapse);
  const clipboard = useViewStore((s) => s.clipboard);
  const cutDomains = useViewStore((s) => s.cutDomains);
  const cutGroup = useViewStore((s) => s.cutGroup);
  const clearClipboard = useViewStore((s) => s.clearClipboard);
  const reparentGroup = useSkibStore((s) => s.reparentGroup);
  // Настройки вида канвы (v0.01.02): показ стрелок и фокус на периметре.
  // Свёрнутые порты стрелок (v0.01.03): ключ `${blockId}:in|out` → свёрнут.
  // Подсветка из таблицы ДВБ (v0.01.04): идентификатор домена под курсором.
  // Краткая подсветка критичных доменов цели (v0.01.09).
  const showEdges = useViewStore((s) => s.showEdges);
  const focusInternal = useViewStore((s) => s.focusInternal);
  const collapsedPorts = useViewStore((s) => s.collapsedPorts);
  const highlightedDomainId = useViewStore((s) => s.highlightedDomainId);
  const flashDomainIds = useViewStore((s) => s.flashDomainIds);
  const toggleShowEdges = useViewStore((s) => s.toggleShowEdges);
  const toggleFocusInternal = useViewStore((s) => s.toggleFocusInternal);
  const expandAllPorts = useViewStore((s) => s.expandAllPorts);
  // Кнопки ЛГ на канве (v0.03.01h): «Свернуть ЛГ»/«Развернуть ЛГ» (Ф-72)
  // рядом с «Раскладка» — дублируют пункты меню «ЛГ» тулбара; действие
  // накрывает и вложенные ЛГ (setAllGroupsCollapsed идёт по всем группам).
  const lgGroupCount = useSkibStore((s) => (s.project.architecture.groups ?? []).length);
  const setAllGroupsCollapsed = useSkibStore((s) => s.setAllGroupsCollapsed);
  // Автоматические размеры доменов (v0.01.08): off → cost → block.
  const sizeMode = useViewStore((s) => s.sizeMode);
  const cycleSizeMode = useViewStore((s) => s.cycleSizeMode);
  const { toast } = useToast();
  const [theme] = useSkibTheme();
  // Координаты сброса карточки на свободное место канвы (v0.01.06).
  const { screenToFlowPosition, getNodes } = useReactFlow();
  // Наведение на стрелку или домен — временная подсветка связей (без истории операций).
  const [hoverFocus, setHoverFocus] = useState<{ kind: 'edge' | 'node'; id: string } | null>(null);
  // Вид канвы: восстановление сохранённого пан/зум; при отсутствии — «вместить».
  const initialViewport = useMemo(() => readStoredViewport(), []);
  // Контекстное меню канвы (v0.02.03): команды ЛГ для домена, рамки и канвы.
  const [ctxMenu, setCtxMenu] = useState<{
    kind: 'domain' | 'group' | 'pane';
    groupId?: string;
    x: number;
    y: number;
  } | null>(null);
  // Add-контрол создания элементов из канвы (v0.03.02k, спецификация 014,
  // Issue #27): позиция меню — под кнопкой «+» (координаты клика); меню —
  // существующий CanvasContextMenu (конвенция меню канвы, повторное открытие
  // надёжное — Radix DropdownMenu отклонён: не переоткрывается после выбора
  // пункта, замечание прогона T-E-01/03/06).
  const [addMenu, setAddMenu] = useState<{ x: number; y: number } | null>(null);
  // Цель перетаскивания домена (подсветка рамки ЛГ при drag — Ф-74).
  const [dropGroup, setDropGroup] = useState<string | null>(null);
  // Переносимая ЛГ целиком (v0.02.03b, Ф-78): state вместо ref — слияние рамок
  // (эффект) знает, какая рамка управляется жестом; данные жеста — в ref.
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);

  const { costs, trust } = useMemo(() => recalcCosts(project), [project]);
  const { goalStatuses, domainStatuses } = useMemo(() => recalcCoverage(project), [project]);
  // Факторы роста узлов для режима «Размеры» (v0.01.08): площадь домена
  // пропорциональна стоимости или C_блока; на расчёты не влияет.
  const sizeFactors = useMemo(
    () => domainSizeFactors(project, costs, sizeMode),
    [project, costs, sizeMode],
  );

  const goalStatusOf = useCallback(
    (fn: { id: string }): Status[] => {
      const links = project.security.functions.find((f) => f.id === fn.id)?.implements ?? [];
      return links.map((link) => goalStatuses.get(link.goal) ?? 'red');
    },
    [project.security.functions, goalStatuses],
  );

  const functionsByBlock = useMemo(() => {
    const map = new Map<string, typeof project.security.functions>();
    for (const block of project.architecture.blocks) map.set(block.id, []);
    const byId = new Map(project.security.functions.map((fn) => [fn.id, fn]));
    for (const assignment of project.assignments) {
      const fn = byId.get(assignment.function);
      const list = map.get(assignment.block);
      if (fn && list) list.push(fn);
    }
    return map;
  }, [project]);

  // Число стрелок на каждом порту (вход/выход) — для кнопок «+/−» (v0.01.03).
  const portCounts = useMemo(() => {
    const map = new Map<string, { in: number; out: number }>();
    for (const block of project.architecture.blocks) map.set(block.id, { in: 0, out: 0 });
    for (const edge of project.architecture.edges) {
      const from = map.get(edge.from);
      if (from) from.out += 1;
      const to = map.get(edge.to);
      if (to) to.in += 1;
    }
    return map;
  }, [project.architecture]);

  // Логические группы (v0.02.03): видимость ЛГ и ДБ (Ф-72) и геометрия рамок.
  const visibility = useMemo(
    () => computeGroupVisibility(project.architecture),
    [project.architecture],
  );

  // ВИДИМАЯ рамка периметра (v0.03.01j): скрытые внутри свёрнутых ЛГ ДБ
  // не растягивают рамку, но свёрнутые блоки ЛГ охватываются — при
  // схлопывании ЛГ периметр сжимается вслед за содержимым канвы. Свёрнутые
  // и пустые рамки вычисляются по модели (их геометрия не зависит от живых
  // прямоугольников канвы), поэтому рамка доступна до узлов канвы.
  const collapsedRects = useMemo<LgRect[]>(() => {
    const rects: LgRect[] = [];
    if (visibility.visibleCollapsed.size === 0 && visibility.visibleExpanded.size === 0) {
      return rects;
    }
    const geometry = computeGroupGeometry(project.architecture, null, visibility);
    for (const item of geometry.values()) {
      if (item.collapsed || item.empty) rects.push(item.rect);
    }
    return rects;
  }, [project.architecture, visibility]);

  const frame = useMemo(
    () =>
      frameBounds(project.architecture, {
        excludeBlockIds: visibility.hiddenBlocks,
        ...(collapsedRects.length > 0 ? { extraRects: collapsedRects } : {}),
      }),
    [project.architecture, visibility, collapsedRects],
  );

  // Фокус на внутреннем периметре (v0.01.02): внешние системы скрыты.
  // v0.02.03: ДБ внутри свёрнутых ЛГ скрыты (Ф-72).
  const visibleBlocks = useMemo(
    () =>
      (focusInternal
        ? project.architecture.blocks.filter((b) => !b.external)
        : project.architecture.blocks
      ).filter((b) => !visibility.hiddenBlocks.has(b.id)),
    [project.architecture.blocks, focusInternal, visibility],
  );

  // Внешние системы и их связи скрыты в режиме фокуса (v0.01.02).
  const externalIds = useMemo(() => {
    const ids = new Set<string>();
    for (const block of project.architecture.blocks) {
      if (block.external) ids.add(block.id);
    }
    return ids;
  }, [project.architecture.blocks]);

  const nodes = useMemo<CanvasNode[]>(() => {
    const list: CanvasNode[] = [];
    if (frame) {
      list.push({
        id: '__perimeter',
        type: 'perimeter' as const,
        position: { x: frame.x, y: frame.y },
        draggable: false,
        selectable: false,
        deletable: false,
        zIndex: -1,
        data: {
          label: ru.canvas.perimeter,
          width: frame.width,
          height: frame.height,
          // Плашка названия целевой системы (v0.03.02a, правый верхний угол).
          systemName: project.architecture.system?.name ?? '',
          onSystemNameChange: setSystemName,
        },
        // pointerEvents: 'none' (v0.03.02a): рамка периметра — чисто
        // декоративный узел, охватывающий всю диаграмму; React Flow даёт
        // обёртке pointer-events: all (глобальные обработчики мыши узлов),
        // и обёртка перехватывала второй клик пары «двойной клик» по плашке
        // ЛГ и клики по доменам у границы периметра. node.style применяется
        // ПОСЛЕ pointerEvents обёртки — гашение доходит до React Flow.
        style: { width: frame.width, height: frame.height, pointerEvents: 'none' },
      });
    }
    for (const block of visibleBlocks) {
      list.push({
        id: block.id,
        type: 'domain' as const,
        position: block.position ?? { x: 0, y: 0 },
        // Выделение НЕ выводится из хранилища (v0.02.03b): React Flow — источник
        // истины для флагов selected. Замена объектов узлов с устаревшим флагом
        // сбрасывала бы выделение канвы и зацикливала синхронизацию
        // (React #185, максимум глубины обновлений). Мост store→RF —
        // отдельный эффект ниже; RF→store — handleSelectionChange.
        data: {
          blockId: block.id,
          name: block.name,
          blockCost: block.cost,
          cost: costs.get(block.id) ?? {
            blockCost: block.cost,
            functionsCost: 0,
            edgeCount: 0,
            multiplier: 1,
            trustCoefficient: 0.1,
            domainCost: Math.ceil(block.cost * 0.1),
            external: block.external ?? false,
          },
          status: domainStatuses.get(block.id) ?? 'neutral',
          trustClass: trust.internal.get(block.id) ?? 'ndb',
          external: block.external ?? false,
          externalTrusted: block.trusted ?? false,
          forceTrusted: !block.external && (block.forceTrusted ?? false),
          functions: block.external ? [] : (functionsByBlock.get(block.id) ?? []),
          portCounts: portCounts.get(block.id) ?? { in: 0, out: 0 },
          // Автоматические размеры (v0.01.08): габариты только в режимах cost/block.
          size: sizeMode === 'off' ? undefined : sizeForFactor(sizeFactors.get(block.id) ?? 1),
          goalStatusOf,
          onPlace: placeFunction,
          onUnplace: unplaceFunction,
          onDecompose: (blockId: string) => {
            window.dispatchEvent(new CustomEvent('skib-decompose', { detail: blockId }));
          },
          onCardSelect: (functionId: string) =>
            setSelection({ kind: 'card', id: functionId }),
          selectedCardId: selection?.kind === 'card' ? selection.id : null,
        } satisfies DomainNodeData,
      });
    }
    return list;
  }, [
    visibleBlocks,
    costs,
    trust,
    domainStatuses,
    functionsByBlock,
    portCounts,
    goalStatusOf,
    placeFunction,
    unplaceFunction,
    selection,
    setSelection,
    frame,
    // Автоматические размеры доменов (v0.01.08).
    sizeMode,
    sizeFactors,
    // Плашка названия системы (v0.03.02a).
    project.architecture.system?.name,
    setSystemName,
  ]);

  // Состояние узлов канвы: живёт до трассировки — routing читает актуальные
  // позиции и измеренные габариты (в том числе во время перетаскивания).
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState<CanvasNode>(nodes);

  /* Логические группы (v0.02.03, Ф-70…Ф-74): рамки — узлы «lgframe» в том же
     состоянии канвы (иначе React Flow держит их видимостью «hidden» до
     измерения, которое невозможно применить). */
  // Запомненные измеренные габариты (v0.03.01j): переживают скрытие ДБ —
  // повторно развёрнутые домены сразу получают прежние размеры: без дрожи
  // геометрии рамок и без повторной трассировки после измерений. Пишутся
  // эффектом, читаются при вычислении liveRects/трассировки.
  const liveRects = useMemo(() => {
    const map = new Map<string, LgRect>();
    for (const node of rfNodes) {
      if (node.type !== 'domain') continue;
      const remembered = useViewStore.getState().measuredSizes.get(node.id);
      map.set(node.id, {
        x: node.position.x,
        y: node.position.y,
        width: node.measured?.width ?? remembered?.width ?? NODE_ESTIMATED_WIDTH,
        height: node.measured?.height ?? remembered?.height ?? NODE_ESTIMATED_HEIGHT,
      });
    }
    return map;
  }, [rfNodes]);

  // Запоминание измеренных габаритов (v0.03.01j): переживает скрытие ДБ —
  // повторно развёрнутые домены сразу получают прежние размеры: без дрожи
  // геометрии рамок и без повторной трассировки после измерений.
  useEffect(() => {
    const store = useViewStore.getState();
    let changed = false;
    const next = new Map(store.measuredSizes);
    for (const node of rfNodes) {
      if (node.type !== 'domain' || !node.measured) continue;
      const { width, height } = node.measured;
      if (width === undefined || height === undefined) continue;
      const known = next.get(node.id);
      if (known && known.width === width && known.height === height) continue;
      next.set(node.id, { width, height });
      changed = true;
    }
    if (changed) store.trackMeasuredSizes(next);
  }, [rfNodes]);

  const frameGeometry = useMemo(
    () => computeGroupGeometry(project.architecture, liveRects, visibility),
    [project.architecture, liveRects, visibility],
  );

  // Узлы-рамки ЛГ (под доменами): развёрнутые рамки и свёрнутые блоки.
  const lgNodes = useMemo<CanvasNode[]>(() => {
    const groups = project.architecture.groups ?? [];
    if (groups.length === 0) return [];
    const depths = groupDepths(groups);
    const ordered = groups
      .filter(
        (g) => visibility.visibleExpanded.has(g.id) || visibility.visibleCollapsed.has(g.id),
      )
      .sort((a, b) => (depths.get(a.id) ?? 0) - (depths.get(b.id) ?? 0));
    const list: CanvasNode[] = [];
    for (const group of ordered) {
      const geometry = frameGeometry.get(group.id);
      if (!geometry) continue;
      const data: GroupFrameNodeData = {
        groupId: group.id,
        name: group.name,
        color: group.color,
        collapsed: geometry.collapsed,
        empty: geometry.empty,
        memberCount: project.architecture.blocks.filter((b) => b.groupId === group.id).length,
        dropTarget: dropGroup === group.id,
        onSelect: (groupId: string) => {
          // Клик по плашке — выбор группы (Ф-70); мультивыбор ДБ сбрасывается,
          // чтобы команды «ЛГ» не применялись к ДБ.
          setSelection({ kind: 'group', id: groupId });
          setDomainSelection([]);
        },
        onToggleCollapse: (groupId: string) => {
          const current = useSkibStore
            .getState()
            .project.architecture.groups?.find((g) => g.id === groupId);
          // Свёртывание/развёртывание с автораздвижением (v0.03.01j): план
          // сдвига строится по живым габаритам канвы; одна операция истории.
          // Уплотнение при свёртывании — по флагу вида (v0.03.02a, по умолчанию
          // выкл): флаг читается в момент жеста — без пересборки узлов канвы.
          setGroupCollapsed(groupId, !(current?.collapsed ?? false), liveRects, {
            compact: useViewStore.getState().compactOnCollapse,
          });
        },
        onOpenMenu: (groupId: string, x: number, y: number) => {
          setCtxMenu({ kind: 'group', groupId, x, y });
        },
        onRename: (groupId: string) => {
          window.dispatchEvent(
            new CustomEvent('skib-lg-dialog', {
              detail: { mode: 'rename', groupId },
            }),
          );
        },
      };
      list.push({
        id: group.id,
        type: 'lgframe' as const,
        position: { x: geometry.rect.x, y: geometry.rect.y },
        // Перемещение ЛГ целиком (v0.02.03b, Ф-78): рамка перетаскивается,
        // члены следуют за ней (Canvas.tsx, dragGestureRef). Ограничение —
        // рамка периметра системы на старте жеста.
        draggable: true,
        selectable: false,
        focusable: false,
        deletable: false,
        zIndex: -1,
        data,
        style: { width: geometry.rect.width, height: geometry.rect.height },
      });
    }
    return list;
  }, [
    project.architecture,
    visibility,
    frameGeometry,
    dropGroup,
    liveRects,
    setGroupCollapsed,
  ]);

  // Полный список узлов канвы: узлы состояния (включая рамки ЛГ).
  // Рамки сливаются в состояние эффектом ниже — измерения React Flow
  // применяются к ним, как к доменам.
  const displayNodes = rfNodes;

  // Источник подсветки: наведение приоритетнее выделения из хранилища.
  const focus = useMemo<{ kind: 'edge' | 'node'; id: string } | null>(() => {
    if (hoverFocus) return hoverFocus;
    if (!selection) return null;
    if (selection.kind === 'edge') return { kind: 'edge', id: selection.id };
    if (selection.kind === 'domain') return { kind: 'node', id: selection.id };
    return null;
  }, [hoverFocus, selection]);

  // Стрелки, связанные с источником подсветки; null — подсветки нет.
  const focusedEdgeIds = useMemo(() => {
    if (!focus) return null;
    if (focus.kind === 'edge') return new Set([focus.id]);
    const connected = new Set<string>();
    for (const edge of project.architecture.edges) {
      if (edge.from === focus.id || edge.to === focus.id) connected.add(edge.id);
    }
    return connected;
  }, [focus, project.architecture.edges]);

  // Видимые стрелки: фильтр по режимам вида — модель и расчёты остаются
  // полными (v0.01.02, v0.01.03).
  const modelEdges = useMemo(
    () =>
      project.architecture.edges.filter(
        (edge) =>
          // Фокус на периметре: связи с внешними системами скрыты (v0.01.02).
          (!focusInternal || (!externalIds.has(edge.from) && !externalIds.has(edge.to))) &&
          // Свёрнутые порты: стрелки не отображаются до явного открытия (v0.01.03).
          !collapsedPorts[`${edge.from}:out`] &&
          !collapsedPorts[`${edge.to}:in`],
      ),
    [project.architecture.edges, externalIds, focusInternal, collapsedPorts],
  );

  // Перенос связей на рамки свёрнутых ЛГ (v0.02.03, Ф-72): конец скрытого ДБ
  // ведёт к ближайшей видимой свёрнутой ЛГ; связи внутри одной свёрнутой ЛГ
  // (internal) не отображаются; у развёрнутых ЛГ связи идут как есть —
  // сквозь границу рамки.
  const routedEdges = useMemo(() => {
    const remapped = remapEdgesForDisplay(modelEdges, visibility);
    return remapped.filter((edge) => !edge.internal);
  }, [modelEdges, visibility]);

  // Централизованная трассировка стрелок (v0.01.07–v0.01.09): готовые
  // ломаные для каждой видимой стрелки и стороны портов. С v0.01.09 весь
  // цикл трассировки живёт в движке (routeEdges в src/engine/edgeRouting.ts):
  // канва передаёт габариты доменов и видимые стрелки — там считаются
  // стороны портов, веера, скользящие якоря, родственные группы штрафов
  // и формы стрелок; направление стрелки задаётся жестом соединения
  // (см. handleConnectStart/End).
  //
  // Кэш трассировки (v0.03.01j): полный проход (A* на каждую стрелку) —
  // сотни миллисекунд на 200 связей, поэтому пересчитываются только
  // ЗАТРОНУТЫЕ стрелки: с изменёнными концами, концами в изменившихся
  // прямоугольниках или чей прежний путь проходит через изменившийся
  // прямоугольник (с запасом). Кэш живёт в ref: memo может вычисляться
  // при отменённых рендерах, повторный расчёт по тем же входам даёт тот
  // же результат (детерминизм движка).
  const routing = useMemo<RoutingCacheData>(() => {
    if (!showEdges || routedEdges.length === 0) {
      return { paths: new Map(), sides: new Map(), rects: new Map(), specs: new Map() };
    }
    // Живой перенос ЛГ/ДБ (v0.03.01j): в кадрах жеста пересчитываются только
    // стрелки с перенесёнными концами; пути, проходящие через сдвигаемые
    // прямоугольники, пересчитываются один раз на завершении жеста — иначе
    // каждый кадр перетрассирует десятки стрелок и перенос становится
    // дёрганным. Признак жеста — draggingGroupId (для одиночного ДБ строгая
    // перетрассировка не критична: затронутых стрелок мало).
    // Прямоугольники доменов — по узлам канвы (актуальны во время drag);
    // рамки свёрнутых ЛГ — как обычные препятствия (Ф-72): к ним крепятся
    // перенесённые стрелки. Развёрнутые рамки — не препятствия: связи идут
    // сквозь границу ЛГ. Скрытые ДБ исключаются по модели (v0.03.01j):
    // после смены видимости состояние канвы обновляется эффектом — без
    // фильтра первый проход считал бы устаревшие прямоугольники и проход
    // повторялся бы дважды (модель и канва сходятся за два рендера).
    const rects = new Map<string, RouteRect>();
    for (const node of rfNodes) {
      if (node.type !== 'domain') continue;
      if (visibility.hiddenBlocks.has(node.id)) continue;
      const remembered = useViewStore.getState().measuredSizes.get(node.id);
      rects.set(node.id, {
        x: node.position.x,
        y: node.position.y,
        width: node.measured?.width ?? remembered?.width ?? NODE_ESTIMATED_WIDTH,
        height: node.measured?.height ?? remembered?.height ?? NODE_ESTIMATED_HEIGHT,
      });
    }
    for (const [groupId, geometry] of frameGeometry) {
      if (geometry.collapsed) rects.set(groupId, geometry.rect);
    }
    const specs = new Map<string, { from: string; to: string }>();
    for (const edge of routedEdges) {
      if (!rects.has(edge.from) || !rects.has(edge.to)) continue;
      specs.set(edge.id, { from: edge.from, to: edge.to });
    }

    const cache = useViewStore.getState().routingCache;
    let cachedPaths: Map<string, RoutePoint[]> | undefined;
    let rerouteIds: Set<string> | undefined;
    if (cache) {
      // Изменившиеся прямоугольники (перенос, свёртывание, измерение габаритов).
      const changedIds = new Set<string>();
      for (const [id, rect] of rects) {
        const prev = cache.rects.get(id);
        if (
          !prev ||
          prev.x !== rect.x ||
          prev.y !== rect.y ||
          prev.width !== rect.width ||
          prev.height !== rect.height
        ) {
          changedIds.add(id);
        }
      }
      for (const id of cache.rects.keys()) {
        if (!rects.has(id)) changedIds.add(id);
      }
      // Перенесённые концы (свёртывание/развёртывание ЛГ) и новые стрелки —
      // тоже затронуты; набор считается тем же, если состав id совпадает.
      const sameSet =
        cache.specs.size === specs.size &&
        [...specs.keys()].every((id) => cache.specs.has(id));
      rerouteIds = new Set<string>();
      if (!sameSet) {
        for (const [id, spec] of specs) {
          const prev = cache.specs.get(id);
          if (!prev || prev.from !== spec.from || prev.to !== spec.to) rerouteIds.add(id);
        }
      }
      if (changedIds.size === 0 && rerouteIds.size === 0) {
        // Прямоугольники и концы те же — трассировка не требуется вовсе
        // (выделение, наведение и прочие пересчёты без геометрии).
        return { paths: cache.paths, sides: cache.sides, rects: cache.rects, specs: cache.specs };
      }
      for (const [id, spec] of specs) {
        if (rerouteIds.has(id)) continue;
        if (changedIds.has(spec.from) || changedIds.has(spec.to)) rerouteIds.add(id);
      }
      // Стрелки, прежний путь которых проходит через ДОБАВЛЕННЫЙ или
      // СДВИНУТЫЙ прямоугольник (запас 24 px — трасса уходит от контура).
      // Пути через ИСЧЕЗНУВШИЕ прямоугольники остаются валидными: обход
      // исчезнувшего домена ничему не пересекает — экономим на свёртывании
      // ЛГ, где скрытых ДБ много (v0.03.01j). Во время живого переноса
      // этот список не строится — см. комментарий выше.
      const changedRects: RouteRect[] = [];
      if (!draggingGroupId) {
        for (const id of changedIds) {
          const rect = rects.get(id);
          if (!rect) continue; // исчезнувший — пересечений не создаёт
          changedRects.push({
            x: rect.x - 24,
            y: rect.y - 24,
            width: rect.width + 48,
            height: rect.height + 48,
          });
        }
      }
      for (const [id, path] of cache.paths) {
        if (rerouteIds.has(id) || draggingGroupId) continue;
        for (let i = 0; i < path.length - 1; i += 1) {
          const a = path[i];
          const b = path[i + 1];
          const minX = Math.min(a.x, b.x);
          const maxX = Math.max(a.x, b.x);
          const minY = Math.min(a.y, b.y);
          const maxY = Math.max(a.y, b.y);
          if (
            changedRects.some(
              (rect) =>
                minX <= rect.x + rect.width &&
                maxX >= rect.x &&
                minY <= rect.y + rect.height &&
                maxY >= rect.y,
            )
          ) {
            rerouteIds.add(id);
            break;
          }
        }
      }
      cachedPaths = cache.paths;
    }

    const output = routeEdges({
      rects,
      edges: routedEdges
        .filter((edge) => rects.has(edge.from) && rects.has(edge.to))
        .map((edge) => ({ id: edge.id, from: edge.from, to: edge.to })),
      ...(cachedPaths ? { cachedPaths } : {}),
      ...(rerouteIds ? { rerouteIds } : {}),
    });
    return { paths: output.paths, sides: output.sides, rects, specs };
  }, [rfNodes, routedEdges, showEdges, frameGeometry, visibility, draggingGroupId]);

  // Кэш трассировки хранится в viewStore и обновляется после фиксации:
  // следующий пересчёт memo сравнивается с зафиксированным предыдущим
  // проходом (полный diff-подход частичной перетрассировки).
  useEffect(() => {
    const store = useViewStore.getState();
    if (!showEdges || routedEdges.length === 0) {
      if (store.routingCache !== null) store.setRoutingCache(null);
      return;
    }
    const prev = store.routingCache;
    if (
      prev &&
      prev.rects === routing.rects &&
      prev.specs === routing.specs &&
      prev.paths === routing.paths &&
      prev.sides === routing.sides
    ) {
      return;
    }
    store.setRoutingCache({
      rects: routing.rects,
      specs: routing.specs,
      paths: routing.paths,
      sides: routing.sides,
    });
  }, [routing, showEdges, routedEdges.length]);

  // Кэш объектов стрелок (v0.03.01j): каждая пересборка edges создаёт новые
  // объекты — React Flow перерисовывал ВСЕ стрелки при каждом изменении
  // (проход трассировки, наведение, свёртывание ЛГ). Если все отображаемые
  // поля совпали с прежним объектом (ломаная — по ССЫЛКЕ: у устойчивых
  // стрелок кэш возвращает тот же массив), возвращается прежний объект —
  // React Flow пропускает её ре-рендер; обновляются только затронутые.
  const edges = useMemo<Edge[]>(() => {
    if (!showEdges) {
      return [];
    }
    const prevEdges = useViewStore.getState().prevEdges;
    const list = routedEdges.map((edge) => {
      // Цвет стрелки — целостность потока: зелёная из доверенного источника,
      // красная — низкоцелостный поток (3.5 v0.01.01).
      const color = trust.edges.get(edge.id) === 'green' ? TRUST_COLORS.green.border : TRUST_COLORS.red.border;
      const isFocused = focusedEdgeIds?.has(edge.id) ?? false;
      const dimmed = focusedEdgeIds !== null && !isFocused;
      const label = edge.label ?? '';
      const side = routing.sides.get(edge.id);
      const points = routing.paths.get(edge.id);
      const displayLabel = isFocused || label.length <= EDGE_LABEL_LIMIT ? label || undefined : truncateLabel(label);
      const labelColor = edgeLabelColor(theme);
      const sourceHandle = side?.source === 'left' ? 'left' : undefined;
      const targetHandle = side?.target === 'right' ? 'right' : undefined;
      const prevEdge = prevEdges?.get(edge.id);
      if (prevEdge && prevEdge.data) {
        const prevData = prevEdge.data as RoutingEdgeData;
        if (
          prevEdge.source === edge.from &&
          prevEdge.target === edge.to &&
          prevEdge.sourceHandle === sourceHandle &&
          prevEdge.targetHandle === targetHandle &&
          prevData.points === points &&
          prevData.focused === isFocused &&
          prevData.dimmed === dimmed &&
          prevData.label === displayLabel &&
          prevData.color === color &&
          prevData.labelColor === labelColor
        ) {
          return prevEdge;
        }
      }
      return {
        id: edge.id,
        source: edge.from,
        target: edge.to,
        type: 'routing' as const,
        // Стороны портов от трассировки (v0.01.07): встречные стрелки
        // подключаются к левому выходу источника и правому входу приёмника.
        sourceHandle,
        targetHandle,
        data: {
          label: displayLabel,
          color,
          labelColor,
          focused: isFocused,
          dimmed,
          points,
        } satisfies RoutingEdgeData,
        animated: false,
        style: { stroke: color, strokeWidth: isFocused ? 3 : 2 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color,
          width: isFocused ? 20 : 16,
          height: isFocused ? 20 : 16,
        },
        // Активная стрелка выводится над узлами — связь читается сквозь
        // полупрозрачные заливки доменов.
        zIndex: isFocused ? 5 : 0,
        className: dimmed ? 'skib-edge skib-edge--dim' : 'skib-edge',
      } as Edge;
    });
    return list;
  }, [routedEdges, routing, showEdges, trust, theme, focusedEdgeIds]);

  useEffect(() => {
    const store = useViewStore.getState();
    if (!showEdges) {
      if (store.prevEdges !== null) store.setPrevEdges(null);
      return;
    }
    const prev = store.prevEdges;
    if (prev && prev.size === edges.length && edges.every((item) => prev.get(item.id) === item)) {
      return;
    }
    store.setPrevEdges(new Map(edges.map((item) => [item.id, item])));
  }, [edges, showEdges]);

  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState<Edge>(edges);

  // Синхронизация канвы с хранилищем проекта (v0.02.03b): данные и позиции
  // доменов — из memo; живое состояние канвы (выделение RF и измеренные
  // габариты) сохраняется: React Flow при adoptUserNodes берёт selected
  // из НОВОГО объекта узла, поэтому замена объектов с устаревшим флагом
  // сбрасывала бы выделение и зацикливала RF↔store (React #185).
  //
  // Сигнатуры данных узлов (v0.03.01j): memo nodes строит новые объекты на
  // каждое изменение проекта, и React Flow перерисовывал все 76 узлов на
  // каждый кадр переноса. Если отображаемые данные узла не изменились,
  // возвращается ПРЕЖНИЙ объект — React Flow пропускает его ре-рендер;
  // обновляются только действительно изменившиеся узлы (позиции — по
  // значению, ломаные стрелок не зависят от узлов).
  // Сигнатуры данных узлов — ref, читаемый и пишемый ТОЛЬКО в этом эффекте
  // (доступ к ref внутри эффектов разрешён).
  const nodeSignaturesRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    setRfNodes((prev) => {
      const prevById = new Map(prev.map((node) => [node.id, node]));
      const sigs = nodeSignaturesRef.current;
      const nextSigs = new Map<string, string>();
      const result = nodes.map((node) => {
        const old = prevById.get(node.id);
        if (!old) {
          nextSigs.set(node.id, domainNodeSignature(node));
          return node;
        }
        const selected = old.selected ?? false;
        const measured = old.measured;
        const merged =
          (node.selected ?? false) === selected &&
          node.measured?.width === measured?.width &&
          node.measured?.height === measured?.height
            ? node
            : { ...node, selected, ...(measured ? { measured } : {}) };
        const sig = domainNodeSignature(merged);
        nextSigs.set(node.id, sig);
        if (sigs.get(node.id) === sig) return old;
        return merged;
      });
      // Сигнатуры исчезнувших узлов убираются, чтобы повторное добавление
      // (развёртывание ЛГ) гарантированно обновило узел.
      nodeSignaturesRef.current = nextSigs;
      // Узлы-рамки ЛГ сохраняются из предыдущего состояния (v0.03.02a):
      // memo nodes их не содержит, и без сохранения каждая смена выделения
      // (клик по домену/плашке) выкидывала рамки из состояния канвы на кадр —
      // React Flow помечал заново добавленные рамки visibility: hidden до
      // перемера, и второй клик пары «двойной клик» по плашке уходил в панель.
      const lgFrames = prev.filter((node) => node.type === 'lgframe');
      return lgFrames.length > 0 ? [...result, ...lgFrames] : result;
    });
  }, [nodes, setRfNodes]);
  useEffect(() => {
    setRfEdges(edges);
  }, [edges, setRfEdges]);

  // Слияние рамок ЛГ в состояние канвы (v0.02.03): после базовой
  // синхронизации рамки добавляются/обновляются по идентификатору;
  // сравнение по значениям — при неизменной геометрии состояние
  // не трогается (сходимость без зацикливания). Во время перетаскивания
  // ЛГ целиком слияние подавлено: позиция рамки управляется жестом (v0.02.03b).
  useEffect(() => {
    setRfNodes((prev) => {
      // Во время переноса ЛГ целиком её рамка управляется жестом; рамки
      // остальных ЛГ (вложенные — следуют за своими членами) обновляются.
      const draggingGroup = draggingGroupId;
      const oldLg = prev.filter((node) => node.type === 'lgframe');
      const same =
        oldLg.length === lgNodes.length &&
        oldLg.every((node, index) => {
          const next = lgNodes[index];
          if (!next || node.id !== next.id) return false;
          if (draggingGroup && node.id === draggingGroup) return true;
          const a = node.data as GroupFrameNodeData;
          const b = next.data as GroupFrameNodeData;
          return (
            node.position.x === next.position.x &&
            node.position.y === next.position.y &&
            node.style?.width === next.style?.width &&
            node.style?.height === next.style?.height &&
            a.name === b.name &&
            a.color === b.color &&
            a.collapsed === b.collapsed &&
            a.empty === b.empty &&
            a.memberCount === b.memberCount &&
            a.dropTarget === b.dropTarget
          );
        });
      if (same) return prev;
      const base = prev.filter((node) => node.type !== 'lgframe');
      const prevById = new Map(prev.map((item) => [item.id, item]));
      // Измеренные габариты React Flow переносятся в новые объекты рамок
      // (v0.03.02a): без них рамка помечается visibility: hidden до перемера
      // и «пропадает» на кадр — двойной клик по плашке терял второй клик
      // пары (он уходил в панель), клики по доменам под рамкой — в панель.
      const merged = lgNodes.map((node) => {
        if (draggingGroup && node.id === draggingGroup && prevById.has(node.id)) {
          return prevById.get(node.id) as CanvasNode;
        }
        const old = prevById.get(node.id);
        return old?.measured ? { ...node, measured: old.measured } : node;
      });
      return [...base, ...merged];
    });
  }, [lgNodes, draggingGroupId, setRfNodes]);

  // Мост выделения store→канва (v0.02.03b): хранилище (selection и
  // domainSelection) патчит флаги selected живых узлов точечно — только
  // несовпадающие. Состояние читается ВНУТРИ обновителя через getState():
  // эффекты детей (SelectionListener → handleSelectionChange) выполняются
  // раньше эффектов родителей, поэтому к моменту патча хранилище уже
  // отражает жест канвы — мост не перезаписывает его устаревшим снимком
  // (именно такая петля давала React #185). Зависимости closure — только
  // триггер запуска эффекта при смене выделения в хранилище.
  useEffect(() => {
    setRfNodes((prev) => {
      const freshSelection = useSkibStore.getState().selection;
      const freshDomainSelection = useViewStore.getState().domainSelection;
      const wanted = new Set<string>(freshDomainSelection);
      if (freshSelection?.kind === 'domain') wanted.add(freshSelection.id);
      let changed = false;
      const next = prev.map((node) => {
        if (node.type !== 'domain') return node;
        const should = wanted.has(node.id);
        if ((node.selected ?? false) === should) return node;
        changed = true;
        return { ...node, selected: should };
      });
      return changed ? next : prev;
    });
  }, [selection, domainSelection, setRfNodes]);

  // Мультивыбор ДБ (v0.02.03, Ф-74): выбор канвы (Ctrl-клик, рамка выбора)
  // синхронизируется с viewStore; инспектор показывает последний выбранный ДБ.
  const handleSelectionChange = useCallback(
    ({ nodes: selected }: { nodes: CanvasNode[] }) => {
      const ids = selected.filter((node) => node.type === 'domain').map((node) => node.id);
      const current = useViewStore.getState().domainSelection;
      if (ids.length === current.length && ids.every((id, index) => id === current[index])) return;
      setDomainSelection(ids);
      if (ids.length > 0) {
        const storeSelection = useSkibStore.getState().selection;
        if (storeSelection?.kind !== 'domain' || !ids.includes(storeSelection.id)) {
          setSelection({ kind: 'domain', id: ids[ids.length - 1] });
        }
      } else if (useSkibStore.getState().selection?.kind === 'domain') {
        // Канва не оставила выбранных ДБ — инспектор закрывается (выбор
        // стрелки/цели не затрагивается: они синхронизируются отдельно).
        setSelection(null);
      }
    },
    [setDomainSelection, setSelection],
  );

  // Сброс мультивыбора при отмене/загрузке/удалении (selection стал null).
  useEffect(() => {
    if (selection === null && useViewStore.getState().domainSelection.length > 0) {
      setDomainSelection([]);
    }
  }, [selection, setDomainSelection]);

  const handleNodesChange = useCallback(
    (changes: NodeChange<CanvasNode>[]) => {
      // Синхронизация RF→store СИНХРОННО с изменениями выделения (v0.02.03b):
      // select-изменения применяются к хранилищу в момент диспетчеризации, а не
      // в эффекте SelectionListener (он срабатывает позже — в фазе эффектов
      // коммита). Иначе любой эффект-писатель флагов selected в этом же коммите
      // видел бы устаревшее хранилище и затирал выделение жеста (React #185).
      const selectChanges = changes.filter(
        (change): change is Extract<NodeChange<CanvasNode>, { type: 'select' }> =>
          change.type === 'select',
      );
      if (selectChanges.length > 0) {
        const merged = new Set(useViewStore.getState().domainSelection);
        for (const change of selectChanges) {
          if (change.selected) merged.add(change.id);
          else merged.delete(change.id);
        }
        const ids = [...merged].filter((id) =>
          getNodes().some((node) => node.id === id && node.type === 'domain'),
        );
        const prev = useViewStore.getState().domainSelection;
        if (ids.length !== prev.length || ids.some((id, index) => id !== prev[index])) {
          setDomainSelection(ids);
          const storeSelection = useSkibStore.getState().selection;
          if (ids.length > 0) {
            if (storeSelection?.kind !== 'domain' || !ids.includes(storeSelection.id)) {
              setSelection({ kind: 'domain', id: ids[ids.length - 1] });
            }
          } else if (storeSelection?.kind === 'domain') {
            setSelection(null);
          }
        }
      }
      // Ограничение периметра (v0.02.03b): для узлов активного жеста React Flow
      // передаёт позицию своего трекера (без clamp) — заменяем на итоговую
      // из жеста (старт + ограниченное приращение), чтобы модель получила
      // позицию ДБ в рамках периметра.
      const gesture = activeDragGesture;
      const patched = gesture
        ? (changes.map((change) => {
            if (
              change.type === 'position' &&
              'position' in change &&
              change.position &&
              gesture.movedIds.includes(change.id)
            ) {
              const start = gesture.startPositions.get(change.id);
              if (start) {
                return {
                  ...change,
                  position: { x: start.x + gesture.lastDelta.x, y: start.y + gesture.lastDelta.y },
                };
              }
            }
            return change;
          }) as NodeChange<CanvasNode>[])
        : changes;
      onNodesChange(patched);
      // Перемещение узлов применяется к модели при завершении перетаскивания.
      const positionChanges = patched.filter(
        (change) => change.type === 'position' && change.dragging === false,
      ) as Array<{ type: 'position'; id: string; position?: { x: number; y: number } }>;
      if (positionChanges.length === 0) return;

      const positions: Record<string, { x: number; y: number }> = {};
      for (const change of positionChanges) {
        if (change.position && change.id !== '__perimeter') positions[change.id] = change.position;
      }
      // Внешняя система не может находиться внутри рамки периметра (3.5 v0.01.01):
      // при попытке она выносится вправо за рамку с предупреждением.
      const currentFrame = frameBounds(useSkibStore.getState().project.architecture);
      if (currentFrame) {
        for (const block of useSkibStore.getState().project.architecture.blocks) {
          if (!block.external) continue;
          const position = positions[block.id] ?? block.position;
          if (position && isInsideFrame(position, currentFrame)) {
            positions[block.id] = { x: currentFrame.x + currentFrame.width + 80, y: position.y };
            toast({ title: ru.canvas.externalInsideFrame });
          }
        }
      }
      if (Object.keys(positions).length > 0) updatePositions(positions);
    },
    [getNodes, onNodesChange, setDomainSelection, setSelection, updatePositions, toast],
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChange<Edge>[]) => {
      onEdgesChange(changes);
      // Выделение стрелки синхронизируется с инспектором.
      for (const change of changes) {
        if (change.type === 'select') {
          if (change.selected) setSelection({ kind: 'edge', id: change.id });
        }
      }
    },
    [onEdgesChange, setSelection],
  );

  // Соединение доменов — направление задаёт жест (v0.01.08): React Flow
  // больше не решает направление по типу хэндла (стековые точки ввода/вывода
  // переворачивали стрелку). onConnectStart запоминает узел-старт,
  // onConnectEnd находит домен под курсором (прилепиться можно к любой
  // точке домена, не только к точке) и создаёт стрелку старт → цель.
  const connectStartRef = useRef<string | null>(null);
  const handleConnect = useCallback(() => {
    // Намеренно пусто: создание стрелки — только в handleConnectEnd (v0.01.08).
  }, []);
  const handleConnectStart = useCallback(
    (_event: MouseEvent | TouchEvent, params: { nodeId?: string | null }) => {
      connectStartRef.current = params.nodeId ?? null;
    },
    [],
  );
  const handleConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent) => {
      const startId = connectStartRef.current;
      connectStartRef.current = null;
      if (!startId) return;
      // Мышь или касание: точка отпускания — последняя изменённая позиция.
      const point =
        'changedTouches' in event
          ? (event.changedTouches[0] ?? event.touches[0] ?? null)
          : event;
      if (!point) return;
      const flowPoint = screenToFlowPosition({ x: point.clientX, y: point.clientY });
      // Домен под курсором (с допуском 8 px за границу для удобства попадания).
      for (const node of getNodes()) {
        if (node.id === '__perimeter' || node.type !== 'domain') continue;
        const width = node.measured?.width ?? NODE_ESTIMATED_WIDTH;
        const height = node.measured?.height ?? NODE_ESTIMATED_HEIGHT;
        const inside =
          flowPoint.x >= node.position.x - 8 &&
          flowPoint.x <= node.position.x + width + 8 &&
          flowPoint.y >= node.position.y - 8 &&
          flowPoint.y <= node.position.y + height + 8;
        if (!inside) continue;
        if (node.id !== startId) addEdgeToStore(startId, node.id);
        return;
      }
    },
    [addEdgeToStore, getNodes, screenToFlowPosition],
  );

  const handleEdgeDelete = useCallback(
    (edgeId: string) => deleteEdge(edgeId),
    [deleteEdge],
  );

  /* Логические группы (v0.02.03, Ф-74): перетаскивание ДБ внутрь рамки ЛГ
     включает их в группу, за пределы — исключает. Рамки перетаскиваемых
     членов исключаются из геометрии (рамка следует за членом и иначе
     перекрывала бы цель); целевой считается наименьший содержащий
     прямоугольник — для вложенных ЛГ это самая глубокая рамка. Во время
     drag рамка-цель подсвечивается (dropGroup). */
  const dropGeometryFor = useCallback(
    (excludeIds: ReadonlySet<string>) => {
      if (excludeIds.size === 0) return frameGeometry;
      const rects = new Map<string, LgRect>(liveRects);
      for (const id of excludeIds) rects.delete(id);
      return computeGroupGeometry(project.architecture, rects, visibility);
    },
    [frameGeometry, liveRects, project.architecture, visibility],
  );

  const dropCandidateFor = useCallback(
    (
      position: { x: number; y: number },
      width: number,
      height: number,
      geometry: Map<string, GroupGeometry>,
    ): string | null => {
      const centerX = position.x + width / 2;
      const centerY = position.y + height / 2;
      let best: { id: string; area: number } | null = null;
      for (const [groupId, geometryItem] of geometry) {
        const rect = geometryItem.rect;
        if (
          centerX >= rect.x &&
          centerX <= rect.x + rect.width &&
          centerY >= rect.y &&
          centerY <= rect.y + rect.height
        ) {
          const area = rect.width * rect.height;
          if (!best || area < best.area) best = { id: groupId, area };
        }
      }
      return best?.id ?? null;
    },
    [],
  );

  /* Перемещение ЛГ целиком и ограничение периметра (v0.02.03b, Ф-78):
     рамка ЛГ перетаскивается — все её ДБ (прямые и вложенных ЛГ) смещаются
     жёстко на то же приращение; вложенные рамки следуют за своими членами.
     ДБ (одиночно, мультивыбором или в составе ЛГ) не покидают периметр
     системы: приращение ограничивается видимой рамкой периметра на старте
     жеста; перенос всех внутренних ДБ (вся система) — без ограничения.
     Живое перемещение — в состоянии канвы; фиксация в модели — при
     завершении жеста одной операцией (updatePositions — без записи
     в историю, как у одиночного ДБ). Данные жеста — в модульной переменной
     (канва в приложении одна; хук-правила запрещают мутировать ref,
     читаемый в эффектах). */
  const handleNodeDragStart = useCallback(
    (_event: unknown, node: CanvasNode) => {
      const store = useSkibStore.getState();
      const arch = store.project.architecture;
      if (node.type === 'lgframe') {
        // ЛГ целиком: все ДБ поддерева (прямые и вложенных ЛГ).
        const members = subtreeBlockIds(arch, node.id);
        const liveIds = new Set(members.filter((id) => liveRects.has(id)));
        const startPositions = new Map<string, { x: number; y: number }>();
        const startRects: LgRect[] = [];
        const allInternal = internalStartRects(arch.blocks, liveRects);
        for (const id of members) {
          const rect = allInternal.get(id);
          if (rect) {
            startPositions.set(id, { x: rect.x, y: rect.y });
            startRects.push(rect);
          }
        }
        // Вложенные рамки следуют за членами (живое перемещение, Ф-78):
        // модель при жесте не меняется — рамки смещаются в состоянии канвы.
        const descendants = new Set(groupSubtree(arch.groups ?? [], node.id));
        descendants.delete(node.id);
        const nestedFrames = new Map<string, { x: number; y: number }>();
        if (descendants.size > 0) {
          for (const item of getNodes()) {
            if (item.type === 'lgframe' && descendants.has(item.id)) {
              nestedFrames.set(item.id, { x: item.position.x, y: item.position.y });
            }
          }
        }
        activeDragGesture = {
          kind: 'group',
          groupId: node.id,
          anchorId: node.id,
          anchorStart: { x: node.position.x, y: node.position.y },
          movedIds: members,
          liveIds,
          startPositions,
          startRects,
          clampBounds: dragClampBounds(arch.blocks, liveRects, members),
          nestedFrames,
          lastDelta: { x: 0, y: 0 },
        };
        setDraggingGroupId(node.id);
        return;
      }
      if (node.type !== 'domain') return;
      const block = arch.blocks.find((b) => b.id === node.id);
      if (!block || block.external) return;
      // Мультивыбор: React Flow тащит все выделенные ДБ вместе с якорем.
      const selectedIds = getNodes()
        .filter((n) => n.type === 'domain' && (n.selected ?? false))
        .map((n) => n.id);
      const movedIds = (node.selected ?? false) && selectedIds.includes(node.id)
        ? selectedIds
        : [node.id];
      const startPositions = new Map<string, { x: number; y: number }>();
      const startRects: LgRect[] = [];
      const allInternal = internalStartRects(arch.blocks, liveRects);
      for (const id of movedIds) {
        const rect = allInternal.get(id);
        if (rect) {
          startPositions.set(id, { x: rect.x, y: rect.y });
          startRects.push(rect);
        }
      }
      activeDragGesture = {
        kind: 'domain',
        anchorId: node.id,
        anchorStart: { x: node.position.x, y: node.position.y },
        movedIds,
        liveIds: new Set(movedIds),
        startPositions,
        startRects,
        clampBounds: dragClampBounds(arch.blocks, liveRects, movedIds),
        nestedFrames: new Map(),
        lastDelta: { x: 0, y: 0 },
      };
    },
    [getNodes, liveRects],
  );

  const handleNodeDrag = useCallback(
    (_event: unknown, node: CanvasNode) => {
      const gesture = activeDragGesture;
      // Подсветка рамки-цели при перетаскивании одиночного ДБ (Ф-74);
      // ЛГ переносится целиком — перегруппировка по сбросу не применяется.
      if (node.type === 'domain' && gesture?.kind === 'domain') {
        const rect = liveRects.get(node.id);
        if (rect) {
          const geometry = dropGeometryFor(new Set([node.id]));
          const candidate = dropCandidateFor(
            { x: rect.x, y: rect.y },
            rect.width,
            rect.height,
            geometry,
          );
          setDropGroup((prev) => (prev === candidate ? prev : candidate));
        }
      }
      if (!gesture || node.id !== gesture.anchorId) return;
      const raw = {
        x: node.position.x - gesture.anchorStart.x,
        y: node.position.y - gesture.anchorStart.y,
      };
      const clamped = clampDragDelta(raw, gesture.startRects, gesture.clampBounds);
      gesture.lastDelta = clamped;
      // Живое перемещение членов (видимых) и вложенных рамок ЛГ
      // в состоянии канвы.
      setRfNodes((prev) =>
        prev.map((item) => {
          if (item.type === 'lgframe' && gesture.nestedFrames.has(item.id)) {
            const frameStart = gesture.nestedFrames.get(item.id)!;
            return {
              ...item,
              position: { x: frameStart.x + clamped.x, y: frameStart.y + clamped.y },
            };
          }
          if (item.type !== 'domain' || !gesture.liveIds.has(item.id)) return item;
          const start = gesture.startPositions.get(item.id);
          if (!start) return item;
          return {
            ...item,
            position: { x: start.x + clamped.x, y: start.y + clamped.y },
          };
        }),
      );
    },
    [dropCandidateFor, dropGeometryFor, liveRects, setRfNodes],
  );

  const handleNodeDragStop = useCallback(
    (_event: unknown, node: CanvasNode, nodes: CanvasNode[]) => {
      setDropGroup(null);
      const gesture = activeDragGesture;
      if (gesture && node.id === gesture.anchorId) {
        if (gesture.kind === 'group') {
          // Фиксация переноса ЛГ целиком: все члены поддерева одним шагом;
          // пустая ЛГ — якорь рамки сохраняется как position группы.
          const delta = gesture.lastDelta;
          activeDragGesture = null;
          setDraggingGroupId(null);
          if (gesture.movedIds.length === 0) {
            updateGroup(node.id, {
              position: { x: node.position.x, y: node.position.y },
            });
          } else {
            const positions: Record<string, { x: number; y: number }> = {};
            for (const id of gesture.movedIds) {
              const start = gesture.startPositions.get(id);
              if (start) positions[id] = { x: start.x + delta.x, y: start.y + delta.y };
            }
            if (Object.keys(positions).length > 0) updatePositions(positions);
          }
          return;
        }
        activeDragGesture = null;
      }
      const store = useSkibStore.getState();
      const dragged = (nodes ?? []).filter((n) => n.type === 'domain');
      const list = dragged.length > 0 ? dragged : node.type === 'domain' ? [node] : [];
      if (list.length === 0) return;
      // Итоговые позиции — из хранилища: к моменту drag stop изменения
      // позиции уже применены (handleNodesChange → updatePositions).
      const geometry = dropGeometryFor(new Set(list.map((item) => item.id)));
      const byTarget = new Map<string | null, string[]>();
      for (const item of list) {
        const block = store.project.architecture.blocks.find((b) => b.id === item.id);
        if (!block) continue;
        const rect = liveRects.get(item.id);
        const position = block.position ?? { x: 0, y: 0 };
        const target = dropCandidateFor(
          position,
          rect?.width ?? NODE_ESTIMATED_WIDTH,
          rect?.height ?? NODE_ESTIMATED_HEIGHT,
          geometry,
        );
        byTarget.set(target, [...(byTarget.get(target) ?? []), item.id]);
      }
      for (const [target, ids] of byTarget) {
        const changed = ids.some(
          (id) =>
            (store.project.architecture.blocks.find((b) => b.id === id)?.groupId ?? null) !== target,
        );
        if (changed) store.setDomainsGroup(ids, target);
      }
    },
    [dropCandidateFor, dropGeometryFor, liveRects, updateGroup, updatePositions],
  );

  /* Контекстные меню (v0.02.03): по домену — команды ЛГ для мультивыбора;
     по рамке ЛГ — свёртывание, переименование, цвет, вложенная ЛГ, удаление;
     по канве — создание ЛГ из выделенных. Пакетные операции (v0.03.02a):
     вырезание выделенных ДБ/ЛГ в буфер обмена и вставка — в ЛГ (контекстное
     меню рамки), на канву (меню канвы: ДБ — вне ЛГ, ЛГ — верхний уровень). */
  const ctxEntries = useMemo<ContextMenuEntry[]>(() => {
    const groups = project.architecture.groups ?? [];
    const selected = domainSelection;
    const groupedSelected = selected.filter((id) =>
      project.architecture.blocks.some((b) => b.id === id && b.groupId),
    ).length;
    // Вставляемые ДБ: вырезанные, существующие в проекте и внутренние
    // (внешние системы в ЛГ не входят — 3.5).
    const pasteIds =
      clipboard?.kind === 'blocks'
        ? clipboard.ids.filter((id) =>
            project.architecture.blocks.some((b) => b.id === id && !b.external),
          )
        : [];
    const pasteGroupName = (groupId: string): string | null =>
      groups.find((g) => g.id === groupId)?.name ?? null;
    const pasteGroupHint = (targetId: string | null): string | undefined => {
      if (!clipboard || clipboard.kind !== 'group') return undefined;
      if (targetId === null) return undefined;
      if (!groups.some((g) => g.id === clipboard.id)) return ru.lg.pasteHintGone;
      if (groupSubtree(groups, clipboard.id).includes(targetId)) return ru.lg.pasteHintSelf;
      if (!canReparentGroup(groups, clipboard.id, targetId)) return ru.lg.pasteHintDepth;
      return undefined;
    };
    const pasteBlocksInto = (groupId: string | null, groupName: string | null): void => {
      const ids = pasteIds;
      if (ids.length === 0) return;
      setDomainsGroup(ids, groupId);
      clearClipboard();
      toast({ title: ru.lg.pastedBlocks(ids.length, groupName) });
    };
    const pasteGroupInto = (targetId: string | null): void => {
      if (!clipboard || clipboard.kind !== 'group') return;
      const child = groups.find((g) => g.id === clipboard.id)?.name ?? clipboard.id;
      const ok = reparentGroup(clipboard.id, targetId);
      if (ok) {
        clearClipboard();
        const parent = targetId === null ? null : pasteGroupName(targetId);
        toast({ title: ru.lg.pastedGroup(child, parent) });
      } else {
        toast({
          title: pasteGroupHint(targetId) === ru.lg.pasteHintSelf ? ru.lg.pasteFailedSelf : ru.lg.pasteFailedDepth,
          variant: 'destructive',
        });
      }
    };
    const clipboardBlocksCount = pasteIds.length;
    const clipboardGroupReady =
      clipboard?.kind === 'group' && groups.some((g) => g.id === clipboard.id);
    if (ctxMenu?.kind === 'domain') {
      return [
        {
          label: ru.lg.menuDomainTitle,
          disabled: true,
          hint: ru.lg.selectedCount(selected.length),
        },
        {
          label: ru.lg.ctxCutDomains(selected.length),
          disabled: selected.length === 0,
          testId: 'lg-ctx-cut-blocks',
          onSelect: () => {
            if (selected.length === 0) return;
            cutDomains(selected);
            toast({ title: ru.lg.cutDoneBlocks(selected.length) });
          },
        },
        {
          label: ru.lg.ctxCreate(selected.length),
          disabled: selected.length === 0,
          testId: 'lg-ctx-create',
          onSelect: () => {
            if (selected.length === 0) return;
            window.dispatchEvent(
              new CustomEvent('skib-lg-dialog', {
                detail: { mode: 'create', memberIds: selected },
              }),
            );
          },
        },
        { kind: 'separator' },
        ...groups.map((group) => ({
          kind: 'item' as const,
          label: ru.lg.ctxAddTo(group.name),
          dot: group.color,
          disabled: selected.length === 0,
          testId: `lg-ctx-add-${group.id}`,
          onSelect: () => setDomainsGroup(selected, group.id),
        })),
        {
          label: ru.lg.ctxRemove,
          disabled: groupedSelected === 0,
          testId: 'lg-ctx-remove',
          onSelect: () => setDomainsGroup(selected, null),
        },
      ];
    }
    if (ctxMenu?.kind === 'group') {
      const group = groups.find((g) => g.id === ctxMenu.groupId);
      if (!group) return [];
      const collapsed = group.collapsed ?? false;
      const selfPasteDisabled =
        !clipboard ||
        clipboard.kind !== 'group' ||
        !canReparentGroup(groups, clipboard.id, group.id);
      return [
        {
          label: ru.lg.menuGroupTitle(group.name),
          disabled: true,
          hint: ru.lg.selectedCount(selected.length),
        },
        {
          label: collapsed ? ru.lg.ctxExpand : ru.lg.ctxCollapse,
          testId: 'lg-ctx-toggle',
          // Свёртывание/развёртывание через setGroupCollapsed (v0.03.02a):
          // развёртывание — автораздвижение (planExpandShift), свёртывание —
          // уплотнение периметра (compactAfterCollapse) по флагу вида
          // «Уплотнение» (по умолчанию выкл — позиции сохраняются), как у
          // кнопки на плашке; updateGroup менял только флаг (расхождение с 0.03.01j).
          onSelect: () =>
            setGroupCollapsed(group.id, !collapsed, liveRects, {
              compact: useViewStore.getState().compactOnCollapse,
            }),
        },
        {
          label: ru.lg.ctxRename,
          testId: 'lg-ctx-rename',
          onSelect: () => {
            window.dispatchEvent(
              new CustomEvent('skib-lg-dialog', {
                detail: { mode: 'rename', groupId: group.id },
              }),
            );
          },
        },
        {
          label: ru.lg.ctxCreateNested,
          disabled: selected.length === 0 || !depthAllowed(groups, group.id),
          testId: 'lg-ctx-create-nested',
          hint: depthAllowed(groups, group.id) ? undefined : ru.errors.lgFailed(MAX_DOMAIN_GROUPS, MAX_LG_DEPTH),
          onSelect: () => {
            window.dispatchEvent(
              new CustomEvent('skib-lg-dialog', {
                detail: { mode: 'create', memberIds: selected, parentId: group.id },
              }),
            );
          },
        },
        /* Вставка в ЛГ (v0.03.02a): вырезанные ДБ — перенос в группу,
           вырезанная ЛГ — вложенная ЛГ (canReparentGroup — глубина и поддерево). */
        ...(clipboardBlocksCount > 0
          ? [
              {
                label: ru.lg.ctxPasteBlocks(clipboardBlocksCount, group.name),
                testId: 'lg-ctx-paste-blocks',
                onSelect: () => pasteBlocksInto(group.id, group.name),
              },
            ]
          : []),
        ...(clipboardGroupReady
          ? [
              {
                label: ru.lg.ctxPasteGroupInto(group.name),
                disabled: selfPasteDisabled,
                hint: pasteGroupHint(group.id),
                testId: 'lg-ctx-paste-group',
                onSelect: () => pasteGroupInto(group.id),
              },
            ]
          : []),
        {
          label: ru.lg.ctxCutGroup,
          testId: 'lg-ctx-cut-group',
          onSelect: () => {
            cutGroup(group.id);
            toast({ title: ru.lg.cutDoneGroup(group.name) });
          },
        },
        { kind: 'separator' },
        {
          kind: 'swatches',
          label: ru.lg.ctxColor,
          colors: LG_COLORS,
          current: group.color,
          testId: 'lg-ctx-color',
          onPick: (color: string) => updateGroup(group.id, { color }),
        },
        { kind: 'separator' },
        {
          label: ru.lg.ctxDelete,
          testId: 'lg-ctx-delete',
          onSelect: () => deleteGroup(group.id),
        },
      ];
    }
    /* Меню канвы: вставка вырезанного на верхний уровень (v0.03.02a). */
    return [
      {
        label: ru.lg.ctxCreate(selected.length),
        disabled: selected.length === 0,
        testId: 'lg-ctx-create',
        onSelect: () => {
          if (selected.length === 0) return;
          window.dispatchEvent(
            new CustomEvent('skib-lg-dialog', {
              detail: { mode: 'create', memberIds: selected },
            }),
          );
        },
      },
      ...(clipboardBlocksCount > 0
        ? [
            {
              label: ru.lg.ctxPasteBlocksRoot(clipboardBlocksCount),
              testId: 'lg-ctx-paste-blocks-root',
              onSelect: () => pasteBlocksInto(null, null),
            },
          ]
        : []),
      ...(clipboardGroupReady
        ? [
            {
              label: ru.lg.ctxPasteGroupRoot,
              testId: 'lg-ctx-paste-group-root',
              onSelect: () => pasteGroupInto(null),
            },
          ]
        : []),
    ];
  }, [
    ctxMenu,
    project.architecture,
    domainSelection,
    clipboard,
    liveRects,
    setDomainsGroup,
    setGroupCollapsed,
    updateGroup,
    deleteGroup,
    reparentGroup,
    cutDomains,
    cutGroup,
    clearClipboard,
    toast,
  ]);

  // Автоматическая раскладка (v0.01.03, v0.01.07): слои по связям внутри
  // периметра, внешние системы по сторонам рамки (источники — слева,
  // приёмники — справа), зазоры — по измеренным габаритам узлов; свёрнутые
  // порты раскрываются (смена режима), вид — «вместить». Отмена — Ctrl+Z
  // (операция в истории).
  const handleAutoLayout = useCallback(() => {
    const architecture = useSkibStore.getState().project.architecture;
    // Измеренные габариты узлов канвы (v0.01.07): вертикальные зазоры и
    // ширины колонок учитывают фактическую высоту доменов с функциями.
    const sizes = new Map<string, { width: number; height: number }>();
    for (const node of getNodes()) {
      if (node.type !== 'domain') continue;
      sizes.set(node.id, {
        width: node.measured?.width ?? NODE_ESTIMATED_WIDTH,
        height: node.measured?.height ?? NODE_ESTIMATED_HEIGHT,
      });
    }
    const positions = computeAutoLayout(architecture, { sizes });
    if (positions.size === 0) return;
    const record: Record<string, { x: number; y: number }> = {};
    positions.forEach((position, id) => {
      record[id] = position;
    });
    applyAutoLayout(record);
    expandAllPorts();
    window.dispatchEvent(new CustomEvent('skib-fit-view'));
    toast({ title: ru.canvas.layoutApplied });
  }, [applyAutoLayout, expandAllPorts, toast, getNodes]);

  // Команда «Уплотнить» (v0.03.02i, спецификация 011): обобщённое уплотнение
  // периметра compactPerimeter — стягивание видимых юнитов (семьи ЛГ целиком,
  // несгруппированные ДБ) вверх/влево с многопроходным чередованием осей;
  // работает на любой диаграмме, не требует свёрнутых ЛГ. Одна операция
  // истории; плотный периметр — только сообщение, без записи в историю (AC-2).
  const handleCompactPerimeter = useCallback(() => {
    const changed = compactPerimeterNow(liveRects);
    toast({ title: changed ? ru.canvas.compactApplied : ru.canvas.compactNoop });
  }, [compactPerimeterNow, liveRects, toast]);

  // Delete удаляет выбранную стрелку (НФ-10) или выбранную ЛГ (Ф-73: ДБ
  // остаются, становятся несгруппированными); домены удаляются из инспектора (Ф-15).
  // Пакетные операции (v0.03.02a): Ctrl+X/C — вырезать выделенные ДБ
  // (мультивыбор) или выбранную ЛГ в буфер обмена; Ctrl+V — вставить:
  // ДБ — в выбранную ЛГ (без выбранной ЛГ — вне ЛГ), ЛГ — внутрь выбранной
  // ЛГ (вложенная ЛГ) или на верхний уровень. Физические клавиши
  // (event.code) — одинаково для русской и английской раскладок.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const view = useViewStore.getState();
      const store = useSkibStore.getState();
      if (event.key === 'Delete') {
        const current = store.selection;
        if (current?.kind === 'edge') {
          event.preventDefault();
          deleteEdge(current.id);
        } else if (current?.kind === 'group') {
          event.preventDefault();
          deleteGroup(current.id);
        }
        return;
      }
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.altKey || event.shiftKey) return;
      const groups = store.project.architecture.groups ?? [];
      const blockById = new Map(store.project.architecture.blocks.map((b) => [b.id, b]));
      if (event.code === 'KeyX' || event.code === 'KeyC') {
        // Вырезание ≡ копирование: перенос происходит при вставке.
        if (view.domainSelection.length > 0) {
          event.preventDefault();
          view.cutDomains(view.domainSelection);
          toast({ title: ru.lg.cutDoneBlocks(view.domainSelection.length) });
        } else if (store.selection?.kind === 'group') {
          const group = groups.find((g) => g.id === store.selection!.id);
          if (!group) return;
          event.preventDefault();
          view.cutGroup(group.id);
          toast({ title: ru.lg.cutDoneGroup(group.name) });
        }
        return;
      }
      if (event.code === 'KeyV') {
        const clipboard = view.clipboard;
        if (!clipboard) return;
        const targetGroupId = store.selection?.kind === 'group' ? store.selection.id : null;
        if (clipboard.kind === 'blocks') {
          const ids = clipboard.ids.filter(
            (id) => blockById.get(id) && !blockById.get(id)!.external,
          );
          if (ids.length === 0) {
            view.clearClipboard();
            toast({ title: ru.lg.pasteHintGone, variant: 'destructive' });
            return;
          }
          event.preventDefault();
          setDomainsGroup(ids, targetGroupId);
          view.clearClipboard();
          const name = targetGroupId ? groups.find((g) => g.id === targetGroupId)?.name ?? null : null;
          toast({ title: ru.lg.pastedBlocks(ids.length, name) });
          return;
        }
        event.preventDefault();
        const child = groups.find((g) => g.id === clipboard.id)?.name ?? clipboard.id;
        const ok = reparentGroup(clipboard.id, targetGroupId);
        if (ok) {
          view.clearClipboard();
          const parent = targetGroupId ? groups.find((g) => g.id === targetGroupId)?.name ?? null : null;
          toast({ title: ru.lg.pastedGroup(child, parent) });
        } else {
          const selfBlocked =
            targetGroupId !== null && groupSubtree(groups, clipboard.id).includes(targetGroupId);
          toast({
            title: selfBlocked ? ru.lg.pasteFailedSelf : ru.lg.pasteFailedDepth,
            variant: 'destructive',
          });
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [deleteEdge, deleteGroup, reparentGroup, setDomainsGroup, toast]);

  // Сброс карточки функции на канву (v0.01.06): на свободном месте сразу
  // создаётся новый домен безопасности с функцией внутри; на внутреннем
  // домене — обычное размещение (узел обрабатывает сам и гасит событие);
  // на внешней системе — подсказка. Разрешаем сброс только для карточек пула.
  const handleCanvasDragOver = useCallback(
    (event: DragEvent<HTMLElement>) => {
      if (!event.dataTransfer.types.includes('application/x-skib-function')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    },
    [],
  );

  const handleCanvasDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      const functionId = event.dataTransfer.getData('application/x-skib-function');
      if (!functionId) return;
      event.preventDefault();
      const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      // Узел под курсором: внутренний домен уже обработал размещение
      // (stopPropagation в DomainNode); внешняя система отклоняет сброс.
      for (const node of getNodes()) {
        if (node.id === '__perimeter') continue;
        const width = node.measured?.width ?? NODE_ESTIMATED_WIDTH;
        const height = node.measured?.height ?? NODE_ESTIMATED_HEIGHT;
        const inside =
          point.x >= node.position.x &&
          point.x <= node.position.x + width &&
          point.y >= node.position.y &&
          point.y <= node.position.y + height;
        if (!inside) continue;
        if ((node.data as DomainNodeData).external) {
          toast({ title: ru.canvas.dropExternalHint });
        }
        return;
      }
      const fn = useSkibStore
        .getState()
        .project.security.functions.find((f) => f.id === functionId);
      if (!fn) return;
      // Новый домен центрируется на точке сброса.
      const id = dropFunctionAsNewDomain(functionId, {
        x: point.x - NODE_ESTIMATED_WIDTH / 2,
        y: point.y - NODE_ESTIMATED_HEIGHT / 2,
      });
      if (id === null) {
        toast({ title: ru.errors.limitsDomains(MAX_DOMAINS), variant: 'destructive' });
        return;
      }
      toast({ title: ru.canvas.domainCreated(fn.name) });
    },
    [dropFunctionAsNewDomain, getNodes, screenToFlowPosition, toast],
  );

  return (
    <section
      className="relative min-w-0 flex-1"
      aria-label={ru.pool.dragHint}
      onDragOver={handleCanvasDragOver}
      onDrop={handleCanvasDrop}
    >
      <ReactFlow
        nodes={displayNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onSelectionChange={handleSelectionChange}
        onConnect={handleConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        connectionMode={ConnectionMode.Loose}
        onEdgesDelete={(deleted) => deleted.forEach((edge) => handleEdgeDelete(edge.id))}
        // Двойной клик по плашке/свёрнутому блоку ЛГ — переименование (Ф-70).
        // С v0.03.02a обработчик на уровне канвы: перетаскивание React Flow
        // захватывает указатель на второй клик пары, и dblclick доходит до
        // обёртки узла, а не до плашки.
        onNodeDoubleClick={(_, node) => {
          if (node.type === 'lgframe') {
            window.dispatchEvent(
              new CustomEvent('skib-lg-dialog', {
                detail: { mode: 'rename', groupId: node.id },
              }),
            );
          }
        }}
        onNodeClick={(_, node) => {
          if (node.id === '__perimeter') return;
          if (node.type === 'lgframe') {
            // Клик по плашке/свёрнутому блоку ЛГ — выбор группы (Ф-70);
            // мультивыбор ДБ сбрасывается, чтобы команды «ЛГ» не применялись к ДБ.
            setSelection({ kind: 'group', id: node.id });
            setDomainSelection([]);
            return;
          }
          setSelection({ kind: 'domain', id: node.id });
        }}
        onPaneClick={() => {
          setSelection(null);
          setDomainSelection([]);
        }}
        onNodeDragStart={handleNodeDragStart}
        onNodeDrag={handleNodeDrag}
        onNodeDragStop={handleNodeDragStop}
        onNodeContextMenu={(event, node) => {
          if (node.id === '__perimeter') return;
          event.preventDefault();
          // Мультивыбор ДБ (рамка выделения/Ctrl-клик, два и более) — меню
          // пакетных команд ДБ, выделение сохраняется (v0.03.02a). Обёртка
          // рамки ЛГ перехватывает правый клик в полосе отступа рамки
          // (draggable → pointer-events: all) — без этого ветвления пакетное
          // выделение сбрасывалось бы подменой меню группы (v0.03.02a).
          if (useViewStore.getState().domainSelection.length > 1) {
            setCtxMenu({ kind: 'domain', x: event.clientX, y: event.clientY });
            return;
          }
          if (node.type === 'lgframe') {
            setSelection({ kind: 'group', id: node.id });
            setDomainSelection([]);
            setCtxMenu({ kind: 'group', groupId: node.id, x: event.clientX, y: event.clientY });
            return;
          }
          // ДБ не в мультивыборе — выбираем только его (Ф-74).
          const selected = useViewStore.getState().domainSelection;
          if (!selected.includes(node.id)) {
            setDomainSelection([node.id]);
            setSelection({ kind: 'domain', id: node.id });
          }
          setCtxMenu({ kind: 'domain', x: event.clientX, y: event.clientY });
        }}
        onPaneContextMenu={(event) => {
          event.preventDefault();
          // Мультивыбор ДБ (рамка выделения/Ctrl-клик, два и более) — меню
          // пакетных команд ДБ, выделение сохраняется (v0.03.02a): правый клик
          // по канве внутри или вне рамок ЛГ не сбрасывает рамку выделения и
          // не подменяет пакетные команды менюшкой группы. Одиночное выделение
          // ведёт по-старому: меню рамки ЛГ или меню канвы.
          if (useViewStore.getState().domainSelection.length > 1) {
            setCtxMenu({ kind: 'domain', x: event.clientX, y: event.clientY });
            return;
          }
          const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
          // Правый клик внутри развёрнутой рамки — меню этой ЛГ (наименьший
          // содержащий прямоугольник); по свободному месту — меню канвы.
          let best: { id: string; area: number } | null = null;
          for (const [groupId, geometry] of frameGeometry) {
            if (geometry.collapsed) continue;
            const rect = geometry.rect;
            if (
              point.x >= rect.x &&
              point.x <= rect.x + rect.width &&
              point.y >= rect.y &&
              point.y <= rect.y + rect.height
            ) {
              const area = rect.width * rect.height;
              if (!best || area < best.area) best = { id: groupId, area };
            }
          }
          if (best) {
            setSelection({ kind: 'group', id: best.id });
            setDomainSelection([]);
            setCtxMenu({ kind: 'group', groupId: best.id, x: event.clientX, y: event.clientY });
          } else {
            setCtxMenu({ kind: 'pane', x: event.clientX, y: event.clientY });
          }
        }}
        // Правый клик по выделению рамкой (v0.03.02a): React Flow накрывает
        // выделенные узлы оверлеем переноса (.react-flow__nodesselection-rect),
        // и без этого обработчика событие не доходит ни до узла, ни до канвы —
        // открывается стандартное меню браузера. Меню домена с пакетными
        // командами применяется ко всему мультивыбору (viewStore.domainSelection).
        onSelectionContextMenu={(event) => {
          event.preventDefault();
          setCtxMenu({ kind: 'domain', x: event.clientX, y: event.clientY });
        }}
        onEdgeMouseEnter={(_, edge) => setHoverFocus({ kind: 'edge', id: edge.id })}
        onEdgeMouseLeave={() => setHoverFocus((current) => (current?.kind === 'edge' ? null : current))}
        onNodeMouseEnter={(_, node) => {
          if (node.id !== '__perimeter') setHoverFocus({ kind: 'node', id: node.id });
        }}
        onNodeMouseLeave={() => setHoverFocus((current) => (current?.kind === 'node' ? null : current))}
        // Вид канвы (v0.01.03): сохранённый пан/зум восстанавливается;
        // без сохранённого вида диаграмма открывается «вместить».
        defaultViewport={initialViewport ?? { x: 0, y: 0, zoom: 1 }}
        fitView={!initialViewport}
        fitViewOptions={{ padding: 0.12 }}
        onMoveEnd={(_, viewport) => saveViewport(viewport)}
        minZoom={MIN_CANVAS_ZOOM}
        maxZoom={MAX_CANVAS_ZOOM}
        proOptions={{ hideAttribution: true }}
        deleteKeyCode={null}
        // Режим рамки выделения (v0.03.02a): перетаскивание по канве выделяет
        // ДБ (частичное пересечение рамки достаточно); в обычном режиме рамка
        // доступна с Shift (selectionKeyCode по умолчанию).
        selectionOnDrag={boxSelect}
        panOnDrag={!boxSelect}
        selectionMode={SelectionMode.Partial}
        style={{ background: canvasBackgroundColor(theme) }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={18}
          size={1}
          color={canvasGridColor(theme)}
        />
        {/* Кнопки масштаба с видимыми иконками (v0.01.03): «+», «−», «вместить». */}
        <CanvasControls />
        {/* Фокус на домене по клику на строку таблицы ДВБ (v0.01.04). */}
        <FocusController />
        {/* Мини-навигатор слева снизу (v0.01.03, как в Archi): вся диаграмма
            целиком, перемещение и масштабирование по ней. */}
        <MiniMap
          position="bottom-left"
          pannable
          zoomable
          ariaLabel={ru.canvas.minimap}
          style={{
            width: 184,
            height: 132,
            backgroundColor: minimapBackgroundColor(theme),
          }}
          maskColor={minimapMaskColor(theme)}
          nodeColor={(node) => {
            if (node.id === '__perimeter') return 'transparent';
            if (node.type === 'lgframe') {
              // Свёрнутая ЛГ видна в мини-навигаторе цветом ЛГ; развёрнутая
              // рамка — прозрачна (не заслоняет ДБ).
              const lgData = node.data as GroupFrameNodeData;
              return lgData.collapsed || lgData.empty ? lgData.color : 'transparent';
            }
            const data = node.data as DomainNodeData;
            if (data.external) return data.externalTrusted ? TRUST_COLORS.green.border : TRUST_COLORS.red.border;
            if (data.trustClass === 'ddbpcd') return TRUST_COLORS.yellow.border;
            return data.trustClass === 'ddb' ? TRUST_COLORS.green.border : TRUST_COLORS.red.border;
          }}
          // Подсветка домена из таблицы ДВБ (v0.01.04) и краткая подсветка
          // критичных доменов цели (v0.01.09): голубой контур узла в
          // мини-навигаторе — как на самой диаграмме.
          nodeStrokeColor={(node) => {
            if (node.type === 'lgframe') return 'transparent';
            return node.id === highlightedDomainId || flashDomainIds?.has(node.id)
              ? HIGHLIGHT_COLOR
              : 'transparent';
          }}
          nodeStrokeWidth={highlightedDomainId || flashDomainIds ? 2 : 1}
        />
        {/* Кнопки вида канвы (v0.01.02–v0.01.03): стрелки, периметр, раскладка.
            max-width = ширина канвы: при узком окне кнопки переносятся на
            вторую строку вместо выхода под боковую панель (v0.02.02). */}
        <Panel position="top-left" className="flex max-w-[calc(100%-12px)] flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant={showEdges ? 'secondary' : 'outline'}
            className="h-8 bg-popover/95 shadow-sm"
            data-testid="toggle-edges"
            aria-pressed={showEdges}
            title={showEdges ? ru.canvas.edgesShownTitle : ru.canvas.edgesHiddenTitle}
            onClick={toggleShowEdges}
          >
            <Waypoints className="mr-1 h-3.5 w-3.5" aria-hidden />
            {ru.canvas.labelEdges}
          </Button>
          <Button
            size="sm"
            variant={focusInternal ? 'secondary' : 'outline'}
            className="h-8 bg-popover/95 shadow-sm"
            data-testid="focus-internal"
            aria-pressed={focusInternal}
            title={focusInternal ? ru.canvas.focusOnTitle : ru.canvas.focusOffTitle}
            onClick={toggleFocusInternal}
          >
            <Crosshair className="mr-1 h-3.5 w-3.5" aria-hidden />
            {ru.canvas.labelFocus}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 bg-popover/95 shadow-sm"
            data-testid="auto-layout"
            title={ru.canvas.layoutTitle}
            onClick={handleAutoLayout}
          >
            <Network className="mr-1 h-3.5 w-3.5" aria-hidden />
            {ru.canvas.labelLayout}
          </Button>
          {/* Команда «Уплотнить» (v0.03.02i, спецификация 011): стягивание
              видимых юнитов вверх/влево на любой диаграмме; одна операция
              истории; пустоты нет — сообщение без записи в историю. */}
          <Button
            size="sm"
            variant="outline"
            className="h-8 bg-popover/95 shadow-sm"
            data-testid="compact-perimeter"
            title={ru.canvas.compactTitle}
            onClick={handleCompactPerimeter}
          >
            <Shrink className="mr-1 h-3.5 w-3.5" aria-hidden />
            {ru.canvas.labelCompactPerimeter}
          </Button>
          {/* Свернуть/развернуть все ЛГ на канве (v0.03.01h, Ф-72):
              одна операция истории, накрывает вложенные ЛГ; уплотнение
              периметра при свёртывании — по флагу «Уплотнение» (v0.03.02a). */}
          <Button
            size="sm"
            variant="outline"
            className="h-8 bg-popover/95 shadow-sm"
            data-testid="lg-collapse-all-canvas"
            disabled={lgGroupCount === 0}
            title={ru.canvas.lgCollapseAllTitle}
            onClick={() =>
              setAllGroupsCollapsed(true, {
                compact: useViewStore.getState().compactOnCollapse,
              })
            }
          >
            <ChevronsDownUp className="mr-1 h-3.5 w-3.5" aria-hidden />
            {ru.canvas.labelLgCollapse}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 bg-popover/95 shadow-sm"
            data-testid="lg-expand-all-canvas"
            disabled={lgGroupCount === 0}
            title={ru.canvas.lgExpandAllTitle}
            onClick={() => setAllGroupsCollapsed(false)}
          >
            <ChevronsUpDown className="mr-1 h-3.5 w-3.5" aria-hidden />
            {ru.canvas.labelLgExpand}
          </Button>
          {/* Уплотнение периметра при свёртывании ЛГ (v0.03.02a): включено —
              видимые ДБ стягиваются в освободившиеся пустоты (площадь меньше,
              ручное размещение сбрасывается); выключено (по умолчанию) —
              свёртывание только скрывает членов, позиции сохраняются. */}
          <Button
            size="sm"
            variant={compactOnCollapse ? 'secondary' : 'outline'}
            className="h-8 bg-popover/95 shadow-sm"
            data-testid="toggle-compact-on-collapse"
            aria-pressed={compactOnCollapse}
            title={compactOnCollapse ? ru.canvas.compactOnTitle : ru.canvas.compactOffTitle}
            onClick={toggleCompactOnCollapse}
          >
            <Shrink className="mr-1 h-3.5 w-3.5" aria-hidden />
            {ru.canvas.labelCompact}
          </Button>
          <Button
            size="sm"
            variant={boxSelect ? 'secondary' : 'outline'}
            className="h-8 bg-popover/95 shadow-sm"
            data-testid="toggle-box-select"
            aria-pressed={boxSelect}
            title={boxSelect ? ru.canvas.boxSelectOnTitle : ru.canvas.boxSelectOffTitle}
            onClick={toggleBoxSelect}
          >
            <BoxSelect className="mr-1 h-3.5 w-3.5" aria-hidden />
            {ru.canvas.labelBoxSelect}
          </Button>
          <Button
            size="sm"
            variant={sizeMode !== 'off' ? 'secondary' : 'outline'}
            className="h-8 bg-popover/95 shadow-sm"
            data-testid="toggle-size-mode"
            aria-pressed={sizeMode !== 'off'}
            title={
              sizeMode === 'cost'
                ? ru.canvas.sizeCostTitle
                : sizeMode === 'block'
                  ? ru.canvas.sizeBlockTitle
                  : ru.canvas.sizeOffTitle
            }
            onClick={cycleSizeMode}
          >
            <Scaling className="mr-1 h-3.5 w-3.5" aria-hidden />
            {ru.canvas.labelSize}: {ru.canvas.sizeModeLabel(sizeMode)}
          </Button>
          {/* Add-контрол создания элементов из канвы (v0.03.02k, спецификация
              014, Issue #27): одна компактная кнопка «+» в панели команд канвы,
              типы — только в меню (AC-2); переиспользует существующие команды
              создания и конвенции позиций тулбара «Правка» (ФТ-2…ФТ-4).
              Меню — CanvasContextMenu: клавиатура (Enter открывает, автофокус
              первого пункта, Tab — навигация), Escape и клик вне закрывают,
              закрытие после выбора (AC-6); в режиме ДП контрол недоступен
              вместе с канвой (ФТ-7). */}
          <Button
            size="sm"
            variant="outline"
            className="h-8 w-8 shrink-0 bg-popover/95 px-0 shadow-sm"
            data-testid="canvas-add"
            title={ru.canvas.addMenuTitle}
            aria-label={ru.canvas.addMenuTitle}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              setAddMenu({ x: rect.left, y: rect.bottom + 4 });
            }}
          >
            <Plus className="h-4 w-4" aria-hidden />
          </Button>
        </Panel>
      </ReactFlow>
      {/* Контекстное меню канвы (v0.02.03): команды ЛГ для домена, рамки, канвы. */}
      {ctxMenu && (
        <CanvasContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          entries={ctxEntries}
          onClose={() => setCtxMenu(null)}
        />
      )}
      {/* Меню Add-контрола (v0.03.02k, спецификация 014): типы создаваемых
          элементов; autoFocus — фокус на первом пункте при клавиатурном
          открытии; закрытие — выбор пункта, Escape, клик вне (AC-6). */}
      {addMenu && (
        <CanvasContextMenu
          x={addMenu.x}
          y={addMenu.y}
          autoFocus
          entries={[
            {
              label: ru.canvas.addDomain,
              testId: 'canvas-add-domain',
              onSelect: () => addDomain({ x: 200, y: 160 }),
            },
            {
              label: ru.canvas.addExternal,
              testId: 'canvas-add-external',
              onSelect: handleCanvasAddExternal,
            },
            {
              label: ru.canvas.addLg,
              testId: 'canvas-add-lg',
              onSelect: () =>
                window.dispatchEvent(
                  new CustomEvent(LG_DIALOG_EVENT, {
                    detail: { mode: 'create', memberIds: [] },
                  }),
                ),
            },
          ]}
          onClose={() => setAddMenu(null)}
        />
      )}
      {project.architecture.blocks.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-md border border-border bg-popover/95 px-6 py-4 text-sm text-muted-foreground">
            {ru.canvas.empty}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Канва внутри ReactFlowProvider (v0.01.06): обработчику сброса карточки
 * на свободное место нужен useReactFlow (screenToFlowPosition) — он действует
 * только внутри провайдера. FocusController внутри ReactFlow сохраняет
 * прежнее поведение.
 */
export function Canvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
