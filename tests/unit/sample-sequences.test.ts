/**
 * Регрессионные проверки всех встроенных демо-комплектов.
 *
 * Защищают от ситуаций, когда ДАП загружается, а ДП исчезают из-за
 * синтаксической/структурной ошибки YAML или несогласованных ссылок.
 * Важно: тестируем именно те строки, которые импортирует ToolApp.
 */
import { describe, expect, it } from 'vitest';
import { parseArchitectureYaml } from '@/io/archYaml';
import { parseSecurityYaml } from '@/io/securityYaml';
import { parseSequencesYaml, serializeSequencesYaml } from '@/io/sequencesYaml';
import { validateSequencesRows } from '@/engine/sequence';
import {
  DEMO_ARCHITECTURE_YAML as ROBOT_ARCH,
  DEMO_SECURITY_YAML as ROBOT_SECURITY,
} from '@/samples/robot/content';
import {
  DEMO_ARCHITECTURE_YAML as VESSEL_ARCH,
  DEMO_SECURITY_YAML as VESSEL_SECURITY,
  DEMO_SEQUENCES_YAML as VESSEL_SEQUENCES,
} from '@/samples/vessel/content';
import {
  DEMO_ARCHITECTURE_YAML as VESSEL_OPT_ARCH,
  DEMO_SECURITY_YAML as VESSEL_OPT_SECURITY,
  DEMO_SEQUENCES_YAML as VESSEL_OPT_SEQUENCES,
} from '@/samples/vessel-optimized/content';
import {
  DEMO_ARCHITECTURE_YAML as REFINERY_ARCH,
  DEMO_SECURITY_YAML as REFINERY_SECURITY,
  DEMO_SEQUENCES_YAML as REFINERY_SEQUENCES,
} from '@/samples/refinery/content';
import {
  DEMO_ARCHITECTURE_YAML as REFINERY_OPT_ARCH,
  DEMO_SECURITY_YAML as REFINERY_OPT_SECURITY,
  DEMO_SEQUENCES_YAML as REFINERY_OPT_SEQUENCES,
} from '@/samples/refinery-optimized/content';

const demos = [
  { id: 'robot', architecture: ROBOT_ARCH, security: ROBOT_SECURITY },
  { id: 'vessel', architecture: VESSEL_ARCH, security: VESSEL_SECURITY, sequences: VESSEL_SEQUENCES },
  { id: 'vessel-optimized', architecture: VESSEL_OPT_ARCH, security: VESSEL_OPT_SECURITY, sequences: VESSEL_OPT_SEQUENCES },
  { id: 'refinery', architecture: REFINERY_ARCH, security: REFINERY_SECURITY, sequences: REFINERY_SEQUENCES },
  { id: 'refinery-optimized', architecture: REFINERY_OPT_ARCH, security: REFINERY_OPT_SECURITY, sequences: REFINERY_OPT_SEQUENCES },
] as const;

const sequenceDemos = demos.filter((demo) => 'sequences' in demo) as Array<\n  (typeof demos)[number] & { sequences: string }\n>;\n\ndescribe('Встроенные демо-примеры: регрессия ДАП ↔ ДП', () => {
  it.each(demos)('$id: ДАП и спецификация безопасности разбираются', (demo) => {
    const architecture = parseArchitectureYaml(demo.architecture);
    const security = parseSecurityYaml(demo.security);

    expect(architecture.errors, `${demo.id}: architecture.yaml`).toEqual([]);
    expect(security.errors, `${demo.id}: security.yaml`).toEqual([]);
    expect(architecture.model?.blocks.length, demo.id).toBeGreaterThan(0);
  });

  it.each(sequenceDemos)(
    '$id: все ДП разбираются, ссылки существуют, стрелки соответствуют ДАП',
    (demo) => {
      const architecture = parseArchitectureYaml(demo.architecture);
      expect(architecture.errors, `${demo.id}: ДАП`).toEqual([]);
      expect(demo.sequences, `${demo.id}: YAML ДП должен быть задан`).toBeTruthy();

      const parsed = parseSequencesYaml(demo.sequences, architecture.model!.blocks);
      expect(parsed.errors, `${demo.id}: sequences.yaml`).toEqual([]);
      expect(parsed.model?.length, `${demo.id}: число загруженных ДП`).toBeGreaterThan(0);

      const project = {
        architecture: architecture.model!,
        security: parseSecurityYaml(demo.security).model!,
        assignments: [],
        meta: {},
        sequences: parsed.model!,
      };
      const rows = validateSequencesRows(project);
      const blocking = rows.filter((row) => row.code === 'E-601' || row.code === 'E-605');
      expect(blocking, `${demo.id}: ошибки согласованности ДП ↔ ДАП`).toEqual([]);

      // Экспорт и повторный импорт ловят дефекты, которые могли бы проявиться
      // только после сохранения/повторной загрузки сценариев.
      const exported = serializeSequencesYaml(parsed.model!, architecture.model!.blocks);
      const reparsed = parseSequencesYaml(exported, architecture.model!.blocks);
      expect(reparsed.errors, `${demo.id}: round-trip sequences.yaml`).toEqual([]);
      expect(reparsed.model).toEqual(parsed.model);
    },
  );

  it('robot: отсутствие ДП является явным свойством примера, а не потерей данных', () => {
    expect(demos.find((demo) => demo.id === 'robot')).not.toHaveProperty('sequences');
  });
});
