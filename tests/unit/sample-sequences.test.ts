/**
 * Регрессионные тесты импорта встроенных примеров.
 * Проверяем те же YAML-строки, которые используются демо-загрузчиком:
 * разбор, ограничения формата, связи ДП с ДАП и round-trip.
 */
import { describe, expect, it } from 'vitest';
import { parseArchitectureYaml } from '@/io/archYaml';
import { parseSecurityYaml } from '@/io/securityYaml';
import { parseSequencesYaml, serializeSequencesYaml } from '@/io/sequencesYaml';
import { validateSequencesRows } from '@/engine/sequence';
import { SEQ_TEXT_LIMIT } from '@/engine/types';
import { computeTrust } from '@/engine/trust';
import { LG_COLORS } from '@/engine/types';
import { DEMO_ARCHITECTURE_YAML as ROBOT_ARCH, DEMO_SECURITY_YAML as ROBOT_SECURITY } from '@/samples/robot/content';
import { DEMO_ARCHITECTURE_YAML as VESSEL_ARCH, DEMO_SECURITY_YAML as VESSEL_SECURITY, DEMO_SEQUENCES_YAML as VESSEL_SEQUENCES } from '@/samples/vessel/content';
import { DEMO_ARCHITECTURE_YAML as VESSEL_OPT_ARCH, DEMO_SECURITY_YAML as VESSEL_OPT_SECURITY, DEMO_SEQUENCES_YAML as VESSEL_OPT_SEQUENCES } from '@/samples/vessel-optimized/content';
import { DEMO_ARCHITECTURE_YAML as REFINERY_ARCH, DEMO_SECURITY_YAML as REFINERY_SECURITY, DEMO_SEQUENCES_YAML as REFINERY_SEQUENCES } from '@/samples/refinery/content';
import { DEMO_ARCHITECTURE_YAML as REFINERY_OPT_ARCH, DEMO_SECURITY_YAML as REFINERY_OPT_SECURITY, DEMO_SEQUENCES_YAML as REFINERY_OPT_SEQUENCES, DEMO_ASSIGNMENTS as REFINERY_OPT_ASSIGNMENTS } from '@/samples/refinery-optimized/content';

const demos = [
  { id: 'robot', architecture: ROBOT_ARCH, security: ROBOT_SECURITY },
  { id: 'vessel', architecture: VESSEL_ARCH, security: VESSEL_SECURITY, sequences: VESSEL_SEQUENCES },
  { id: 'vessel-optimized', architecture: VESSEL_OPT_ARCH, security: VESSEL_OPT_SECURITY, sequences: VESSEL_OPT_SEQUENCES },
  { id: 'refinery', architecture: REFINERY_ARCH, security: REFINERY_SECURITY, sequences: REFINERY_SEQUENCES },
  { id: 'refinery-optimized', architecture: REFINERY_OPT_ARCH, security: REFINERY_OPT_SECURITY, sequences: REFINERY_OPT_SEQUENCES, assignments: REFINERY_OPT_ASSIGNMENTS },
] as const;

type SequenceDemo = (typeof demos)[number] & { sequences: string };
const sequenceDemos = demos.filter((demo): demo is SequenceDemo => 'sequences' in demo);

describe('Импорт всех встроенных демо-примеров', () => {
  it.each(demos)('$id: ДАП и спецификация безопасности импортируются', (demo) => {
    const architecture = parseArchitectureYaml(demo.architecture);
    const security = parseSecurityYaml(demo.security);
    expect(architecture.errors, `${demo.id}: architecture.yaml — ${JSON.stringify(architecture.errors)}`).toEqual([]);
    expect(security.errors, `${demo.id}: security.yaml — ${JSON.stringify(security.errors)}`).toEqual([]);
    expect(architecture.model?.blocks.length, demo.id).toBeGreaterThan(0);
    expect(security.model?.goals.length, demo.id).toBeGreaterThan(0);
    expect(security.model?.functions.length, demo.id).toBeGreaterThan(0);
  });

  it.each(demos.filter((demo) => demo.id === 'refinery' || demo.id === 'refinery-optimized'))(
    '$id: все внутренние домены распределены по логическим группам',
    (demo) => {
      const architecture = parseArchitectureYaml(demo.architecture);
      expect(architecture.errors, `${demo.id}: ДАП`).toEqual([]);
      expect(architecture.warnings.filter((warning) => warning.code === 'W-011'), `${demo.id}: цвет ЛГ должен быть из палитры`).toEqual([]);
      const model = architecture.model!;
      expect(model.groups?.length, `${demo.id}: логические группы`).toBeGreaterThan(0);

      const groupIds = new Set((model.groups ?? []).map((group) => group.id));
      const internalBlocks = model.blocks.filter((block) => !block.external);
      expect(internalBlocks.length, demo.id).toBeGreaterThan(0);
      for (const block of internalBlocks) {
        expect(block.groupId, `${demo.id}/${block.id}: домен должен входить в ЛГ`).toBeTruthy();
        expect(groupIds.has(block.groupId!), `${demo.id}/${block.id}: ссылка на существующую ЛГ`).toBe(true);
      }
      const groups = model.groups ?? [];
      for (const group of groups) {
        expect(group.name.length, `${demo.id}/${group.id}: имя ЛГ`).toBeLessThanOrEqual(60);
        expect(LG_COLORS as readonly string[]).toContain(group.color);
        const subtreeIds = new Set<string>([group.id]);
        let changed = true;
        while (changed) {
          changed = false;
          for (const child of groups) {
            if (child.parentId && subtreeIds.has(child.parentId) && !subtreeIds.has(child.id)) {
              subtreeIds.add(child.id);
              changed = true;
            }
          }
        }
        const members = internalBlocks.filter((block) => block.groupId && subtreeIds.has(block.groupId));
        expect(members.length, `${demo.id}/${group.id}: ЛГ должна объединять более одного домена безопасности`).toBeGreaterThan(1);
      }
    },
  );

  it.each(sequenceDemos)('$id: ДП проходят импорт и ограничения текстовых полей', (demo) => {
    const architecture = parseArchitectureYaml(demo.architecture);
    expect(architecture.errors, `${demo.id}: ДАП`).toEqual([]);
    const parsed = parseSequencesYaml(demo.sequences, architecture.model!.blocks);
    expect(parsed.errors, `${demo.id}: sequences.yaml — ${JSON.stringify(parsed.errors)}`).toEqual([]);
    expect(parsed.model?.length, demo.id).toBeGreaterThan(0);

    for (const diagram of parsed.model!) {
      expect(diagram.name.length, `${demo.id}/${diagram.id}: имя ДП`).toBeLessThanOrEqual(SEQ_TEXT_LIMIT);
      for (const arrow of diagram.arrows) {
        expect(arrow.label?.length ?? 0, `${demo.id}/${diagram.id}/${arrow.id}: подпись стрелки`).toBeLessThanOrEqual(SEQ_TEXT_LIMIT);
      }
      for (const block of diagram.blocks) {
        expect(block.name.length, `${demo.id}/${diagram.id}/${block.id}: имя блока`).toBeLessThanOrEqual(SEQ_TEXT_LIMIT);
        expect(block.thenLabel?.length ?? 0, `${demo.id}/${diagram.id}/${block.id}: thenLabel`).toBeLessThanOrEqual(SEQ_TEXT_LIMIT);
        expect(block.elseLabel?.length ?? 0, `${demo.id}/${diagram.id}/${block.id}: elseLabel`).toBeLessThanOrEqual(SEQ_TEXT_LIMIT);
      }
    }

    const project = {
      architecture: architecture.model!,
      security: parseSecurityYaml(demo.security).model!,
      assignments: [],
      meta: {},
      sequences: parsed.model!,
    };
    const rows = validateSequencesRows(project);
    expect(rows.filter((row) => row.code === 'E-601' || row.code === 'E-605'), `${demo.id}: согласованность ДП ↔ ДАП`).toEqual([]);

    const exported = serializeSequencesYaml(parsed.model!, architecture.model!.blocks);
    const reparsed = parseSequencesYaml(exported, architecture.model!.blocks);
    expect(reparsed.errors, `${demo.id}: повторный импорт`).toEqual([]);
    expect(reparsed.model).toEqual(parsed.model);
  });

  it('refinery-optimized: архитектура детализирована, большинство внутренних доменов остаются НДБ', () => {
    const demo = demos.find((item) => item.id === 'refinery-optimized')!;
    const architecture = parseArchitectureYaml(demo.architecture);
    const security = parseSecurityYaml(demo.security);
    expect(architecture.errors).toEqual([]);
    expect(security.errors).toEqual([]);
    const blocks = architecture.model!.blocks.filter((block) => !block.external);
    expect(blocks.length).toBeGreaterThanOrEqual(25);
    const trust = computeTrust({
      architecture: architecture.model!,
      security: security.model!,
      assignments: REFINERY_OPT_ASSIGNMENTS,
      meta: {},
      sequences: [],
    });
    const ndbCount = [...trust.internal.values()].filter((value) => value === 'ndb').length;
    expect(ndbCount / blocks.length).toBeGreaterThanOrEqual(0.6);
    const groups = architecture.model!.groups ?? [];
    expect(groups.some((group) => Boolean(group.parentId))).toBe(true);
  });

  it.each(['refinery', 'refinery-optimized'])('%s: устройства выделены в самостоятельные домены и имеют политики-потоки', (id) => {
    const demo = demos.find((item) => item.id === id)!;
    const architecture = parseArchitectureYaml(demo.architecture);
    expect(architecture.errors, id).toEqual([]);
    const model = architecture.model!;
    expect(model.blocks.filter((block) => !block.external).length).toBeGreaterThanOrEqual(id === 'refinery' ? 24 : 26);
    expect(model.edges.length).toBeGreaterThan(20);
    expect(model.groups?.some((group) => Boolean(group.parentId))).toBe(true);
    const ids = new Set(model.blocks.map((block) => block.id));
    for (const edge of model.edges) {
      expect(ids.has(edge.from), id + '/' + edge.id + ': источник потока').toBe(true);
      expect(ids.has(edge.to), id + '/' + edge.id + ': приёмник потока').toBe(true);
    }
  });

  it('refinery-optimized: Zero Trust не полагается на сетевое расположение и использует эшелоны защиты', () => {
    const demo = demos.find((item) => item.id === 'refinery-optimized')!;
    const architecture = parseArchitectureYaml(demo.architecture);
    expect(architecture.errors).toEqual([]);
    const model = architecture.model!;
    const byId = new Map(model.blocks.map((block) => [block.id, block]));
    // Ни один узел не становится доверенным только из-за принадлежности к OT-сегменту.
    expect(model.blocks.filter((block) => !block.external && block.forceTrusted)).toEqual([]);
    // Должны быть явно представлены независимые контрольные рубежи Zero Trust.
    for (const id of ['blk-remote','blk-dmz','blk-command','blk-update','blk-backup','blk-audit']) {
      expect(byId.has(id), `контрольный рубеж ${id}`).toBe(true);
    }
    const edgeLabels = model.edges.map((edge) => edge.label ?? '').join(' ').toLowerCase();
    expect(edgeLabels).toContain('провер');
    expect(edgeLabels).toContain('аудит');
    expect(edgeLabels).toContain('команд');
    const security = parseSecurityYaml(demo.security);
    const trust = computeTrust({
      architecture: model,
      security: security.model!,
      assignments: REFINERY_OPT_ASSIGNMENTS,
      meta: {},
      sequences: [],
    });
    const internal = [...trust.internal.values()];
    expect(internal.filter((value) => value === 'ndb').length / internal.length).toBeGreaterThanOrEqual(0.6);
  });

  it.each(['refinery', 'refinery-optimized'])('%s: новые устройства участвуют в сценариях ДП', (id) => {
    const demo = sequenceDemos.find((item) => item.id === id)!;
    const architecture = parseArchitectureYaml(demo.architecture);
    const parsed = parseSequencesYaml(demo.sequences, architecture.model!.blocks);
    expect(parsed.errors, id).toEqual([]);
    const lifelines = new Set(parsed.model!.flatMap((diagram) => diagram.lifelines));
    const requiredDevices = [
      'blk-cdu-plc', 'blk-cdu-io', 'blk-cdu-hmi',
      'blk-hydro-plc', 'blk-hydro-io',
      'blk-tank-plc', 'blk-tank-io',
      'blk-sis-logic', 'blk-sis-io',
      'blk-eng-jump', 'blk-update', 'blk-backup',
      'blk-audit-collector', 'blk-historian-replica',
    ];
    if (id === 'refinery-optimized') {
      requiredDevices.push('blk-remote-broker', 'blk-command-guard');
    }
    for (const device of requiredDevices) {
      expect(lifelines.has(device), `${id}/${device}: устройство должно участвовать хотя бы в одной ДП`).toBe(true);
    }
    const deviceDiagram = parsed.model!.find((diagram) => diagram.id === 'seq-8');
    expect(deviceDiagram, `${id}: отдельная ДП микросегментации устройств`).toBeDefined();
    const arrows = deviceDiagram!.arrows;
    expect(arrows.length).toBeGreaterThanOrEqual(requiredDevices.length);
    for (const device of requiredDevices) {
      expect(arrows.some((arrow) => arrow.from === device || arrow.to === device),
        `${id}/${device}: у устройства должен быть явный сценарный обмен`).toBe(true);
    }
  });

  it('robot: отсутствие ДП — ожидаемая особенность примера', () => {
    expect(demos.find((demo) => demo.id === 'robot')).not.toHaveProperty('sequences');
  });
});
