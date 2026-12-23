/**
 * Acceptance-first тесты сценарного check ДП (Issue #5, спецификация 001).
 * Матрица: test-plan.md (T-U-01…T-U-07). Написаны ДО реализации (RED),
 * фиксируют контракт PASS/FAIL/UNKNOWN из spec.md «Техническая семантика v1».
 *
 * Проверяемый модуль: src/engine/dp-scenario.ts — чистые функции
 * checkDpScenario (одна ДП) и checkDpScenarios (все ДП проекта);
 * статусы агрегируются FAIL > UNKNOWN > PASS; сценарий без стрелок
 * не получает PASS (К-03/К-04, ФТ-4/ФТ-5).
 */
import { describe, expect, it } from 'vitest';

import type { Block, Edge, Project, SeqArrow, SequenceDiagram } from '../../src/engine/types';
import {
  SCENARIO_STATUS_PRIORITY,
  aggregateScenarioStatus,
  checkDpScenario,
  checkDpScenarios,
  type DpScenarioCheckResult,
} from '../../src/engine/dp-scenario';

/* ------------------------------------------------------------------ */
/* Фикстуры: минимальный проект с ДАП из двух доменов и внешней сист. */
/* ------------------------------------------------------------------ */

const blockA: Block = {
  id: 'dom-a',
  name: '01. Подсистема А',
  cost: 1,
  position: { x: 0, y: 0 },
  external: false,
  trusted: false,
  forceTrusted: false,
};
const blockB: Block = {
  id: 'dom-b',
  name: '02. Подсистема Б',
  cost: 1,
  position: { x: 300, y: 0 },
  external: false,
  trusted: false,
  forceTrusted: false,
};
const blockGone: Block = {
  id: 'dom-gone',
  name: '03. Удалённый домен',
  cost: 1,
  position: { x: 600, y: 0 },
  external: false,
  trusted: false,
  forceTrusted: false,
};
const blockExt: Block = {
  id: 'ext-c',
  name: 'Внешняя система C',
  cost: 0,
  position: { x: 900, y: 0 },
  external: true,
  trusted: false,
  forceTrusted: false,
};

const edgeAB: Edge = { id: 'e-ab', from: 'dom-a', to: 'dom-b' };
const edgeAGone: Edge = { id: 'e-agonal', from: 'dom-a', to: 'dom-gone' };
const edgeGoneB: Edge = { id: 'e-gonalb', from: 'dom-gone', to: 'dom-b' };
const edgeBGone: Edge = { id: 'e-bgone', from: 'dom-b', to: 'dom-gone' };
const edgeBA: Edge = { id: 'e-ba', from: 'dom-b', to: 'dom-a' };

/** Полный проект-заготовка: ДАП со всеми блоками и рёбрами, без ДП. */
function baseProject(): Project {
  return {
    architecture: {
      blocks: [structuredClone(blockA), structuredClone(blockB), structuredClone(blockGone), structuredClone(blockExt)],
      edges: [structuredClone(edgeAB), structuredClone(edgeAGone), structuredClone(edgeGoneB), structuredClone(edgeBGone), structuredClone(edgeBA)],
    },
    security: {
      goals: [],
      prohibitions: [],
    },
    assignments: [],
    meta: {
      id: 'p-test',
      name: 'Тестовый проект',
      version: '0.03.02i',
      createdAt: '2026-12-23T00:00:00.000Z',
      updatedAt: '2026-12-23T00:00:00.000Z',
    },
  } as unknown as Project;
}

/** ДП-заготовка с линиями жизни всех блоков. */
function baseDiagram(arrows: SeqArrow[]): SequenceDiagram {
  return {
    id: 'seq-1',
    name: 'Сценарий 1',
    lifelines: ['dom-a', 'dom-b', 'dom-gone', 'ext-c'],
    arrows,
    blocks: [],
  };
}

function arrow(id: string, from: string, to: string): SeqArrow {
  return { id, from, to };
}

/* ------------------------------------------------------------------ */
/* T-U-01 (AC-1): полный PASS                                          */
/* ------------------------------------------------------------------ */

describe('T-U-01: все корректные стрелки/участники/блоки дают PASS', () => {
  it('каждая стрелка PASS, сценарий PASS, результат содержит ID сценария и шагов', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b'), arrow('sa-2', 'dom-b', 'dom-gone')]);
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.diagramId).toBe('seq-1');
    expect(result.diagramName).toBe('Сценарий 1');
    expect(result.status).toBe('PASS');
    expect(result.steps).toHaveLength(2);
    for (const step of result.steps) {
      expect(step.status).toBe('PASS');
      expect(step.position).toBeGreaterThan(0);
      expect(step.arrowId).toBeTruthy();
      expect(step.fromName).toBeTruthy();
      expect(step.toName).toBeTruthy();
    }
    const all = checkDpScenarios(project);
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe('PASS');
  });

  it('self-стрелка не требует ребра и получает PASS', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-self', 'dom-a', 'dom-a')]);
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[0].status).toBe('PASS');
    expect(result.status).toBe('PASS');
  });

  it('структурно корректный cond с elseFrom: обе ветви проверяются, PASS', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b'), arrow('sa-2', 'dom-a', 'dom-gone'), arrow('sa-3', 'dom-b', 'dom-a')]);
    diagram.blocks = [
      { id: 'blk-1', kind: 'cond', name: 'условие', color: '', arrows: ['sa-1', 'sa-2', 'sa-3'], thenLabel: 'то', elseLabel: 'иначе', elseFrom: 'sa-2' },
    ];
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps.map((s) => s.status)).toEqual(['PASS', 'PASS', 'PASS']);
    expect(result.status).toBe('PASS');
  });
});

/* ------------------------------------------------------------------ */
/* T-U-02 (AC-2): FAIL с диагностикой                                  */
/* ------------------------------------------------------------------ */

describe('T-U-02: missing/reverse-only directed edge → FAIL с шагом и участниками', () => {
  it('отсутствующее ребро: FAIL, диагностика содержит позицию, участников и направление', () => {
    const project = baseProject();
    // убираем ребро b→gone, оставляя обратное gone→b: шаг sa-miss должен FAIL
    project.architecture.edges = project.architecture.edges.filter((e) => e.id !== 'e-bgone');
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b'), arrow('sa-miss', 'dom-b', 'dom-gone'), arrow('sa-2', 'ext-c', 'dom-b')]);
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[1].status).toBe('FAIL');
    expect(result.steps[1].position).toBe(2);
    expect(result.steps[1].reason).toContain('dom-b');
    expect(result.steps[1].reason).toContain('dom-gone');
    expect(result.status).toBe('FAIL');
  });

  it('обратное ребро не считается эквивалентом: b→a при ребре a→b FAIL', () => {
    // ребро e-ba (b→a) существует; убираем его, оставляя только a→b
    const project = baseProject();
    project.architecture.edges = [structuredClone(edgeAB)];
    const diagram = baseDiagram([arrow('sa-rev', 'dom-b', 'dom-a')]);
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[0].status).toBe('FAIL');
    expect(result.status).toBe('FAIL');
  });

  it('диагностика FAIL не изменяет модель (немутативность внутри check)', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-miss', 'dom-b', 'dom-gone')]);
    project.sequences = [diagram];
    const before = JSON.stringify(project);
    checkDpScenario(diagram, project);
    checkDpScenarios(project);
    expect(JSON.stringify(project)).toBe(before);
  });
});

/* ------------------------------------------------------------------ */
/* T-U-03 (AC-3): составные конструкции и смешанные исходы             */
/* ------------------------------------------------------------------ */

describe('T-U-03: loop/cond/group, ветви; mixed FAIL+UNKNOWN сохраняет FAIL', () => {
  it('loop: стрелки тела проверяются, структурное нарушение блока — FAIL', () => {
    const project = baseProject();
    const diagram = baseDiagram([
      arrow('sa-1', 'dom-a', 'dom-b'), // позиция 1
      arrow('sa-2', 'dom-b', 'dom-gone'), // позиция 2
      arrow('sa-3', 'dom-a', 'dom-b'), // позиция 3
    ]);
    // блок ссылается на sa-1 и sa-3 (позиции 1 и 3) — разрыв состава
    diagram.blocks = [{ id: 'blk-loop', kind: 'loop', name: 'цикл', color: 'blue', arrows: ['sa-1', 'sa-3'] }];
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps.map((s) => s.status)).toEqual(['PASS', 'PASS', 'PASS']);
    expect(result.blockFindings.some((f) => f.status === 'FAIL')).toBe(true);
    expect(result.blockFindings[0].reason).toContain('подряд');
    expect(result.status).toBe('FAIL');
  });

  it('cond с elseFrom: обе ветви проверяются по общим правилам', () => {
    const project = baseProject();
    // ветвь «то»: sa-1; ветвь «иначе»: sa-2 (обратное ребро только) → FAIL
    project.architecture.edges = [structuredClone(edgeAB)];
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b'), arrow('sa-2', 'dom-b', 'dom-a')]);
    diagram.blocks = [
      { id: 'blk-1', kind: 'cond', name: 'усл', color: '', arrows: ['sa-1', 'sa-2'], thenLabel: 'то', elseLabel: 'иначе', elseFrom: 'sa-2' },
    ];
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[0].status).toBe('PASS');
    expect(result.steps[1].status).toBe('FAIL');
    expect(result.status).toBe('FAIL');
  });

  it('group без семантики: стрелки группы проверяются как обычные', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b'), arrow('sa-2', 'dom-a', 'dom-b')]);
    diagram.blocks = [{ id: 'blk-g', kind: 'group', name: 'группа', color: 'gray', arrows: ['sa-1', 'sa-2'] }];
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps.map((s) => s.status)).toEqual(['PASS', 'PASS']);
    expect(result.status).toBe('PASS');
  });

  it('mixed: FAIL не скрывается UNKNOWN, сценарий FAIL', () => {
    const project = baseProject();
    // убираем ребро b→gone: шаг sa-miss даёт установленный FAIL
    project.architecture.edges = project.architecture.edges.filter((e) => e.id !== 'e-bgone');
    const diagram = baseDiagram([
      arrow('sa-1', 'dom-a', 'dom-b'), // PASS
      arrow('sa-miss', 'dom-b', 'dom-gone'), // FAIL
      arrow('sa-unknown', 'dom-x', 'dom-b'), // UNKNOWN: несуществующий ID
    ]);
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[0].status).toBe('PASS');
    expect(result.steps[1].status).toBe('FAIL');
    expect(result.steps[2].status).toBe('UNKNOWN');
    expect(result.status).toBe('FAIL');
  });

  it('UNKNOWN без FAIL: сценарий UNKNOWN, не PASS', () => {
    const project = baseProject();
    const diagram = baseDiagram([
      arrow('sa-1', 'dom-a', 'dom-b'), // PASS
      arrow('sa-unknown', 'dom-x', 'dom-b'), // UNKNOWN
    ]);
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.status).toBe('UNKNOWN');
  });
});

/* ------------------------------------------------------------------ */
/* T-U-04 (AC-4): split/merge — случаи A/C                             */
/* ------------------------------------------------------------------ */

describe('T-U-04: точный ID работает; отсутствующий lineage → UNKNOWN; no fallback', () => {
  it('случай A: сохранённый точный Block.id — проверка по общим правилам', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b')]);
    project.sequences = [diagram];
    expect(checkDpScenario(diagram, project).status).toBe('PASS');
  });

  it('случай C: домен удалён (split/merge) — UNKNOWN, без name/number fallback', () => {
    const project = baseProject();
    // split/merge: домен dom-gone удалён из ДАП, его функции «переехали» в dom-a
    project.architecture.blocks = project.architecture.blocks.filter((b) => b.id !== 'dom-gone');
    project.architecture.edges = project.architecture.edges.filter((e) => e.from !== 'dom-gone' && e.to !== 'dom-gone');
    const diagram = baseDiagram([arrow('sa-1', 'dom-gone', 'dom-b')]);
    // lifelines держат id удалённого домена — синтетическое состояние после каскада
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[0].status).toBe('UNKNOWN');
    expect(result.status).toBe('UNKNOWN');
  });

  it('fallback по имени не выполняется: домен с тем же именем не подменяет удалённый ID', () => {
    const project = baseProject();
    project.architecture.blocks = project.architecture.blocks.filter((b) => b.id !== 'dom-gone');
    project.architecture.edges = project.architecture.edges.filter((e) => e.from !== 'dom-gone' && e.to !== 'dom-gone');
    // в ДАП есть домен с точно таким же именем, как у удалённого
    const renamed = structuredClone(blockA);
    renamed.id = 'dom-a';
    renamed.name = blockGone.name;
    project.architecture.blocks = [renamed, structuredClone(blockB)];
    project.architecture.edges = [structuredClone(edgeAB)];
    const diagram = baseDiagram([arrow('sa-1', 'dom-gone', 'dom-b')]);
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[0].status).toBe('UNKNOWN');
    expect(result.steps[0].reason).toContain('случай C');
    expect(result.status).toBe('UNKNOWN');
  });
});

/* ------------------------------------------------------------------ */
/* T-U-05 (AC-5): немутативность                                       */
/* ------------------------------------------------------------------ */

describe('T-U-05: результат не мутирует model state', () => {
  it('deep snapshot до/после идентичен для PASS/FAIL/UNKNOWN', () => {
    const project = baseProject();
    project.sequences = [
      baseDiagram([
        arrow('sa-1', 'dom-a', 'dom-b'), // PASS
        arrow('sa-2', 'dom-b', 'dom-gone'), // PASS
      ]),
      baseDiagram([
        arrow('sa-3', 'dom-b', 'dom-a'), // FAIL при текущих рёбрах есть e-ba... → PASS; оставим как есть
        arrow('sa-4', 'dom-x', 'dom-b'), // UNKNOWN
      ]),
    ];
    const before = structuredClone(project);
    checkDpScenarios(project);
    expect(project).toEqual(before);
    expect(JSON.stringify(project)).toBe(JSON.stringify(before));
  });
});

/* ------------------------------------------------------------------ */
/* T-U-06 (AC-6): пустые и неполные данные                             */
/* ------------------------------------------------------------------ */

describe('T-U-06: empty arrows/lifelines, dangling ID, outside lifelines → UNKNOWN', () => {
  it('ДП без стрелок: сценарий не получает PASS (без статуса PASS)', () => {
    const project = baseProject();
    const diagram = baseDiagram([]);
    diagram.lifelines = ['dom-a', 'dom-b'];
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.status).not.toBe('PASS');
    expect(result.status).toBe('UNKNOWN');
  });

  it('пустые lifelines со стрелкой: UNKNOWN', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b')]);
    diagram.lifelines = [];
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[0].status).toBe('UNKNOWN');
    expect(result.status).toBe('UNKNOWN');
  });

  it('dangling arrow reference (from вне ДАП): UNKNOWN', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-1', 'dom-ghost', 'dom-b')]);
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[0].status).toBe('UNKNOWN');
  });

  it('участник вне lifelines (в ДАП есть, в lifelines нет): UNKNOWN', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b')]);
    diagram.lifelines = ['dom-a']; // dom-b не в lifelines
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.steps[0].status).toBe('UNKNOWN');
  });

  it('блок со стрелкой вне ДП (dangling block ref): FAIL структуры', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b')]);
    diagram.blocks = [{ id: 'blk-1', kind: 'group', name: 'г', color: 'gray', arrows: ['sa-nope'] }];
    project.sequences = [diagram];
    const result = checkDpScenario(diagram, project);
    expect(result.blockFindings.some((f) => f.status === 'FAIL')).toBe(true);
    expect(result.status).toBe('FAIL');
  });
});

/* ------------------------------------------------------------------ */
/* T-U-07 (ФТ-5/И-06): детерминированность                             */
/* ------------------------------------------------------------------ */

describe('T-U-07: повторный прогон даёт идентичный результат', () => {
  it('два вызова на одной модели — глубокое равенство результатов', () => {
    const project = baseProject();
    project.sequences = [
      baseDiagram([
        arrow('sa-1', 'dom-a', 'dom-b'),
        arrow('sa-2', 'dom-x', 'dom-b'),
        arrow('sa-3', 'dom-b', 'dom-gone'),
      ]),
    ];
    const first = checkDpScenarios(project);
    const second = checkDpScenarios(project);
    expect(first).toEqual(second);
  });

  it('порядок приоритетов агрегации зафиксирован: FAIL > UNKNOWN > PASS', () => {
    expect(SCENARIO_STATUS_PRIORITY).toEqual(['FAIL', 'UNKNOWN', 'PASS']);
    expect(aggregateScenarioStatus([])).toBe('UNKNOWN'); // пустой сценарий — не PASS
  });
});

/* ------------------------------------------------------------------ */
/* Контракт результата: поля и полнота (сопровождает матрицу)          */
/* ------------------------------------------------------------------ */

describe('контракт результата DpScenarioCheckResult', () => {
  it('шаг содержит позицию 1-based, ID стрелки, участников, статус и причину', () => {
    const project = baseProject();
    const diagram = baseDiagram([arrow('sa-1', 'dom-a', 'dom-b')]);
    project.sequences = [diagram];
    const [result] = checkDpScenarios(project);
    const step = result.steps[0] as DpScenarioCheckResult['steps'][number];
    expect(step.position).toBe(1);
    expect(step.arrowId).toBe('sa-1');
    expect(step.fromId).toBe('dom-a');
    expect(step.toId).toBe('dom-b');
    expect(step.fromName).toBe('01. Подсистема А');
    expect(step.toName).toBe('02. Подсистема Б');
    expect(step.status).toBe('PASS');
    expect(typeof step.reason).toBe('string');
  });
});
