/**
 * SDD-артефакты — детерминированные проверки процесса (Issue #11 §8, v0.03.02h).
 * Обёртка над scripts/check_sdd.mjs: страхует артефакты SDD при прямом
 * `npm run test:unit`; запускает полный self-test checker с позитивными и негативными фикстурами.
 */

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(__dirname, '../../scripts/check_sdd.mjs');

describe('SDD-артефакты: конституция, SSOT-реестр, навыки, шаблоны, спецификации (Issue #11)', () => {
  it('make check-sdd (node scripts/check_sdd.mjs) зелёный', () => {
    const run = spawnSync('node', [SCRIPT, '--selftest'], { encoding: 'utf8' });
    if (run.error && (run.error as NodeJS.ErrnoException).code === 'ENOENT') {
      // node недоступен в среде запуска — проверка выполняется make check-sdd.
      return;
    }
    const output = `${run.stdout ?? ''}\n${run.stderr ?? ''}`;
    expect(run.status, `SDD-проверки упали:\n${output}`).toBe(0);
    expect(output).toContain('SDD-проверки');
    expect(output).toContain('ошибок: 0');
    expect(output).toContain('Selftest: ошибок 0');
  });
});
