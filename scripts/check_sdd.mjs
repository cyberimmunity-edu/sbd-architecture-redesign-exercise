#!/usr/bin/env node
/**
 * SDD-проверки проекта «Моделирование СКИБ» (Issue #11 §8, v0.03.02h).
 * Детерминированные офлайн-проверки артефактов SDD: конституция, SSOT-реестр,
 * навыки, шаблоны, заявки на файлы, спецификации фич (уникальность AC-ID,
 * лимит открытых вопросов, трассировка), корректность ссылок, отсутствие
 * ссылок на удалённые исторические спецификации.
 * Запуск: node scripts/check_sdd.mjs (в составе make check-sdd).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
let passed = 0;

function check(name, fn) {
  const before = errors.length;
  fn();
  if (errors.length === before) {
    passed += 1;
    console.log(`  ok: ${name}`);
  }
}
function fail(msg) {
  errors.push(msg);
}
function read(rel) {
  const p = join(ROOT, rel);
  return existsSync(p) ? readFileSync(p, 'utf8') : null;
}

/* 1. Конституция: структура принципов К-NN с обязательными полями. */
const CONSTITUTION_FIELDS = ['**Утверждение:**', '**Обоснование:**', '**Категория:**', '**Способ проверки:**', '**Изменение:**'];
check('конституция: структура и уникальность К-ID', () => {
  const text = read('.specify/memory/constitution.md');
  if (text === null) return fail('конституция отсутствует: .specify/memory/constitution.md');
  const sections = [...text.matchAll(/^## (К-\d+)\./gm)];
  if (sections.length < 5) fail(`конституция: найдено ${sections.length} принципов, требуется не менее 5`);
  const ids = sections.map((m) => m[1]);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length) fail(`конституция: дублирующиеся К-ID: ${[...new Set(dup)].join(', ')}`);
  const bounds = sections.map((m) => [m.index ?? 0, m.index ?? 0]);
  sections.forEach((m, i) => {
    const end = i + 1 < sections.length ? sections[i + 1].index : text.length;
    const body = text.slice(m.index, end);
    for (const field of CONSTITUTION_FIELDS) {
      if (!body.includes(field)) fail(`конституция ${m[1]}: нет поля ${field}`);
    }
  });
  void bounds;
});

/* 2. SSOT-реестр: автопроверяемые источники существуют. */
check('SSOT-реестр: источники существуют', () => {
  const text = read('docs/architecture/ssot-registry.md');
  if (text === null) return fail('SSOT-реестр отсутствует: docs/architecture/ssot-registry.md');
  const marker = text.indexOf('## Автопроверяемые источники');
  if (marker < 0) return fail('SSOT-реестр: нет раздела «Автопроверяемые источники»');
  const section = text.slice(marker);
  const paths = [...section.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((p) => p.includes('/') || p.includes('.'));
  if (paths.length < 10) fail(`SSOT-реестр: в разделе источников только ${paths.length}, ожидается полный список`);
  for (const p of paths) {
    if (!existsSync(join(ROOT, p))) fail(`SSOT-реестр: источник не найден — ${p}`);
  }
});

/* 3. Точка входа агентов направляет к конституции и SSOT-реестру. */
check('AGENTS.md: точка входа ссылается на конституцию и SSOT-реестр', () => {
  const text = read('AGENTS.md');
  if (text === null) return fail('AGENTS.md отсутствует');
  if (!text.includes('constitution.md')) fail('AGENTS.md: нет ссылки на конституцию (.specify/memory/constitution.md)');
  if (!text.includes('ssot-registry.md')) fail('AGENTS.md: нет ссылки на SSOT-реестр (docs/architecture/ssot-registry.md)');
});

/* 4. Навыки: 12 файлов с 8 обязательными разделами карточки, каталог полон. */
const SKILLS = [
  '00-constitution.md', '01-specify.md', '02-clarify.md', '03-plan.md',
  '04-readiness.md', '05-testify.md', '06-tasks.md', '07-analyze.md',
  '08-implement.md', '09-review.md', '10-orchestrate.md', '11-claim-file.md',
];
const SKILL_SECTIONS = ['## Название и команда', '## Когда применять', '## Вход', '## Шаги', '## Выход', '## Правила и запреты', '## Приёмка фазы', '## Пример вызова'];
check('навыки: каталог и 12 карточек по 8 разделов', () => {
  const catalog = read('.agents/skills/skills.md');
  if (catalog === null) return fail('каталог навыков отсутствует: .agents/skills/skills.md');
  for (const file of SKILLS) {
    const text = read(join('.agents/skills', file));
    if (text === null) {
      fail(`навык отсутствует: .agents/skills/${file}`);
      continue;
    }
    if (!catalog.includes(file)) fail(`каталог навыков не упоминает ${file}`);
    for (const heading of SKILL_SECTIONS) {
      if (!text.includes(heading)) fail(`навык ${file}: нет раздела ${heading}`);
    }
  }
});

/* 5. Шаблоны артефактов. */
const TEMPLATES = [
  'spec-template.md', 'clarify-template.md', 'plan-template.md', 'readiness-template.md',
  'tasks-template.md', 'review-template.md', 'evidence-template.md', 'claim-file-template.md',
];
check('шаблоны: 8 обязательных шаблонов', () => {
  for (const file of TEMPLATES) {
    if (!existsSync(join(ROOT, '.agents/templates', file))) fail(`шаблон отсутствует: .agents/templates/${file}`);
  }
});

/* 6. Заявки на файлы: журнал существует и имеет табличный формат. */
check('координация: журнал заявок на файлы', () => {
  const text = read('.specify/state/file-claims.md');
  if (text === null) return fail('журнал заявок отсутствует: .specify/state/file-claims.md');
  if (!text.includes('| Файл |') || !text.includes('| Статус |')) fail('журнал заявок: нет табличного формата заявок');
});

/* 7. Спецификации фич: AC уникальны, открытых вопросов ≤3, трассировка полна. */
check('спецификации: AC-ID, открытые вопросы, трассировка', () => {
  const specsDir = join(ROOT, '.specify/specs');
  if (!existsSync(specsDir)) return fail('каталог .specify/specs отсутствует');
  for (const entry of readdirSync(specsDir)) {
    const specPath = join('.specify/specs', entry, 'spec.md');
    const text = read(specPath);
    if (text === null) {
      fail(`спецификация отсутствует: ${specPath}`);
      continue;
    }
    const criteriaStart = text.indexOf('## Критерии приёмки');
    if (criteriaStart < 0) fail(`${specPath}: нет раздела «Критерии приёмки»`);
    let acs = [];
    if (criteriaStart >= 0) {
      const nextHead = text.indexOf('\n## ', criteriaStart + 1);
      const criteriaBody = text.slice(criteriaStart, nextHead < 0 ? text.length : nextHead);
      acs = [...criteriaBody.matchAll(/\bAC-(\d+)\b/g)].map((m) => `AC-${m[1]}`);
    }
    const dup = acs.filter((id, i) => acs.indexOf(id) !== i);
    if (dup.length) fail(`${specPath}: дублирующиеся AC-ID в критериях: ${[...new Set(dup)].join(', ')}`);
    const openStart = text.indexOf('## Открытые вопросы');
    if (openStart < 0) fail(`${specPath}: нет раздела «Открытые вопросы»`);
    else {
      const next = text.indexOf('## ', openStart + 3);
      const section = text.slice(openStart, next < 0 ? text.length : next);
      const items = [...section.matchAll(/^\d+\.\s/gm)].length;
      if (items > 3) fail(`${specPath}: открытых вопросов ${items}, лимит 3`);
    }
    const traceStart = text.indexOf('## Трассировка');
    if (traceStart < 0) fail(`${specPath}: нет раздела «Трассировка»`);
    else {
      const unique = [...new Set(acs)];
      const traceSection = text.slice(traceStart);
      for (const ac of unique) {
        if (!traceSection.includes(ac)) fail(`${specPath}: ${ac} отсутствует в трассировке`);
      }
    }
  }
});

/* 8. Ссылки на удалённые исторические спецификации не возвращаются. */
const FORBIDDEN = ['spec_v0.02.01.md', 'spec_v0.02.03.md'];
const SCAN_DIRS = ['docs', 'src', 'cli', 'tests', 'scripts', 'samples', '.agents', '.specify'];
const SCAN_ROOT_FILES = ['AGENTS.md', 'README.md', 'Makefile'];
const TEXT_EXT = new Set(['.md', '.ts', '.tsx', '.mjs', '.js', '.py', '.json', '.yaml', '.yml']);
function walk(dir, acc) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, acc);
    else if (TEXT_EXT.has(entry.slice(entry.lastIndexOf('.')))) acc.push(p);
  }
  return acc;
}
check('ссылки: удалённые исторические спецификации не упоминаются', () => {
  const files = [];
  for (const dir of SCAN_DIRS) {
    const abs = join(ROOT, dir);
    if (existsSync(abs)) files.push(...walk(abs, []));
  }
  for (const f of SCAN_ROOT_FILES) {
    const abs = join(ROOT, f);
    if (existsSync(abs)) files.push(abs);
  }
  for (const file of files) {
    if (file.endsWith('CHANGELOG.md')) continue; // историческая запись — допустима
    if (file.endsWith('check_sdd.mjs')) continue; // сам чекер обязан перечислить запрещённые имена
    const text = read(relative(ROOT, file));
    if (text === null) continue;
    for (const name of FORBIDDEN) {
      if (text.includes(name)) fail(`${relative(ROOT, file)}: ссылка на удалённую историческую спецификацию ${name}`);
    }
  }
});

/* 9. Относительные md-ссылки в артефактах SDD ведут на существующие файлы. */
check('ссылки: относительные md-ссылки артефактов SDD существуют', () => {
  const scopeDirs = ['.agents', '.specify', 'docs/architecture'];
  const files = [];
  for (const dir of scopeDirs) {
    const abs = join(ROOT, dir);
    if (existsSync(abs)) files.push(...walk(abs, []).filter((f) => f.endsWith('.md')));
  }
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/\[[^\]]*\]\(([^)\s]+\.md)\)/g)) {
      const target = m[1];
      if (isAbsolute(target) || target.startsWith('http')) continue;
      const resolved = resolve(dirname(file), target.split('#')[0]);
      if (!existsSync(resolved)) fail(`${relative(ROOT, file)}: битая ссылка → ${target}`);
    }
  }
});

/* Итог. */
console.log(`\nSDD-проверки: ${passed} групп пройдено, ошибок: ${errors.length}`);
if (errors.length) {
  for (const e of errors) console.error(`  ошибка: ${e}`);
  process.exit(1);
}
