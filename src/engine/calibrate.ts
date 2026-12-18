/**
 * Валидатор численных оценок доверенных доменов — v0.03.02b.
 *
 * Внешнее задание «Architecture validation and security-domain cost
 * calibration»: правила V1–V6 находят подозрительные, несогласованные
 * или недостаточно обоснованные численные оценки доверенных доменов.
 * Валидатор — помощник архитектора: он только предупреждает и объясняет,
 * не меняя молча оценки и архитектуру (ни одной записи в модель).
 *
 * Отличие от советчика (advisor.ts): советы — эвристики улучшения
 * с экономией ΔC и отбрасыванием бесприбыльных кандидатов (saving > 0);
 * правила калибровки — предупреждения о качестве входной модели оценки,
 * они срабатывают и тогда, когда ΔC нулевой или отрицательный (раздел 6
 * задания: совет не отбрасывается только потому, что его ΔC ≤ 0), а
 * security-мотивация хранится отдельно от экономического эффекта.
 *
 * Каталог (version 1, детерминированные правила):
 * - V1_MULTIPLE_SECURITY_FUNCTIONS — в доверенном домене две и более
 *   различные функции безопасности (уникальные id размещённых функций,
 *   связанных с целями): домен, возможно, слишком грубый. ΔC прикладывается
 *   только когда перебор разбиений advisor.splitVariants даёт положительную
 *   экономию — тот же кандидат, что показывает советчик;
 * - V2_LOW_COMPLEXITY_FUNCTION_RICH — несколько функций безопасности при
 *   минимальной оценке сложности (C_блока ≤ v2ComplexityMax, по умолчанию 1);
 *   правило — триггер проверки, а не формула замены (оценка не приравнивается
 *   к числу функций автоматически);
 * - V3_MIXED_CRITICAL_FUNCTIONS — доверенный домен сочетает функции,
 *   связанные с целями безопасности, и функции без связей;
 * - V4_UNJUSTIFIED_ESTIMATE_DIFFERENCE — структурно сходные доверенные
 *   домены (один класс доверия, числа функций безопасности в допуске
 *   v4FunctionTolerance, число связей в допуске v4EdgeTolerance) с
 *   существенно разными ручными оценками C_блока (отношение больше
 *   v4EstimateRatio); домены без функций безопасности и forceTrusted-домены
 *   без критичных функций не сравниваются (структура несопоставима
 *   надёжно — основание для сравнения по функциям безопасности отсутствует);
 * - V5_ESTIMATE_INTERACTION_MISMATCH — оценка не согласована со сложностью
 *   взаимодействий: (а) много связей (E ≥ v5EdgeMin) при минимальной
 *   C_блока (≤ v5ComplexityMax); (б) C_домена существенно выше медианы
 *   доверенных доменов с функциями безопасности (× v5MedianRatio) при
 *   меньшем числе функций и связей, чем медиана;
 * - V6_ESTIMATE_PROVENANCE_LIMITATION — ограничение модели, а не правило
 *   по доменам: поля provenance (обоснование ручных оценок) в модели нет,
 *   поэтому проверка заполненности V6 не реализуема. Находка выдаётся
 *   один раз и только вместе с находками V1–V5 (иначе «Проверить» чистой
 *   модели всегда был бы с предупреждением); обоснования до введения поля
 *   фиксируются во внешних документах проекта.
 *
 * Формат находки — раздел 5 задания: ruleId, severity, category, домены,
 * title, explanation, evidence (конкретные факты модели), recommendation,
 * calibrationHint, estimatedCostDelta (только через существующий пересчёт —
 * recalcCosts/splitVariants; null — кандидата нет) и качественная confidence
 * (не вероятностная оценка). Дедупликация: одна находка на (правило,
 * домен) или (правило, пара доменов); одинаковый проект — одинаковый список
 * находок (чистая функция, перебор в порядке модели, пары по возрастанию id).
 *
 * Пороговые числа — именованные константы DEFAULT_CALIBRATION_THRESHOLDS
 * с обоснованием в комментариях; переопределяются явно (CLI-флаги skib
 * check --calib-*), «магических» чисел в теле правил нет. Числа подобраны
 * как стартовые эвристики до появления фактических данных сертификации;
 * статистическая подгонка запрещена заданием (non-goals, v1).
 */

import type { Project, SecurityFunction } from './types';
import { computeTrust, type DomainTrustClass } from './trust';
import { edgeCounts, recalcCosts } from './cost';
import { splitVariants } from './advisor';
import { WARN, warn } from '../io/errors';
import type { ImportMessage } from './types';

/** Качественная уверенность находки — не вероятностная оценка (раздел 5). */
export type FindingConfidence = 'low' | 'medium' | 'high';

/** Строгость находки. */
export type FindingSeverity = 'info' | 'warning' | 'critical';

/** Категория находки: security-мотивация отделена от калибровки и экономики. */
export type FindingCategory = 'security' | 'calibration' | 'architecture' | 'model-quality';

/** Стабильные идентификаторы правил каталога v1. */
export const CALIBRATION_RULE_ID = {
  v1: 'V1_MULTIPLE_SECURITY_FUNCTIONS',
  v2: 'V2_LOW_COMPLEXITY_FUNCTION_RICH',
  v3: 'V3_MIXED_CRITICAL_FUNCTIONS',
  v4: 'V4_UNJUSTIFIED_ESTIMATE_DIFFERENCE',
  v5: 'V5_ESTIMATE_INTERACTION_MISMATCH',
  v6: 'V6_ESTIMATE_PROVENANCE_LIMITATION',
} as const;

/** Правило → код реестра io/errors.ts для панели «Проверить» и CLI. */
const RULE_CODE: Record<string, string> = {
  [CALIBRATION_RULE_ID.v1]: WARN.W021,
  [CALIBRATION_RULE_ID.v2]: WARN.W022,
  [CALIBRATION_RULE_ID.v3]: WARN.W023,
  [CALIBRATION_RULE_ID.v4]: WARN.W024,
  [CALIBRATION_RULE_ID.v5]: WARN.W025,
  [CALIBRATION_RULE_ID.v6]: WARN.W026,
};

/**
 * Машиночитаемая деталь подозрительного домена в находке (v0.03.02f,
 * задача #2 P1): ID/класс доверия, список размещённых ФБ с признаком
 * критичности, текущие оценки и связи — без разбора текстовых полей.
 */
export interface FindingDomainDetail {
  domainId: string;
  trustClass: DomainTrustClass;
  /** Уникальные размещённые ФБ: сначала критичные, затем некритичные, по возрастанию id внутри групп. */
  functions: Array<{ id: string; critical: boolean }>;
  /** Текущая ручная оценка C_блока (валидатор её не меняет). */
  blockCost: number;
  domainCost: number;
  edgesIn: number;
  edgesOut: number;
}

/** Одна находка валидатора оценок — формат раздела 5 внешнего задания. */
export interface CalibrationFinding {
  /** Стабильный идентификатор правила (CALIBRATION_RULE_ID). */
  ruleId: string;
  suggestedBlockCostMinimum?: number;
  severity: FindingSeverity;
  category: FindingCategory;
  /** Домены-адресаты; для V4 — пара [a, b] по возрастанию id; для V6 — пусто. */
  domains: string[];
  /**
   * Машиночитаемые детали доменов-адресатов (v0.03.02f); для V6 не
   * выдаётся (домены не адресованы). Дублирует факты текстовых полей
   * evidence в структурной форме — для AI-агентов и скриптов.
   */
  domainDetails?: FindingDomainDetail[];
  /** Короткий человекочитаемый заголовок. */
  title: string;
  /** Почему правило сработало: законченное предложение с фактами модели. */
  explanation: string;
  /** Конкретные факты модели, вызвавшие срабатывание. */
  evidence: string[];
  /** Предлагаемое действие архитектора (не автоприменение). */
  recommendation: string;
  /** Какую численную оценку или допущение пересмотреть (калибровочная подсказка). */
  calibrationHint?: string;
  /** What-if экономия C_системы кандидата; null — кандидата нет или он не даёт экономии. */
  estimatedCostDelta: number | null;
  confidence: FindingConfidence;
}

/**
 * Пороговые константы правил v1. Стартовые эвристики до калибровки
 * по фактическим данным сертификации; каждое число обосновано в комментарии.
 */
export interface CalibrationThresholds {
  /** V2: C_блока ≤ этого значения считается минимальной оценкой сложности. */
  v2ComplexityMax: number;
  /** V4: допустимое расхождение числа функций безопасности у пары доменов. */
  v4FunctionTolerance: number;
  /** V4: допустимое расхождение числа связей (E_вх + E_исх) у пары доменов. */
  v4EdgeTolerance: number;
  /** V4: отношение C_блока пары, считающееся существенным расхождением. */
  v4EstimateRatio: number;
  /** V5a: порог «много связей» (E_вх + E_исх). */
  v5EdgeMin: number;
  /** V5a: C_блока ≤ этого значения при множестве связей — «очень низкая оценка». */
  v5ComplexityMax: number;
  /** V5b: отношение C_домена к медиане доверенных, считающееся существенно выше. */
  v5MedianRatio: number;
}

/**
 * Значения по умолчанию: минимум оценки 1 (наименьшая содержательная
 * C_блока в формуле стоимости), допуск сходства ±1 функция и ±2 связи
 * (структура «примерно та же» без требования идентичности), существенное
 * расхождение — трёхкратное (меньшие различия обычно объяснимы составом
 * функций), «много связей» — 6 (M = E/2 ≥ 3: связность уже утраивает
 * вклад домена). Переопределяются через resolveThresholds, при калибровке
 * пересматриваются осознанно, а не подгонкой под единичный эксперимент.
 */
export const DEFAULT_CALIBRATION_THRESHOLDS: CalibrationThresholds = {
  v2ComplexityMax: 1,
  v4FunctionTolerance: 1,
  v4EdgeTolerance: 2,
  v4EstimateRatio: 3,
  v5EdgeMin: 6,
  v5ComplexityMax: 1,
  v5MedianRatio: 3,
};

/** Пороги по умолчанию с явными переопределениями (CLI --calib-*); без «тихих» правок. */
export function resolveThresholds(
  overrides?: Partial<CalibrationThresholds>,
): CalibrationThresholds {
  return { ...DEFAULT_CALIBRATION_THRESHOLDS, ...overrides };
}

/** Функции, размещённые в домене, без повторов и по возрастанию id (детерминизм). */
interface DomainPlacement {
  critical: SecurityFunction[];
  nonCritical: SecurityFunction[];
}

/** Факты одного внутреннего домена, нужные правилам (снимок, не мутация). */
interface DomainFacts {
  id: string;
  name: string;
  external: boolean;
  trustClass: DomainTrustClass;
  placement: DomainPlacement;
  blockCost: number;
  eIn: number;
  eOut: number;
  domainCost: number;
}

/** Медиана по отсортированному массиву; при чётной длине — нижний средний (детерминизм). */
function lowerMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/** Снимок фактов доменов проекта: размещение с дедупликацией по id функции. */
function collectFacts(project: Project, costs: Map<string, number>): DomainFacts[] {
  const trust = computeTrust(project);
  const byFnId = new Map(project.security.functions.map((fn) => [fn.id, fn] as const));
  // Размещение с дедупликацией: правило единственного размещения гарантирует
  // уникальность при валидной модели, но валидатор не полагается на это —
  // повторная ссылка на ту же функцию не увеличивает счётчик (критерий 2).
  const placement = new Map<string, Set<string>>();
  for (const block of project.architecture.blocks) placement.set(block.id, new Set());
  for (const assignment of project.assignments) {
    const set = placement.get(assignment.block);
    if (set) set.add(assignment.function);
  }
  const counts = edgeCounts(project);
  const facts: DomainFacts[] = [];
  for (const block of project.architecture.blocks) {
    const { eIn, eOut } = counts.get(block.id) ?? { eIn: 0, eOut: 0 };
    const critical: SecurityFunction[] = [];
    const nonCritical: SecurityFunction[] = [];
    for (const fnId of placement.get(block.id) ?? []) {
      const fn = byFnId.get(fnId);
      if (!fn) continue;
      if ((fn.implements ?? []).length > 0) critical.push(fn);
      else nonCritical.push(fn);
    }
    const byId = (a: SecurityFunction, b: SecurityFunction) => a.id.localeCompare(b.id);
    critical.sort(byId);
    nonCritical.sort(byId);
    facts.push({
      id: block.id,
      name: block.name,
      external: block.external === true,
      trustClass: trust.internal.get(block.id) ?? 'ndb',
      placement: { critical, nonCritical },
      blockCost: block.cost,
      eIn,
      eOut,
      domainCost: costs.get(block.id) ?? 0,
    });
  }
  return facts;
}

/** Человекочитаемый список id функций: «f-a, f-b». */
function fnList(fns: SecurityFunction[]): string {
  return fns.map((fn) => fn.id).join(', ');
}

/** Машиночитаемая деталь домена для находки: снимок фактов (без мутаций). */
function domainDetail(fact: DomainFacts): FindingDomainDetail {
  const all = [...fact.placement.critical, ...fact.placement.nonCritical];
  return {
    domainId: fact.id,
    trustClass: fact.trustClass,
    functions: all.map((fn) => ({ id: fn.id, critical: (fn.implements ?? []).length > 0 })),
    blockCost: fact.blockCost,
    domainCost: fact.domainCost,
    edgesIn: fact.eIn,
    edgesOut: fact.eOut,
  };
}

/** Русское склонение для «содержит N …»: функция/функции/функций безопасности. */
function fnNoun(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'функцию безопасности';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'функции безопасности';
  return 'функций безопасности';
}

/**
 * What-if экономия для находки V1/V3: лучший положительный вариант разбиения
 * из advisor.splitVariants — тот же кандидат, что показывает советчик, ΔC
 * получен существующим пересчётом recalcCosts. Нет положительных вариантов —
 * null (находка всё равно выдаётся: правило не отбрасывается из-за ΔC ≤ 0).
 */
function bestSplitSaving(project: Project, blockId: string): number | null {
  const variants = splitVariants(project, blockId);
  if (variants.length === 0 || variants[0].deltaC === null) return null;
  return variants[0].deltaC;
}

/**
 * Полный список находок валидатора оценок. Чистая и детерминированная
 * функция: одинаковый проект и пороги — одинаковый список; источник
 * не мутируется (все кандидаты строятся на клонах в advisor.ts).
 */
export function validateEstimates(
  project: Project,
  thresholds: CalibrationThresholds = DEFAULT_CALIBRATION_THRESHOLDS,
): CalibrationFinding[] {
  const findings: CalibrationFinding[] = [];
  const { costs } = recalcCosts(project);
  const facts = collectFacts(
    project,
    new Map([...costs].map(([id, c]) => [id, c.domainCost] as const)),
  );
  const trusted = facts.filter(
    (f) => !f.external && (f.trustClass === 'ddb' || f.trustClass === 'ddbpcd'),
  );

  /* V1/V2/V3 — по доверенным доменам в порядке модели. */
  for (const fact of trusted) {
    const { critical, nonCritical } = fact.placement;
    const criticalCount = critical.length;

    /* V1. Две и более различные функции безопасности в одном доверенном домене. */
    if (criticalCount >= 2) {
      const deltaC = bestSplitSaving(project, fact.id);
      const deltaSuffix =
        deltaC !== null
          ? ` Перебор разбиений советчика даёт для кандидата ΔC = ${deltaC} усл. ед.`
          : '';
      findings.push({
        ruleId: CALIBRATION_RULE_ID.v1,
        severity: 'warning',
        category: 'security',
        domains: [fact.id],
        domainDetails: [domainDetail(fact)],
        title: 'Несколько функций безопасности в одном доверенном домене',
        explanation:
          `домен ${fact.id} («${fact.name}») содержит ${criticalCount} ${fnNoun(criticalCount)} ` +
          `(${fnList(critical)}) — возможно, слишком грубое доверенное объединение; ` +
          `проверьте, требуют ли эти функции независимых границ доверия.${deltaSuffix}`,
        evidence: [
          `домен ${fact.id}: класс доверия ${fact.trustClass}`,
          `функции безопасности: ${fnList(critical)} (уникальные id размещённых функций)`,
          `C_блока = ${fact.blockCost}, C_домена = ${fact.domainCost}, E = ${fact.eIn + fact.eOut}`,
        ],
        recommendation:
          'рассмотрите разбиение домена на меньшие доверенные домены там, где это улучшает изоляцию; разбиение выполняется вручную',
        calibrationHint:
          'сверьте оценку сложности домена с числом функций и трудоёмкостью проверки их взаимодействий',
        estimatedCostDelta: deltaC,
        confidence: 'high',
      });
    }

    /* V2: все уникальные размещённые ФБ, не только связанные с целями.
       collectFacts уже дедуплицирует ссылки по function id. */
    const placedFunctions = [...critical, ...nonCritical];
    if (placedFunctions.length >= 2 && fact.blockCost <= thresholds.v2ComplexityMax) {
      const ids = placedFunctions.map((fn) => fn.id);
      findings.push({
        ruleId: CALIBRATION_RULE_ID.v2,
        suggestedBlockCostMinimum: fact.blockCost < 2 ? 2 : undefined,
        severity: 'warning',
        category: 'calibration',
        domains: [fact.id],
        domainDetails: [domainDetail(fact)],
        title: 'Заниженная оценка C_блока доверенного домена с несколькими ФБ',
        explanation:
          `домен ${fact.id} («${fact.name}») содержит ${ids.length} уникальные размещённые ФБ ` +
          `(${ids.join(', ')}) при C_блока = ${fact.blockCost}; оценка может не отражать объём доверенного кода и проверок`,
        evidence: [
          `домен ${fact.id}: класс доверия ${fact.trustClass}`,
          `уникальные ФБ: ${ids.join(', ')}; критичные: ${fnList(critical)}; остальные: ${fnList(nonCritical) || 'нет'}`,
          `C_блока = ${fact.blockCost} ≤ порога ${thresholds.v2ComplexityMax}; при значении 1 проверьте ориентир не ниже 2`,
          `C_домена = ${fact.domainCost}; стоимость пересчитывается после явной корректировки C_блока`,
        ],
        recommendation:
          'пересмотрите C_блока вручную; значение 1 для доверенного домена с несколькими ФБ требует обоснования, ориентир после проверки — не ниже 2; автоматически оценка не меняется',
        calibrationHint:
          'сопоставьте объём доверенного кода и трудоёмкость проверки с оценками ранее сертифицированных доменов; после корректировки повторите skib advice',
        estimatedCostDelta: null,
        confidence: 'high',
      });
    }

    /* V3. Смешение критичных и некритичных функций в доверенном домене. */
    if (critical.length > 0 && nonCritical.length > 0) {
      findings.push({
        ruleId: CALIBRATION_RULE_ID.v3,
        severity: 'warning',
        category: 'security',
        domains: [fact.id],
        domainDetails: [domainDetail(fact)],
        title: 'Критичные и некритичные функции в одном доверенном домене',
        explanation:
          `домен ${fact.id} («${fact.name}») сочетает функции с разными требованиями ` +
          `безопасности: критичные (${fnList(critical)}) и не связанные с целями ` +
          `(${fnList(nonCritical)})`,
        evidence: [
          `домен ${fact.id}: класс доверия ${fact.trustClass}`,
          `критичные функции (связаны с целями): ${fnList(critical)}`,
          `некритичные функции (без связей с целями): ${fnList(nonCritical)}`,
        ],
        recommendation:
          'рассмотрите вынос некритичных функций из доверенной части, если отношения доверия архитектуры это позволяют',
        calibrationHint:
          'проверьте, включает ли текущая оценка домена стоимость контроля взаимодействий между этими группами функций',
        estimatedCostDelta: null,
        confidence: 'high',
      });
    }
  }

  /* V4. Существенные расхождения оценок у структурно сходных доверенных
     доменов. Пары по возрастанию id (детерминизм), домены без функций
     безопасности не сравниваются (нечего сопоставлять по функциям
     безопасности), класс доверия пары обязан совпадать. */
  const comparable = trusted.filter((f) => f.placement.critical.length > 0);
  const seenPairs = new Set<string>();
  for (let i = 0; i < comparable.length; i++) {
    for (let j = i + 1; j < comparable.length; j++) {
      const a = comparable[i];
      const b = comparable[j];
      if (a.trustClass !== b.trustClass) continue;
      const pairKey = `${a.id}|${b.id}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);
      const fnDiff = Math.abs(a.placement.critical.length - b.placement.critical.length);
      if (fnDiff > thresholds.v4FunctionTolerance) continue;
      const eA = a.eIn + a.eOut;
      const eB = b.eIn + b.eOut;
      if (Math.abs(eA - eB) > thresholds.v4EdgeTolerance) continue;
      const minCost = Math.min(a.blockCost, b.blockCost);
      const maxCost = Math.max(a.blockCost, b.blockCost);
      // minCost = 0 при maxCost > 0 — бесконечное отношение: нулевая ручная
      // оценка против ненулевой у сходного домена тем более требует обоснования.
      const ratioExceeded =
        maxCost > 0 && (minCost === 0 || maxCost / minCost > thresholds.v4EstimateRatio);
      if (!ratioExceeded) continue;
      const higher = a.blockCost >= b.blockCost ? a : b;
      const lower = higher === a ? b : a;
      findings.push({
        ruleId: CALIBRATION_RULE_ID.v4,
        severity: 'info',
        category: 'calibration',
        domains: [a.id, b.id],
        domainDetails: [domainDetail(a), domainDetail(b)],
        title: 'Существенное расхождение оценок у сходных доверенных доменов',
        explanation:
          `сходные доверенные домены ${a.id} и ${b.id} (класс ${a.trustClass}, функции ` +
          `безопасности ${a.placement.critical.length} и ${b.placement.critical.length}, ` +
          `связи ${eA} и ${eB}) имеют существенно разные ручные оценки: C_блока ` +
          `${a.blockCost} и ${b.blockCost} — расхождение может требовать обоснования`,
        evidence: [
          `${a.id}: C_блока = ${a.blockCost}, C_домена = ${a.domainCost}, E = ${eA}, функции: ${fnList(a.placement.critical)}`,
          `${b.id}: C_блока = ${b.blockCost}, C_домена = ${b.domainCost}, E = ${eB}, функции: ${fnList(b.placement.critical)}`,
          `порог существенности: отношение C_блока > ${thresholds.v4EstimateRatio}`,
        ],
        recommendation:
          'сверьте оценки и задокументируйте причину различия; сходство структуры не обязывает к одинаковым оценкам',
        calibrationHint:
          'причина различия должна быть проверяемой: состав функций, требования проверки, среда эксплуатации',
        estimatedCostDelta: null,
        confidence: 'medium',
      });
    }
  }

  /* V5. Оценка не согласована со сложностью взаимодействий.
     (а) много связей при минимальной C_блока; (б) C_домена существенно выше
     медианы доверенных доменов с функциями безопасности при меньшем числе
     функций и связей. Число проверок не подменяет трудоёмкость — правило
     только о согласованности оценки со структурой. */
  for (const fact of trusted) {
    const e = fact.eIn + fact.eOut;
    if (e >= thresholds.v5EdgeMin && fact.blockCost <= thresholds.v5ComplexityMax) {
      findings.push({
        ruleId: CALIBRATION_RULE_ID.v5,
        severity: 'warning',
        category: 'calibration',
        domains: [fact.id],
        domainDetails: [domainDetail(fact)],
        title: 'Оценка домена не согласована со сложностью взаимодействий',
        explanation:
          `домен ${fact.id} («${fact.name}») имеет E = ${e} связей (≥ порога ` +
          `${thresholds.v5EdgeMin}) при C_блока = ${fact.blockCost} — оценка может ` +
          `не отражать сложность взаимодействия`,
        evidence: [
          `домен ${fact.id}: E_вх = ${fact.eIn}, E_исх = ${fact.eOut}`,
          `C_блока = ${fact.blockCost} ≤ порога ${thresholds.v5ComplexityMax}`,
          `множитель связности M уже входит в C_домена = ${fact.domainCost}`,
        ],
        recommendation:
          'сверьте сложность взаимодействия домена и допущения, на основе которых назначена оценка',
        calibrationHint:
          'число связей — не трудоёмкость проверки; используйте его как триггер сверки, а не как формулу',
        estimatedCostDelta: null,
        confidence: 'medium',
      });
    }
  }
  const comparableCosts = comparable.map((f) => f.domainCost);
  if (comparable.length >= 2) {
    const medianCost = lowerMedian(comparableCosts);
    const medianWork = lowerMedian(
      comparable.map((f) => f.placement.critical.length + f.placement.nonCritical.length + f.eIn + f.eOut),
    );
    for (const fact of comparable) {
      const work = fact.placement.critical.length + fact.placement.nonCritical.length + fact.eIn + fact.eOut;
      if (
        medianCost > 0 &&
        fact.domainCost >= thresholds.v5MedianRatio * medianCost &&
        work < medianWork
      ) {
        findings.push({
          ruleId: CALIBRATION_RULE_ID.v5,
          severity: 'info',
          category: 'calibration',
          domains: [fact.id],
          domainDetails: [domainDetail(fact)],
          title: 'Оценка домена существенно выше медианы при меньшей нагрузке',
          explanation:
            `домен ${fact.id} («${fact.name}») имеет C_домена = ${fact.domainCost} — ` +
            `не менее чем в ${thresholds.v5MedianRatio} раза выше медианы доверенных ` +
            `доменов (${medianCost}) — при меньшем числе функций и связей (${work} против ` +
            `медианы ${medianWork})`,
          evidence: [
            `домен ${fact.id}: C_домена = ${fact.domainCost}, функций ${fact.placement.critical.length + fact.placement.nonCritical.length}, связей ${fact.eIn + fact.eOut}`,
            `медиана C_домена доверенных с функциями безопасности: ${medianCost}`,
            `медиана «функции + связи»: ${medianWork}`,
          ],
          recommendation:
            'сверьте оценку домена и допущения, использованные при её назначении, с сопоставимыми доменами',
          calibrationHint:
            'сравнение с медианой — триггер сверки, а не требование одинаковых оценок',
          estimatedCostDelta: null,
          confidence: 'low',
        });
      }
    }
  }

  /* V6. Ограничение модели: поля provenance нет, проверка заполненности
     не реализуема. Выдаётся один раз и только при наличии находок V1–V5:
     само по себе ограничение — предмет документации, а не предупреждение
     на каждом «Проверить». */
  if (findings.length > 0) {
    findings.push({
      ruleId: CALIBRATION_RULE_ID.v6,
      severity: 'info',
      category: 'model-quality',
      domains: [],
      title: 'Модель не хранит обоснования численных оценок',
      explanation:
        'в модели данных нет поля provenance (обоснование ручных оценок C_блока и C_функции), ' +
        'поэтому правило V6 «оценка без обоснования» не проверяется; ограничение зафиксировано в документации',
      evidence: [
        'Block и SecurityFunction не содержат полей обоснования оценки (src/engine/types.ts)',
      ],
      recommendation:
        'фиксируйте допущения и основания численных оценок во внешних документах проекта до введения поля provenance',
      calibrationHint:
        'для калибровки по факту сертификации понадобятся обоснования оценок вместе с фактическими затратами',
      estimatedCostDelta: null,
      confidence: 'high',
    });
  }

  return findings;
}

/**
 * Находки → сообщения реестра W-кодов для панели «Проверить» и CLI check.
 * Текст начинается с ruleId (стабильный адрес правила) и содержит факты;
 * fix_hint для каждого кода — в io/errors.ts.
 */
export function findingsToMessages(findings: CalibrationFinding[]): ImportMessage[] {
  return findings.map((finding) =>
    warn(RULE_CODE[finding.ruleId] ?? 'W-000', `${finding.ruleId} — ${finding.explanation}`, {
      path: finding.domains.length > 0 ? `blocks[${finding.domains.join(',')}]` : undefined,
    }),
  );
}
