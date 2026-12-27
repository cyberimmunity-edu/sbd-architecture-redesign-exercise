#!/usr/bin/env node
/**
 * Контрольные суммы условий спецификационных тестов — каноническая процедура.
 * Навык 05 «Тесты из приёмки», принцип К-02, Issue #54 (наблюдение Н-1
 * повторного аудита PR #40: методика не была машиночитаемо воспроизводима).
 *
 * Каноническая процедура (единственная):
 *   1. Источник условий — матрица тестов `test-plan.md` (таблица, у которой
 *      в заголовке есть колонка «Имя кейса»). Условие кейса — текст ячейки
 *      этой колонки после «T-X-NN: » до следующего «T-Y-MM: » или конца
 *      ячейки (в одной ячейке может быть несколько кейсов; разделитель «;»
 *      между кейсами одной ячейки в условие не входит).
 *   2. Нормализация условия: Unicode NFC; CR/CRLF -> LF; прогоны
 *      пробелов и табуляций -> один пробел; trim по краям.
 *   3. payload: "<ID>\n<условие>" в кодировке UTF-8.
 *   4. Хеш: SHA-256 (hex), первые 16 символов.
 *
 * Файл сумм `.specify/specs/NNN-фича/test-checksums.txt`:
 *   - строки кейсов: "T-X-NN sha256:<16hex>";
 *   - комментарии (строки с "#") сохраняются дословно — это история фиксаций;
 *   - строки вне формата при обновлении помечаются префиксом
 *     "# [история до Issue #54]: " и остаются в файле.
 *
 * Режим B «AC-digest» (Issue #54, комментарий 8028782966): файл сумм со
 * строкой-манифестом «# checksums-manifest: source=… section="…"
 * pattern="…" range=AC-N..AC-M» проверяется не по матрице кейсов, а по
 * декларированному источнику — digest точных строк (например AC-1…AC-13
 * из spec.md): запись «AC-N..AC-M sha256:<64hex>», строки соединяются LF
 * без нормализации и без завершающего перевода строки; pattern обязан
 * выделять номер условия группой 1 (например "^- AC-([0-9]+)\.").
 * Применяется для пакетов в подготовке до появления матрицы «Имя кейса»
 * (навык 05; прецедент — 017). Режимы check/update и правила истории те же.
 *
 * Режимы:
 *   node scripts/test_checksums.mjs --check  [спека…]   сверка, файлы НЕ меняются,
 *                                                      ненулевой код при расхождении
 *   node scripts/test_checksums.mjs --update [спека…]   пересчёт с сохранением истории
 *   --date=YYYY-MM-DD   дата записи в историю (по умолчанию — сегодня)
 *   --reason="текст"    причина изменений (К-02: суммы не меняются молча)
 *
 * Спека — каталог в `.specify/specs/`, достаточно префикса (например `015`).
 * Без аргументов обрабатываются все спецификации. Выходной код: 0 — OK,
 * 1 — расхождение/ошибка данных, 2 — ошибка вызова.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SPECS_DIR = path.join(REPO_ROOT, '.specify', 'specs');

const ID_WITH_COLON_RE = /T-[A-Z]-\d{1,3}\s*:/g;
const ID_PREFIX_RE = /T-[A-Z]-\d{1,3}/;
const ENTRY_RE = /^\s*(T-[A-Z]-\d{1,3})\s+sha256:([0-9a-f]{16})\s*$/;
const PROCEDURE_MARKER = 'scripts/test_checksums.mjs';
const LEGACY_PREFIX = '# [история до Issue #54]: ';
const MANIFEST_PREFIX = '# checksums-manifest:';
const MANIFEST_FIELD_RE = /(\w+)=(?:"([^"]*)"|(\S+))/g;
const AC_ENTRY_RE = /^\s*(AC-\d+\.\.AC-\d+)\s+sha256:([0-9a-f]{64})\s*$/;
const AC_RANGE_RE = /^AC-(\d+)\.\.AC-(\d+)$/;

const PROCEDURE_BLOCK = [
  '# Процедура: node scripts/test_checksums.mjs --check / --update (навык 05, Issue #54).',
  '# Условие — ячейка «Имя кейса» матрицы test-plan.md (текст после «T-X-NN: »',
  '# до следующего кейса; разделитель «;» между кейсами в условие не входит);',
  '# нормализация: NFC, CR/CRLF -> LF, пробельные прогоны -> один пробел, trim;',
  '# payload "<ID>\\n<условие>" (UTF-8); SHA-256, первые 16 hex.',
];

/** Нормализация текста условия (канонический шаг 2). */
export function normalizeCondition(text) {
  return String(text)
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Контрольная сумма кейса (канонические шаги 3–4): 16 hex-символов SHA-256. */
export function sha16(id, condition) {
  const normalized = normalizeCondition(condition);
  if (!normalized) {
    throw new Error(`пустое условие кейса ${id}`);
  }
  return createHash('sha256').update(`${id}\n${normalized}`, 'utf8').digest('hex').slice(0, 16);
}

/* ---------- Режим B «AC-digest» (Issue #54, комментарий 8028782966) ---------- */

/** Разбор манифест-строки «# checksums-manifest: …» в поля. */
/** @param {string} fields */
/** @returns {{source: string, section: string, pattern: string, range: string, from: number, to: number}} */
export function parseManifestFields(fields) {
  const out = {};
  MANIFEST_FIELD_RE.lastIndex = 0;
  let m;
  while ((m = MANIFEST_FIELD_RE.exec(fields))) out[m[1]] = m[2] ?? m[3];
  for (const key of ['source', 'section', 'pattern', 'range']) {
    if (!out[key]) throw new Error(`манифест: отсутствует обязательное поле ${key}`);
  }
  const range = AC_RANGE_RE.exec(out.range);
  if (!range) throw new Error(`манифест: некорректный range «${out.range}» — ожидается AC-N..AC-M`);
  return { ...out, from: Number(range[1]), to: Number(range[2]) };
}

/**
 * Манифест файла сумм или null, если файл ведётся в матричном режиме A.
 * @param {string} text
 * @returns {{source: string, section: string, pattern: string, range: string, from: number, to: number} | null}
 */
export function findManifest(text) {
  for (const raw of text.split('\n')) {
    if (raw.trim().startsWith(MANIFEST_PREFIX)) {
      return parseManifestFields(raw.trim().slice(MANIFEST_PREFIX.length).trim());
    }
  }
  return null;
}

/** Экранирование символов регулярного выражения в литеральном тексте. */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Точные строки источника по манифесту: секция section (до следующего
 * заголовка «# …») и строки, совпадающие с pattern. Номер условия обязан
 * выделяться первой группой pattern; иначе это некорректный селектор.
 */
export function extractSourceLines(sourceText, manifest, where) {
  const lines = sourceText.split('\n');
  const head = lines.findIndex((l) => new RegExp(`^#{1,6}\\s+${escapeRegExp(manifest.section)}\\s*$`).test(l));
  if (head === -1) {
    throw new Error(`${where}: секция «${manifest.section}» не найдена в ${manifest.source} — проверьте селектор`);
  }
  const pattern = new RegExp(manifest.pattern);
  const rows = [];
  for (let i = head + 1; i < lines.length; i += 1) {
    if (/^#{1,6}\s+\S/.test(lines[i])) break;
    const m = lines[i].match(pattern);
    if (m) rows.push({ text: lines[i], ordinal: m[1] === undefined ? null : Number(m[1]), lineNo: i + 1 });
  }
  if (rows.length === 0) {
    throw new Error(`${where}: в секции «${manifest.section}» нет строк по pattern ${manifest.pattern}`);
  }
  if (rows.some((r) => r.ordinal === null)) {
    throw new Error(`${where}: pattern ${manifest.pattern} не выделяет номер условия группой 1`);
  }
  return rows;
}

/** Диапазон целостен: порядковые номера ровно from..to без пропусков, дубликатов и выходов. */
function validateOrdinals(rows, manifest, where) {
  const problems = [];
  const counts = new Map();
  for (const { ordinal } of rows) {
    counts.set(ordinal, (counts.get(ordinal) ?? 0) + 1);
  }
  for (let n = manifest.from; n <= manifest.to; n += 1) {
    const cnt = counts.get(n) ?? 0;
    if (cnt === 0) problems.push(`пропущено условие AC-${n}`);
    if (cnt > 1) problems.push(`дублировано условие AC-${n} (${cnt} строки)`);
  }
  for (const n of counts.keys()) {
    if (n < manifest.from || n > manifest.to) {
      problems.push(`AC-${n} вне диапазона манифеста ${manifest.range}`);
    }
  }
  if (problems.length > 0) {
    throw new Error(`${where}: ${problems.join('; ')}`);
  }
}

/** Digest режима B: полный SHA-256 от точных строк, соединённых LF (без финального LF). */
export function acDigest(rows) {
  return createHash('sha256').update(rows.map((r) => r.text).join('\n'), 'utf8').digest('hex');
}

/** Строки источника по манифесту с проверкой целостности диапазона. */
function sourceRows(specDir, manifest, name) {
  const srcPath = path.join(specDir, manifest.source);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`${name}: источник манифеста не найден: ${manifest.source}`);
  }
  const rows = extractSourceLines(fs.readFileSync(srcPath, 'utf8'), manifest, name);
  validateOrdinals(rows, manifest, name);
  return rows;
}

/**
 * Разбор файла сумм режима B: { entry: { id, sum, lineNo } | null,
 * malformed: [{ lineNo, text }] }. Запись AC-диапазона ровно одна и
 * соответствует range манифеста; строки вне формата — malformed.
 */
export function parseAcFile(text, manifest, name) {
  const entry = [];
  const malformed = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const m = line.match(AC_ENTRY_RE);
    if (m) {
      entry.push({ id: m[1], sum: m[2], lineNo: i + 1 });
    } else {
      malformed.push({ lineNo: i + 1, text: raw });
    }
  }
  if (entry.length > 1) {
    throw new Error(`${name}: записей AC-диапазона несколько (${entry.map((e) => e.id).join(', ')}) — допустима ровно одна`);
  }
  if (entry.length === 1 && entry[0].id !== manifest.range) {
    throw new Error(`${name}: запись ${entry[0].id} не соответствует range манифеста (${manifest.range})`);
  }
  return { entry: entry[0] ?? null, malformed };
}

/** Проверка спеки в режиме B: { code, report[] }. Файлы не меняет. */
export function checkAcSpec(specDir, manifest) {
  const report = [];
  const name = path.basename(specDir);
  let rows;
  let parsed;
  try {
    rows = sourceRows(specDir, manifest, name);
    parsed = parseAcFile(fs.readFileSync(path.join(specDir, 'test-checksums.txt'), 'utf8'), manifest, name);
  } catch (e) {
    report.push(`FAIL ${e.message}`);
    return { code: 1, report };
  }
  let code = 0;
  for (const { lineNo, text } of parsed.malformed) {
    report.push(`FAIL ${name}: строка ${lineNo} вне формата режима B (не AC-запись и не комментарий): «${text.trim()}»`);
    code = 1;
  }
  const digest = acDigest(rows);
  if (!parsed.entry || parsed.entry.sum !== digest) {
    report.push(`FAIL ${name}: ${manifest.range} — расхождение: в файле sha256:${parsed.entry ? parsed.entry.sum : '—'}, по источнику sha256:${digest}`);
    code = 1;
  }
  if (code === 0) {
    report.push(`OK   ${name}: ${manifest.range} sha256:${digest.slice(0, 16)}… совпадает с ${manifest.source} (секция «${manifest.section}», ${rows.length} строк)`);
  }
  return { code, report };
}

/**
 * Обновление спеки в режиме B. Меняет только test-checksums.txt и только
 * при расхождении: новая запись — на месте прежней, с датированной записью
 * прежнего значения; комментарии и порядок строк сохраняются дословно.
 */
export function updateAcSpec(specDir, manifest, { date, reason } = {}) {
  const report = [];
  const name = path.basename(specDir);
  const sumsPath = path.join(specDir, 'test-checksums.txt');
  let rows;
  let parsed;
  try {
    rows = sourceRows(specDir, manifest, name);
    parsed = parseAcFile(fs.readFileSync(sumsPath, 'utf8'), manifest, name);
  } catch (e) {
    report.push(`FAIL ${e.message}`);
    return { code: 1, report };
  }
  if (parsed.malformed.length > 0) {
    for (const { lineNo, text } of parsed.malformed) {
      report.push(`FAIL ${name}: строка ${lineNo} вне формата режима B — исправьте вручную: «${text.trim()}»`);
    }
    return { code: 1, report };
  }
  const digest = acDigest(rows);
  if (parsed.entry && parsed.entry.sum === digest) {
    report.push(`${name}: изменений нет`);
    return { code: 0, report, changed: false };
  }
  const stamp = formatDate(date);
  const why = reason ? ` (${reason})` : '';
  const lines = fs.readFileSync(sumsPath, 'utf8').split('\n');
  if (parsed.entry) {
    const idx = parsed.entry.lineNo - 1;
    lines.splice(idx, 0, `# ${stamp}${why}: было sha256:${parsed.entry.sum}`);
    lines[idx + 1] = `${manifest.range} sha256:${digest}`;
  } else {
    // записи нет (например, удалена вручную) — блок добавляется в конец файла
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
    lines.push(`# ${stamp}${why}: добавлена запись ${manifest.range}`, `${manifest.range} sha256:${digest}`);
  }
  report.push(`${name}: ${manifest.range} — sha256:${parsed.entry ? parsed.entry.sum : '—'} -> sha256:${digest}`);
  let out = lines.join('\n');
  if (!out.endsWith('\n')) out += '\n';
  fs.writeFileSync(sumsPath, out, 'utf8');
  return { code: 0, report, changed: true };
}

/** Ячейки строки markdown-таблицы (без экранированных «|»). */
function splitCells(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
}

function isSeparatorRow(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

/**
 * Извлечение условий из test-plan.md. Возвращает упорядоченный список
 * { id, condition } в порядке появления в матрицах с колонкой «Имя кейса».
 * Повтор ID или пустое условие — ошибка (некорректный ввод).
 */
export function extractConditions(testPlanText) {
  const lines = testPlanText.split('\n');
  const result = [];
  const seen = new Set();
  const tables = [];
  let current = null;
  for (const line of lines) {
    if (line.trim().startsWith('|')) {
      current ??= [];
      current.push(line);
    } else if (current) {
      tables.push(current);
      current = null;
    }
  }
  if (current) tables.push(current);

  for (const table of tables) {
    const headerCells = splitCells(table[0]);
    const caseIdx = headerCells.findIndex((cell) => cell.includes('Имя кейса'));
    if (caseIdx === -1 || !headerCells.some((cell) => cell.startsWith('AC') || cell.startsWith('ФТ'))) {
      continue; // не матрица тестов
    }
    for (let i = 1; i < table.length; i += 1) {
      const cells = splitCells(table[i]);
      if (isSeparatorRow(cells) || cells.length <= caseIdx) continue;
      const cell = cells[caseIdx];
      ID_WITH_COLON_RE.lastIndex = 0;
      const matches = [...cell.matchAll(ID_WITH_COLON_RE)];
      for (let m = 0; m < matches.length; m += 1) {
        const match = matches[m];
        const id = match[0].replace(/\s*:$/, '');
        const start = match.index + match[0].length;
        const end = m + 1 < matches.length ? matches[m + 1].index : cell.length;
        let segment = cell.slice(start, end);
        if (m + 1 < matches.length) {
          // разделитель «;» перед следующим кейсом той же ячейки — не часть условия
          segment = segment.replace(/[;\s]+$/, '');
        }
        const condition = normalizeCondition(segment);
        const where = `test-plan.md, строка «${cell.slice(0, 60)}…»`;
        if (!condition) {
          throw new Error(`кейс ${id}: пустое условие (${where})`);
        }
        if (seen.has(id)) {
          throw new Error(`кейс ${id}: условие определено повторно (${where})`);
        }
        result.push({ id, condition });
        seen.add(id);
      }
    }
  }
  return result;
}

/** Ожидаемые суммы: Map<id, { condition, sum }> в порядке матрицы. */
export function computeEntries(testPlanText) {
  const entries = new Map();
  for (const { id, condition } of extractConditions(testPlanText)) {
    entries.set(id, { condition, sum: sha16(id, condition) });
  }
  return entries;
}

/**
 * Разбор файла сумм. Возвращает { entries: Map<id, { sum, lineNo }>,
 * malformed: [{ lineNo, text }], legacy: [{ lineNo, text }] }.
 * malformed — строки, похожие на кейс, но не соответствующие формату;
 * legacy — прочие строки вне формата (не комментарий, не кейс, не пустая).
 */
export function parseChecksumFile(text) {
  const entries = new Map();
  const malformed = [];
  const legacy = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const entryMatch = line.match(ENTRY_RE);
    if (entryMatch) {
      const id = entryMatch[1];
      if (entries.has(id)) {
        malformed.push({ lineNo: i + 1, text: raw });
      } else {
        entries.set(id, { sum: entryMatch[2], lineNo: i + 1 });
      }
      continue;
    }
    if (ID_PREFIX_RE.test(line)) {
      malformed.push({ lineNo: i + 1, text: raw });
      continue;
    }
    legacy.push({ lineNo: i + 1, text: raw });
  }
  return { entries, malformed, legacy };
}

function formatDate(dateArg) {
  if (dateArg) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateArg);
    if (!m) throw new Error(`--date ожидает YYYY-MM-DD, получено: ${dateArg}`);
    return `${m[3]}.${m[2]}.${m[1]}`;
  }
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
}

function historyComment(date, reason, tail) {
  const why = reason ? ` (${reason})` : '';
  return `# ${date}${why}: ${tail}`;
}

/** Проверка одной спеки: { code, report[] }. Файлы не меняет. */
export function checkSpec(specDir) {
  const report = [];
  const planPath = path.join(specDir, 'test-plan.md');
  const sumsPath = path.join(specDir, 'test-checksums.txt');
  const hasPlan = fs.existsSync(planPath);
  const hasSums = fs.existsSync(sumsPath);
  if (!hasPlan && !hasSums) return { code: 0, report, skipped: true };
  const name = path.basename(specDir);
  if (hasSums) {
    let manifest = null;
    try {
      manifest = findManifest(fs.readFileSync(sumsPath, 'utf8'));
    } catch (e) {
      report.push(`FAIL ${name}: ${e.message}`);
      return { code: 1, report };
    }
    if (manifest) return checkAcSpec(specDir, manifest); // режим B: источник — манифест, не матрица
  }
  if (!hasPlan) {
    report.push(`FAIL ${name}: test-checksums.txt есть, а test-plan.md нет — суммы без источника условий`);
    return { code: 1, report };
  }
  if (!hasSums) {
    report.push(`INFO ${name}: файла сумм нет — фиксация ещё не проводилась (навык 05); проверка не выполнена`);
    return { code: 0, report };
  }
  let expected;
  try {
    expected = computeEntries(fs.readFileSync(planPath, 'utf8'));
  } catch (e) {
    report.push(`FAIL ${name}: test-plan.md не читается как источник условий — ${e.message}`);
    return { code: 1, report };
  }
  const { entries, malformed, legacy } = parseChecksumFile(fs.readFileSync(sumsPath, 'utf8'));
  let code = 0;
  for (const { lineNo, text } of malformed) {
    report.push(`FAIL ${name}: строка ${lineNo} вне канонического формата кейса: «${text.trim()}»`);
    code = 1;
  }
  for (const { lineNo, text } of legacy) {
    report.push(`FAIL ${name}: строка ${lineNo} вне формата (не кейс и не комментарий): «${text.trim()}» — выполните обновление`);
    code = 1;
  }
  for (const [id, { sum }] of expected) {
    if (!entries.has(id)) {
      report.push(`FAIL ${name}: ${id} — условие есть в test-plan.md, суммы в файле нет`);
      code = 1;
    } else if (entries.get(id).sum !== sum) {
      report.push(`FAIL ${name}: ${id} — расхождение: в файле sha256:${entries.get(id).sum}, по условиям sha256:${sum}`);
      code = 1;
    }
  }
  for (const [id] of entries) {
    if (!expected.has(id)) {
      report.push(`FAIL ${name}: ${id} — сумма есть, условия в test-plan.md нет (осиротевшая)`);
      code = 1;
    }
  }
  if (code === 0) {
    report.push(`OK   ${name}: ${expected.size} сумм совпадают с условиями test-plan.md`);
  }
  return { code, report };
}

/**
 * Обновление одной спеки. Меняет только test-checksums.txt и только при
 * расхождении: значения кейсов — на месте, с датированной записью прежнего
 * значения; новые кейсы — в конец с датой; удалённые из плана —
 * комментируются (сумма сохраняется в истории); строки вне формата —
 * помечаются как история; комментарии не удаляются и не переупорядочиваются.
 */
export function updateSpec(specDir, { date, reason } = {}) {
  const report = [];
  const name = path.basename(specDir);
  const planPath = path.join(specDir, 'test-plan.md');
  const sumsPath = path.join(specDir, 'test-checksums.txt');
  if (fs.existsSync(sumsPath)) {
    let manifest = null;
    try {
      manifest = findManifest(fs.readFileSync(sumsPath, 'utf8'));
    } catch (e) {
      report.push(`FAIL ${name}: ${e.message}`);
      return { code: 1, report };
    }
    if (manifest) return updateAcSpec(specDir, manifest, { date, reason }); // режим B
  }
  if (!fs.existsSync(planPath)) {
    if (!fs.existsSync(sumsPath)) return { code: 0, report, skipped: true };
    report.push(`FAIL ${name}: test-checksums.txt есть, а test-plan.md нет — источник условий отсутствует`);
    return { code: 1, report };
  }
  let expected;
  try {
    expected = computeEntries(fs.readFileSync(planPath, 'utf8'));
  } catch (e) {
    report.push(`FAIL ${name}: test-plan.md не читается как источник условий — ${e.message}`);
    return { code: 1, report };
  }
  const { malformed } = fs.existsSync(sumsPath)
    ? parseChecksumFile(fs.readFileSync(sumsPath, 'utf8'))
    : { malformed: [] };
  if (malformed.length > 0) {
    for (const { lineNo, text } of malformed) {
      report.push(`FAIL ${name}: строка ${lineNo} похожа на кейс, но вне формата: «${text.trim()}» — исправьте вручную`);
    }
    return { code: 1, report };
  }

  const stamp = formatDate(date);
  let lines = fs.existsSync(sumsPath)
    ? fs.readFileSync(sumsPath, 'utf8').split('\n')
    : [];
  // Строки вне формата (наследие) — помечаем как историю, содержимое сохраняем.
  lines = lines.map((line) => {
    const t = line.trim();
    const isEntry = ENTRY_RE.test(line);
    const looksLikeCase = ID_PREFIX_RE.test(t);
    if (t !== '' && !t.startsWith('#') && !isEntry && !looksLikeCase) {
      report.push(`история ${name}: строка вне формата помечена как история: «${t}»`);
      return LEGACY_PREFIX + line;
    }
    return line;
  });

  const readEntries = (arr) => {
    const map = new Map();
    arr.forEach((line, idx) => {
      const m = line.trim().match(ENTRY_RE);
      if (m) map.set(m[1], { sum: m[2], lineNo: idx });
    });
    return map;
  };

  // Заголовок процедуры — один раз, сразу после строки-заголовка файла.
  if (!lines.some((line) => line.includes(PROCEDURE_MARKER))) {
    const insertAt = lines.length > 0 && lines[0].trim().startsWith('#') && !lines[0].startsWith(LEGACY_PREFIX)
      ? 1
      : 0;
    lines.splice(insertAt, 0, ...PROCEDURE_BLOCK);
    report.push(`${name}: добавлен заголовок канонической процедуры`);
  }

  let changed = false;

  // Обновление существующих кейсов — на месте, с историей прежнего значения.
  // Позиция строки ищется заново на каждой итерации: вставка комментариев
  // сдвигает нижележащие строки, снимок позиций устаревает.
  const known = [...readEntries(lines).keys()];
  for (const id of known) {
    const idx = lines.findIndex((l) => ENTRY_RE.test(l.trim()) && l.trim().startsWith(`${id} `));
    if (idx === -1) continue;
    const oldSum = lines[idx].trim().match(ENTRY_RE)[2];
    if (!expected.has(id)) {
      lines[idx] = historyComment(stamp, reason, `условие удалено из test-plan — сумма сохранена: ${lines[idx].trim()}`);
      report.push(`${name}: ${id} — условие удалено из test-plan, строка закомментирована (история)`);
      changed = true;
      continue;
    }
    const { sum: newSum } = expected.get(id);
    if (newSum === oldSum) continue;
    lines.splice(idx, 0, historyComment(stamp, reason, `было sha256:${oldSum}`));
    lines[idx + 1] = `${id} sha256:${newSum}`;
    report.push(`${name}: ${id} — sha256:${oldSum} -> sha256:${newSum}`);
    changed = true;
  }

  // Новые кейсы — в конец файла, с датой добавления; подряд идущие новые
  // записи накрывает один датированный комментарий блока.
  const present = new Set([...readEntries(lines).keys()]);
  let appending = false;
  for (const [id, { sum }] of expected) {
    if (present.has(id)) continue;
    if (!appending) {
      if (lines.length > 0 && lines[lines.length - 1].trim() !== '') lines.push('');
      lines.push(historyComment(stamp, reason, 'добавлено — условие появилось в test-plan.md'));
    }
    lines.push(`${id} sha256:${sum}`);
    report.push(`${name}: ${id} — добавлено sha256:${sum}`);
    changed = true;
    appending = true;
    present.add(id);
  }

  if (!changed && fs.existsSync(sumsPath)) {
    report.push(`${name}: изменений нет`);
    return { code: 0, report, changed: false };
  }
  let out = lines.join('\n');
  if (!out.endsWith('\n')) out += '\n';
  fs.writeFileSync(sumsPath, out, 'utf8');
  return { code: 0, report, changed: true };
}

/** Спецификации по аргументам: пути, префиксы NNN/NNN-slug или все (без аргументов). */
export function resolveSpecs(args) {
  if (args.length === 0) {
    const all = fs.existsSync(SPECS_DIR)
      ? fs.readdirSync(SPECS_DIR).filter((d) => fs.statSync(path.join(SPECS_DIR, d)).isDirectory())
      : [];
    return all.map((d) => path.join(SPECS_DIR, d));
  }
  const result = [];
  for (const arg of args) {
    if (fs.existsSync(arg) && fs.statSync(arg).isDirectory()) {
      result.push(path.resolve(arg));
      continue;
    }
    const matches = fs.existsSync(SPECS_DIR)
      ? fs.readdirSync(SPECS_DIR).filter((d) => d === arg || d.startsWith(`${arg}-`) || d.startsWith(arg))
      : [];
    const unique = [...new Set(matches)];
    if (unique.length === 0) {
      throw new Error(`спека не найдена: ${arg} (каталог .specify/specs/ или путь)`);
    }
    if (unique.length > 1) {
      throw new Error(`спека «${arg}» неоднозначна: ${unique.join(', ')}`);
    }
    result.push(path.join(SPECS_DIR, unique[0]));
  }
  return result;
}

const USAGE = `Контрольные суммы условий спецификационных тестов (навык 05, К-02, Issue #54).

Использование:
  node scripts/test_checksums.mjs --check  [спека…]   сверка с test-plan.md, файлы не меняются
  node scripts/test_checksums.mjs --update [спека…]   пересчёт сумм с сохранением истории
  --date=YYYY-MM-DD   дата записи в историю (по умолчанию сегодня)
  --reason="текст"    причина изменений — попадает в датированные записи (К-02)

Спека — каталог .specify/specs/ или его префикс (015, 015-collapsible…).
Без аргументов — все спецификации: у --check сверяются все с файлом сумм,
у --update обновляются только существующие файлы сумм (новые не создаются —
начальная фиксация выполняется по навыку 05 до реализации; для явного
создания укажите спеку аргументом-путём).

Каноническая процедура: условие — ячейка «Имя кейса» матрицы test-plan.md
(текст после «T-X-NN: » до следующего кейса; разделитель «;» между кейсами
одной ячейки в условие не входит); нормализация NFC, CR/CRLF -> LF,
пробельные прогоны -> один пробел, trim; payload "<ID>\\n<условие>" (UTF-8);
SHA-256, первые 16 hex.

Режим B «AC-digest» (файл сумм со строкой-манифестом «# checksums-manifest:
source=… section="…" pattern="…" range=AC-N..AC-M»): digest точных строк
источника (например AC-1…AC-13 из spec.md), соединённых LF, полный SHA-256
(64 hex); применяется для пакетов до появления матрицы «Имя кейса».`;

/** CLI: возвращает код выхода (0 — OK, 1 — расхождение/ошибка, 2 — вызов). */
export function main(argv) {
  const mode = { check: false, update: false };
  const specs = [];
  let date;
  let reason;
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      return 0;
    }
    if (arg === '--check') mode.check = true;
    else if (arg === '--update') mode.update = true;
    else if (arg.startsWith('--date=')) date = arg.slice('--date='.length);
    else if (arg.startsWith('--reason=')) reason = arg.slice('--reason='.length);
    else if (arg.startsWith('--')) {
      console.error(`неизвестный аргумент: ${arg}\n\n${USAGE}`);
      return 2;
    } else specs.push(arg);
  }
  if (mode.check && mode.update) {
    console.error(`--check и --update взаимоисключающи\n\n${USAGE}`);
    return 2;
  }
  if (!mode.check && !mode.update) mode.check = true;
  let dirs;
  try {
    dirs = resolveSpecs(specs);
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  let code = 0;
  let checked = 0;
  for (const dir of dirs) {
    if (mode.check) {
      const r = checkSpec(dir);
      r.report.forEach((line) => console.log(line));
      code ||= r.code;
      checked += r.skipped ? 0 : 1;
    } else {
      const hasSums = fs.existsSync(path.join(dir, 'test-checksums.txt'));
      if (specs.length === 0 && !hasSums) continue; // без явного пути новые файлы не создаём
      const r = updateSpec(dir, { date, reason });
      r.report.forEach((line) => console.log(line));
      code ||= r.code;
      checked += r.skipped ? 0 : 1;
    }
  }
  console.log(mode.check
    ? `Итог проверки: ${code === 0 ? 'OK' : 'РАСХОЖДЕНИЕ'} (${checked} спецификаций).`
    : `Итог обновления: ${code === 0 ? 'OK' : 'ОШИБКА'} (${checked} спецификаций).`);
  return code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main(process.argv.slice(2)));
}
