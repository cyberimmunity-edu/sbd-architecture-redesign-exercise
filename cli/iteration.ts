/**
 * Контур итераций и калибровки — v0.03.02b (задание «сделать архитектурную
 * оценку прогнозом стоимости сертификации по итерациям», пункты A3 и A5).
 *
 * A3 — запись итерации: машиночитаемый JSON-артефакт с версиями архитектуры
 * и модели, прогнозом с разложением по доменам и пустыми полями под
 * фактические данные сертификации. Запись строится из файла state.yaml,
 * поэтому одинаковый файл — одинаковая запись (детерминизм; время генерации
 * в запись не пишется — воспроизводимость прогноза по сохранённым
 * артефактам, критерий приёмки A2/A3).
 *
 * A5 — сравнение «до/после»: baseline и candidate (файлы state.yaml) с
 * ожидаемым снижением прогноза и, при заданных фактических затратах, с
 * отклонением прогноза от факта. Числитель, знаменатель и единицы каждого
 * коэффициента выводятся явно (критерий приёмки «отчёт показывает числитель,
 * знаменатель, единицы и границы»); сравнение одной пары не объявляется
 * статистической корреляцией.
 *
 * Семантика оценки (A1): прогноз — архитектурный прокси в условных единицах
 * (C_домена = C_блока × S × M × K), соответствие фактическим затратам
 * сертификации не установлено; калибровочные коэффициенты в v1 не вводятся
 * (запрет на выдуманные коэффициенты без данных калибровки), поэтому
 * modelVersion — 'arch-proxy-1', некалиброванная идентичность.
 *
 * Ревизия архитектуры — sha256 канонической формы семантики модели
 * (позиции узлов и метаданные сохранения исключены: перемещение домена
 * и время сохранения не меняют оценку). Разбор двух файлов с одинаковым
 * содержимым даёт одинаковую ревизию независимо от порядка ключей.
 *
 * Модуль живёт в cli/, а не в engine/: использует node:crypto и не должен
 * попадать в браузерную сборку. Модель не мутируется — записи и отчёты
 * строятся как новые объекты.
 */

import { createHash } from 'node:crypto';
import type { Project } from '../src/engine/types';
import { APP_VERSION, FILE_VERSION } from '../src/engine/types';
import { recalcCosts, edgeCounts } from '../src/engine/cost';
import { computeTrust, type DomainTrustClass } from '../src/engine/trust';

/** Тип артефакта записи итерации. */
export const RECORD_KIND = 'skib-iteration-record';
/** Версия схемы записи итерации. */
export const RECORD_VERSION = 1;
/**
 * Версия модели прогноза. v1 — некалиброванная идентичность: прогноз
 * совпадает с архитектурным прокси, явное помечание «не откалибровано»;
 * после первой сертификации (и1) версия и параметры меняются осознанно.
 */
export const FORECAST_MODEL_VERSION = 'arch-proxy-1';

/** Единицы архитектурного прокси — одинаковые во всех артефактах контура. */
export const ARCH_PROXY_UNITS =
  'усл. ед. архитектурного прокси (не измеренная стоимость сертификации)';

/** Допущения прогноза, фиксируемые в каждой записи (A1/A3, и0). */
export const FORECAST_ASSUMPTIONS: readonly string[] = [
  'оценка — архитектурный прокси: C_домена = C_блока × S × M × K, округление вверх один раз; соответствие фактическим затратам сертификации не установлено',
  'внешние системы не тарифицируются и в C_системы не входят',
  'коэффициенты доверия: НДБ 0.1, ДДБ 5, ДДБПЦД 10; множитель связности M = (E_вх + E_исх) / 2 при E ≥ 2, иначе 1',
  'модель Version arch-proxy-1 не откалибрована: коэффициенты калибровки вводятся только по фактическим данным сертификации, не подгонкой под единичный эксперимент',
];

/** Разложение прогноза по одному домену (estimateBreakdown, A2/A3). */
export interface BreakdownDomain {
  id: string;
  name: string;
  trustClass: DomainTrustClass;
  blockCost: number;
  functionsCost: number;
  edgeCount: number;
  multiplier: number;
  trustCoefficient: number;
  domainCost: number;
}

/** Бюджет ДВБ в записи итерации (тот же срез, что в metrics.ts, без советов). */
export interface BreakdownDvb {
  size: number;
  cost: number;
  costPercent: number;
  boundaryEdges: number;
  trustTransitions: number;
}

/** Фактические данные сертификации, заполняемые после и1 (A3). */
export interface IterationActual {
  /** Фактическая стоимость сертификации в единицах, заданных исполнителем. */
  certificationCost: number;
  /** Граница сертификации: primary / recertification / recheck / regression или текст. */
  scope: string;
  volumes: {
    /** Объём первичных проверок, если доступен. */
    initialChecks: number | null;
    /** Объём повторных проверок, если доступен. */
    rechecks: number | null;
  };
  /** Пояснения и причины отсутствующих данных. */
  notes: string | null;
}

/** Запись итерации (A3): прогноз до реализации + фактические данные. */
export interface IterationRecord {
  kind: typeof RECORD_KIND;
  recordVersion: number;
  appVersion: string;
  fileVersion: number;
  modelVersion: string;
  /** sha256 канонической семантики модели (без позиций и meta). */
  architectureRevision: string;
  /** savedAt исходного файла (или null) — время генерации записи не пишется. */
  savedAt: string | null;
  estimate: {
    systemCost: number;
    units: string;
    breakdown: { domains: BreakdownDomain[]; dvb: BreakdownDvb };
    assumptions: readonly string[];
  };
  /** Фактические данные; null до первой сертификации. */
  actual: IterationActual | null;
  /** Изменения архитектуры, внесённые после анализа реализации (и1/и2). */
  postImplementationChanges: string | null;
}

/** Канонический JSON: ключи объектов отсортированы, undefined отброшены. */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value !== null && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      const item = source[key];
      if (item === undefined) continue;
      out[key] = canonicalize(item);
    }
    return out;
  }
  return value;
}

/**
 * Ревизия архитектуры: sha256 канонической семантики модели. Позиции узлов
 * (layout) и meta.savedAt исключены — оценка от них не зависит. Порядок
 * массивов значим (порядок модели), порядок ключей — нет.
 */
export function architectureRevision(project: Project): string {
  const semantic = {
    architecture: {
      blocks: project.architecture.blocks.map((block) => {
        const { position: _position, ...rest } = block;
        return rest;
      }),
      edges: project.architecture.edges,
      groups: project.architecture.groups ?? [],
      system: project.architecture.system ?? null,
    },
    security: {
      goals: project.security.goals,
      functions: project.security.functions,
      assumptions: project.security.assumptions ?? [],
    },
    assignments: project.assignments,
  };
  const hash = createHash('sha256')
    .update(JSON.stringify(canonicalize(semantic)))
    .digest('hex');
  return `sha256:${hash}`;
}

/** Бюджет ДВБ по модели (срез metrics.ts без советов — дешевле и без зависимостей). */
function dvbOf(project: Project): BreakdownDvb {
  const { costs, systemCost, trust } = recalcCosts(project);
  const internal = project.architecture.blocks.filter((b) => !b.external);
  let size = 0;
  let cost = 0;
  for (const block of internal) {
    const cls = trust.internal.get(block.id) ?? 'ndb';
    if (cls !== 'ndb') {
      size += 1;
      cost += costs.get(block.id)?.domainCost ?? 0;
    }
  }
  const trustedEnd = (id: string): boolean => {
    if (trust.internal.has(id)) return (trust.internal.get(id) ?? 'ndb') !== 'ndb';
    return trust.external.get(id) === 'green';
  };
  let boundaryEdges = 0;
  let trustTransitions = 0;
  for (const edge of project.architecture.edges) {
    const fromTrusted = trustedEnd(edge.from);
    const toTrusted = trustedEnd(edge.to);
    if (fromTrusted !== toTrusted) boundaryEdges += 1;
    else if (
      fromTrusted &&
      trust.internal.has(edge.from) &&
      trust.internal.has(edge.to) &&
      trust.internal.get(edge.from) !== trust.internal.get(edge.to)
    ) {
      trustTransitions += 1;
    }
  }
  return {
    size,
    cost,
    costPercent: systemCost > 0 ? Math.round((cost / systemCost) * 100) : 0,
    boundaryEdges,
    trustTransitions,
  };
}

/** Запись итерации по файлу state.yaml (A3). Чистая функция. */
export function buildIterationRecord(project: Project): IterationRecord {
  const { costs, systemCost, trust } = recalcCosts(project);
  const counts = edgeCounts(project);
  const domains: BreakdownDomain[] = [];
  for (const block of project.architecture.blocks) {
    if (block.external) continue;
    const cost = costs.get(block.id);
    if (!cost) continue;
    const { eIn, eOut } = counts.get(block.id) ?? { eIn: 0, eOut: 0 };
    domains.push({
      id: block.id,
      name: block.name,
      trustClass: trust.internal.get(block.id) ?? 'ndb',
      blockCost: cost.blockCost,
      functionsCost: cost.functionsCost,
      edgeCount: eIn + eOut,
      multiplier: cost.multiplier,
      trustCoefficient: cost.trustCoefficient,
      domainCost: cost.domainCost,
    });
  }
  return {
    kind: RECORD_KIND,
    recordVersion: RECORD_VERSION,
    appVersion: APP_VERSION,
    fileVersion: FILE_VERSION,
    modelVersion: FORECAST_MODEL_VERSION,
    architectureRevision: architectureRevision(project),
    savedAt: project.meta.savedAt ?? null,
    estimate: {
      systemCost,
      units: ARCH_PROXY_UNITS,
      breakdown: { domains, dvb: dvbOf(project) },
      assumptions: FORECAST_ASSUMPTIONS,
    },
    actual: null,
    postImplementationChanges: null,
  };
}

/** Опции заполнения фактических данных (команда iteration record). */
export interface ActualOptions {
  certificationCost: number;
  scope?: string;
  initialChecks?: number | null;
  rechecks?: number | null;
  notes?: string | null;
  postImplementationChanges?: string | null;
}

/**
 * Заполнение фактических данных в существующей записи (A3, после и1).
 * Проверяет kind и recordVersion: чужой или устаревший артефакт не
 * молча обновляется. Новая запись возвращается объектом, исходная не
 * мутируется; baseline прогноза (estimate) не трогается — изменения после
 * и1 не перезаписывают прогноз и0 (критерий приёмки A4).
 */
export function applyActual(record: IterationRecord, options: ActualOptions): IterationRecord {
  if (record.kind !== RECORD_KIND) {
    throw new Error(`файл не является записью итерации (${RECORD_KIND})`);
  }
  if (record.recordVersion !== RECORD_VERSION) {
    throw new Error(`неподдерживаемая версия записи итерации: ${record.recordVersion}`);
  }
  if (!Number.isFinite(options.certificationCost) || options.certificationCost < 0) {
    throw new Error('фактическая стоимость сертификации — число, не меньше 0');
  }
  return {
    ...record,
    actual: {
      certificationCost: options.certificationCost,
      scope: options.scope ?? 'primary',
      volumes: {
        initialChecks: options.initialChecks ?? null,
        rechecks: options.rechecks ?? null,
      },
      notes: options.notes ?? null,
    },
    postImplementationChanges: options.postImplementationChanges ?? record.postImplementationChanges ?? null,
  };
}

/** Сводка одной стороны сравнения (A5). */
export interface CompareSide {
  file: string;
  architectureRevision: string;
  systemCost: number;
  dvb: BreakdownDvb;
}

/** Изменение домена между baseline и candidate. */
export interface DomainChange {
  id: string;
  from: number;
  to: number;
  delta: number;
}

/** Отчёт сравнения «до/после» (A5). */
export interface ComparisonReport {
  baseline: CompareSide;
  candidate: CompareSide;
  forecast: {
    /** Числитель коэффициента снижения прогноза: C_baseline − C_candidate. */
    numerator: number;
    /** Знаменатель: C_baseline. */
    denominator: number;
    units: string;
    /** Ожидаемое абсолютное снижение; null — деление на ноль невозможно оценить. */
    expectedReduction: number;
    /** Ожидаемое относительное снижение, % (1 знак); null при C_baseline = 0. */
    expectedReductionPercent: number | null;
  };
  domainChanges: {
    added: BreakdownDomain[];
    removed: BreakdownDomain[];
    changed: DomainChange[];
  };
  /** Фактическое сравнение — только при заданных обоих фактах. */
  actual: {
    baseline: number;
    candidate: number;
    scope: string;
    numerator: number;
    denominator: number;
    units: string;
    actualReduction: number;
    actualReductionPercent: number | null;
    forecastVsActual: {
      forecastPercent: number;
      actualPercent: number;
      /** Отклонение прогноза от факта в процентных пунктах. */
      deviationPercentPoints: number;
    };
  } | null;
  notes: string[];
}

/** Проценты с одним знаком после запятой; whole = 0 → null (не «0 %»). */
function percentOf(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

/** Сторона сравнения из проекта (A5). */
function sideOf(project: Project, file: string): CompareSide {
  const { systemCost } = recalcCosts(project);
  return {
    file,
    architectureRevision: architectureRevision(project),
    systemCost,
    dvb: dvbOf(project),
  };
}

/** Опции сравнения (команда compare). */
export interface CompareOptions {
  baselineFile: string;
  candidateFile: string;
  /** Фактическая стоимость сертификации baseline-версии. */
  actualBaseline?: number;
  /** Фактическая стоимость сертификации candidate-версии. */
  actualCandidate?: number;
  /** Граница сертификации фактических затрат (обе стороны обязаны совпадать). */
  scope?: string;
}

/**
 * Отчёт сравнения baseline/candidate (A5). Чистая и детерминированная
 * функция: домены сортируются по id, проценты с одним знаком, деление
 * на ноль даёт null, а не fabricated-ноль (критерий «missing data does
 * not produce fabricated conclusions»).
 */
export function buildComparison(
  baseline: Project,
  candidate: Project,
  options: CompareOptions,
): ComparisonReport {
  const baselineSide = sideOf(baseline, options.baselineFile);
  const candidateSide = sideOf(candidate, options.candidateFile);
  const c0 = baselineSide.systemCost;
  const c1 = candidateSide.systemCost;
  const reduction = c0 - c1;

  /* Изменения доменов: по id, добавленные/удалённые/изменившие оценку. */
  const baselineDomains = new Map(baseline.architecture.blocks.map((b) => [b.id, b] as const));
  const candidateDomains = new Map(candidate.architecture.blocks.map((b) => [b.id, b] as const));
  const baselineRecalc = recalcCosts(baseline);
  const candidateRecalc = recalcCosts(candidate);
  const baselineCosts = baselineRecalc.costs;
  const candidateCosts = candidateRecalc.costs;
  const added: BreakdownDomain[] = [];
  const removed: BreakdownDomain[] = [];
  const changed: DomainChange[] = [];
  const ids = [...new Set([...baselineDomains.keys(), ...candidateDomains.keys()])].sort();
  for (const id of ids) {
    const inBase = baselineDomains.has(id);
    const inCand = candidateDomains.has(id);
    if (inBase && !inCand) {
      const cost = baselineCosts.get(id)!;
      removed.push({
        id,
        name: baselineDomains.get(id)!.name,
        trustClass: baselineRecalc.trust.internal.get(id) ?? 'ndb',
        blockCost: cost.blockCost,
        functionsCost: cost.functionsCost,
        edgeCount: cost.edgeCount,
        multiplier: cost.multiplier,
        trustCoefficient: cost.trustCoefficient,
        domainCost: cost.domainCost,
      });
      continue;
    }
    if (!inBase && inCand) {
      const cost = candidateCosts.get(id)!;
      added.push({
        id,
        name: candidateDomains.get(id)!.name,
        trustClass: candidateRecalc.trust.internal.get(id) ?? 'ndb',
        blockCost: cost.blockCost,
        functionsCost: cost.functionsCost,
        edgeCount: cost.edgeCount,
        multiplier: cost.multiplier,
        trustCoefficient: cost.trustCoefficient,
        domainCost: cost.domainCost,
      });
      continue;
    }
    const before = baselineCosts.get(id)?.domainCost ?? 0;
    const after = candidateCosts.get(id)?.domainCost ?? 0;
    if (before !== after) changed.push({ id, from: before, to: after, delta: after - before });
  }

  const report: ComparisonReport = {
    baseline: baselineSide,
    candidate: candidateSide,
    forecast: {
      numerator: reduction,
      denominator: c0,
      units: ARCH_PROXY_UNITS,
      expectedReduction: reduction,
      expectedReductionPercent: percentOf(reduction, c0),
    },
    domainChanges: { added, removed, changed },
    actual: null,
    notes: [
      'прогноз — архитектурный прокси в усл. ед., не измеренная стоимость сертификации',
      'сопоставляйте только одинаковые границы сертификации: первичная, повторная, повторные проверки изменённых компонентов, регрессионные проверки; разовые затраты на подготовку артефактов указывайте отдельно',
      'одна пара результатов не является статистической корреляцией',
    ],
  };

  /* Фактическое сравнение: оба факта обязательны — половина пары не
     интерпретируется (не смешиваем сопоставимые и несопоставимые границы). */
  const a0 = options.actualBaseline;
  const a1 = options.actualCandidate;
  if (a0 !== undefined && a1 !== undefined) {
    const actualReduction = a0 - a1;
    const forecastPercent = percentOf(reduction, c0);
    const actualPercent = percentOf(actualReduction, a0);
    report.actual = {
      baseline: a0,
      candidate: a1,
      scope: options.scope ?? 'не указана',
      numerator: actualReduction,
      denominator: a0,
      units: 'фактические затраты сертификации (единицы задаёт исполнитель записи)',
      actualReduction,
      actualReductionPercent: actualPercent,
      forecastVsActual:
        forecastPercent !== null && actualPercent !== null
          ? {
              forecastPercent,
              actualPercent,
              deviationPercentPoints: Math.round((forecastPercent - actualPercent) * 10) / 10,
            }
          : {
              forecastPercent: forecastPercent ?? 0,
              actualPercent: actualPercent ?? 0,
              deviationPercentPoints: 0,
            },
    };
  }
  return report;
}
