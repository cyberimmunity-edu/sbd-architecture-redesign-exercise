/**
 * Генерация файлов примеров и фикстур из единых источников
 * src/samples/robot/content.ts, src/samples/vessel/content.ts и
 * src/samples/vessel-optimized/content.ts (v0.03.02d).
 * Запуск: bun run scripts/emit-fixtures.ts
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import {
  DEMO_ARCHITECTURE_YAML as ROBOT_ARCH,
  DEMO_PUML as ROBOT_PUML,
  DEMO_SECURITY_YAML as ROBOT_SECURITY,
  DEMO_STATE_YAML as ROBOT_STATE,
} from '../src/samples/robot/content';
import {
  DEMO_ARCHITECTURE_YAML as VESSEL_ARCH,
  DEMO_PUML as VESSEL_PUML,
  DEMO_SECURITY_YAML as VESSEL_SECURITY,
  DEMO_STATE_YAML as VESSEL_STATE,
} from '../src/samples/vessel/content';
import {
  DEMO_ARCHITECTURE_YAML as VESSEL_OPT_ARCH,
  DEMO_PUML as VESSEL_OPT_PUML,
  DEMO_SECURITY_YAML as VESSEL_OPT_SECURITY,
  DEMO_SEQUENCES_YAML as VESSEL_OPT_SEQUENCES,
  DEMO_STATE_YAML as VESSEL_OPT_STATE,
} from '../src/samples/vessel-optimized/content';

// Старый демо-комплект (АСУ ТП учебного стенда) заменён двумя примерами 14.4 ТЗ.
rmSync('tests/fixtures/demo', { recursive: true, force: true });
rmSync('samples/demo', { recursive: true, force: true });
rmSync('src/samples/demo', { recursive: true, force: true });

const targets = [
  ['tests/fixtures/robot', { 'architecture.yaml': ROBOT_ARCH, 'security.yaml': ROBOT_SECURITY, 'architecture.puml': ROBOT_PUML, 'state.yaml': ROBOT_STATE }],
  ['tests/fixtures/vessel', { 'architecture.yaml': VESSEL_ARCH, 'security.yaml': VESSEL_SECURITY, 'architecture.puml': VESSEL_PUML, 'state.yaml': VESSEL_STATE }],
  ['tests/fixtures/vessel-optimized', { 'architecture.yaml': VESSEL_OPT_ARCH, 'security.yaml': VESSEL_OPT_SECURITY, 'architecture.puml': VESSEL_OPT_PUML, 'state.yaml': VESSEL_OPT_STATE }],
  ['samples/robot', { 'architecture.yaml': ROBOT_ARCH, 'security.yaml': ROBOT_SECURITY, 'architecture.puml': ROBOT_PUML, 'state.yaml': ROBOT_STATE }],
  ['samples/vessel', { 'architecture.yaml': VESSEL_ARCH, 'security.yaml': VESSEL_SECURITY, 'architecture.puml': VESSEL_PUML, 'state.yaml': VESSEL_STATE }],
  ['samples/vessel-optimized', { 'architecture.yaml': VESSEL_OPT_ARCH, 'security.yaml': VESSEL_OPT_SECURITY, 'architecture.puml': VESSEL_OPT_PUML, 'state.yaml': VESSEL_OPT_STATE }],
  ['src/samples/robot', { 'architecture.yaml': ROBOT_ARCH, 'security.yaml': ROBOT_SECURITY, 'architecture.puml': ROBOT_PUML, 'state.yaml': ROBOT_STATE }],
  ['src/samples/vessel', { 'architecture.yaml': VESSEL_ARCH, 'security.yaml': VESSEL_SECURITY, 'architecture.puml': VESSEL_PUML, 'state.yaml': VESSEL_STATE }],
  ['src/samples/vessel-optimized', { 'architecture.yaml': VESSEL_OPT_ARCH, 'security.yaml': VESSEL_OPT_SECURITY, 'architecture.puml': VESSEL_OPT_PUML, 'state.yaml': VESSEL_OPT_STATE }],
] as const;

for (const [dir, files] of targets) {
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(`${dir}/${name}`, content);
  }
}
console.log('fixtures emitted:', targets.map(([dir]) => dir).join(', '));

// Образцы ДП v0.02.01b: demo — под ДАП примера 2 (12 доменов); scenario —
// под расширенную ДАП сквозного сценария (22 домена, fixture vessel-full).
import {
  DEMO_SEQUENCES_YAML as VESSEL_DEMO_SEQUENCES,
  SCENARIO_SEQUENCES_YAML as VESSEL_SCENARIO_SEQUENCES,
} from '../src/samples/vessel/content';

const seqTargets = [
  ['tests/fixtures/vessel', VESSEL_SCENARIO_SEQUENCES],
  ['samples/vessel', VESSEL_DEMO_SEQUENCES],
  ['src/samples/vessel', VESSEL_DEMO_SEQUENCES],
] as const;

for (const [dir, content] of seqTargets) {
  writeFileSync(`${dir}/sequences.yaml`, content);
}
console.log('sequences.yaml emitted:', seqTargets.map(([dir]) => `${dir}/sequences.yaml`).join(', '));

// ДП примера 3 (v0.03.02d): демо-образцы под оптимизированную ДАП —
// в samples, src/samples и fixtures (unit-тест кросс-проверки ДП↔ДАП).
const optSeqTargets = [
  ['tests/fixtures/vessel-optimized', VESSEL_OPT_SEQUENCES],
  ['samples/vessel-optimized', VESSEL_OPT_SEQUENCES],
  ['src/samples/vessel-optimized', VESSEL_OPT_SEQUENCES],
] as const;

for (const [dir, content] of optSeqTargets) {
  writeFileSync(`${dir}/sequences.yaml`, content);
}
console.log('vessel-optimized sequences.yaml emitted:', optSeqTargets.map(([dir]) => `${dir}/sequences.yaml`).join(', '));
