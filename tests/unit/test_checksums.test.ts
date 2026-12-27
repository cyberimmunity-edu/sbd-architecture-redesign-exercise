import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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
  it('каждая спека с тестовой матрицей имеет checksum; все существующие суммы проверены', () => {
    const dirs = resolveSpecs([]);
    expect(dirs.length).toBeGreaterThan(0);
    let requiredChecksumCount = 0;
    let checkedChecksumCount = 0;

    for (const dir of dirs) {
      const specPath = path.join(dir, 'spec.md');
      const planPath = path.join(dir, 'test-plan.md');
      const sumsPath = path.join(dir, 'test-checksums.txt');
      const specText = fs.existsSync(specPath) ? fs.readFileSync(specPath, 'utf8') : '';
      const headerEnd = specText.indexOf('\\n## ');
      const header = specText.slice(0, headerEnd < 0 ? specText.length : headerEnd);
      const status = header.match(/Статус:\\s*\\*{0,2}([^*\\n·]+)/)?.[1]?.trim() ?? '';
      const activeOrAccepted = /^(?:утверждена|в работе|на проверке|закрыта)\\b/i.test(status);

      if (activeOrAccepted) {
        expect(fs.existsSync(planPath), `${path.basename(dir)}: утверждённая/активная спека должна иметь test-plan.md`).toBe(true);
      }

      const conditions = fs.existsSync(planPath)
        ? extractConditions(fs.readFileSync(planPath, 'utf8'))
        : [];
      // Checksum обязателен для матриц, использующих канонические T-X-NN кейсы.
      // План 016 описывает AC-сценарии без такой матрицы и корректно остаётся
      // вне этого формата; draft 017 не должен принудительно получать checksum.
      if (conditions.length > 0) {
        requiredChecksumCount += 1;
        expect(fs.existsSync(sumsPath), `${path.basename(dir)}: test-plan содержит T-X-NN кейсы, но test-checksums.txt отсутствует`).toBe(true);
      }

      if (fs.existsSync(sumsPath)) {
        checkedChecksumCount += 1;
        const result = checkSpec(dir);
        expect(result.report.join('\\n')).not.toContain('FAIL');
        expect(result.code).toBe(0);
      }
    }

    expect(requiredChecksumCount).toBeGreaterThan(0);
    expect(checkedChecksumCount).toBe(requiredChecksumCount);
  });

  it('REPO_ROOT указывает на корень репозитория со спецификациями', () => {
    expect(fs.existsSync(path.join(REPO_ROOT, 'package.json'))).toBe(true);
    expect(fs.existsSync(SPECS_DIR)).toBe(true);
  });
});
