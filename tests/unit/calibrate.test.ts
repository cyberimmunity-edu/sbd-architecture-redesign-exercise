/**
 * Тесты валидатора численных оценок доверенных доменов — v0.03.02b
 * (внешнее задание «Architecture validation and security-domain cost
 * calibration»). Покрываются критерии приёмки раздела 8: позитивные и
 * негативные случаи каждого правила V1–V6, уникальный подсчёт функций,
 * недоверенные домены не флагаются доверенными правилами, детерминизм,
 * немутация источника, ΔC только через существующий пересчёт, находка не
 * отбрасывается при ΔC = 0/отрицательном (она в этом случае просто без ΔC).
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  validateEstimates,
  findingsToMessages,
  resolveThresholds,
  DEFAULT_CALIBRATION_THRESHOLDS,
  CALIBRATION_RULE_ID,
} from '../../src/engine/calibrate';
import { splitVariants, adviceCandidate } from '../../src/engine/advisor';
import { recalcCosts } from '../../src/engine/cost';
import { parseStateYaml } from '../../src/io/stateFile';
import { emptyProject } from '../../src/engine/types';
import type { Assignment, Block, Edge, Goal, Project, SecurityFunction } from '../../src/engine/types';

/** Внешняя недоверенная система → ДДБПЦД с двумя критичными и одной некритичной функцией. */
function ddbpcdMixedProject(): Project {
  const blocks: Block[] = [
    { id: 'ext-sensor', name: 'Внешний датчик', cost: 0, external: true },
    { id: 'd-main', name: 'Основной домен', cost: 1 },
    { id: 'd-sink', name: 'Приёмник', cost: 1 },
  ];
  const edges: Edge[] = [
    { id: 'e-in', from: 'ext-sensor', to: 'd-main' },
    { id: 'e-out', from: 'd-main', to: 'd-sink' },
  ];
  const goals: Goal[] = [{ id: 't-main', name: 'Достоверные данные' }];
  const functions: SecurityFunction[] = [
    { id: 'f-a', name: 'Фильтрация', cost: 3, implements: [{ goal: 't-main', weight: 'mandatory' }] },
    { id: 'f-b', name: 'Обработка', cost: 7 },
    { id: 'f-c', name: 'Контроль доступа', cost: 2, implements: [{ goal: 't-main', weight: 'mandatory' }] },
  ];
  const assignments: Assignment[] = [
    { function: 'f-a', block: 'd-main' },
    { function: 'f-b', block: 'd-main' },
    { function: 'f-c', block: 'd-main' },
  ];
  return { architecture: { blocks, edges }, security: { goals, functions }, assignments, meta: {} };
}

/** Недоверенный домен только с некритичными функциями (негативный сценарий). */
function ndbNonCriticalProject(): Project {
  const blocks: Block[] = [
    { id: 'ext-sensor', name: 'Внешний датчик', cost: 0, external: true },
    { id: 'd-main', name: 'Основной домен', cost: 1 },
    { id: 'd-sink', name: 'Приёмник', cost: 1 },
  ];
  const edges: Edge[] = [
    { id: 'e-in', from: 'ext-sensor', to: 'd-main' },
    { id: 'e-out', from: 'd-main', to: 'd-sink' },
  ];
  const goals: Goal[] = [{ id: 't-main', name: 'Достоверные данные' }];
  const functions: SecurityFunction[] = [
    { id: 'f-a', name: 'Фильтрация', cost: 3, implements: [{ goal: 't-main', weight: 'mandatory' }] },
    { id: 'f-b', name: 'Обработка', cost: 7 },
    { id: 'f-d', name: 'Вспомогательная', cost: 1 },
  ];
  const assignments: Assignment[] = [
    { function: 'f-a', block: 'd-main' },
    { function: 'f-b', block: 'd-sink' },
    { function: 'f-d', block: 'd-sink' },
  ];
  return { architecture: { blocks, edges }, security: { goals, functions }, assignments, meta: {} };
}

/** Два сходных доверенных домена с настраиваемыми оценками и составами. */
function pairProject(opts?: {
  costA?: number;
  costB?: number;
  fnCountB?: number;
  extraEdgesB?: number;
}): Project {
  const costA = opts?.costA ?? 1;
  const costB = opts?.costB ?? 10;
  const fnCountB = opts?.fnCountB ?? 1;
  const extraEdgesB = opts?.extraEdgesB ?? 0;
  const blocks: Block[] = [
    { id: 'ext-trusted', name: 'Доверенная смежная', cost: 0, external: true, trusted: true },
    { id: 'd-a', name: 'Домен А', cost: costA },
    { id: 'd-b', name: 'Домен Б', cost: costB },
    { id: 'd-b-sink', name: 'Приёмник Б', cost: 1 },
  ];
  const goals: Goal[] = [{ id: 't-main', name: 'Цель' }];
  const functions: SecurityFunction[] = [
    { id: 'f-a1', name: 'Функция А', cost: 1, implements: [{ goal: 't-main', weight: 'mandatory' }] },
  ];
  const assignments: Assignment[] = [{ function: 'f-a1', block: 'd-a' }];
  for (let i = 1; i <= fnCountB; i++) {
    functions.push({
      id: `f-b${i}`,
      name: `Функция Б${i}`,
      cost: 1,
      implements: [{ goal: 't-main', weight: 'mandatory' }],
    });
    assignments.push({ function: `f-b${i}`, block: 'd-b' });
  }
  const edges: Edge[] = [
    { id: 'e-a-in', from: 'ext-trusted', to: 'd-a' },
    { id: 'e-b-in', from: 'ext-trusted', to: 'd-b' },
    { id: 'e-b-out', from: 'd-b', to: 'd-b-sink' },
  ];
  // Дополнительные связи Б (только к уже существующим узлам — петли запрещены).
  for (let i = 1; i <= extraEdgesB; i++) {
    edges.push({ id: `e-b-extra-${i}`, from: 'ext-trusted', to: 'd-b' });
  }
  return { architecture: { blocks, edges }, security: { goals, functions }, assignments, meta: {} };
}

/** Доверенный домен с заданным числом связей и минимальной оценкой (V5a). */
function denseProject(edgeCount: number): Project {
  const blocks: Block[] = [
    { id: 'ext-trusted', name: 'Доверенная смежная', cost: 0, external: true, trusted: true },
    { id: 'd-hub', name: 'Концентратор', cost: 1 },
    ...Array.from({ length: edgeCount }, (_, i) => ({
      id: `d-s${i}`,
      name: `Приёмник ${i}`,
      cost: 1,
    })),
  ];
  const goals: Goal[] = [{ id: 't-main', name: 'Цель' }];
  const functions: SecurityFunction[] = [
    { id: 'f-hub', name: 'Контроль', cost: 1, implements: [{ goal: 't-main', weight: 'mandatory' }] },
  ];
  const edges: Edge[] = [];
  // Половина связей — входящие от внешней, половина — исходящие к приёмникам.
  const half = Math.floor(edgeCount / 2);
  for (let i = 0; i < half; i++) edges.push({ id: `e-in-${i}`, from: 'ext-trusted', to: 'd-hub' });
  for (let i = half; i < edgeCount; i++) edges.push({ id: `e-out-${i}`, from: 'd-hub', to: `d-s${i}` });
  const assignments: Assignment[] = [{ function: 'f-hub', block: 'd-hub' }];
  return { architecture: { blocks, edges }, security: { goals, functions }, assignments, meta: {} };
}

/** Три доверенных домена: один дорогой и «лёгкий», два дешёвых нагруженных (V5b). */
function medianProject(bigCost: number): Project {
  const blocks: Block[] = [
    { id: 'ext-trusted', name: 'Доверенная смежная', cost: 0, external: true, trusted: true },
    { id: 'd-big', name: 'Дорогой домен', cost: bigCost },
    { id: 'd-m1', name: 'Мид 1', cost: 10 },
    { id: 'd-m2', name: 'Мид 2', cost: 10 },
    { id: 'd-s1', name: 'Приёмник 1', cost: 1 },
    { id: 'd-s2', name: 'Приёмник 2', cost: 1 },
  ];
  const goals: Goal[] = [{ id: 't-main', name: 'Цель' }];
  const fn = (id: string, block: string): SecurityFunction => ({
    id,
    name: id,
    cost: 1,
    implements: [{ goal: 't-main', weight: 'mandatory' }],
  });
  const functions: SecurityFunction[] = [fn('f-big', 'd-big'), fn('f-m1', 'd-m1'), fn('f-m2', 'd-m2')];
  const assignments: Assignment[] = [
    { function: 'f-big', block: 'd-big' },
    { function: 'f-m1', block: 'd-m1' },
    { function: 'f-m2', block: 'd-m2' },
  ];
  const edges: Edge[] = [
    { id: 'e-m1-in', from: 'ext-trusted', to: 'd-m1' },
    { id: 'e-m1-out', from: 'd-m1', to: 'd-s1' },
    { id: 'e-m2-in', from: 'ext-trusted', to: 'd-m2' },
    { id: 'e-m2-out', from: 'd-m2', to: 'd-s2' },
  ];
  return { architecture: { blocks, edges }, security: { goals, functions }, assignments, meta: {} };
}

/** Доверенный домен из двух критичных функций без связей — разбиение не даёт экономии. */
function isolatedPairProject(): Project {
  const blocks: Block[] = [
    { id: 'd-pair', name: 'Парный домен', cost: 10 },
  ];
  const goals: Goal[] = [{ id: 't-main', name: 'Цель' }];
  const functions: SecurityFunction[] = [
    { id: 'f-p1', name: 'Критичная 1', cost: 1, implements: [{ goal: 't-main', weight: 'mandatory' }] },
    { id: 'f-p2', name: 'Критичная 2', cost: 1, implements: [{ goal: 't-main', weight: 'mandatory' }] },
  ];
  const assignments: Assignment[] = [
    { function: 'f-p1', block: 'd-pair' },
    { function: 'f-p2', block: 'd-pair' },
  ];
  return { architecture: { blocks, edges: [] }, security: { goals, functions }, assignments, meta: {} };
}

function loadSample(name: string): Project {
  const text = readFileSync(new URL(`../../src/samples/${name}/state.yaml`, import.meta.url), import.meta.url ? 'utf8' : 'utf8');
  const parsed = parseStateYaml(text);
  expect(parsed.errors).toEqual([]);
  return parsed.model!;
}

function ruleIdsOf(findings: ReturnType<typeof validateEstimates>): string[] {
  return findings.map((f) => f.ruleId);
}

describe('V1 — несколько функций безопасности в доверенном домене', () => {
  it('срабатывает на ДДБПЦД с двумя критичными функциями; ΔC — лучший вариант разбиения', () => {
    const project = ddbpcdMixedProject();
    const findings = validateEstimates(project);
    const v1 = findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v1);
    expect(v1).toBeDefined();
    expect(v1!.domains).toEqual(['d-main']);
    expect(v1!.category).toBe('security');
    expect(v1!.severity).toBe('warning');
    expect(JSON.stringify(v1!.evidence)).toContain('f-a');
    expect(JSON.stringify(v1!.evidence)).toContain('f-c');
    // ΔC берётся из готового перебора советчика (тот же кандидат).
    const variants = splitVariants(project, 'd-main');
    expect(v1!.estimatedCostDelta).toBe(variants.length > 0 ? variants[0].deltaC : null);
    if (variants.length > 0 && v1!.estimatedCostDelta !== null) {
      // ΔC равна точной разности пересчётов оригинала и кандидата (критерий 2).
      const candidate = adviceCandidate(project, {
        kind: variants[0].kind,
        blocks: variants[0].blocks,
        functions: variants[0].functions,
      });
      expect(candidate).not.toBeNull();
      const before = recalcCosts(project).systemCost;
      const after = recalcCosts(candidate!.project).systemCost;
      expect(v1!.estimatedCostDelta).toBe(before - after);
    }
  });

  it('одна функция безопасности — правила не срабатывает', () => {
    const project = ddbpcdMixedProject();
    const alone: Project = { ...project, assignments: [{ function: 'f-a', block: 'd-main' }] };
    expect(validateEstimates(alone).find((f) => f.ruleId === CALIBRATION_RULE_ID.v1)).toBeUndefined();
  });

  it('повторная ссылка на ту же функцию не увеличивает счётчик (критерий 2)', () => {
    const project = ddbpcdMixedProject();
    const duplicated: Project = {
      ...project,
      assignments: [
        { function: 'f-a', block: 'd-main' },
        { function: 'f-a', block: 'd-main' },
        { function: 'f-b', block: 'd-main' },
        { function: 'f-c', block: 'd-main' },
      ],
    };
    const findings = validateEstimates(duplicated);
    const v1 = findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v1);
    expect(v1).toBeDefined();
    expect(JSON.stringify(v1!.evidence)).not.toContain('f-a, f-a');
  });

  it('недоверенный домен с некритичными функциями не флагается доверенными правилами (критерий 8)', () => {
    // НДБ не может содержать критичные функции (иначе он стал бы доверенным),
    // поэтому доверенные правила V1–V3 на нём не срабатывают по построению;
    // сценарий с несколькими некритичными функциями фиксирует это.
    const findings = validateEstimates(ndbNonCriticalProject());
    expect(findings).toEqual([]);
  });

  it('ΔC находки совпадает с лучшим вариантом и на доверенном домене без связей', () => {
    const project = isolatedPairProject();
    const v1 = validateEstimates(project).find((f) => f.ruleId === CALIBRATION_RULE_ID.v1);
    expect(v1).toBeDefined();
    const variants = splitVariants(project, 'd-pair');
    expect(variants.length).toBeGreaterThan(0);
    expect(v1!.estimatedCostDelta).toBe(variants[0].deltaC);
    expect(v1!.estimatedCostDelta).toBeGreaterThan(0);
  });
});

describe('V2 — заниженная оценка сложности многофункционального домена', () => {
  it('срабатывает при C_блока = 1 и двух функциях безопасности', () => {
    const project = ddbpcdMixedProject();
    const findings = validateEstimates(project);
    const v2 = findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v2);
    expect(v2).toBeDefined();
    expect(v2!.domains).toEqual(['d-main']);
    expect(v2!.category).toBe('calibration');
    expect(v2!.estimatedCostDelta).toBeNull();
    expect(JSON.stringify(v2!.evidence)).toContain('≤ порога 1');
    // Машиночитаемая деталь домена (v0.03.02f, задача #2 P1): класс, ФБ,
    // критичность, оценки и связи — валидатор модель не меняет.
    const costs = recalcCosts(project);
    expect(v2!.domainDetails).toEqual([
      {
        domainId: 'd-main',
        trustClass: 'ddbpcd',
        functions: [
          { id: 'f-a', critical: true },
          { id: 'f-c', critical: true },
          { id: 'f-b', critical: false },
        ],
        blockCost: 1,
        domainCost: costs.costs.get('d-main')!.domainCost,
        edgesIn: 1,
        edgesOut: 1,
      },
    ]);
  });

  it('не срабатывает при заметной оценке (C_блока = 5)', () => {
    const project = ddbpcdMixedProject();
    const rich: Project = {
      ...project,
      architecture: {
        ...project.architecture,
        blocks: project.architecture.blocks.map((b) => (b.id === 'd-main' ? { ...b, cost: 5 } : b)),
      },
    };
    expect(validateEstimates(rich).find((f) => f.ruleId === CALIBRATION_RULE_ID.v2)).toBeUndefined();
  });

  it('порог переопределяется явно и применяется', () => {
    const project = ddbpcdMixedProject();
    const rich: Project = {
      ...project,
      architecture: {
        ...project.architecture,
        blocks: project.architecture.blocks.map((b) => (b.id === 'd-main' ? { ...b, cost: 5 } : b)),
      },
    };
    const thresholds = resolveThresholds({ v2ComplexityMax: 5 });
    expect(validateEstimates(rich, thresholds).find((f) => f.ruleId === CALIBRATION_RULE_ID.v2)).toBeDefined();
    expect(thresholds.v4EstimateRatio).toBe(DEFAULT_CALIBRATION_THRESHOLDS.v4EstimateRatio);
  });
});

describe('V3 — смешение критичных и некритичных функций', () => {
  it('срабатывает на доверенном домене со смешанным составом', () => {
    const findings = validateEstimates(ddbpcdMixedProject());
    const v3 = findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v3);
    expect(v3).toBeDefined();
    expect(v3!.domains).toEqual(['d-main']);
    expect(v3!.category).toBe('security');
    expect(JSON.stringify(v3!.evidence)).toContain('f-b');
  });

  it('однородный доверенный домен чист (минимальный интерфейсный домен)', () => {
    const project = ddbpcdMixedProject();
    const allCritical: Project = {
      ...project,
      security: {
        ...project.security,
        functions: project.security.functions.map((fn) => ({
          ...fn,
          implements: [{ goal: 't-main', weight: 'mandatory' as const }],
        })),
      },
    };
    expect(validateEstimates(allCritical).find((f) => f.ruleId === CALIBRATION_RULE_ID.v3)).toBeUndefined();
  });

  it('недоверенный смешанный домен не флагается (критерий 8)', () => {
    const findings = validateEstimates(ndbNonCriticalProject());
    expect(findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v3)).toBeUndefined();
  });
});

describe('V4 — неоправданные расхождения оценок сходных доменов', () => {
  it('срабатывает на паре сходных ДДБ с десятикратной разницей C_блока', () => {
    const findings = validateEstimates(pairProject({ costA: 1, costB: 10 }));
    const v4 = findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v4);
    expect(v4).toBeDefined();
    expect(v4!.domains).toEqual(['d-a', 'd-b']);
    expect(v4!.category).toBe('calibration');
    expect(v4!.estimatedCostDelta).toBeNull();
    expect(JSON.stringify(v4!.evidence)).toContain('C_блока = 1');
    expect(JSON.stringify(v4!.evidence)).toContain('C_блока = 10');
  });

  it('двукратная разница в пределах порога — правило молчит', () => {
    const findings = validateEstimates(pairProject({ costA: 1, costB: 2 }));
    expect(findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v4)).toBeUndefined();
  });

  it('разное число функций безопасности вне допуска исключает пару', () => {
    const findings = validateEstimates(
      pairProject({ costA: 1, costB: 10, fnCountB: 3 }),
    );
    expect(findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v4)).toBeUndefined();
  });

  it('расхождение числа связей вне допуска исключает пару', () => {
    const findings = validateEstimates(
      pairProject({ costA: 1, costB: 10, extraEdgesB: 4 }),
    );
    expect(findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v4)).toBeUndefined();
  });

  it('forceTrusted-домен без функций безопасности не участвует в сравнении', () => {
    const base = pairProject({ costA: 1, costB: 10 });
    const withSensor: Project = {
      ...base,
      architecture: {
        ...base.architecture,
        blocks: [
          ...base.architecture.blocks,
          { id: 'd-sensor', name: 'Доверенный датчик', cost: 100, forceTrusted: true },
        ],
      },
    };
    const findings = validateEstimates(withSensor);
    // Пара d-a/d-b по-прежнему срабатывает; пара с датчиком — нет.
    const pairs = findings.filter((f) => f.ruleId === CALIBRATION_RULE_ID.v4);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].domains).toEqual(['d-a', 'd-b']);
  });

  it('недоверенные домены не сравниваются (правило только для доверенных)', () => {
    const base = pairProject({ costA: 1, costB: 10 });
    // Убираем функции из d-a: домен теряет критичность и выходит из ДВБ,
    // пара распадается — правило V4 не срабатывает.
    const untrusted: Project = { ...base, assignments: [{ function: 'f-b1', block: 'd-b' }] };
    expect(validateEstimates(untrusted).find((f) => f.ruleId === CALIBRATION_RULE_ID.v4)).toBeUndefined();
  });
});

describe('V5 — несогласованность оценки со сложностью взаимодействий', () => {
  it('(а) много связей при минимальной C_блока срабатывает', () => {
    const findings = validateEstimates(denseProject(6));
    const v5 = findings.filter((f) => f.ruleId === CALIBRATION_RULE_ID.v5);
    expect(v5.length).toBeGreaterThanOrEqual(1);
    expect(v5.some((f) => JSON.stringify(f.evidence).includes('E_вх'))).toBe(true);
  });

  it('(а) четыре связи — ниже порога, правило молчит', () => {
    const findings = validateEstimates(denseProject(4));
    expect(findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v5 && f.severity === 'warning')).toBeUndefined();
  });

  it('(б) оценка существенно выше медианы при меньшей нагрузке', () => {
    const findings = validateEstimates(medianProject(70));
    const v5b = findings.find(
      (f) => f.ruleId === CALIBRATION_RULE_ID.v5 && f.severity === 'info',
    );
    expect(v5b).toBeDefined();
    expect(v5b!.domains).toEqual(['d-big']);
    expect(JSON.stringify(v5b!.evidence)).toContain('медиана');
  });

  it('(б) при умеренной оценке правило молчит', () => {
    const findings = validateEstimates(medianProject(20));
    expect(
      findings.find((f) => f.ruleId === CALIBRATION_RULE_ID.v5 && f.severity === 'info'),
    ).toBeUndefined();
  });
});

describe('V6 — ограничение модели (нет provenance)', () => {
  it('выдаётся один раз вместе с находками V1–V5', () => {
    const findings = validateEstimates(ddbpcdMixedProject());
    const v6 = findings.filter((f) => f.ruleId === CALIBRATION_RULE_ID.v6);
    expect(v6).toHaveLength(1);
    expect(v6[0].category).toBe('model-quality');
    expect(v6[0].domains).toEqual([]);
    expect(v6[0].estimatedCostDelta).toBeNull();
  });

  it('чистая модель без находок V1–V5 не получает и ограничения V6', () => {
    // Один доверенный домен с одной функцией, сходных пар нет — находок нет.
    const project = pairProject({ costA: 1, costB: 2 });
    const findings = validateEstimates(project);
    expect(findings).toEqual([]);
  });

  it('пустой проект — находок нет', () => {
    expect(validateEstimates(emptyProject())).toEqual([]);
  });
});

describe('Гарантии валидатора — формат, дедупликация, детерминизм, немутация', () => {
  it('находка V1/V3 с ΔC получена существующим пересчётом, без ΔC — null у структурных правил', () => {
    const findings = validateEstimates(ddbpcdMixedProject());
    for (const finding of findings) {
      if (finding.ruleId === CALIBRATION_RULE_ID.v1) {
        expect(finding.estimatedCostDelta).not.toBeNull();
      } else {
        expect(finding.estimatedCostDelta).toBeNull();
      }
    }
  });

  it('дубликатов (правило, домен) нет', () => {
    const findings = validateEstimates(ddbpcdMixedProject());
    const seen = new Set<string>();
    for (const finding of findings) {
      const key = `${finding.ruleId}|${finding.domains.join(',')}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });

  it('все находки содержат evidence и recommendation', () => {
    const findings = validateEstimates(ddbpcdMixedProject());
    for (const finding of findings) {
      expect(finding.evidence.length).toBeGreaterThan(0);
      expect(finding.recommendation.length).toBeGreaterThan(0);
      expect(finding.title.length).toBeGreaterThan(0);
      expect(finding.explanation.length).toBeGreaterThan(0);
    }
  });

  it('детерминизм: одинаковый проект — одинаковый список находок', () => {
    const a = JSON.stringify(validateEstimates(ddbpcdMixedProject()));
    const b = JSON.stringify(validateEstimates(ddbpcdMixedProject()));
    expect(a).toBe(b);
  });

  it('валидатор не мутирует источник (критерий 10)', () => {
    const project = ddbpcdMixedProject();
    const before = structuredClone(project);
    validateEstimates(project);
    expect(project).toEqual(before);
  });

  it('переопределение порогов не меняет пороги по умолчанию', () => {
    const defaults = { ...DEFAULT_CALIBRATION_THRESHOLDS };
    resolveThresholds({ v2ComplexityMax: 99, v5MedianRatio: 2 });
    expect(DEFAULT_CALIBRATION_THRESHOLDS).toEqual(defaults);
  });

  it('примеры репозитория: robot — ровно две находки V1 по доверенным доменам', () => {
    const findings = validateEstimates(loadSample('robot'));
    const v1 = findings.filter((f) => f.ruleId === CALIBRATION_RULE_ID.v1);
    expect(v1.map((f) => f.domains).sort()).toEqual([['blk-link'], ['blk-plan']].sort());
    expect(findings.filter((f) => f.ruleId === CALIBRATION_RULE_ID.v2)).toEqual([]);
  });

  it('findingsToMessages: коды реестра W-021…W-026 и ruleId в начале текста', () => {
    const messages = findingsToMessages(validateEstimates(ddbpcdMixedProject()));
    const codes = messages.map((m) => m.code);
    expect(codes).toContain('W-021');
    expect(codes).toContain('W-022');
    expect(codes).toContain('W-023');
    expect(codes).toContain('W-026');
    for (const message of messages) {
      expect(message.message).toMatch(/^V[1-6]_[A-Z_]+ — /);
    }
  });
});

describe('V2 — диагностика базовой оценки доверенного домена', () => {
  it('срабатывает при одной критичной и одной некритичной уникальной ФБ', () => {
    const project = ddbpcdMixedProject();
    const two: Project = { ...project, assignments: project.assignments.filter((a) => a.function !== 'f-c') };
    const v2 = validateEstimates(two).find((x) => x.ruleId === CALIBRATION_RULE_ID.v2);
    expect(v2).toBeDefined();
    expect(v2!.suggestedBlockCostMinimum).toBe(2);
    expect(v2!.evidence.join(' ')).toContain('f-a, f-b');
  });
  it('дублирующая ссылка не увеличивает число уникальных ФБ', () => {
    const project = ddbpcdMixedProject();
    const one: Project = { ...project, assignments: [{ function: 'f-a', block: 'd-main' }, { function: 'f-a', block: 'd-main' }] };
    expect(validateEstimates(one).find((x) => x.ruleId === CALIBRATION_RULE_ID.v2)).toBeUndefined();
  });
  it('ручная корректировка до 2 снимает предупреждение и пересчитывает стоимость', () => {
    const project = ddbpcdMixedProject();
    const before = recalcCosts(project).systemCost;
    const corrected: Project = { ...project, architecture: { ...project.architecture, blocks: project.architecture.blocks.map((b) => b.id === 'd-main' ? { ...b, cost: 2 } : b) } };
    expect(validateEstimates(corrected).find((x) => x.ruleId === CALIBRATION_RULE_ID.v2)).toBeUndefined();
    expect(recalcCosts(corrected).systemCost).toBeGreaterThan(before);
  });
  it('не применяется к НДБ', () => {
    const project = ndbNonCriticalProject();
    const ndb: Project = { ...project, assignments: [{ function: 'f-b', block: 'd-sink' }, { function: 'f-d', block: 'd-sink' }] };
    expect(validateEstimates(ndb).find((x) => x.ruleId === CALIBRATION_RULE_ID.v2)).toBeUndefined();
  });
});
