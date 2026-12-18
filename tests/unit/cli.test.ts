/**
 * Тесты CLI «skib» — v0.03.01 (интеграция с ИИ-агентами, топ-5 задача №1).
 * CLI запускается тем же Node, что и тесты: движок без сборки через
 * cli/ts-hook.mjs. Проверяются команды, коды возврата, fix_hint и
 * round-trip канонического экспорта.
 */

import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStateYaml } from '../../src/io/stateFile';
import { recalcCosts } from '../../src/engine/cost';
import { APP_VERSION } from '../../src/engine/types';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const cliPath = fileURLToPath(new URL('../../cli/skib.mjs', import.meta.url));

function runCli(args, options = {}) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    // Предупреждение MODULE_TYPELESS в stderr не мешает JSON в stdout,
    // но для чистоты машиночитаемого вывода оно подавляется (как в Makefile).
    env: { ...process.env, NODE_OPTIONS: '--no-warnings' },
    ...options,
  });
}

function parseJson(result) {
  return JSON.parse(result.stdout);
}

describe('CLI «skib» — команды и коды возврата (v0.03.01)', () => {
  it('version: версия совпадает с APP_VERSION', () => {
    const result = runCli(['version']);
    expect(result.status).toBe(0);
    expect(parseJson(result)).toEqual({ command: 'version', ok: true, version: APP_VERSION });
  });

  it('validate: корректный пример — ok, код возврата 0, контроль 486', () => {
    const result = runCli(['validate', 'samples/robot/state.yaml']);
    expect(result.status).toBe(0);
    const parsed = parseJson(result);
    expect(parsed.ok).toBe(true);
    expect(parsed.errors).toEqual([]);
    expect(parsed.summary.systemCost).toBe(486);
  });

  it('validate: битый YAML — код 1, E-001 с подсказкой fix_hint', () => {
    const dir = mkdtempSync(join(tmpdir(), 'skib-cli-'));
    const file = join(dir, 'broken.yaml');
    writeFileSync(file, 'version: [1\narchitecture: :\n', 'utf8');
    try {
      const result = runCli(['validate', file]);
      expect(result.status).toBe(1);
      const parsed = parseJson(result);
      expect(parsed.ok).toBe(false);
      expect(parsed.errors[0].code).toBe('E-001');
      expect(parsed.errors[0].hint).not.toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('validate: несуществующий файл — код 2 и сообщение об ошибке', () => {
    const result = runCli(['validate', 'no-such-file.yaml']);
    expect(result.status).toBe(2);
    const parsed = parseJson(result);
    expect(parsed.ok).toBe(false);
    expect(parsed.error).toContain('не найден');
  });

  it('check: пример без размещений обязательных функций — E-501 и W-006, код 1', () => {
    const result = runCli(['check', 'samples/robot/state.yaml']);
    expect(result.status).toBe(1);
    const parsed = parseJson(result);
    expect(parsed.ok).toBe(false);
    expect(parsed.errors.map((m) => m.code)).toContain('E-501');
    expect(parsed.warnings.map((m) => m.code)).toContain('W-006');
    for (const message of [...parsed.errors, ...parsed.warnings]) {
      expect(message.hint).not.toBeNull();
    }
  });

  it('metrics: метрики robot — C_системы 486, размер ДВБ 3', () => {
    const result = runCli(['metrics', 'samples/robot/state.yaml']);
    expect(result.status).toBe(0);
    const parsed = parseJson(result);
    expect(parsed.metrics.systemCost).toBe(486);
    expect(parsed.metrics.dvb.size).toBe(3);
    expect(parsed.metrics.groups.count).toBe(1);
    // Правила калибровки оценок в машинном снимке (v0.03.02b).
    expect(parsed.metrics.calibration.byRule.V1_MULTIPLE_SECURITY_FUNCTIONS).toBe(2);
    expect(parsed.metrics.calibration.count).toBeGreaterThan(0);
    expect(parsed.metrics.calibration.findings[0].ruleId).toMatch(/^V[1-6]_/);
  });

  it('check: правила калибровки — находки V1 и пороги по умолчанию', () => {
    const result = runCli(['check', 'samples/robot/state.yaml']);
    const parsed = parseJson(result);
    expect(parsed.calibration.count).toBeGreaterThan(0);
    expect(parsed.calibration.byRule.V1_MULTIPLE_SECURITY_FUNCTIONS).toBe(2);
    expect(parsed.calibration.thresholds).toEqual({
      v2ComplexityMax: 1,
      v4FunctionTolerance: 1,
      v4EdgeTolerance: 2,
      v4EstimateRatio: 3,
      v5EdgeMin: 6,
      v5ComplexityMax: 1,
      v5MedianRatio: 3,
    });
    const v1 = parsed.calibration.findings.filter(
      (f) => f.ruleId === 'V1_MULTIPLE_SECURITY_FUNCTIONS',
    );
    for (const finding of v1) {
      expect(finding.severity).toBe('warning');
      expect(finding.category).toBe('security');
      expect(finding.evidence.length).toBeGreaterThan(0);
    }
  });

  it('check: переопределение порогов --calib-v2-max включает V2 на robot', () => {
    const result = runCli(['check', 'samples/robot/state.yaml', '--calib-v2-max', '100']);
    expect(result.status).toBe(1); // ошибки E-501 никуда не деваются
    const parsed = parseJson(result);
    expect(parsed.calibration.thresholds.v2ComplexityMax).toBe(100);
    // blk-plan (4) и blk-link (2) — многофункциональные доверенные домены с
    // низким C_блока; blk-drive (3) — одна функция, V2 не срабатывает.
    expect(parsed.calibration.byRule.V2_LOW_COMPLEXITY_FUNCTION_RICH).toBe(2);
  });

  it('check: некорректный порог --calib-v4-ratio — код 2 и сообщение об ошибке', () => {
    const result = runCli(['check', 'samples/robot/state.yaml', '--calib-v4-ratio', 'abc']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('--calib-v4-ratio');
  });

  it('iteration export: запись итерации robot — прогноз 486, ревизия sha256', () => {
    const result = runCli(['iteration', 'export', 'samples/robot/state.yaml']);
    expect(result.status).toBe(0);
    const parsed = parseJson(result);
    expect(parsed.ok).toBe(true);
    expect(parsed.record.kind).toBe('skib-iteration-record');
    expect(parsed.record.recordVersion).toBe(1);
    expect(parsed.record.modelVersion).toBe('arch-proxy-1');
    expect(parsed.record.architectureRevision).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(parsed.record.estimate.systemCost).toBe(486);
    const sum = parsed.record.estimate.breakdown.domains.reduce(
      (acc: number, d: { domainCost: number }) => acc + d.domainCost,
      0,
    );
    expect(sum).toBe(486);
    expect(parsed.record.actual).toBeNull();
  });

  it('iteration export/record: факт сертификации записывается, прогноз сохраняется', () => {
    const dir = mkdtempSync(join(tmpdir(), 'skib-cli-'));
    const recordFile = join(dir, 'record.json');
    try {
      const exported = runCli(['iteration', 'export', 'samples/robot/state.yaml', '--out', recordFile]);
      expect(exported.status).toBe(0);
      const recorded = runCli([
        'iteration', 'record', recordFile,
        '--actual-cost', '120',
        '--actual-scope', 'primary',
        '--volumes-initial', '15',
        '--notes', 'первая сертификация',
        '--changes', 'добавлен фильтр на входе',
      ]);
      expect(recorded.status).toBe(0);
      const parsed = parseJson(recorded);
      expect(parsed.ok).toBe(true);
      expect(parsed.record.actual.certificationCost).toBe(120);
      expect(parsed.record.actual.scope).toBe('primary');
      expect(parsed.record.actual.volumes.initialChecks).toBe(15);
      expect(parsed.record.postImplementationChanges).toBe('добавлен фильтр на входе');
      // Прогноз и0 не перезаписан фактом.
      expect(parsed.record.estimate.systemCost).toBe(486);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('iteration record без --actual-cost — код 2', () => {
    const dir = mkdtempSync(join(tmpdir(), 'skib-cli-'));
    const recordFile = join(dir, 'record.json');
    try {
      runCli(['iteration', 'export', 'samples/robot/state.yaml', '--out', recordFile]);
      const result = runCli(['iteration', 'record', recordFile]);
      expect(result.status).toBe(2);
      const parsed = parseJson(result);
      expect(parsed.ok).toBe(false);
      expect(parsed.error).toContain('--actual-cost');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('iteration: неизвестная подкоманда — код 2', () => {
    const result = runCli(['iteration', 'frobnicate', 'samples/robot/state.yaml']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('export, record');
  });

  it('compare: robot против удешевлённой версии — снижение прогноза и факт', () => {
    const dir = mkdtempSync(join(tmpdir(), 'skib-cli-'));
    const candidate = join(dir, 'candidate.yaml');
    try {
      const baseline = readFileSync('samples/robot/state.yaml', 'utf8');
      // Удешевление: blk-plan 4 → 1 (первое вхождение стоимости планировщика).
      const modified = baseline.replace('cost: 4', 'cost: 1');
      expect(modified).not.toBe(baseline);
      writeFileSync(candidate, modified, 'utf8');
      const result = runCli([
        'compare', 'samples/robot/state.yaml', candidate,
        '--actual-baseline', '100',
        '--actual-candidate', '60',
        '--scope', 'recertification',
      ]);
      expect(result.status).toBe(0);
      const parsed = parseJson(result);
      expect(parsed.ok).toBe(true);
      expect(parsed.forecast.denominator).toBe(486);
      expect(parsed.forecast.expectedReduction).toBe(180);
      expect(parsed.forecast.expectedReductionPercent).toBe(37);
      expect(parsed.domainChanges.changed).toEqual([
        { id: 'blk-plan', from: 240, to: 60, delta: -180 },
      ]);
      expect(parsed.actual.actualReduction).toBe(40);
      expect(parsed.actual.actualReductionPercent).toBe(40);
      expect(parsed.actual.forecastVsActual.deviationPercentPoints).toBe(-3);
      expect(parsed.notes.some((n: string) => n.includes('корреляцией'))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('compare: без второго файла — код 2', () => {
    const result = runCli(['compare', 'samples/robot/state.yaml']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('compare <baseline.yaml> <candidate.yaml>');
  });


  it('advice: советы vessel — JSON с kind и deltaC; baseline validated, гейт открыт', () => {
    const result = runCli(['advice', 'samples/vessel/state.yaml']);
    expect(result.status).toBe(0);
    const parsed = parseJson(result);
    expect(parsed.ok).toBe(true);
    expect(Array.isArray(parsed.advice)).toBe(true);
    expect(parsed.advice.length).toBeGreaterThan(0);
    for (const advice of parsed.advice) {
      expect(typeof advice.kind).toBe('string');
      if (advice.deltaC !== null) expect(advice.deltaC).toBeGreaterThan(0);
    }
    // Гейт оптимизации (v0.03.02f): чистая база — экономика разрешена.
    expect(parsed.baseline.status).toBe('validated');
    expect(parsed.baseline.economicsReliable).toBe(true);
    expect(parsed.optimizationAllowed).toBe(true);
    expect(parsed.problemDomains).toEqual([]);
  });

  it('advice: V2 baseline diagnostic and non-positive structural split are exposed', () => {
    const dir = mkdtempSync(join(tmpdir(), 'skib-cli-'));
    const file = join(dir, 'underestimated.yaml');
    writeFileSync(file, [
      'version: 1', 'architecture:', '  blocks:',
      '    - { id: d-pair, name: "Парный домен", cost: 1 }', '  edges: []',
      'security:', '  goals:', '    - { id: t-main, name: "Цель" }', '  functions:',
      '    - id: f-p1', '      name: "Критичная 1"', '      cost: 1',
      '      implements: [{ goal: t-main, weight: mandatory }]',
      '    - id: f-p2', '      name: "Критичная 2"', '      cost: 1',
      '      implements: [{ goal: t-main, weight: mandatory }]',
      'assignments:', '  - { function: f-p1, block: d-pair }', '  - { function: f-p2, block: d-pair }',
      'meta: {}', '',
    ].join('\n'), 'utf8');
    try {
      const result = runCli(['advice', file]);
      expect(result.status).toBe(0);
      const parsed = parseJson(result);
      expect(parsed.baseline.status).toBe('provisional');
      expect(parsed.baseline.economicsReliable).toBe(false);
      // Гейт оптимизации (v0.03.02f, задача #2 P2): provisional закрывает
      // экономическую оптимизацию машиночитаемым полем и списком доменов.
      expect(parsed.optimizationAllowed).toBe(false);
      expect(parsed.problemDomains).toEqual(['d-pair']);
      expect(parsed.baseline.correctionGuidance).toContain('optimizationAllowed = false');
      expect(parsed.baseline.correctionGuidance).toContain('подтверждённой экономией');
      expect(parsed.warnings.some((w) => w.code === 'W-022')).toBe(true);
      expect(parsed.baseline.diagnostics[0].suggestedBlockCostMinimum).toBe(2);
      // Машиночитаемые детали домена (v0.03.02f, P1): класс, ФБ, оценка.
      expect(parsed.baseline.diagnostics[0].domainDetails).toEqual([
        {
          domainId: 'd-pair',
          trustClass: 'ddb',
          functions: [
            { id: 'f-p1', critical: true },
            { id: 'f-p2', critical: true },
          ],
          blockCost: 1,
          domainCost: 10,
          edgesIn: 0,
          edgesOut: 0,
        },
      ]);
      // Нейтральные структурные кандидаты (v0.03.02f, P3): securitySplits
      // переименованы в structuralSplits с полным составом кандидата.
      expect(parsed.structuralSplits.length).toBeGreaterThan(0);
      expect(parsed.structuralSplits.every((x) => x.deltaCStatus === 'provisional')).toBe(true);
      expect(parsed.structuralSplits.every((x) => x.motivation === 'structural')).toBe(true);
      for (const split of parsed.structuralSplits) {
        expect(split.sourceDomain).toBe('d-pair');
        expect(split.parts).toHaveLength(2);
        expect(split.movedFunctions.length).toBeGreaterThan(0);
        expect(split.flows.length).toBeGreaterThan(0);
        expect(split.constraints.length).toBeGreaterThan(0);
        expect(split.constraints.some((c) => c.includes('не является доказанным повышением безопасности'))).toBe(true);
      }
      /* Билинейная модель стоимости даёт разбиениям строго положительную
         экономию: структурные кандидаты показываются независимо от знака ΔC,
         но фактически все они положительны. */
      expect(parsed.structuralSplits.every((x) => x.deltaC !== null && x.deltaC > 0)).toBe(true);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('export --format state: канонический экспорт читается обратно без потерь (round-trip)', () => {
    const result = runCli(['export', 'samples/robot/state.yaml', '--format', 'state']);
    expect(result.status).toBe(0);
    const parsed = parseJson(result);
    expect(parsed.ok).toBe(true);
    const roundTrip = parseStateYaml(parsed.content);
    expect(roundTrip.errors).toEqual([]);
    expect(recalcCosts(roundTrip.model!).systemCost).toBe(486);
  });

  it('export --format plantuml: текст начинается с @startuml', () => {
    const result = runCli(['export', 'samples/robot/state.yaml', '--format', 'plantuml']);
    expect(result.status).toBe(0);
    const parsed = parseJson(result);
    expect(parsed.content.startsWith('@startuml')).toBe(true);
  });

  it('check: разрыв ДП↔ДАП (стрелка ДП без связи ДАП) — E-601 с fix_hint, код 1 (v0.03.01c)', () => {
    // state.yaml со встроенными ДП: связь d-src → d-dst удалена, стрелка ДП
    // осталась — общий чек «Проверить» обязан это поймать (кросс-проверка).
    const dir = mkdtempSync(join(tmpdir(), 'skib-cli-'));
    const file = join(dir, 'cross-gap.yaml');
    const state = [
      'version: 1',
      'architecture:',
      '  blocks:',
      '    - id: d-src',
      '      name: "01. Источник"',
      '      cost: 1',
      '    - id: d-dst',
      '      name: "02. Приёмник"',
      '      cost: 1',
      '  edges: [] # связь удалена — расхождение ДП↔ДАП',
      'security:',
      '  goals:',
      '    - id: t-1',
      '      name: Цель',
      '  functions:',
      '    - id: f-1',
      '      name: Функция',
      '      cost: 1',
      '      implements:',
      '        - goal: t-1',
      '          weight: mandatory',
      'assignments:',
      '  - function: f-1',
      '    block: d-src',
      'sequences:',
      '  - id: seq-1',
      '    name: Сценарий',
      '    lifelines: [d-src, d-dst]',
      '    arrows:',
      '      - id: a-1',
      '        from: d-src',
      '        to: d-dst',
      '    blocks: []',
    ].join('\n');
    writeFileSync(file, `${state}\n`, 'utf8');
    try {
      // Структурная валидация (validate) не приписывает семантических ошибок.
      const validateResult = runCli(['validate', file]);
      expect(validateResult.status).toBe(0);
      expect(parseJson(validateResult).errors).toEqual([]);

      // Семантический чек ловит разрыв: E-601 с подсказкой, код возврата 1.
      const result = runCli(['check', file]);
      expect(result.status).toBe(1);
      const parsed = parseJson(result);
      expect(parsed.ok).toBe(false);
      const e601 = parsed.errors.find((m) => m.code === 'E-601');
      expect(e601).toBeDefined();
      expect(e601.message).toContain('01. Источник → 02. Приёмник');
      expect(e601.hint).toContain('связ');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('check: та же модель со связью ДАП — чек чист, код 0', () => {
    const dir = mkdtempSync(join(tmpdir(), 'skib-cli-'));
    const file = join(dir, 'cross-clean.yaml');
    const state = [
      'version: 1',
      'architecture:',
      '  blocks:',
      '    - id: d-src',
      '      name: "01. Источник"',
      '      cost: 1',
      '    - id: d-dst',
      '      name: "02. Приёмник"',
      '      cost: 1',
      '  edges:',
      '    - id: e-1',
      '      from: d-src',
      '      to: d-dst',
      'security:',
      '  goals:',
      '    - id: t-1',
      '      name: Цель',
      '  functions:',
      '    - id: f-1',
      '      name: Функция',
      '      cost: 1',
      '      implements:',
      '        - goal: t-1',
      '          weight: mandatory',
      'assignments:',
      '  - function: f-1',
      '    block: d-src',
      'sequences:',
      '  - id: seq-1',
      '    name: Сценарий',
      '    lifelines: [d-src, d-dst]',
      '    arrows:',
      '      - id: a-1',
      '        from: d-src',
      '        to: d-dst',
      '    blocks: []',
    ].join('\n');
    writeFileSync(file, `${state}\n`, 'utf8');
    try {
      const result = runCli(['check', file]);
      expect(result.status).toBe(0);
      const parsed = parseJson(result);
      expect(parsed.ok).toBe(true);
      expect(parsed.errors).toEqual([]);
      expect(parsed.warnings).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('schema: JSON-схема state.yaml v1 — version const 1', () => {
    const result = runCli(['schema']);
    expect(result.status).toBe(0);
    const parsed = parseJson(result);
    expect(parsed.ok).toBe(true);
    expect(parsed.schema.properties.version.const).toBe(1);
    expect(parsed.schema.required).toEqual(['version', 'architecture', 'security', 'assignments']);
  });

  it('неизвестная команда — код 2 и подсказка о --help', () => {
    const result = runCli(['frobnicate']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('--help');
  });
});
