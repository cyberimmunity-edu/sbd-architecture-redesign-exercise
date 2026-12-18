/**
 * Тесты контура итераций и калибровки — v0.03.02b (A3/A5 внешнего задания
 * «сделать архитектурную оценку прогнозом стоимости сертификации по
 * итерациям»). Проверяются: детерминизм записи итерации, контрольные числа
 * примеров (robot 486), неизменность ревизии при пере-разборе и смене
 * позиций узлов, заполнение фактических данных без перезаписи прогноза и0,
 * корректность числителя/знаменателя/единиц сравнения «до/после», отказ от
 * вымышленных нулей при делении на ноль и защита от чужих артефактов.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildIterationRecord,
  applyActual,
  buildComparison,
  architectureRevision,
  RECORD_KIND,
  RECORD_VERSION,
  FORECAST_MODEL_VERSION,
} from '../../cli/iteration';
import { parseStateYaml } from '../../src/io/stateFile';
import { emptyProject, type Project } from '../../src/engine/types';

function loadSample(name: string): Project {
  const text = readFileSync(new URL(`../../src/samples/${name}/state.yaml`, import.meta.url), 'utf8');
  const parsed = parseStateYaml(text);
  expect(parsed.errors).toEqual([]);
  return parsed.model!;
}

describe('Запись итерации (A3) — детерминизм и контрольные числа', () => {
  it('robot: прогноз 486, разложение по доменам сходится в C_системы', () => {
    const record = buildIterationRecord(loadSample('robot'));
    expect(record.kind).toBe(RECORD_KIND);
    expect(record.recordVersion).toBe(RECORD_VERSION);
    expect(record.modelVersion).toBe(FORECAST_MODEL_VERSION);
    expect(record.estimate.systemCost).toBe(486);
    const sum = record.estimate.breakdown.domains.reduce((acc, d) => acc + d.domainCost, 0);
    expect(sum).toBe(486);
    expect(record.estimate.breakdown.dvb.size).toBe(3);
    expect(record.actual).toBeNull();
    expect(record.postImplementationChanges).toBeNull();
    expect(record.estimate.assumptions.length).toBeGreaterThan(0);
    expect(record.estimate.units).toContain('не измеренная стоимость сертификации');
  });

  it('детерминизм: одинаковый файл — одинаковая запись (без времени генерации)', () => {
    const a = JSON.stringify(buildIterationRecord(loadSample('robot')));
    const b = JSON.stringify(buildIterationRecord(loadSample('robot')));
    expect(a).toBe(b);
  });

  it('ревизия не меняется от повторного разбора и от позиций узлов', () => {
    const project = loadSample('robot');
    const moved: Project = {
      ...project,
      architecture: {
        ...project.architecture,
        blocks: project.architecture.blocks.map((b, i) => ({
          ...b,
          position: { x: 100 + i * 10, y: 200 + i * 5 },
        })),
      },
    };
    expect(architectureRevision(moved)).toBe(architectureRevision(project));
    // Смена оценки меняет ревизию.
    const recost: Project = {
      ...project,
      architecture: {
        ...project.architecture,
        blocks: project.architecture.blocks.map((b) =>
          b.id === 'blk-plan' ? { ...b, cost: b.cost + 1 } : b,
        ),
      },
    };
    expect(architectureRevision(recost)).not.toBe(architectureRevision(project));
  });
});

describe('Заполнение фактических данных (A3, после и1)', () => {
  it('факт заполняется, прогноз и0 не перезаписывается', () => {
    const project = loadSample('robot');
    const record = buildIterationRecord(project);
    const updated = applyActual(record, {
      certificationCost: 120,
      scope: 'primary',
      initialChecks: 15,
      rechecks: 3,
      notes: 'первая сертификация',
      postImplementationChanges: 'добавлен фильтр на входе планировщика',
    });
    // Прогноз не тронут (критерий: изменения после и1 не переписывают baseline и0).
    expect(updated.estimate.systemCost).toBe(486);
    expect(updated.estimate.breakdown.domains.length).toBe(
      record.estimate.breakdown.domains.length,
    );
    expect(updated.actual).toEqual({
      certificationCost: 120,
      scope: 'primary',
      volumes: { initialChecks: 15, rechecks: 3 },
      notes: 'первая сертификация',
    });
    expect(updated.postImplementationChanges).toBe('добавлен фильтр на входе планировщика');
    // Исходная запись не мутирована.
    expect(record.actual).toBeNull();
  });

  it('чужой артефакт и неверная версия не принимаются молча', () => {
    const record = buildIterationRecord(loadSample('robot'));
    expect(() =>
      applyActual(
        { ...record, kind: 'unknown-artifact' } as unknown as typeof record,
        { certificationCost: 1 },
      ),
    ).toThrow(/не является записью итерации/);
    expect(() =>
      applyActual({ ...record, recordVersion: 99 }, { certificationCost: 1 }),
    ).toThrow(/неподдерживаемая версия/);
    expect(() => applyActual(record, { certificationCost: -5 })).toThrow(/не меньше 0/);
  });
});

describe('Сравнение «до/после» (A5) — числитель, знаменатель, единицы', () => {
  /** robot с удешевлённым blk-plan: 4 → 1, C_системы 486 → 306. */
  function cheapRobot(): Project {
    const project = loadSample('robot');
    return {
      ...project,
      architecture: {
        ...project.architecture,
        blocks: project.architecture.blocks.map((b) => (b.id === 'blk-plan' ? { ...b, cost: 1 } : b)),
      },
    };
  }

  it('ожидаемое снижение прогноза: числитель, знаменатель, проценты', () => {
    const report = buildComparison(loadSample('robot'), cheapRobot(), {
      baselineFile: 'baseline.yaml',
      candidateFile: 'candidate.yaml',
    });
    expect(report.forecast.numerator).toBe(486 - report.candidate.systemCost);
    expect(report.forecast.denominator).toBe(486);
    expect(report.forecast.expectedReduction).toBe(report.forecast.numerator);
    expect(report.forecast.expectedReductionPercent).toBe(
      Math.round((report.forecast.numerator / 486) * 1000) / 10,
    );
    expect(report.forecast.units).toContain('архитектурного прокси');
    expect(report.actual).toBeNull();
    // Изменённый домен виден в разложении.
    expect(report.domainChanges.changed).toEqual([
      { id: 'blk-plan', from: 240, to: 60, delta: -180 },
    ]);
    expect(report.notes.some((n) => n.includes('не является статистической корреляцией'))).toBe(true);
  });

  it('факт сопоставляется с прогнозом, отклонение — в процентных пунктах', () => {
    const report = buildComparison(loadSample('robot'), cheapRobot(), {
      baselineFile: 'baseline.yaml',
      candidateFile: 'candidate.yaml',
      actualBaseline: 100,
      actualCandidate: 60,
      scope: 'recertification',
    });
    expect(report.actual).not.toBeNull();
    expect(report.actual!.actualReduction).toBe(40);
    expect(report.actual!.numerator).toBe(40);
    expect(report.actual!.denominator).toBe(100);
    expect(report.actual!.scope).toBe('recertification');
    const expected = report.actual!.forecastVsActual;
    expect(expected.forecastPercent).toBe(report.forecast.expectedReductionPercent);
    expect(expected.actualPercent).toBe(40);
    expect(expected.deviationPercentPoints).toBe(
      Math.round((expected.forecastPercent - 40) * 10) / 10,
    );
  });

  it('половина фактической пары не интерпретируется (только один факт — null)', () => {
    const onlyBaseline = buildComparison(loadSample('robot'), cheapRobot(), {
      baselineFile: 'b.yaml',
      candidateFile: 'c.yaml',
      actualBaseline: 100,
    });
    expect(onlyBaseline.actual).toBeNull();
    const onlyCandidate = buildComparison(loadSample('robot'), cheapRobot(), {
      baselineFile: 'b.yaml',
      candidateFile: 'c.yaml',
      actualCandidate: 60,
    });
    expect(onlyCandidate.actual).toBeNull();
  });

  it('нулевой знаменатель даёт null, а не вымышленный ноль процентов', () => {
    const zero: Project = {
      ...emptyProject(),
      architecture: {
        blocks: [{ id: 'd-zero', name: 'Нулевой', cost: 0 }],
        edges: [],
      },
      security: { goals: [], functions: [] },
      assignments: [],
    };
    const report = buildComparison(zero, zero, { baselineFile: 'b.yaml', candidateFile: 'c.yaml' });
    expect(report.baseline.systemCost).toBe(0);
    expect(report.forecast.expectedReductionPercent).toBeNull();
  });
});
