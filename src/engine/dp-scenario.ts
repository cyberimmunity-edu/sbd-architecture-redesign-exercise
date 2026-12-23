/**
 * Сценарный check ДП (Issue #5, спецификация 001) — проверка сохранения
 * сценариев диаграмм последовательности при редизайне ДАП.
 *
 * Семантика v1 (spec.md «Техническая семантика проверки v1», решения
 * владельца 22.12.2026): каждый шаг (SeqArrow в порядке diagram.arrows)
 * проверяется независимо; участники разрешаются ТОЛЬКО по точному
 * Block.id (случай A правил AC-4) — matchDomain/fuzzy matching это
 * механизм импорта, а не lineage, и здесь не применяется (ФТ-2);
 * направленное ребро ДАП строгое, self-стрелка ребра не требует;
 * блоки проверяются на непустой/непрерывный/непересекающийся состав
 * (паритет с E-605). Статусы агрегируются FAIL > UNKNOWN > PASS;
 * сценарий без стрелок не получает PASS (К-03/К-04, ФТ-4/ФТ-5).
 *
 * Функции чистые (К-07): модель не изменяется; результат — новый объект.
 * Переиспользует helpers arrow-step/block-structure, общие с
 * validateSequencesRows (ФТ-6, без параллельной реализации E-601/E-605).
 */

import type { Project, SeqArrow, SeqBlock, SequenceDiagram } from './types';

/** Статус шага/сценария: FAIL установленное противоречие; UNKNOWN —
 *  доказательства недостаточны; PASS — полная проверка без противоречий. */
export type ScenarioStatus = 'PASS' | 'FAIL' | 'UNKNOWN';

/** Приоритет агрегации: любой FAIL → FAIL; иначе любой UNKNOWN → UNKNOWN. */
export const SCENARIO_STATUS_PRIORITY: ScenarioStatus[] = ['FAIL', 'UNKNOWN', 'PASS'];

/** Результат проверки одного шага сценария (единица v1 — одна SeqArrow). */
export interface ScenarioStepFinding {
  diagramId: string;
  diagramName: string;
  arrowId: string;
  /** 1-based позиция в порядке diagram.arrows. */
  position: number;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  status: ScenarioStatus;
  reason: string;
}

/** Результат структурной проверки одного SeqBlock. */
export interface ScenarioBlockFinding {
  diagramId: string;
  diagramName: string;
  blockId: string;
  blockKind: SeqBlock['kind'];
  blockName: string;
  status: ScenarioStatus;
  reason: string;
}

/** Полный результат проверки одной ДП. */
export interface DpScenarioCheckResult {
  diagramId: string;
  diagramName: string;
  status: ScenarioStatus;
  steps: ScenarioStepFinding[];
  blockFindings: ScenarioBlockFinding[];
  /** Агрегированная причина статуса сценария (К-03: статус неотделим от объяснения). */
  reason: string;
}

/** Сводный статус набора статусов: FAIL > UNKNOWN > PASS; пустой набор — не PASS. */
export function aggregateScenarioStatus(statuses: ScenarioStatus[]): ScenarioStatus {
  if (statuses.length === 0) return 'UNKNOWN';
  for (const status of SCENARIO_STATUS_PRIORITY) {
    if (statuses.includes(status)) return status;
  }
  return 'UNKNOWN';
}

function statusReason(status: ScenarioStatus, parts: ScenarioStatus[]): string {
  const counts = new Map<ScenarioStatus, number>();
  for (const p of parts) counts.set(p, (counts.get(p) ?? 0) + 1);
  const detail = SCENARIO_STATUS_PRIORITY.filter((s) => counts.has(s))
    .map((s) => `${counts.get(s)} × ${s}`)
    .join(', ');
  if (status === 'PASS') return `Все шаги проверены, противоречий нет (${detail})`;
  if (status === 'FAIL') return `Обнаружено противоречие: ${detail}`;
  return `Проверка неполна: ${detail || 'нет проверяемых шагов'}`;
}

/* ------------------------------------------------------------------ */
/* Общие helpers (ФТ-6): используются и dp-scenario, и sequence.ts      */
/* ------------------------------------------------------------------ */

/** Структурная корректность состава блока: все ссылки известны, состав
 *  непуст, непрерывен в порядке arrows и не пересекается с ранее
 *  проверенными блоками (П-13/П-14, паритет с E-605). */
export function blockStructureProblem(
  block: SeqBlock,
  arrowOrder: string[],
  occupied: Set<string>,
): string | null {
  const positions = block.arrows.map((id) => arrowOrder.indexOf(id));
  const known = positions.every((p) => p >= 0);
  const sorted = [...positions].sort((a, b) => a - b);
  const contiguous =
    known && sorted.length > 0 && sorted.every((v, k) => k === 0 || v === sorted[k - 1] + 1);
  const disjoint = block.arrows.every((id) => !occupied.has(id));
  if (!known) return 'блок ссылается на стрелки, отсутствующие в ДП';
  if (sorted.length === 0) return 'состав блока пуст';
  if (!contiguous) return 'состав блока не является подряд идущими стрелками';
  if (!disjoint) return 'стрелка блока уже входит в другой блок';
  return null;
}

/* ------------------------------------------------------------------ */
/* Сценарный check                                                     */
/* ------------------------------------------------------------------ */

/**
 * Проверка одной ДП относительно текущего ДАП проекта.
 * Чистая функция: читает project, ничего в нём не меняет.
 */
export function checkDpScenario(
  diagram: SequenceDiagram,
  project: Project,
): DpScenarioCheckResult {
  const blocks = project.architecture.blocks;
  const nameOf = new Map(blocks.map((b) => [b.id, b.name] as const));
  const blockIds = new Set(blocks.map((b) => b.id));
  const lifelines = new Set(diagram.lifelines);
  const edgeSet = new Set(project.architecture.edges.map((e) => `${e.from}>${e.to}`));

  const steps: ScenarioStepFinding[] = [];
  for (const [index, arrow] of diagram.arrows.entries()) {
    steps.push(
      checkScenarioArrow(diagram, arrow, index + 1, {
        nameOf,
        blockIds,
        lifelines,
        edgeSet,
      }),
    );
  }

  const blockFindings: ScenarioBlockFinding[] = [];
  const arrowOrder = diagram.arrows.map((a) => a.id);
  const occupied = new Set<string>();
  for (const block of diagram.blocks) {
    const problem = blockStructureProblem(block, arrowOrder, occupied);
    if (problem !== null) {
      blockFindings.push({
        diagramId: diagram.id,
        diagramName: diagram.name,
        blockId: block.id,
        blockKind: block.kind,
        blockName: block.name,
        status: 'FAIL',
        reason: `Блок «${block.name}» (${block.kind}): ${problem}`,
      });
    }
    for (const id of block.arrows) occupied.add(id);
  }

  const status = aggregateScenarioStatus([
    ...steps.map((s) => s.status),
    ...blockFindings.map((f) => f.status),
  ]);
  return {
    diagramId: diagram.id,
    diagramName: diagram.name,
    status,
    steps,
    blockFindings,
    reason: statusReason(status, [...steps.map((s) => s.status), ...blockFindings.map((f) => f.status)]),
  };
}

/** Проверка всех ДП проекта; порядок результата = порядок project.sequences. */
export function checkDpScenarios(project: Project): DpScenarioCheckResult[] {
  return (project.sequences ?? []).map((diagram) => checkDpScenario(diagram, project));
}

interface ArrowContext {
  nameOf: Map<string, string>;
  blockIds: Set<string>;
  lifelines: Set<string>;
  edgeSet: Set<string>;
}

/** Проверка одного шага: точные ID (случай A), строгое направление, UNKNOWN без доказательств. */
function checkScenarioArrow(
  diagram: SequenceDiagram,
  arrow: SeqArrow,
  position: number,
  ctx: ArrowContext,
): ScenarioStepFinding {
  const fromName = ctx.nameOf.get(arrow.from) ?? arrow.from;
  const toName = ctx.nameOf.get(arrow.to) ?? arrow.to;
  const base = {
    diagramId: diagram.id,
    diagramName: diagram.name,
    arrowId: arrow.id,
    position,
    fromId: arrow.from,
    toId: arrow.to,
    fromName,
    toName,
  };
  const ref = `${position} (${fromName} [${arrow.from}] → ${toName} [${arrow.to}])`;

  // Случай C правил AC-4: участник не разрешается точным Block.id —
  // имени/номера/позиции доказательством не являются (ФТ-2).
  for (const [id, role] of [
    [arrow.from, 'источник'],
    [arrow.to, 'приёмник'],
  ] as const) {
    if (!ctx.blockIds.has(id)) {
      return {
        ...base,
        status: 'UNKNOWN',
        reason: `Шаг ${ref} в ДП «${diagram.name}»: ${role} «${id}» отсутствует в текущей ДАП (lineage не определён — случай C)`,
      };
    }
  }
  if (!ctx.lifelines.has(arrow.from) || !ctx.lifelines.has(arrow.to)) {
    const outside = [arrow.from, arrow.to].filter((id) => !ctx.lifelines.has(id));
    return {
      ...base,
      status: 'UNKNOWN',
      reason: `Шаг ${ref} в ДП «${diagram.name}»: участник вне линий жизни (${outside.join(', ')})`,
    };
  }
  if (arrow.from === arrow.to) {
    // Self-стрелка соответствия не требует (существующее правило ДП).
    return { ...base, status: 'PASS', reason: `Шаг ${ref} в ДП «${diagram.name}»: self-взаимодействие` };
  }
  if (!ctx.edgeSet.has(`${arrow.from}>${arrow.to}`)) {
    return {
      ...base,
      status: 'FAIL',
      reason: `Шаг ${ref} в ДП «${diagram.name}»: в ДАП нет направленной связи ${fromName} → ${toName} (обратное направление не является эквивалентом)`,
    };
  }
  return {
    ...base,
    status: 'PASS',
    reason: `Шаг ${ref} в ДП «${diagram.name}»: направленная связь ДАП подтверждает шаг`,
  };
}
