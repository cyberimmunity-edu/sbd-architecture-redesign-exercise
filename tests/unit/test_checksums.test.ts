import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  REPO_ROOT,
  SPECS_DIR,
  normalizeCondition,
  sha16,
  extractConditions,
  computeEntries,
  parseChecksumFile,
  checkSpec,
  updateSpec,
  resolveSpecs,
  parseManifestFields,
  findManifest,
  extractSourceLines,
  acDigest,
  parseAcFile,
  checkAcSpec,
  updateAcSpec,
} from '../../scripts/test_checksums.mjs';

/**
 * Тесты канонической процедуры контрольных сумм условий тестов
 * (scripts/test_checksums.mjs, навык 05, К-02, Issue #54).
 * Покрытие приёмки: детерминизм (AC-2), нормализация, drift (AC-3),
 * проверочный режим без перезаписи (AC-4), обновление с историей (AC-5),
 * некорректный ввод (AC-6), CLI-коды возврата, консистентность репозитория.
 */

const SCRIPT = path.join(REPO_ROOT, 'scripts', 'test_checksums.mjs');
const DATE = '2026-12-24';
const REASON = 'тестовая причина';
const OPTS = { date: DATE, reason: REASON };

const PLAN = [
  '# Тест-план: фикстура',
  '',
  '## Матрица тестов',
  '',
  '| AC | Слой | Файл теста | Имя кейса | Фикстуры | Статус |',
  '|---|---|---|---|---|---|',
  '| AC-1 | unit | tests/unit/a.test.ts | T-U-01: условие один | фикстура | PASS |',
  '| AC-1 | E2E | tests/e2e/a.spec.ts | T-E-01: условие два | фикстура | PASS |',
  '| AC-2 | unit | tests/unit/a.test.ts | T-U-02: условие три; T-U-03: условие четыре | фикстура | PASS |',
  '| AC-3 | E2E | tests/e2e/a.spec.ts | T-E-01/T-E-02 ссылка без двоеточий | фикстура | PASS |',
  '',
  '## Служебная таблица без «Имя кейса»',
  '',
  '| Колонка | Значение |',
  '|---|---|',
  '| T-U-09: ложный кейс вне матрицы | игнор |',
  '',
].join('\n');

function makeSpecDir(planText: string | null = PLAN, sumsText: string | null = null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'checksums-spec-'));
  fs.writeFileSync(path.join(dir, 'test-plan.md'), planText ?? PLAN, 'utf8');
  if (sumsText !== null) {
    fs.writeFileSync(path.join(dir, 'test-checksums.txt'), sumsText, 'utf8');
  }
  return dir;
}

function readSums(dir) {
  return fs.readFileSync(path.join(dir, 'test-checksums.txt'), 'utf8');
}

function runCli(args, cwd = REPO_ROOT) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', cwd });
}

describe('нормализация условий', () => {
  it('схлопывает прогоны пробелов и табуляций и обрезает края', () => {
    expect(normalizeCondition('  условие \t с   пробелами  ')).toBe('условие с пробелами');
  });

  it('приводит unicode к NFC (е + combining -> ё)', () => {
    expect(normalizeCondition('\u0435\u0308')).toBe('\u0451');
  });

  it('унифицирует переводы строк к LF и не схлопывает их в пробел', () => {
    expect(normalizeCondition('а\r\nб')).toBe('а\nб');
    expect(normalizeCondition('а\rб')).toBe('а\nб');
  });
});

describe('детерминизм (AC-2)', () => {
  it('повторное вычисление даёт идентичный результат', () => {
    const a = sha16('T-U-01', 'условие один');
    const b = sha16('T-U-01', 'условие один');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });

  it('сумма зависит и от ID, и от условия', () => {
    expect(sha16('T-U-01', 'условие')).not.toBe(sha16('T-U-02', 'условие'));
    expect(sha16('T-U-01', 'условие а')).not.toBe(sha16('T-U-01', 'условие б'));
  });

  it('нормализационно эквивалентные тексты дают одну сумму', () => {
    expect(sha16('T-U-01', 'условие  с   пробелами')).toBe(sha16('T-U-01', ' условие с пробелами\t'));
  });

  it('пустое условие — ошибка', () => {
    expect(() => sha16('T-U-01', '   ')).toThrow(/пустое условие/);
  });
});

describe('извлечение условий из test-plan.md', () => {
  it('берёт кейсы из матрицы, включая несколько кейсов в одной ячейке', () => {
    const conditions = extractConditions(PLAN);
    expect(conditions.map((c) => c.id)).toEqual(['T-U-01', 'T-E-01', 'T-U-02', 'T-U-03']);
    expect(conditions[2]).toEqual({ id: 'T-U-02', condition: 'условие три' });
    expect(conditions[3]).toEqual({ id: 'T-U-03', condition: 'условие четыре' });
  });

  it('игнорирует строки-ссылки без двоеточия и таблицы без «Имя кейса»', () => {
    const ids = extractConditions(PLAN).map((c) => c.id);
    expect(ids).not.toContain('T-U-09');
  });

  it('повторный ID — ошибка', () => {
    const plan = PLAN.replace(
      '| AC-3 | E2E | tests/e2e/a.spec.ts | T-E-01/T-E-02 ссылка без двоеточий | фикстура | PASS |',
      '| AC-3 | E2E | tests/e2e/a.spec.ts | T-E-01: дубль условия | фикстура | PASS |',
    );
    expect(() => extractConditions(plan)).toThrow(/повторно/);
  });

  it('пустое условие кейса — ошибка', () => {
    const plan = PLAN.replace(
      '| AC-1 | E2E | tests/e2e/a.spec.ts | T-E-01: условие два | фикстура | PASS |',
      '| AC-1 | E2E | tests/e2e/a.spec.ts | T-E-01:  | фикстура | PASS |',
    );
    expect(() => extractConditions(plan)).toThrow(/пустое условие/);
  });
});

describe('разбор файла сумм', () => {
  it('различает кейсы, комментарии и строки вне формата', () => {
    const text = [
      '# комментарий',
      'T-U-01 sha256:0123456789abcdef',
      'наследие без формата',
      'T-U-02 sha256:XYZ',
      '',
    ].join('\n');
    const { entries, legacy, malformed } = parseChecksumFile(text);
    expect([...entries.keys()]).toEqual(['T-U-01']);
    expect(legacy.map((l) => l.text.trim())).toEqual(['наследие без формата']);
    expect(malformed.map((l) => l.text.trim())).toEqual(['T-U-02 sha256:XYZ']);
  });

  it('дубликат кейса в файле — некорректный ввод', () => {
    const text = 'T-U-01 sha256:0123456789abcdef\nT-U-01 sha256:fedcba9876543210\n';
    const { entries, malformed } = parseChecksumFile(text);
    expect(entries.size).toBe(1);
    expect(malformed).toHaveLength(1);
  });
});

describe('проверка --check (AC-1, AC-4)', () => {
  it('согласованная спека — код 0, файлы не меняются', () => {
    const dir = makeSpecDir();
    updateSpec(dir, OPTS);
    const before = readSums(dir);
    const r = checkSpec(dir);
    expect(r.code).toBe(0);
    expect(readSums(dir)).toBe(before);
  });

  it('изменение условия — расхождение с указанием кейса (AC-3)', () => {
    const dir = makeSpecDir();
    updateSpec(dir, OPTS);
    const drifted = PLAN.replace('условие один', 'условие один изменено');
    fs.writeFileSync(path.join(dir, 'test-plan.md'), drifted, 'utf8');
    const r = checkSpec(dir);
    expect(r.code).toBe(1);
    expect(r.report.join('\n')).toContain('T-U-01');
  });

  it('отсутствующая, осиротевшая суммы и строки вне формата — код 1', () => {
    const orphan = makeSpecDir(PLAN.replace(
      '| AC-1 | E2E | tests/e2e/a.spec.ts | T-E-01: условие два | фикстура | PASS |\n', '',
    ));
    updateSpec(orphan, OPTS);
    // условие T-U-02 удаляем из плана — сумма осиротевшая
    const plan2 = PLAN.replace('T-U-02: условие три; T-U-03: условие четыре', 'T-U-03: условие четыре');
    fs.writeFileSync(path.join(orphan, 'test-plan.md'), plan2, 'utf8');
    const r = checkSpec(orphan);
    expect(r.code).toBe(1);
    expect(r.report.join('\n')).toContain('T-U-02');

    const legacy = makeSpecDir(PLAN, '# комментарий\nT-U-01 sha256:0123456789abcdef\nстрока вне формата\n');
    const r2 = checkSpec(legacy);
    expect(r2.code).toBe(1);
    expect(r2.report.join('\n')).toContain('вне формата');

    const missing = makeSpecDir(PLAN, 'T-U-01 sha256:0123456789abcdef\n');
    const r3 = checkSpec(missing);
    expect(r3.code).toBe(1);
    expect(r3.report.join('\n')).toContain('суммы в файле нет');
  });

  it('файл сумм без test-plan.md — ошибка; без файла сумм — информация', () => {
    const noPlan = makeSpecDir(null, 'T-U-01 sha256:0123456789abcdef\n');
    fs.rmSync(path.join(noPlan, 'test-plan.md'));
    expect(checkSpec(noPlan).code).toBe(1);

    const noSums = makeSpecDir();
    const r = checkSpec(noSums);
    expect(r.code).toBe(0);
    expect(r.report.join('\n')).toContain('файла сумм нет');
  });
});

describe('обновление --update (AC-3, AC-5)', () => {
  it('создаёт файл сумм с заголовком процедуры и всеми кейсами', () => {
    const dir = makeSpecDir();
    const r = updateSpec(dir, OPTS);
    expect(r.changed).toBe(true);
    const text = readSums(dir);
    expect(text).toContain('scripts/test_checksums.mjs');
    for (const id of ['T-U-01', 'T-E-01', 'T-U-02', 'T-U-03']) {
      expect(text).toContain(`${id} sha256:`);
    }
    expect(checkSpec(dir).code).toBe(0);
  });

  it('повторный запуск без изменений не трогает файл (AC-2)', () => {
    const dir = makeSpecDir();
    updateSpec(dir, OPTS);
    const before = readSums(dir);
    const r = updateSpec(dir, OPTS);
    expect(r.changed).toBe(false);
    expect(readSums(dir)).toBe(before);
  });

  it('изменение одного условия меняет только его сумму (AC-3)', () => {
    const dir = makeSpecDir();
    updateSpec(dir, OPTS);
    const before = readSums(dir);
    const tU01Before = sha16('T-U-01', 'условие один');
    fs.writeFileSync(path.join(dir, 'test-plan.md'), PLAN.replace('условие один', 'условие один изменено'), 'utf8');
    updateSpec(dir, OPTS);
    const after = readSums(dir);
    expect(after).toContain(`T-U-01 sha256:${sha16('T-U-01', 'условие один изменено')}`);
    expect(after).toContain(`# 24.12.2026 (${REASON}): было sha256:${tU01Before}`);
    // строки остальных кейсов не изменились
    const beforeLines = before.split('\n').filter((l) => /^T-[A-Z]-\d+ sha256:/.test(l.trim()));
    const afterLines = after.split('\n').filter((l) => /^T-[A-Z]-\d+ sha256:/.test(l.trim()));
    expect(afterLines).toHaveLength(beforeLines.length);
    expect(afterLines.filter((l) => beforeLines.includes(l))).toHaveLength(beforeLines.length - 1);
  });

  it('сохраняет комментарии дословно и помечает наследие, не стирая его (AC-5)', () => {
    const sums = [
      '# Контрольные суммы условий тестов фикстуры.',
      '# важный комментарий истории',
      '928a7428e2127f3119277c1feba255bb213f844922717ca6f970eebcb47e6f71',
      'T-U-01 sha256:0123456789abcdef',
      '',
    ].join('\n');
    const dir = makeSpecDir(PLAN, sums);
    updateSpec(dir, OPTS);
    const after = readSums(dir);
    expect(after).toContain('# важный комментарий истории');
    expect(after).toContain('# [история до Issue #54]: 928a7428e2127f3119277c1feba255bb213f844922717ca6f970eebcb47e6f71');
    expect(after).toContain('# 24.12.2026 (тестовая причина): было sha256:0123456789abcdef');
    expect(checkSpec(dir).code).toBe(0);
  });

  it('удалённое из плана условие комментируется, сумма сохраняется в истории', () => {
    const dir = makeSpecDir();
    updateSpec(dir, OPTS);
    const orphaned = sha16('T-U-02', 'условие три');
    fs.writeFileSync(path.join(dir, 'test-plan.md'), PLAN.replace('T-U-02: условие три; T-U-03: условие четыре', 'T-U-03: условие четыре'), 'utf8');
    updateSpec(dir, OPTS);
    const after = readSums(dir);
    expect(after).toContain(`условие удалено из test-plan — сумма сохранена: T-U-02 sha256:${orphaned}`);
    expect(after).not.toMatch(/^T-U-02 sha256:/m);
    expect(checkSpec(dir).code).toBe(0);
  });

  it('некорректная строка кейса — обновление отказывается писать', () => {
    const dir = makeSpecDir(PLAN, 'T-U-01 sha256:XYZ\n');
    const before = readSums(dir);
    const r = updateSpec(dir, OPTS);
    expect(r.code).toBe(1);
    expect(readSums(dir)).toBe(before);
  });
});

describe('CLI (AC-1, AC-4)', () => {
  it('--check: согласованная спека — код 0', () => {
    const dir = makeSpecDir();
    updateSpec(dir, OPTS);
    const res = runCli(['--check', dir]);
    expect(res.status).toBe(0);
  });

  it('--check: расхождение — код 1, файл не перезаписывается', () => {
    const dir = makeSpecDir();
    updateSpec(dir, OPTS);
    const before = readSums(dir);
    fs.writeFileSync(path.join(dir, 'test-plan.md'), PLAN.replace('условие два', 'условие два изменено'), 'utf8');
    const res = runCli(['--check', dir]);
    expect(res.status).toBe(1);
    expect(readSums(dir)).toBe(before);
  });

  it('--update закрывает расхождение, последующий --check зелёный', () => {
    const dir = makeSpecDir();
    fs.writeFileSync(path.join(dir, 'test-plan.md'), PLAN.replace('условие два', 'условие два изменено'), 'utf8');
    const upd = runCli(['--update', `--date=${DATE}`, `--reason=${REASON}`, dir]);
    expect(upd.status).toBe(0);
    expect(runCli(['--check', dir]).status).toBe(0);
  });

  it('--help — код 0, неизвестный флаг — код 2', () => {
    expect(runCli(['--help']).status).toBe(0);
    expect(runCli(['--no-such-flag']).status).toBe(2);
  });
});

describe('консистентность репозитория', () => {
  it('все спецификации с файлом сумм согласованы с test-plan.md', () => {
    const dirs = resolveSpecs([]);
    expect(dirs.length).toBeGreaterThanOrEqual(5);
    let checked = 0;
    for (const dir of dirs) {
      const r = checkSpec(dir);
      if (!r.skipped) {
        checked += 1;
        expect(r.report.join('\n')).not.toContain('FAIL');
        expect(r.code).toBe(0);
      }
    }
    expect(checked).toBeGreaterThanOrEqual(5);
  });

  it('REPO_ROOT указывает на корень репозитория со спецификациями', () => {
    expect(fs.existsSync(path.join(REPO_ROOT, 'package.json'))).toBe(true);
    expect(fs.existsSync(SPECS_DIR)).toBe(true);
  });
});

/* ---------- Режим B «AC-digest» (Issue #54, комментарий 8028782966) ---------- */

const SPEC_017 = [
  '# Спецификация: фикстура AC-digest',
  '',
  '## Критерии приёмки',
  '',
  '- AC-1. Первый критерий.',
  '- AC-2. Второй критерий.',
  '- AC-3. Третий критерий.',
  '',
  '## Прочий раздел',
  '',
  '- AC-4. Строка вне секции — в digest не входит.',
].join('\n');

const MANIFEST_LINE = '# checksums-manifest: source=spec.md section="Критерии приёмки" pattern="^- AC-([0-9]+)\\." range=AC-1..AC-3';

function digestOf(...lines: string[]) {
  return createHash('sha256').update(lines.join('\n'), 'utf8').digest('hex');
}

function makeAcSpecDir(specText: string | null = SPEC_017, sumsText: string | null = null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'checksums-ac-'));
  fs.writeFileSync(path.join(dir, 'spec.md'), specText ?? SPEC_017, 'utf8');
  if (sumsText !== null) {
    fs.writeFileSync(path.join(dir, 'test-checksums.txt'), sumsText, 'utf8');
  }
  return dir;
}

function acSumsWith(sum) {
  return [
    '# Контрольная сумма AC фикстуры (AC-digest).',
    MANIFEST_LINE,
    '# 24.12.2026 (фиксация до реализации): было sha256:0000000000000000000000000000000000000000000000000000000000000000',
    `AC-1..AC-3 sha256:${sum}`,
    '# важный комментарий истории',
  ].join('\n') + '\n';
}

describe('режим B: манифест', () => {
  it('разбирает поля манифеста и диапазон', () => {
    const m = parseManifestFields('source=spec.md section="Критерии приёмки" pattern="^- AC-([0-9]+)\\." range=AC-1..AC-13');
    expect(m.source).toBe('spec.md');
    expect(m.section).toBe('Критерии приёмки');
    expect(m.pattern).toBe('^- AC-([0-9]+)\\.');
    expect(m.range).toBe('AC-1..AC-13');
    expect(m.from).toBe(1);
    expect(m.to).toBe(13);
  });

  it('отсутствующее обязательное поле или кривой range — ошибка', () => {
    expect(() => parseManifestFields('source=spec.md section="Критерии приёмки" pattern="^- AC-([0-9]+)\\."')).toThrow(/отсутствует обязательное поле range/);
    expect(() => parseManifestFields('source=spec.md section="X" pattern="Y" range=AC-1')).toThrow(/некорректный range/);
  });

  it('findManifest: null без манифеста, манифест с любым отступом', () => {
    expect(findManifest('# комментарий\nT-U-01 sha256:0123456789abcdef\n')).toBeNull();
    const m = findManifest(`# заголовок\n  ${MANIFEST_LINE}  \n`);
    expect(m?.range).toBe('AC-1..AC-3');
  });
});

describe('режим B: извлечение строк источника', () => {
  const manifest = findManifest(`${MANIFEST_LINE}\n`);

  it('берёт строки секции до следующего заголовка и выделяет номер группой 1', () => {
    const rows = extractSourceLines(SPEC_017, manifest, 'фикстура');
    expect(rows.map((r) => r.ordinal)).toEqual([1, 2, 3]);
    expect(rows[0].text).toBe('- AC-1. Первый критерий.');
  });

  it('неверная секция — ошибка селектора', () => {
    expect(() => extractSourceLines(SPEC_017, { ...manifest, section: 'Нет такой секции' }, 'фикстура'))
      .toThrow(/не найдена.*проверьте селектор/);
  });

  it('pattern без группы номера — ошибка', () => {
    expect(() => extractSourceLines(SPEC_017, { ...manifest, pattern: '^- AC-' }, 'фикстура'))
      .toThrow(/не выделяет номер условия группой 1/);
  });

  it('пустая секция по pattern — ошибка', () => {
    expect(() => extractSourceLines(SPEC_017, { ...manifest, pattern: '^- XX-([0-9]+)\\.' }, 'фикстура'))
      .toThrow(/нет строк по pattern/);
  });
});

describe('режим B: детерминизм и digest', () => {
  it('повторное вычисление даёт идентичный полный SHA-256', () => {
    const rows = extractSourceLines(SPEC_017, findManifest(`${MANIFEST_LINE}\n`), 'фикстура');
    const a = acDigest(rows);
    const b = acDigest(rows);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.'));
  });

  it('digest зависит от каждой строки диапазона', () => {
    const rows = extractSourceLines(SPEC_017, findManifest(`${MANIFEST_LINE}\n`), 'фикстура');
    const changed = rows.map((r) => (r.ordinal === 2 ? { ...r, text: '- AC-2. Изменённый критерий.' } : r));
    expect(acDigest(changed)).not.toBe(acDigest(rows));
  });
});

describe('режим B: разбор файла сумм', () => {
  const manifest = findManifest(`${MANIFEST_LINE}\n`);

  it('ровно одна запись AC-диапазона, соответствующая range манифеста', () => {
    const sum = 'a'.repeat(64);
    const { entry, malformed } = parseAcFile(acSumsWith(sum), manifest, 'фикстура');
    expect(entry?.id).toBe('AC-1..AC-3');
    expect(entry?.sum).toBe(sum);
    expect(malformed).toHaveLength(0);
  });

  it('несколько записей или чужой диапазон — ошибка; мусорная строка — malformed', () => {
    const sum = 'a'.repeat(64);
    expect(() => parseAcFile(acSumsWith(sum) + `AC-1..AC-2 sha256:${'b'.repeat(64)}\n`, manifest, 'фикстура'))
      .toThrow(/несколько/);
    // заменяем именно строку записи (в манифесте диапазон не трогаем)
    expect(() => parseAcFile(acSumsWith(sum).replace('AC-1..AC-3 sha256:', 'AC-1..AC-2 sha256:'), manifest, 'фикстура'))
      .toThrow(/не соответствует range манифеста/);
    const { malformed } = parseAcFile(acSumsWith(sum) + 'мусорная строка\n', manifest, 'фикстура');
    expect(malformed.map((m) => m.text.trim())).toEqual(['мусорная строка']);
  });
});

describe('режим B: --check (AC-1, AC-4)', () => {
  it('согласованная спека — код 0, файл не меняется', () => {
    const dir = makeAcSpecDir(SPEC_017, acSumsWith(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.')));
    const before = readSums(dir);
    const r = checkSpec(dir);
    expect(r.code).toBe(0);
    expect(r.report.join('\n')).toContain('AC-1..AC-3');
    expect(readSums(dir)).toBe(before);
  });

  it('изменение строки AC — расхождение, код 1 (drift)', () => {
    const dir = makeAcSpecDir(SPEC_017, acSumsWith(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.')));
    fs.writeFileSync(path.join(dir, 'spec.md'), SPEC_017.replace('Второй критерий', 'Второй критерий изменён'), 'utf8');
    const before = readSums(dir);
    const r = checkSpec(dir);
    expect(r.code).toBe(1);
    expect(r.report.join('\n')).toContain('расхождение');
    expect(readSums(dir)).toBe(before);
  });

  it('пропущенный/дублированный/вне диапазона AC — код 1 с точным указанием', () => {
    const good = acSumsWith(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.'));
    // пропущен AC-2
    const missing = makeAcSpecDir(SPEC_017.replace('- AC-2. Второй критерий.\n', ''), good);
    const r1 = checkSpec(missing);
    expect(r1.code).toBe(1);
    expect(r1.report.join('\n')).toMatch(/пропущено условие AC-2/);
    // дублирован AC-2
    const dup = makeAcSpecDir(SPEC_017.replace('- AC-3. Третий критерий.', '- AC-2. Дубль.\n- AC-3. Третий критерий.'), good);
    const r2 = checkSpec(dup);
    expect(r2.code).toBe(1);
    expect(r2.report.join('\n')).toMatch(/дублировано условие AC-2/);
    // вне диапазона манифеста: AC-4 попал в секцию (граница секции убрана)
    const extra = makeAcSpecDir(SPEC_017.replace('## Прочий раздел\n\n', ''), good);
    const r3 = checkSpec(extra);
    expect(r3.code).toBe(1);
    expect(r3.report.join('\n')).toMatch(/AC-4 вне диапазона манифеста/);
  });

  it('неверный селектор секции и отсутствующий источник — код 1', () => {
    const good = acSumsWith(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.'));
    const badSection = makeAcSpecDir(SPEC_017, good.replace('section="Критерии приёмки"', 'section="Нет такой"'));
    const r1 = checkSpec(badSection);
    expect(r1.code).toBe(1);
    expect(r1.report.join('\n')).toMatch(/не найдена.*проверьте селектор/);
    const badSource = makeAcSpecDir(SPEC_017, good.replace('source=spec.md', 'source=спецификация.md'));
    const r2 = checkSpec(badSource);
    expect(r2.code).toBe(1);
    expect(r2.report.join('\n')).toMatch(/источник манифеста не найден/);
  });

  it('мусорная строка вне формата — код 1', () => {
    const dir = makeAcSpecDir(SPEC_017, acSumsWith(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.')) + 'мусор\n');
    const r = checkSpec(dir);
    expect(r.code).toBe(1);
    expect(r.report.join('\n')).toContain('вне формата режима B');
  });
});

describe('режим B: --update (AC-3, AC-5)', () => {
  it('дрейф закрывается: новая сумма на месте, прежняя — датированной историей', () => {
    const dir = makeAcSpecDir(SPEC_017, acSumsWith(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.')));
    const oldDigest = digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.');
    fs.writeFileSync(path.join(dir, 'spec.md'), SPEC_017.replace('Второй критерий', 'Второй критерий изменён'), 'utf8');
    const r = updateSpec(dir, OPTS);
    expect(r.changed).toBe(true);
    const after = readSums(dir);
    const newDigest = digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий изменён.', '- AC-3. Третий критерий.');
    expect(after).toContain(`AC-1..AC-3 sha256:${newDigest}`);
    expect(after).toContain(`# 24.12.2026 (${REASON}): было sha256:${oldDigest}`);
    expect(after).toContain('# важный комментарий истории'); // комментарии дословно
    expect(checkSpec(dir).code).toBe(0);
  });

  it('повторный запуск без изменений — changed=false, файл не тронут (идемпотентность)', () => {
    const dir = makeAcSpecDir(SPEC_017, acSumsWith(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.')));
    const before = readSums(dir);
    const r = updateSpec(dir, OPTS);
    expect(r.changed).toBe(false);
    expect(readSums(dir)).toBe(before);
  });

  it('мусорная строка — обновление отказывается писать', () => {
    const dir = makeAcSpecDir(SPEC_017, acSumsWith(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.')) + 'мусор\n');
    const before = readSums(dir);
    const r = updateSpec(dir, OPTS);
    expect(r.code).toBe(1);
    expect(readSums(dir)).toBe(before);
  });

  it('запись удалена вручную — блок добавляется в конец с датой', () => {
    const sums = acSumsWith(digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.'))
      .replace(/^AC-1\.\.AC-3 sha256:[0-9a-f]{64}\n/m, '');
    const dir = makeAcSpecDir(SPEC_017, sums);
    const r = updateSpec(dir, OPTS);
    expect(r.changed).toBe(true);
    const after = readSums(dir);
    expect(after).toContain(`AC-1..AC-3 sha256:${digestOf('- AC-1. Первый критерий.', '- AC-2. Второй критерий.', '- AC-3. Третий критерий.')}`);
    expect(after).toContain('добавлена запись AC-1..AC-3');
    expect(checkSpec(dir).code).toBe(0);
  });
});

describe('режим B: CLI', () => {
  it('--check 017 на реальном репозитории — код 0', () => {
    const res = runCli(['--check', '017']);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('AC-1..AC-13');
  });

  it('--update 017 без дрейфа — код 0, файл не меняется', () => {
    const sumsPath = path.join(SPECS_DIR, '017-resizable-lg-autolayout', 'test-checksums.txt');
    const before = fs.readFileSync(sumsPath, 'utf8');
    const res = runCli(['--update', '017', `--date=${DATE}`, `--reason=${REASON}`]);
    expect(res.status).toBe(0);
    expect(fs.readFileSync(sumsPath, 'utf8')).toBe(before);
  });
});
