/**
 * Сквозная регрессия гейта оптимизации на примере 3 (v0.03.02f, задача #2 P4).
 *
 * Полный сценарий: Validator → W-022 → Advisor provisional/gate →
 * структурные варианты → ручная коррекция тестовой модели → повторная
 * валидация → обновление статуса и доступности экономических рекомендаций.
 *
 * Сверка контрольного значения vessel-optimized (задача #2 P4): 660 было
 * промежуточным значением после з2 (появление неблагонадёжной среды
 * «Радиоэфир», «Радиосвязь» стала ДДБПЦД), действующий эталон — 583
 * (v0.03.02e, раунд 6: оба trusted-split «валидатор + исполнитель»
 * применены, в каждом доверенном домене по одной ФБ, калибровка V1–V6
 * чистая — baseline validated). Вывод задокументирован в CHANGELOG
 * 0.03.02e/0.03.02f и AGENTS.md; контрольное число не менялось.
 */

import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStateYaml } from '../../src/io/stateFile';
import { recalcCosts } from '../../src/engine/cost';
import { validateEstimates, CALIBRATION_RULE_ID } from '../../src/engine/calibrate';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const cliPath = fileURLToPath(new URL('../../cli/skib.mjs', import.meta.url));

function runCli(args: string[]) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '--no-warnings' },
  });
}

function parseJson(result: { stdout: string }) {
  return JSON.parse(result.stdout);
}

/** Тестовая модель «контур связи» до ручной коррекции: ДДБ с 2 ФБ при C_блока = 1. */
function provisionalModelYaml(blockCost: number): string {
  return [
    'version: 1', 'architecture:', '  blocks:',
    `    - { id: blk-radio, name: "Радиосвязь", cost: ${blockCost} }`, '  edges: []',
    'security:', '  goals:', '    - { id: t-main, name: "Достоверные команды" }', '  functions:',
    '    - id: fn-ais-auth', '      name: "Аутентификация АИС"', '      cost: 1',
    '      implements: [{ goal: t-main, weight: mandatory }]',
    '    - id: fn-cmd-auth', '      name: "Контроль подлинности команд"', '      cost: 1',
    '      implements: [{ goal: t-main, weight: mandatory }]',
    'assignments:', '  - { function: fn-ais-auth, block: blk-radio }',
    '  - { function: fn-cmd-auth, block: blk-radio }',
    'meta: {}', '',
  ].join('\n');
}

describe('Гейт оптимизации — сквозной сценарий (v0.03.02f, задача #2 P4)', () => {
  it('эталон vessel-optimized: baseline validated, гейт открыт, домены раунда 6 чисты', () => {
    const statePath = new URL('../fixtures/vessel-optimized/state.yaml', import.meta.url);
    const model = parseStateYaml(readFileSync(statePath, 'utf8')).model!;
    // Калибровка V1–V6 чиста — действующий эталон C_системы = 583.
    expect(validateEstimates(model)).toEqual([]);
    expect(recalcCosts(model).systemCost).toBe(583);
    // Контрольные домены раунда 6: по одной ФБ в каждом — W-022 нет.
    const fnsIn = (blockId: string) => model.assignments.filter((a) => a.block === blockId).length;
    expect(fnsIn('blk-radio')).toBe(1);
    expect(fnsIn('blk-radio-exec')).toBe(1);

    const result = runCli(['advice', 'tests/fixtures/vessel-optimized/state.yaml']);
    expect(result.status).toBe(0);
    const parsed = parseJson(result);
    expect(parsed.baseline.status).toBe('validated');
    expect(parsed.baseline.economicsReliable).toBe(true);
    expect(parsed.optimizationAllowed).toBe(true);
    expect(parsed.problemDomains).toEqual([]);
    expect(parsed.structuralSplits).toEqual([]);
    expect(parsed.advice.every((x: { deltaCStatus: string }) => x.deltaCStatus !== 'provisional')).toBe(true);
  });

  it('Validator → W-022 → гейт закрыт → структурные варианты видны; валидатор не меняет модель', () => {
    const dir = mkdtempSync(join(tmpdir(), 'skib-gate-'));
    const file = join(dir, 'radio.yaml');
    writeFileSync(file, provisionalModelYaml(1), 'utf8');
    try {
      // 1. Validator: W-022 на домен с 2 ФБ при C_блока = 1.
      const check = parseJson(runCli(['check', file]));
      expect(check.ok).toBe(true);
      expect(check.warnings.some((w: { code: string }) => w.code === 'W-022')).toBe(true);
      // Валидатор не меняет модель: файл байт-в-байт тот же.
      const before = readFileSync(file, 'utf8');
      // 2. Advisor: baseline provisional, гейт закрыт, домен перечислен.
      const parsed = parseJson(runCli(['advice', file]));
      expect(parsed.baseline.status).toBe('provisional');
      expect(parsed.baseline.economicsReliable).toBe(false);
      expect(parsed.optimizationAllowed).toBe(false);
      expect(parsed.problemDomains).toEqual(['blk-radio']);
      expect(parsed.baseline.correctionGuidance).toContain('optimizationAllowed = false');
      expect(parsed.baseline.diagnostics[0].ruleId).toBe(CALIBRATION_RULE_ID.v2);
      expect(parsed.baseline.diagnostics[0].domainDetails[0].functions).toHaveLength(2);
      // 3. Структурные варианты доступны как справка (не security-заявление).
      expect(parsed.structuralSplits.length).toBeGreaterThan(0);
      for (const split of parsed.structuralSplits) {
        expect(split.sourceDomain).toBe('blk-radio');
        expect(split.parts).toHaveLength(2);
        expect(split.parts[0].role).toBe('validator');
        expect(split.movedFunctions.length).toBeGreaterThan(0);
        expect(split.flows.length).toBeGreaterThan(0);
        expect(split.motivation).toBe('structural');
        expect(split.deltaCStatus).toBe('provisional');
      }
      expect(parsed.advice.every((x: { deltaCStatus: string }) =>
        x.deltaCStatus === 'provisional' || x.deltaCStatus === 'not-applicable')).toBe(true);
      // 4. Валидатор не изменил файл и модель (автокоррекции нет).
      expect(readFileSync(file, 'utf8')).toBe(before);
      const model = parseStateYaml(before).model!;
      const snapshot = JSON.stringify(model);
      validateEstimates(model);
      expect(JSON.stringify(model)).toBe(snapshot);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('ручная коррекция C_блока → повторная валидация → validated, гейт открыт, economicsReliable', () => {
    const dir = mkdtempSync(join(tmpdir(), 'skib-gate-'));
    const file = join(dir, 'radio-fixed.yaml');
    writeFileSync(file, provisionalModelYaml(2), 'utf8');
    try {
      const parsed = parseJson(runCli(['advice', file]));
      expect(parsed.baseline.status).toBe('validated');
      expect(parsed.baseline.economicsReliable).toBe(true);
      expect(parsed.baseline.correctionGuidance).toBeNull();
      expect(parsed.optimizationAllowed).toBe(true);
      expect(parsed.problemDomains).toEqual([]);
      expect(parsed.structuralSplits).toEqual([]);
      // Экономические рекомендации разблокированы: deltaC рассчитан точно.
      for (const advice of parsed.advice) {
        if (advice.deltaC !== null) expect(advice.deltaCStatus).toBe('calculated');
      }
      // Повторная валидация: V2/W-022 ушёл (гейт открыт); V1 «несколько ФБ
      // в доверенном домене» может оставаться — это структурный совет
      // человеку, на достоверность базовой оценки он не влияет.
      const revalidated = validateEstimates(parseStateYaml(readFileSync(file, 'utf8')).model!);
      expect(revalidated.filter((f) => f.ruleId === CALIBRATION_RULE_ID.v2)).toEqual([]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
