'use client';

/**
 * Компоновка окна — раздел 5.1 ТЗ v0.01.01: верхняя панель (48 px),
 * левая панель (пул карточек + цели безопасности), канва, правая панель
 * (инспектор + панель расчёта и статуса укрупнённым шрифтом). Ширины боковых
 * панелей раздвижные (v0.01.05): react-resizable-panels с запоминанием
 * ширин в localStorage (autoSaveId «skib-lab-panels-v1», диапазон 16–36 %).
 * v0.01.06: высота области «Расчёт и статус системы» под инспектором
 * изменяема по вертикали (вложенная вертикальная группа с запоминанием
 * «skib-lab-summary-v1») — для больших примеров область можно вытянуть вверх.
 * v0.01.10: высота области «Цели безопасности» в левой панели изменяема
 * по вертикали (вложенная вертикальная группа с запоминанием
 * «skib-lab-goals-v1») — пропорции пула и списка целей настраиваются.
 * v0.03.02r (Issue #56): геометрия секций Пул/Цели управляется setLayout
 * группы («skib-lab-goals-v3») через чистые функции sectionLayout.ts —
 * императивные collapse()/expand() панелей застревали на minSize и
 * оставляли пустоту под заголовком (см. комментарий у applySectionState).
 * Оркестрирует импорт/экспорт файлов, подтверждения замен (Ф-1, Ф-4, Ф-5,
 * Ф-23), горячие клавиши (НФ-10) и диалог декомпозиции (Ф-16).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import type { ImperativePanelGroupHandle, ImperativePanelHandle } from 'react-resizable-panels';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useSkibStore } from '../store/projectStore';
import { MAX_FILE_SIZE, MAX_SEQUENCES } from '../engine/types';
import type { Architecture, Project, SecuritySpec, SequenceDiagram } from '../engine/types';
import { frameBounds } from '../engine/trust';
import { validateProject } from '../engine/audit';
import { validateEstimates, findingsToMessages } from '../engine/calibrate';
import {
  parseArchitectureYaml,
  parseSecurityYaml,
  parseStateYaml,
  parsePlantUml,
  serializeArchitectureYaml,
  serializePuml,
  serializeStateYaml,
  parseSequencesYaml,
  serializeSequencesYaml,
  parseSeqPlantUmlAll,
  serializeSeqPuml,
  serializeSeqPumlAll,
} from '../io';
import { DEMO_ARCHITECTURE_YAML as ROBOT_ARCH, DEMO_SECURITY_YAML as ROBOT_SECURITY } from '../samples/robot/content';
import {
  DEMO_ARCHITECTURE_YAML as VESSEL_ARCH,
  DEMO_SECURITY_YAML as VESSEL_SECURITY,
  DEMO_SEQUENCES_YAML as VESSEL_SEQUENCES,
} from '../samples/vessel/content';
import {
  DEMO_ARCHITECTURE_YAML as REFINERY_ARCH,
  DEMO_SECURITY_YAML as REFINERY_SECURITY,
  DEMO_SEQUENCES_YAML as REFINERY_SEQUENCES,
} from '../samples/refinery/content';
import {
  DEMO_ARCHITECTURE_YAML as REFINERY_OPT_ARCH,
  DEMO_ASSIGNMENTS as REFINERY_OPT_ASSIGNMENTS,
  DEMO_SEQUENCES_YAML as REFINERY_OPT_SEQUENCES,
} from '../samples/refinery-optimized/content';
import {
  DEMO_ARCHITECTURE_YAML as VESSEL_OPT_ARCH,
  DEMO_ASSIGNMENTS as VESSEL_OPT_ASSIGNMENTS,
  DEMO_SECURITY_YAML as VESSEL_OPT_SECURITY,
  DEMO_SEQUENCES_YAML as VESSEL_OPT_SEQUENCES,
} from '../samples/vessel-optimized/content';
import { TopBar, type ValidationStatus } from './TopBar';
import {
  collapseSectionLayout,
  expandSectionLayout,
  SECTION_DEFAULT_SIZE,
  type LeftLayout,
  type SectionPanelId,
} from './sectionLayout';
import { PoolPanel } from './PoolPanel';
import { GoalsPanel } from './GoalsPanel';
import { Canvas } from './Canvas';
import { InspectorPanel } from './InspectorPanel';
import { SummaryPanel } from './SummaryPanel';
import { DvbPanel } from './DvbPanel';
import { AdvisorPanel } from './AdvisorPanel';
import { DecomposeDialog } from './DecomposeDialog';
import { GroupDialog, LG_DIALOG_EVENT, type LgDialogRequest } from './GroupDialog';
import { ValidationPanel } from './ValidationPanel';
import { HelpDialog } from './HelpDialog';
import { SeqLeftPanel } from './sequence/SeqLeftPanel';
import { SeqCanvas } from './sequence/SeqCanvas';
import { SeqRightPanel } from './sequence/SeqRightPanel';
import { useViewStore } from '../store/viewStore';
import { useAppearanceStore } from '../store/appearanceStore';
import { AutoHidePanel } from './AutoHidePanel';
import { ru } from '../i18n/ru';

type DemoKind = 'robot' | 'vessel' | 'vessel-optimized' | 'refinery' | 'refinery-optimized';

type PendingAction =
  | { kind: 'architecture'; model: Architecture; warnings: import('../engine/types').ImportMessage[]; file: string }
  | { kind: 'state'; project: Project; warnings: import('../engine/types').ImportMessage[]; file: string }
  | { kind: 'demo'; demo: DemoKind }
  | { kind: 'reset' };

/** Демо-комплекты примеров 14.4 ТЗ v0.01.01; третий (v0.03.02d) — судно
 *  после переработки ДАП по честной семантике forceTrusted и советам
 *  советника: загружается СРАЗУ с размещениями функций (10/10) и четырьмя
 *  ДП, покрывающими каждое взаимодействие ДАП, чтобы показать итоговую
 *  стоимость, картину доверия и прохождение обеих проверок (ДАП и ДП↔ДАП). */
const DEMOS: Record<
  DemoKind,
  {
    architecture: string;
    security: string;
    assignments?: ReadonlyArray<{ function: string; block: string }>;
    sequences?: string;
  }
> = {
  robot: { architecture: ROBOT_ARCH, security: ROBOT_SECURITY },
  vessel: { architecture: VESSEL_ARCH, security: VESSEL_SECURITY, sequences: VESSEL_SEQUENCES },
  'vessel-optimized': {
    architecture: VESSEL_OPT_ARCH,
    security: VESSEL_OPT_SECURITY,
    assignments: VESSEL_OPT_ASSIGNMENTS,
    sequences: VESSEL_OPT_SEQUENCES,
  },
  refinery: { architecture: REFINERY_ARCH, security: REFINERY_SECURITY, sequences: REFINERY_SEQUENCES },
  'refinery-optimized': {
    architecture: REFINERY_OPT_ARCH,
    security: REFINERY_SECURITY,
    assignments: REFINERY_OPT_ASSIGNMENTS,
    sequences: REFINERY_OPT_SEQUENCES,
  },
};

export function ToolApp() {
  const hydrate = useSkibStore((s) => s.hydrate);
  const hydrated = useSkibStore((s) => s.hydrated);
  const project = useSkibStore((s) => s.project);
  const past = useSkibStore((s) => s.past);
  const future = useSkibStore((s) => s.future);
  const validation = useSkibStore((s) => s.validation);
  const loadArchitecture = useSkibStore((s) => s.loadArchitecture);
  const loadSecurity = useSkibStore((s) => s.loadSecurity);
  const loadState = useSkibStore((s) => s.loadState);
  const addDomain = useSkibStore((s) => s.addDomain);
  const addExternalDomain = useSkibStore((s) => s.addExternalDomain);
  const resetProject = useSkibStore((s) => s.resetProject);
  const undo = useSkibStore((s) => s.undo);
  const redo = useSkibStore((s) => s.redo);
  const setValidation = useSkibStore((s) => s.setValidation);
  const replaceSequences = useSkibStore((s) => s.replaceSequences);
  const addSequenceFromPuml = useSkibStore((s) => s.addSequenceFromPuml);
  const addSequencesFromPuml = useSkibStore((s) => s.addSequencesFromPuml);
  const mode = useViewStore((s) => s.mode);
  const setMode = useViewStore((s) => s.setMode);
  const seqColorsFromDap = useViewStore((s) => s.seqColorsFromDap);
  const toggleSeqColors = useViewStore((s) => s.toggleSeqColors);
  const activeSequenceId = useViewStore((s) => s.activeSequenceId);
  const setActiveSequence = useViewStore((s) => s.setActiveSequence);
  const hydrateAppearance = useAppearanceStore((s) => s.hydrate);
  const { toast } = useToast();

  const panelLeftRef = useRef<ImperativePanelHandle | null>(null);
  const panelRightRef = useRef<ImperativePanelHandle | null>(null);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  // Сворачиваемые секции Пул/Цели (015, v0.03.02p, ревью PR #40): секция и
  // её resizable-область в вертикальной группе левой панели — одно целое.
  // Синк в обе стороны: toggle секции меняет геометрию группы через
  // setLayout (чистые функции sectionLayout.ts); перетаскивание
  // разделителя до упора сворачивает панель — секция следует за ней
  // (onCollapse/onExpand → appearanceStore.setSection).
  //
  // Issue #56 (v0.03.02r): почему setLayout вместо императивных
  // collapse()/expand() панелей. expand() разворачивает панель только на
  // размер, записанный движком при imperative collapse(); после
  // сворачивания перетаскиванием записи нет, и разворот toggle-ом
  // становился no-op — секция «expanded», панель застряла на minSize
  // (замер: Goals 46px = 8% при data-state="expanded"). Кроме того,
  // средняя панель группы в паре пивотов связана только с поглотителем:
  // при maxSize={80} ей не хватало места дойти до collapsedSize, и
  // комбинация Pool−/Goals− застывала как [10, 10, 80% пустоты] — то,
  // что видел владелец («Goals ~20% высоты, таблица скроллится внутри»).
  const poolSectionCollapsed = useAppearanceStore((s) => s.collapsedSections.includes('pool'));
  const goalsSectionCollapsed = useAppearanceStore((s) => s.collapsedSections.includes('goals'));
  const setSection = useAppearanceStore((s) => s.setSection);
  const poolSectionPanelRef = useRef<ImperativePanelHandle | null>(null);
  const goalsSectionPanelRef = useRef<ImperativePanelHandle | null>(null);
  const leftSectionsGroupRef = useRef<ImperativePanelGroupHandle | null>(null);

  // Первый onCollapse/onExpand после монтирования — уведомление библиотеки
  // о начальной укладке (не действие пользователя); его пропуск не даёт
  // затереть hydrated-состояние секций из appearanceStore.
  const sectionPanelCallbacksArmed = useRef({ pool: false, goals: false });
  const handleSectionPanelCollapse = (id: 'pool' | 'goals') => {
    if (!sectionPanelCallbacksArmed.current[id]) {
      sectionPanelCallbacksArmed.current[id] = true;
      return;
    }
    setSection(id, true);
  };
  const handleSectionPanelExpand = (id: 'pool' | 'goals') => {
    if (!sectionPanelCallbacksArmed.current[id]) {
      sectionPanelCallbacksArmed.current[id] = true;
      return;
    }
    setSection(id, false);
  };

  // Применение состояния секции к геометрии группы (Issue #56). Идемпотентно:
  // свёрнутая секция — collapsedSize, место уходит соседу (или поглотителю,
  // когда сосед тоже свёрнут); развёрнутая — дефолтный размер 52/48,
  // недостающее берётся у поглотителя и соседа, поглотитель под развёрнутой
  // секцией всегда пуст. Вызовы после монтирования согласуют
  // hydrated-состояние store с восстановленной из localStorage геометрией.
  const applySectionState = useCallback((id: SectionPanelId, collapsed: boolean) => {
    const group = leftSectionsGroupRef.current;
    if (!group) return;
    const layout = group.getLayout();
    if (layout.length !== 3) return;
    if (collapsed) {
      group.setLayout(collapseSectionLayout(layout as LeftLayout, id));
    } else {
      group.setLayout(expandSectionLayout(layout as LeftLayout, id, SECTION_DEFAULT_SIZE[id]));
    }
  }, []);

  useEffect(() => {
    applySectionState('pool', poolSectionCollapsed);
  }, [applySectionState, poolSectionCollapsed]);

  useEffect(() => {
    applySectionState('goals', goalsSectionCollapsed);
  }, [applySectionState, goalsSectionCollapsed]);

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [decomposeBlockId, setDecomposeBlockId] = useState<string | null>(null);
  // Диалог логической группы (v0.02.03, Ф-70): создание/переименование —
  // событие skib-lg-dialog из канвы, тулбара «Правка» и инспектора.
  const [lgDialog, setLgDialog] = useState<LgDialogRequest | null>(null);
  // Диалог краткой справки по интерфейсу (v0.01.02).
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    hydrate();
    // Настройки оформления (раскладка тулбаров, автоскрытие) — v0.02.02.
    hydrateAppearance();
  }, [hydrate, hydrateAppearance]);

  // Диалог декомпозиции открывается кнопкой на узле канвы (Ф-12).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setDecomposeBlockId(detail);
    };
    window.addEventListener('skib-decompose', handler);
    return () => window.removeEventListener('skib-decompose', handler);
  }, []);

  // Диалог ЛГ открывается из канвы, тулбара «Правка» и инспектора (Ф-70).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<LgDialogRequest>).detail;
      if (detail) setLgDialog(detail);
    };
    window.addEventListener(LG_DIALOG_EVENT, handler);
    return () => window.removeEventListener(LG_DIALOG_EVENT, handler);
  }, []);

  // Горячие клавиши: Ctrl+Z — отмена, Ctrl+Y — повтор (НФ-10).
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      event.preventDefault();
      if (key === 'z') undo();
      else redo();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo]);

  const isEmpty = project.architecture.blocks.length === 0 && project.security.functions.length === 0;
  const hasEdits = project.assignments.length > 0 || past.length > 0;

  const validationStatus: ValidationStatus = useMemo(() => {
    if (!validation) return 'clean';
    if (validation.errors.length > 0) return 'errors';
    if (validation.warnings.length > 0) return 'warnings';
    return 'clean';
  }, [validation]);

  /** Скачивание файла средствами браузера (Ф-24). */
  const download = useCallback((name: string, content: string) => {
    const blob = new Blob([content], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  }, []);

  const readText = useCallback(async (file: File): Promise<string | null> => {
    if (file.size > MAX_FILE_SIZE) {
      toast({ title: ru.errors.fileTooLarge('5 МБ'), variant: 'destructive' });
      return null;
    }
    return await file.text();
  }, [toast]);

  /** Применение разобранной архитектуры с каскадом ДП и W-009 (5.6 v0.02.01). */
  const applyArchitecture = useCallback(
    (model: Architecture, file: string, warnings: import('../engine/types').ImportMessage[]) => {
      const cascade = loadArchitecture(model, file);
      const allWarnings = [...warnings];
      if (cascade.removedLifelines > 0 || cascade.removedArrows > 0) {
        allWarnings.push({
          code: 'W-009',
          message: ru.seq.w009Info(cascade.removedLifelines, cascade.removedArrows),
        });
      }
      setValidation({ errors: [], warnings: allWarnings, file });
    },
    [loadArchitecture, setValidation],
  );

  const handleImportArchitecture = useCallback(
    async (file: File) => {
      const text = await readText(file);
      if (text === null) return;
      const result = parseArchitectureYaml(text);
      if (result.errors.length > 0) {
        setValidation({ errors: result.errors, warnings: result.warnings, file: file.name });
        return;
      }
      if (isEmpty || !hasEdits) {
        applyArchitecture(result.model!, file.name, result.warnings);
      } else {
        setPending({ kind: 'architecture', model: result.model!, warnings: result.warnings, file: file.name });
      }
    },
    [applyArchitecture, hasEdits, isEmpty, readText, setValidation],
  );

  const handleImportPuml = useCallback(
    async (file: File) => {
      const text = await readText(file);
      if (text === null) return;
      const result = parsePlantUml(text);
      if (result.errors.length > 0) {
        setValidation({ errors: result.errors, warnings: result.warnings, file: file.name });
        return;
      }
      if (isEmpty || !hasEdits) {
        applyArchitecture(result.model!, file.name, result.warnings);
      } else {
        setPending({ kind: 'architecture', model: result.model!, warnings: result.warnings, file: file.name });
      }
    },
    [applyArchitecture, hasEdits, isEmpty, readText, setValidation],
  );

  /** Ф-2: загрузка security.yaml без подтверждения, совместимые размещения сохраняются. */
  const handleImportSecurity = useCallback(
    async (file: File) => {
      const text = await readText(file);
      if (text === null) return;
      const result = parseSecurityYaml(text);
      if (result.errors.length > 0) {
        setValidation({ errors: result.errors, warnings: result.warnings, file: file.name });
        return;
      }
      loadSecurity(result.model!, file.name);
      setValidation({ errors: [], warnings: result.warnings, file: file.name });
    },
    [loadSecurity, readText, setValidation],
  );

  const handleImportState = useCallback(
    async (file: File) => {
      const text = await readText(file);
      if (text === null) return;
      const result = parseStateYaml(text);
      if (result.errors.length > 0) {
        setValidation({ errors: result.errors, warnings: result.warnings, file: file.name });
        return;
      }
      // Ф-4/Ф-25: замена выполняется целиком после подтверждения.
      if (isEmpty) {
        loadState(result.model!);
        setValidation({ errors: [], warnings: result.warnings, file: file.name });
      } else {
        setPending({ kind: 'state', project: result.model!, warnings: result.warnings, file: file.name });
      }
    },
    [isEmpty, loadState, readText, setValidation],
  );

  /** Ф-5: демо-проект одной командой; без подтверждения, если проект пуст.
   *  v0.02.01: пример судна включает образцы ДП из src/samples/vessel/sequences.yaml (9.1);
   *  v0.03.02d: пример 3 — свои ДП под переработанную ДАП (vessel-optimized/sequences.yaml). */
  const loadDemoProject = useCallback(
    (kind: DemoKind) => {
      const demo = DEMOS[kind];
      const arch = parseArchitectureYaml(demo.architecture);
      const security = parseSecurityYaml(demo.security);
      if (arch.errors.length > 0 || security.errors.length > 0) {
        // Демо-комплект встроен и валиден; ветка недостижима, но безопасна.
        setValidation({
          errors: [...arch.errors, ...security.errors],
          warnings: [],
          file: kind,
        });
        return;
      }
      let sequences: SequenceDiagram[] = [];
      let sequenceErrors: import('../engine/types').ImportMessage[] = [];
      let sequenceWarnings: import('../engine/types').ImportMessage[] = [];
      if (demo.sequences) {
        const seq = parseSequencesYaml(demo.sequences, arch.model!.blocks);
        sequenceErrors = seq.errors;
        sequenceWarnings = seq.warnings;
        if (seq.errors.length === 0 && seq.model) {
          sequences = seq.model;
        }
      }
      const demoSource: Record<DemoKind, string> = {
        robot: ru.topBar.demoRobot,
        vessel: ru.topBar.demoVessel,
        'vessel-optimized': ru.topBar.demoVesselOptimized,
        refinery: ru.topBar.demoRefinery,
        'refinery-optimized': ru.topBar.demoRefineryOptimized,
      };
      loadState({
        architecture: arch.model!,
        security: security.model!,
        // Третий пример несёт готовые размещения (итог оптимизации); в
        // примерах 1–2 размещения пусты — это шаг 1 для студента (Ф-5).
        assignments: demo.assignments ? [...demo.assignments] : [],
        meta: { source: demoSource[kind] },
        sequences,
      });
      // При загрузке примера заранее выбираем первую ДП: после переключения
      // в режим ДП пользователь сразу видит её, а не пустую канву.
      setActiveSequence(sequences[0]?.id ?? null);
      // Ошибки разбора ДП нельзя молча терять: показываем их в общей панели.
      setValidation({
        errors: sequenceErrors,
        warnings: [...arch.warnings, ...security.warnings, ...sequenceWarnings],
        file: kind,
      });
    },
    [loadState, setActiveSequence, setValidation],
  );

  const handleDemo = useCallback(
    (kind: DemoKind) => {
      if (isEmpty) {
        loadDemoProject(kind);
      } else {
        setPending({ kind: 'demo', demo: kind });
      }
    },
    [isEmpty, loadDemoProject],
  );

  /** «+ Внешняя система»: позиция по умолчанию — справа за рамкой периметра (3.5). */
  const handleAddExternal = useCallback(() => {
    const frame = frameBounds(useSkibStore.getState().project.architecture);
    const position = frame
      ? { x: frame.x + frame.width + 80, y: frame.y + 40 }
      : { x: 200, y: 160 };
    addExternalDomain(position);
  }, [addExternalDomain]);

  const handleExport = useCallback(
    (kind: 'architecture' | 'puml' | 'state') => {
      if (kind === 'architecture') {
        download('architecture.yaml', serializeArchitectureYaml(project.architecture));
      } else if (kind === 'puml') {
        download('architecture.puml', serializePuml(project.architecture));
      } else {
        download(
          'state.yaml',
          serializeStateYaml({
            ...project,
            meta: { ...project.meta, savedAt: new Date().toISOString() },
          }),
        );
      }
    },
    [download, project],
  );

  /* ---- Импорт/экспорт ДП (7.1–7.2, П-8) ---- */

  /** «Импорт YAML»: sequences.yaml заменяет все ДП проекта (одна операция истории). */
  const handleImportSequencesYaml = useCallback(
    async (file: File) => {
      const text = await readText(file);
      if (text === null) return;
      const result = parseSequencesYaml(text, project.architecture.blocks);
      if (result.errors.length > 0) {
        setValidation({ errors: result.errors, warnings: result.warnings, file: file.name });
        return;
      }
      replaceSequences(result.model ?? []);
      if (result.model && result.model.length > 0) {
        setActiveSequence(result.model[0].id);
      }
      setValidation({ errors: [], warnings: result.warnings, file: file.name });
    },
    [project.architecture.blocks, readText, replaceSequences, setActiveSequence, setValidation],
  );

  /** «Импорт PlantUML»: одна или несколько ДП из файла (v0.03.01e —
   *  многодиаграммный файл добавляется целиком, одна операция истории);
   *  имя ДП берётся из title, иначе «Импортированная ДП». */
  const handleImportSeqPuml = useCallback(
    async (file: File) => {
      const text = await readText(file);
      if (text === null) return;
      const result = parseSeqPlantUmlAll(text, project.architecture.blocks);
      if (result.errors.length > 0) {
        setValidation({ errors: result.errors, warnings: result.warnings, file: file.name });
        return;
      }
      const models = result.model!;
      const baseName = ru.seq.importedPumlName;
      const diagrams = models.map((m) => ({
        id: '',
        name: m.name ?? baseName,
        lifelines: m.lifelines,
        arrows: m.arrows,
        blocks: m.blocks,
      }));
      if (diagrams.length === 1) {
        const created = addSequenceFromPuml(diagrams[0]);
        if (!created) {
          toast({ title: ru.seq.limitSequences(MAX_SEQUENCES), variant: 'destructive' });
          return;
        }
        setActiveSequence(created);
      } else {
        const created = addSequencesFromPuml(diagrams);
        if (created === null) {
          toast({ title: ru.seq.limitSequences(MAX_SEQUENCES), variant: 'destructive' });
          return;
        }
        if (created.length > 0) setActiveSequence(created[created.length - 1]);
        toast({ title: ru.seq.pumlImported(created.length) });
      }
      setValidation({ errors: [], warnings: result.warnings, file: file.name });
    },
    [addSequenceFromPuml, addSequencesFromPuml, project.architecture.blocks, readText, setActiveSequence, setValidation, toast],
  );

  /** «Экспорт YAML»: все ДП проекта в sequences.yaml (Ф-52). */
  const handleExportSequencesYaml = useCallback(() => {
    download(
      'sequences.yaml',
      serializeSequencesYaml(project.sequences ?? [], project.architecture.blocks),
    );
  }, [download, project.architecture.blocks, project.sequences]);

  /** «Экспорт PlantUML»: выбранная ДП в <имя ДП>.puml (Ф-53); имя ДП
   *  пишется в title и восстанавливается при импорте (v0.03.01e). */
  const handleExportSeqPuml = useCallback(() => {
    const sequences = project.sequences ?? [];
    const active = sequences.find((s) => s.id === activeSequenceId) ?? sequences[0];
    if (!active) {
      toast({ title: ru.seq.noSequenceSelected });
      return;
    }
    download(`${active.name}.puml`, serializeSeqPuml(active, project.architecture.blocks));
  }, [activeSequenceId, download, project.architecture.blocks, project.sequences, toast]);

  /** «Экспорт PlantUML (все ДП)» (v0.03.01e): все ДП проекта одним
   *  файлом sequences.puml — несколько склеенных диаграмм
   *  @startuml…@enduml; импортируется обратно целиком. */
  const handleExportSeqPumlAll = useCallback(() => {
    const sequences = project.sequences ?? [];
    if (sequences.length === 0) {
      toast({ title: ru.seq.noSequenceSelected });
      return;
    }
    download('sequences.puml', serializeSeqPumlAll(sequences, project.architecture.blocks));
  }, [download, project.architecture.blocks, project.sequences, toast]);

  const handleReset = useCallback(() => {
    if (isEmpty) {
      resetProject();
    } else {
      setPending({ kind: 'reset' });
    }
  }, [isEmpty, resetProject]);

  /** Проверка диаграммы (v0.01.08): трассировка «цель → функция → домен»
   *  по текущему состоянию; v0.03.02b — плюс правила калибровки оценок
   *  доверенных доменов (engine/calibrate.ts, W-021…W-026); чисто — тост,
   *  иначе панель валидации. */
  const handleCheckDiagram = useCallback(() => {
    const state = useSkibStore.getState().project;
    const messages = [
      ...validateProject(state),
      ...findingsToMessages(validateEstimates(state)),
    ];
    const errors = messages.filter((message) => message.code.startsWith('E-'));
    const warnings = messages.filter((message) => message.code.startsWith('W-'));
    if (errors.length === 0 && warnings.length === 0) {
      toast({ title: ru.topBar.checkClean });
      return;
    }
    setValidation({ errors, warnings, context: 'diagram' });
  }, [setValidation, toast]);

  const confirmPending = useCallback(() => {
    if (!pending) return;
    if (pending.kind === 'architecture') {
      applyArchitecture(pending.model, pending.file, pending.warnings);
    } else if (pending.kind === 'state') {
      loadState(pending.project);
      setValidation({ errors: [], warnings: pending.warnings, file: pending.file });
    } else if (pending.kind === 'demo') {
      loadDemoProject(pending.demo);
    } else if (pending.kind === 'reset') {
      resetProject();
    }
    setPending(null);
  }, [applyArchitecture, loadState, loadDemoProject, pending, resetProject, setValidation]);

  const pendingMessage = useMemo(() => {
    if (!pending) return '';
    if (pending.kind === 'architecture') return ru.dialogs.confirmReplaceArchitecture;
    if (pending.kind === 'state') return ru.dialogs.confirmReplaceState;
    if (pending.kind === 'demo') {
      if (pending.demo === 'robot') return ru.dialogs.confirmDemoRobot;
      if (pending.demo === 'vessel') return ru.dialogs.confirmDemoVessel;
      return ru.dialogs.confirmDemoVesselOptimized;
    }
    return ru.dialogs.confirmReset;
  }, [pending]);

  const pendingTitle = useMemo(() => {
    if (!pending) return '';
    if (pending.kind === 'architecture') return ru.dialogs.confirmReplaceTitle;
    if (pending.kind === 'state') return ru.dialogs.confirmStateTitle;
    if (pending.kind === 'demo') return ru.dialogs.confirmDemoTitle;
    return ru.dialogs.confirmResetTitle;
  }, [pending]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Загрузка…</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground" style={{ minWidth: 760 }}>
      <TopBar
        onImportArchitecture={handleImportArchitecture}
        onImportSecurity={handleImportSecurity}
        onImportPuml={handleImportPuml}
        onImportState={handleImportState}
        onDemo={handleDemo}
        onAddDomain={() => addDomain({ x: 200, y: 160 })}
        onAddExternal={handleAddExternal}
        onExport={handleExport}
        onReset={handleReset}
        onCheckDiagram={handleCheckDiagram}
        onUndo={undo}
        onRedo={redo}
        onHelp={() => setHelpOpen(true)}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        validationStatus={validationStatus}
        mode={mode}
        onModeChange={setMode}
        seqColorsFromDap={seqColorsFromDap}
        onToggleSeqColors={toggleSeqColors}
      />
      {mode === 'sequence' ? (
        /* Режим «Диаграммы последовательности» (v0.02.01): канва, панели и
           инспектор заменяются содержимым 5.3–5.4; «+ Домен» и «+ Внешняя
           система» отключены; загрузка файлов ДАП, экспорт state, undo/redo
           и «Проверить» остаются доступными. */
        <ResizablePanelGroup
          direction="horizontal"
          autoSaveId="skib-lab-seq-panels-v1"
          className="min-h-0 flex-1"
        >
          <ResizablePanel
            id="panel-left"
            ref={panelLeftRef}
            collapsible
            collapsedSize={1.5}
            onCollapse={() => setLeftCollapsed(true)}
            onExpand={() => setLeftCollapsed(false)}
            defaultSize={22}
            minSize={16}
            maxSize={36}
            className="border-r border-border bg-card"
          >
            <AutoHidePanel side="left" panelRef={panelLeftRef} collapsed={leftCollapsed} onCollapsedChange={setLeftCollapsed}>
              <SeqLeftPanel
                onImportYaml={handleImportSequencesYaml}
                onImportPuml={handleImportSeqPuml}
                onExportYaml={handleExportSequencesYaml}
                onExportPuml={handleExportSeqPuml}
                onExportPumlAll={handleExportSeqPumlAll}
              />
            </AutoHidePanel>
          </ResizablePanel>
          <ResizableHandle
            className="w-1.5 transition-colors hover:bg-primary/40 data-[resize-handle-active=pointer]:bg-primary/60"
            aria-label={ru.canvas.resizeLeftTitle}
            title={ru.canvas.resizeLeftTitle}
          />
          <ResizablePanel defaultSize={54} minSize={28}>
            <div className="relative h-full w-full">
              <ValidationPanel />
              <SeqCanvas />
            </div>
          </ResizablePanel>
          <ResizableHandle
            className="w-1.5 transition-colors hover:bg-primary/40 data-[resize-handle-active=pointer]:bg-primary/60"
            aria-label={ru.canvas.resizeRightTitle}
            title={ru.canvas.resizeRightTitle}
          />
          <ResizablePanel
            id="panel-right"
            ref={panelRightRef}
            collapsible
            collapsedSize={1.5}
            onCollapse={() => setRightCollapsed(true)}
            onExpand={() => setRightCollapsed(false)}
            defaultSize={24}
            minSize={16}
            maxSize={36}
            className="border-l border-border bg-card"
          >
            <AutoHidePanel side="right" panelRef={panelRightRef} collapsed={rightCollapsed} onCollapsedChange={setRightCollapsed}>
              <SeqRightPanel />
            </AutoHidePanel>
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
      /* Раздвижные панели (v0.01.05): ширину боковых панелей можно менять
          перетаскиванием разделителя — текст карточек и целей помещается
          целиком; ширины запоминаются в localStorage (autoSaveId). */
      <ResizablePanelGroup
        direction="horizontal"
        autoSaveId="skib-lab-panels-v1"
        className="min-h-0 flex-1"
      >
        {/* Левая панель: пул карточек + цели безопасности (5.1 v0.01.01).
            Высота области целей изменяема по вертикали (v0.01.10): вложенная
            вертикальная группа с запоминанием в localStorage — пропорции пула
            и списка целей настраиваются перетаскиванием разделителя. */}
        <ResizablePanel
          id="panel-left"
          ref={panelLeftRef}
          collapsible
          collapsedSize={1.5}
          onCollapse={() => setLeftCollapsed(true)}
          onExpand={() => setLeftCollapsed(false)}
          defaultSize={22}
          minSize={16}
          maxSize={36}
          className="flex flex-col border-r border-border bg-card"
        >
          <AutoHidePanel side="left" panelRef={panelLeftRef} collapsed={leftCollapsed} onCollapsedChange={setLeftCollapsed}>
            <ResizablePanelGroup
              ref={leftSectionsGroupRef}
              direction="vertical"
              autoSaveId="skib-lab-goals-v3"
              data-testid="left-sections-group"
              className="min-h-0 flex-1"
            >
              {/* Сворачиваемая секция «Пул» (015, v0.03.02p; Issue #56):
                  геометрией управляет setLayout группы (applySectionState);
                  collapsedSize оставляет высоту заголовка, место уходит
                  соседней секции. onCollapse/onExpand — синк панели с
                  состоянием секции в appearanceStore (drag до упора). */}
              <ResizablePanel
                ref={poolSectionPanelRef}
                collapsible
                collapsedSize={10}
                defaultSize={52}
                minSize={10}
                onCollapse={() => handleSectionPanelCollapse('pool')}
                onExpand={() => handleSectionPanelExpand('pool')}
                className="flex flex-col"
              >
                <PoolPanel />
              </ResizablePanel>
              <ResizableHandle
                className="h-1.5 transition-colors hover:bg-primary/40 data-[resize-handle-active=pointer]:bg-primary/60"
                aria-label={ru.canvas.resizeGoalsTitle}
                title={ru.canvas.resizeGoalsTitle}
              />
              {/* Сворачиваемая секция «Цели» — симметрично пулу. */}
              <ResizablePanel
                ref={goalsSectionPanelRef}
                collapsible
                collapsedSize={8}
                defaultSize={48}
                minSize={8}
                onCollapse={() => handleSectionPanelCollapse('goals')}
                onExpand={() => handleSectionPanelExpand('goals')}
                className="flex flex-col"
              >
                <GoalsPanel />
              </ResizablePanel>
              {/* Поглотитель остатка (015, v0.03.02p; Issue #56): без него
                  движок не допускает двух свёрнутых панелей в группе из двух —
                  при сворачивании второй секции принудительно развернул бы
                  первую (четвёртая комбинация Pool−/Goals− недостижима).
                  Пустая панель принимает место только когда ОБЕ секции
                  свёрнуты; maxSize снят — он не давал средней панели дойти до
                  collapsedSize и порождал застывшие [10, 10, 80] (Issue #56).
                  Хендла рядом нет — размером управляет applySectionState. */}
              <ResizablePanel minSize={0} className="flex flex-col" data-testid="left-absorber" />
            </ResizablePanelGroup>
          </AutoHidePanel>
        </ResizablePanel>
        <ResizableHandle
          className="w-1.5 transition-colors hover:bg-primary/40 data-[resize-handle-active=pointer]:bg-primary/60"
          aria-label={ru.canvas.resizeLeftTitle}
          title={ru.canvas.resizeLeftTitle}
        />
        <ResizablePanel defaultSize={54} minSize={28}>
          <div className="relative flex h-full w-full">
            <ValidationPanel />
            <Canvas />
          </div>
        </ResizablePanel>
        <ResizableHandle
          className="w-1.5 transition-colors hover:bg-primary/40 data-[resize-handle-active=pointer]:bg-primary/60"
          aria-label={ru.canvas.resizeRightTitle}
          title={ru.canvas.resizeRightTitle}
        />
        {/* Правая панель: инспектор + расчёт и статус системы + расширенный
            анализ ДВБ (5.1 v0.01.01, v0.01.03). Высота области «Расчёт и
            статус системы» изменяема по вертикали (v0.01.06): вложенная
            вертикальная группа с запоминанием в localStorage — область можно
            вытянуть вверх, используя свободное место под инспектором. */}
        <ResizablePanel
          id="panel-right"
          ref={panelRightRef}
          collapsible
          collapsedSize={1.5}
          onCollapse={() => setRightCollapsed(true)}
          onExpand={() => setRightCollapsed(false)}
          defaultSize={24}
          minSize={16}
          maxSize={36}
          className="flex flex-col border-l border-border bg-card"
        >
          <AutoHidePanel side="right" panelRef={panelRightRef} collapsed={rightCollapsed} onCollapsedChange={setRightCollapsed}>
            <ResizablePanelGroup
              direction="vertical"
              autoSaveId="skib-lab-summary-v1"
              className="min-h-0 flex-1"
            >
              <ResizablePanel defaultSize={55} minSize={10} className="flex flex-col">
                <InspectorPanel />
              </ResizablePanel>
              <ResizableHandle
                className="h-1.5 transition-colors hover:bg-primary/40 data-[resize-handle-active=pointer]:bg-primary/60"
                aria-label={ru.canvas.resizeSummaryTitle}
                title={ru.canvas.resizeSummaryTitle}
              />
              <ResizablePanel defaultSize={45} minSize={8}>
                <ScrollArea className="h-full">
                  <SummaryPanel />
                  <DvbPanel />
                  {/* Советы по архитектуре (v0.01.08): эвристики с оценкой
                      экономии; применение — вручную. */}
                  <AdvisorPanel />
                </ScrollArea>
              </ResizablePanel>
            </ResizablePanelGroup>
          </AutoHidePanel>
        </ResizablePanel>
      </ResizablePanelGroup>
      )}
      <DecomposeDialog
        key={decomposeBlockId ?? 'closed'}
        blockId={decomposeBlockId}
        onClose={() => setDecomposeBlockId(null)}
      />
      {/* Диалог логической группы (v0.02.03, Ф-70). */}
      <GroupDialog
        key={lgDialog === null ? 'lg-closed' : `${lgDialog.mode}-${lgDialog.groupId ?? 'new'}-${lgDialog.memberIds?.join(',') ?? ''}-${lgDialog.parentId ?? ''}`}
        request={lgDialog}
        onClose={() => setLgDialog(null)}
      />
      {/* Краткая справка по интерфейсу (v0.01.02). */}
      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />

      <AlertDialog open={!!pending} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pendingTitle}</AlertDialogTitle>
            <AlertDialogDescription>{pendingMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{ru.dialogs.no}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmPending}>{ru.dialogs.yes}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
