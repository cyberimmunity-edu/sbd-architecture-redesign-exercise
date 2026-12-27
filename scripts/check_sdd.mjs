#!/usr/bin/env node
/**
 * SDD-проверки проекта «Моделирование СКИБ» (Issue #11 §8; усиление — план
 * доработок docs/architecture/sdd-agent-remediation-plan.md, блоки B и E).
 * Детерминированные офлайн-проверки артефактов SDD: конституция, SSOT-реестр,
 * навыки, шаблоны, заявки на файлы, спецификации фич, корректность ссылок,
 * отсутствие ссылок на удалённые исторические спецификации.
 *
 * Спецификации проверяются глубже наличия файлов (remediation B):
 *  - обязательные разделы и статус жизненного цикла (черновик → закрыта);
 *  - уникальность ID требований (ФТ-N) и AC-ID в пределах спецификации;
 *  - двусторонняя трассировка ФТ ↔ AC (AC связан с ФТ либо помечен НФТ);
 *  - связь AC → тест: «план» допустим до реализации, «тесты будут добавлены»
 *    не принимаются за реализованный тест; готов/PASS требуют существующий файл;
 *  - readiness-gate: стадии «в работе» и далее требуют readiness.md без
 *    незакрытых проверок и test-plan.md; открытые вопросы — 0 с утверждения;
 *  - стадии «на проверке»/«закрыта» требуют review.md (вердикт PASS; исторически
 *    «принято» принимается как эквивалент)
 *    и evidence.md без незаполненных мест;
 *  - закрытая спецификация содержит запись об утверждении/приёмке;
 *  - статус спецификации соответствует фактическому состоянию тестов.
 *
 * Самопроверка checker: `node scripts/check_sdd.mjs --selftest` копирует
 * позитивную фикстуру tests/fixtures/sdd-positive, накладывает нарушения из
 * tests/fixtures/sdd-negative/<case>/ и требует ненулевой exit code с
 * ожидаемым сообщением (expect.txt). Диагностика содержит путь, ID и способ
 * исправления. Запуск: node scripts/check_sdd.mjs (в составе make check-sdd).
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const argv = process.argv.slice(2);
const rootIdx = argv.indexOf('--root');
const ROOT = rootIdx >= 0 ? resolve(argv[rootIdx + 1]) : resolve(dirname(SELF), '..');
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
  sections.forEach((m, i) => {
    const end = i + 1 < sections.length ? sections[i + 1].index : text.length;
    const body = text.slice(m.index, end);
    for (const field of CONSTITUTION_FIELDS) {
      if (!body.includes(field)) fail(`конституция ${m[1]}: нет поля ${field}`);
    }
  });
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

/* 5. Шаблоны артефактов и каталог с назначением каждого (remediation C). */
const TEMPLATES = [
  'spec-template.md', 'clarify-template.md', 'plan-template.md', 'readiness-template.md',
  'test-plan-template.md', 'tasks-template.md', 'implementation-template.md',
  'review-template.md', 'evidence-template.md', 'claim-file-template.md',
  'goal-template.md',
];
check('шаблоны: 11 обязательных шаблонов и каталог назначения', () => {
  for (const file of TEMPLATES) {
    if (!existsSync(join(ROOT, '.agents/templates', file))) fail(`шаблон отсутствует: .agents/templates/${file}`);
  }
  const catalog = read('.agents/templates/README.md');
  if (catalog === null) return fail('каталог шаблонов отсутствует: .agents/templates/README.md');
  for (const file of TEMPLATES) {
    if (!catalog.includes(file)) fail(`каталог шаблонов не упоминает ${file}`);
  }
});

/* 5.1 Цели (Issue #26): стандарт и шаблон существуют с обязательными разделами;
   файлы docs/…/-goal.md с маркером «Стандарт: goal-standard@» содержат
   обязательные разделы постановки и известный статус постановки. Семантика
   (точность критериев, соразмерность) — предмет review, не эвристик. */
const GOAL_STANDARD_SECTIONS = ['## 1. Что такое цель и когда применяется стандарт', '## 2. Обязательный минимум agent-ready цели', '## 5. Жизненный цикл цели', '## 7. Правила работы с backlog целей', '## 8. Чеклисты агента'];
const GOAL_TEMPLATE_SECTIONS = ['## Цель', '## Scope', '## Ограничения и инварианты', '## Зависимости, блокеры и предположения', '## Критерии приёмки', '## Definition of Done', '## Стратегия валидации и evidence'];
const GOAL_REQUIRED_SECTIONS = ['## Цель', '## Scope', '## Критерии приёмки', '## Definition of Done'];
const GOAL_STATUSES = ['проект', 'утверждена', 'реализована', 'отменена'];
function findGoalFiles() {
  const out = [];
  for (const dir of ['docs/architecture', 'docs/sprints']) {
    const abs = join(ROOT, dir);
    if (!existsSync(abs)) continue;
    for (const entry of readdirSync(abs)) {
      if (entry.endsWith('-goal.md')) out.push(join(dir, entry));
    }
  }
  return out;
}
check('цели: стандарт и шаблон постановки с обязательными разделами', () => {
  const standard = read('docs/architecture/goal-standard.md');
  if (standard === null) return fail('стандарт целей отсутствует: docs/architecture/goal-standard.md');
  for (const section of GOAL_STANDARD_SECTIONS) {
    if (!standard.includes(section)) fail(`goal-standard.md: нет раздела ${section}`);
  }
  const template = read('.agents/templates/goal-template.md');
  if (template === null) return fail('шаблон цели отсутствует: .agents/templates/goal-template.md');
  for (const section of GOAL_TEMPLATE_SECTIONS) {
    if (!template.includes(section)) fail(`goal-template.md: нет раздела ${section}`);
  }
  if (!template.includes('Стандарт: goal-standard@')) fail('goal-template.md: нет маркера соответствия «Стандарт: goal-standard@»');
});
check('цели: файлы с маркером стандарта содержат обязательные разделы и известный статус', () => {
  const goals = findGoalFiles();
  if (goals.length === 0) return fail('не найдено ни одного файла docs/**/*-goal.md для проверки стандарта');
  let marked = 0;
  for (const rel of goals) {
    const text = read(rel);
    if (text === null) continue;
    if (!text.includes('Стандарт: goal-standard@')) continue; // цель оформлена до стандарта — без принуждения
    marked += 1;
    for (const section of GOAL_REQUIRED_SECTIONS) {
      if (!text.includes(section)) fail(`${rel}: маркер стандарта без раздела ${section}`);
    }
    const statusMatch = text.match(/Статус постановки:\s*\*{0,2}([^*\n·]+)/);
    if (!statusMatch) {
      fail(`${rel}: маркер стандарта без строки «Статус постановки: …»`);
    } else {
      const raw = statusMatch[1].trim();
      if (!GOAL_STATUSES.some((s) => raw.startsWith(s))) {
        fail(`${rel}: неизвестный статус постановки «${raw}» — допустимы: ${GOAL_STATUSES.join(', ')}`);
      }
      if ((raw.startsWith('утверждена') || raw.startsWith('реализована') || raw.startsWith('отменена')) && !/\d{2}\.\d{2}\.\d{4}/.test(raw)) {
        fail(`${rel}: статус постановки «${raw.split(' ')[0]}» без даты — формат: «${raw.split(' ')[0]} <дата, кем>»`);
      }
    }
  }
  if (marked === 0) fail('ни одна цель не оформлена по стандарту — пилотное переоформление отсутствует');
});

/* 6. Заявки на файлы: формат журнала и отсутствие двух активных заявок на
   один файл (remediation E: конфликт, устаревшее владение). */
check('координация: журнал заявок на файлы без конфликтов активных заявок', () => {
  const text = read('.specify/state/file-claims.md');
  if (text === null) return fail('журнал заявок отсутствует: .specify/state/file-claims.md');
  if (!text.includes('| Файл |') || !text.includes('| Статус |')) fail('журнал заявок: нет табличного формата заявок');
  const rows = [...text.matchAll(/^\|\s*`?([^\s|][^|]*)`?\s*\|[^|]*\|[^|]*\|[^|]*\|[^|]*\|([^|]*)\|/gm)]
    .map((m) => [m[1].trim(), m[2].trim()])
    .filter(([file, status]) => file && !file.startsWith('(') && status && !status.includes('освобожд'));
  const active = rows.filter(([, status]) => status.includes('активн'));
  const byFile = new Map();
  for (const [file] of active) byFile.set(file, (byFile.get(file) ?? 0) + 1);
  for (const [file, n] of byFile) {
    if (n > 1) fail(`журнал заявок: ${n} активных заявки на файл ${file} — конфликт; порядок разрешения: оркестратор/владелец, вторая очередь ждёт`);
  }
});

/* 7. Спецификации фич: жизненный цикл, ID, трассировка, гейты (remediation B). */
const SPEC_REQUIRED_SECTIONS = [
  '## Проблема, цель, scope', '## Пользовательские истории', '## Критерии приёмки',
  '## Функциональные требования', '## Нефункциональные требования',
  '## Граничные случаи и отказы', '## Трассировка', '## Открытые вопросы', '## Уточнения',
];
const SPEC_LIFECYCLE = { 'черновик': 0, 'на уточнении': 0, 'утверждена': 1, 'в работе': 2, 'на проверке': 3, 'закрыта': 4 };
const PLACEHOLDER_TEST_WORDS = ['тесты будут добавлены', 'тесты добавим', 'тест будет добавлен', 'тесты напишем'];

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseSpec(text, rel) {
  const info = { rel, text, problems: [] };
  // Статус — только в шапке (блок «> …» перед первым разделом «## »)
  const header = text.slice(0, text.indexOf('\n## ') < 0 ? text.length : text.indexOf('\n## '));
  const statusMatch = header.match(/Статус:\s*\*{0,2}([^*\n·]+)/);
  info.statusRaw = statusMatch ? statusMatch[1].trim() : null;
  info.stage = null;
  if (info.statusRaw) {
    for (const [name, level] of Object.entries(SPEC_LIFECYCLE)) {
      if (info.statusRaw.startsWith(name)) { info.stage = name; info.stageLevel = level; break; }
    }
    // Утверждение/закрытие — с датой и кем (шаблон: «утверждена <дата, кем>»)
    if ((info.stage === 'утверждена' || info.stage === 'закрыта') && !/\d{2}\.\d{2}\.\d{4}|\d{4}-\d{2}-\d{2}/.test(info.statusRaw)) {
      info.problems.push(`${rel}: статус «${info.stage}» без даты утверждения — формат: «${info.stage} <дата, кем>»`);
    }
  }
  // Дубликаты обязательных разделов — нарушение структуры
  for (const heading of SPEC_REQUIRED_SECTIONS) {
    const count = [...text.matchAll(new RegExp(`^${escapeRe(heading)}\\s*$`, 'gm'))].length;
    if (count > 1) info.problems.push(`${rel}: раздел ${heading} встречается ${count} раза — объедините, дублирование недопустимо`);
  }
  for (const heading of SPEC_REQUIRED_SECTIONS) {
    if (!text.includes(heading)) info.problems.push(`${rel}: нет обязательного раздела ${heading}`);
  }
  const criteriaStart = text.indexOf('## Критерии приёмки');
  info.acs = [];
  if (criteriaStart >= 0) {
    const nextHead = text.indexOf('\n## ', criteriaStart + 1);
    const body = text.slice(criteriaStart, nextHead < 0 ? text.length : nextHead);
    // Объявление AC — ID в начале пункта списка («- AC-1. …» / «* AC-1. …» /
    // «1. AC-1. …»). Упоминания в тексте («по правилам AC-1/AC-2», «FAIL по
    // AC-2») — ссылки, а не объявления: уникальность на них не проверяется,
    // но для трассировки они не учитываются и не маскируют пропуск объявления.
    info.acs = [...body.matchAll(/^\s{0,3}(?:[-*]|\d+\.)\s+AC-(\d+)\b/gm)].map((m) => `AC-${m[1]}`);
  }
  const ftStart = text.indexOf('## Функциональные требования');
  info.fts = [];
  if (ftStart >= 0) {
    const nextHead = text.indexOf('\n## ', ftStart + 1);
    const body = text.slice(ftStart, nextHead < 0 ? text.length : nextHead);
    // Объявление ФТ — ID в начале пункта списка («- ФТ-1. …»). Упоминания в
    // тексте пункта («расширение реестра E-/W- — по И-05», «согласно ФТ-3»)
    // ссылками считаются и не участвуют в проверке уникальности объявлений.
    // Границы для кириллицы заданы явно: слева не буква/цифра, справа не цифра/дефис.
    info.fts = [...body.matchAll(/^\s{0,3}(?:[-*]|\d+\.)\s+ФТ-(\d+)(?![\d-])/gm)].map((m) => `ФТ-${m[1]}`);
  }
  const openStart = text.indexOf('## Открытые вопросы');
  info.openQuestions = 0;
  if (openStart >= 0) {
    const next = text.indexOf('## ', openStart + 3);
    const section = text.slice(openStart, next < 0 ? text.length : next);
    // пункты «1. …» и маркированные «- …»; маркер-«нет» не считается открытым вопросом
    info.openQuestions = [...section.matchAll(/^\s*(?:\d+\.|-)\s+(?!Нет\.$).+/gm)].length;
  }
  const traceStart = text.indexOf('## Трассировка');
  info.traceRows = [];
  if (traceStart >= 0) {
    const next = text.indexOf('\n## ', traceStart + 1);
    const section = text.slice(traceStart, next < 0 ? text.length : next);
    for (const m of section.matchAll(/^\|\s*(AC-\d+)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|/gm)) {
      info.traceRows.push({ ac: m[1], req: m[2].trim(), test: m[3].trim(), status: m[4].trim() });
    }
  }
  return info;
}

function validateSpec(info) {
  const { rel, text } = info;
  const problems = [...info.problems];
  const dup = (ids) => ids.filter((id, i) => ids.indexOf(id) !== i);
  const acDup = dup(info.acs);
  if (acDup.length) problems.push(`${rel}: дублирующиеся AC-ID в критериях: ${[...new Set(acDup)].join(', ')} — ID должен быть уникален в пределах спецификации`);
  const ftDup = dup(info.fts);
  if (ftDup.length) problems.push(`${rel}: дублирующиеся ID требований (ФТ): ${[...new Set(ftDup)].join(', ')} — ID должен быть уникален в пределах спецификации`);
  if (info.openQuestions > 3) problems.push(`${rel}: открытых вопросов ${info.openQuestions}, лимит 3 — лишние перенести в фазу 02 (уточнения)`);
  if (info.statusRaw === null) {
    problems.push(`${rel}: не определён статус спецификации (строка «Статус: …» в шапке)`);
  } else if (info.stage === null) {
    problems.push(`${rel}: неизвестный статус «${info.statusRaw}» — допустимы: ${Object.keys(SPEC_LIFECYCLE).join(', ')}`);
  }
  const stageLevel = info.stageLevel ?? 0;
  if (stageLevel >= 1 && info.openQuestions > 0) {
    problems.push(`${rel}: спецификация в стадии «${info.stage}» с открытыми вопросами (${info.openQuestions}) — вопросы должны быть разрешены (фаза 02) до утверждения`);
  }
  const acSet = new Set(info.acs);
  if (info.traceRows.length === 0) {
    problems.push(`${rel}: таблица трассировки пуста или не распознана — формат | AC | Требование (ФТ) | Тест | Статус |`);
  }
  const tracedACs = new Set(info.traceRows.map((r) => r.ac));
  for (const ac of acSet) {
    if (!tracedACs.has(ac)) problems.push(`${rel}: ${ac} отсутствует в трассировке — добавьте строку | ${ac} | ФТ-N | тест | статус |`);
  }
  const ftSet = new Set(info.fts);
  const rowKeys = info.traceRows.map((r) => `${r.ac}|${r.req}|${r.test}|${r.status}`);
  const dupRows = rowKeys.filter((k, i) => rowKeys.indexOf(k) !== i);
  const seenACRows = new Set();
  for (const row of info.traceRows) {
    if (!acSet.has(row.ac)) problems.push(`${rel}: в трассировке ${row.ac}, отсутствующий в критериях приёмки`);
    if (!row.req) problems.push(`${rel}: ${row.ac} не связан с требованием — укажите ФТ-N или пометку НФТ`);
    else if (row.req !== 'НФТ' && !row.req.startsWith('ФТ-')) {
      problems.push(`${rel}: ${row.ac} связан с «${row.req}» — ожидается ФТ-N или НФТ`);
    } else if (row.req.startsWith('ФТ-')) {
      // Двусторонняя трассировка: ФТ в ячейке должен существовать в разделе требований
      for (const token of row.req.split(/[,;\s]+/).filter((x) => x.startsWith('ФТ-'))) {
        if (!ftSet.has(token)) problems.push(`${rel}: ${row.ac} ссылается на ${token}, отсутствующий в разделе функциональных требований`);
      }
    }
    // Дубль строки трассировки (два одинаковых AC+ФТ+тест) и повтор AC с разными тестами
    // без указания «сквозной»/мульти-теста — считать дефектом повторной строки
    if (dupRows.includes(`${row.ac}|${row.req}|${row.test}|${row.status}`)) {
      problems.push(`${rel}: дублирующаяся строка трассировки для ${row.ac} — удалите повтор`);
    }
    if (seenACRows.has(row.ac) && row.ac.startsWith('AC-')) {
      problems.push(`${rel}: ${row.ac} встречается в трассировке более одного раза — один AC, одна строка (мульти-тесты указываются в одной ячейке)`);
    }
    seenACRows.add(row.ac);
    if (!row.test) problems.push(`${rel}: у ${row.ac} не указан тест (файл) — «план» допустим, пустая ячейка нет`);
    else if (PLACEHOLDER_TEST_WORDS.some((w) => row.test.toLowerCase().includes(w))) {
      problems.push(`${rel}: у ${row.ac} тест-заполнитель «${row.test}» — текст не заменяет реализованный тест`);
    } else if (/^(готов|PASS|падает)/.test(row.status)) {
      const path = row.test.split(/[\s—]+/)[0];
      if (path && !existsSync(join(ROOT, path))) {
        problems.push(`${rel}: у ${row.ac} статус «${row.status}» требует существующий тест-файл — не найден: ${path}`);
      }
    }
    if (!row.status) problems.push(`${rel}: у ${row.ac} не указан статус теста (план | падает (ожидаемо) | готов | PASS <дата>)`);
    if (stageLevel >= 3 && row.status.startsWith('план')) {
      problems.push(`${rel}: спецификация в стадии «${info.stage}», но тест ${row.ac} всё ещё «план» — реализуйте тест или верните стадию`);
    }
  }
  const coveredFTs = new Set(
    info.traceRows.filter((r) => r.req.startsWith('ФТ-')).flatMap((r) => r.req.split(/[,;\s]+/).filter((x) => x.startsWith('ФТ-'))),
  );
  for (const ft of new Set(info.fts)) {
    if (!coveredFTs.has(ft)) problems.push(`${rel}: требование ${ft} не покрыто ни одним AC — свяжите в трассировке или пометьте AC как НФТ`);
  }
  const dir = rel.replace(/spec\.md$/, '');
  if (stageLevel >= 2) {
    if (!existsSync(join(ROOT, dir, 'readiness.md'))) {
      problems.push(`${rel}: стадия «${info.stage}» требует readiness.md в каталоге фичи (gate готовности, навык 04)`);
    } else {
      const readiness = read(join(dir, 'readiness.md'));
      const gaps = (readiness.match(/\|\s*нет\s*\|/gi) ?? []).length + (readiness.match(/не готово/g) ?? []).length;
      if (gaps > 0) problems.push(`${rel}: readiness.md содержит незакрытые проверки (${gaps}) — переход к тестам/реализации запрещён`);
      // «Пробел = запрет перехода»: каждая строка таблицы проверок должна иметь
      // отметку «да» или «нет» (пустая ячейка/«не проверено» — незакрытая проверка)
      const tableRows = [...readiness.matchAll(/^\|\s*\d+\s*\|[^|]*\|[^|]*\|([^|]*)\|/gm)];
      for (const m of tableRows) {
        const mark = m[1].trim();
        if (mark !== 'да' && mark !== 'да/н/п' && mark !== 'н/п') {
          problems.push(`${rel}: readiness.md — проверка без отметки «да» («${mark || 'пусто'}») — пробел запрещает переход к тестам/реализации`);
          break;
        }
      }
      if (/не проверено|вернёмся позже|позже\./i.test(readiness)) problems.push(`${rel}: readiness.md содержит отложенные проверки — переход запрещён`);
      if (!/\|[^|]*\|[^|]*\|\s*(да|нет)\s*\|/.test(readiness)) problems.push(`${rel}: readiness.md без отметок проверок — таблица шаблона не заполнена`);
    }
    if (!existsSync(join(ROOT, dir, 'test-plan.md'))) {
      problems.push(`${rel}: стадия «${info.stage}» требует test-plan.md в каталоге фичи (матрица тестов, навык 05)`);
    }
  }
  if (stageLevel >= 3) {
    for (const artifact of ['review.md', 'evidence.md']) {
      const p = join(ROOT, dir, artifact);
      if (!existsSync(p)) { problems.push(`${rel}: стадия «${info.stage}» требует ${artifact} в каталоге фичи`); continue; }
      const body = read(join(dir, artifact));
      if (/TODO|будет добавлено|<[^>]+>/.test(body)) problems.push(`${rel}: ${artifact} содержит незаполненные места — заполните по шаблону`);
    }
    const review = existsSync(join(ROOT, dir, 'review.md')) ? read(join(dir, 'review.md')) : '';
    if (review && !review.includes('принято') && !/\bPASS\b/.test(review)) problems.push(`${rel}: review.md без вердикта PASS (или «принято») для завершаемой спецификации`);
  }
  if (info.stage === 'закрыта') {
    // Заголовок раздела «Приёмка» из шаблона («Утверждена/принята: —») не считается:
    // нужна заполненная запись — дата и кем утверждено, без прочерка и без «устных» формулировок.
    const acceptance = text.indexOf('## Приёмка') >= 0 ? text.slice(text.indexOf('## Приёмка')) : '';
    const dashOnly = /утвержд\S*\s*\/\s*принят\S*:\s*—/i.test(acceptance) || /утвержд\S*:\s*—/i.test(acceptance) || /принят\S*:\s*—/i.test(acceptance);
    const hasDate = /\d{2}\.\d{2}\.\d{4}|\d{4}-\d{2}-\d{2}/.test(acceptance);
    const filled = !dashOnly && /(утвержд|принят)/i.test(acceptance) && hasDate && !/устно/i.test(acceptance);
    if (!filled) {
      problems.push(`${rel}: закрытая спецификация без записи об утверждении/приёмке — добавьте дату и кем в раздел «Приёмка» (не «устно», не прочерк)`);
    }
  }
  if (stageLevel === 0 && info.traceRows.length > 0 && info.traceRows.every((r) => /^(готов|PASS)/.test(r.status))) {
    problems.push(`${rel}: спецификация в стадии «${info.stage}» со всеми PASS-тестами — статус не отражает фактическое состояние; пройдите утверждение (фаза 01/02)`);
  }
  return problems;
}

check('спецификации: статусы, уникальность ID, двусторонняя трассировка, гейты', () => {
  const specsDir = join(ROOT, '.specify/specs');
  if (!existsSync(specsDir)) return fail('каталог .specify/specs отсутствует');
  for (const entry of readdirSync(specsDir)) {
    const specPath = join('.specify/specs', entry, 'spec.md');
    const text = read(specPath);
    if (text === null) {
      fail(`спецификация отсутствует: ${specPath}`);
      continue;
    }
    for (const problem of validateSpec(parseSpec(text, specPath))) fail(problem);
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

/* Итог основных проверок. */
console.log(`\nSDD-проверки: ${passed} групп пройдено, ошибок: ${errors.length}`);
if (errors.length) {
  for (const e of errors) console.error(`  ошибка: ${e}`);
}

/* 10. Самопроверка checker: отрицательные фикстуры дают ненулевой exit code
   с ожидаемой диагностикой; позитивная фикстура проходит целиком (remediation B).
       node scripts/check_sdd.mjs --selftest   — прогон фикстур поверх реального ROOT
       node scripts/check_sdd.mjs --root PATH  — прогон основных проверок в чужом корне */
if (argv.includes('--selftest')) {
  const repoRoot = resolve(dirname(SELF), '..');
  const positiveDir = join(repoRoot, 'tests/fixtures/sdd-positive');
  const negativeDir = join(repoRoot, 'tests/fixtures/sdd-negative');
  let selfErrors = 0;
  console.log('\nSelftest: отрицательные фикстуры checker (remediation B)');
  if (!existsSync(positiveDir) || !existsSync(negativeDir)) {
    selfErrors += 1;
    console.error(`  ошибка: фикстуры самопроверки не найдены (${positiveDir} / ${negativeDir})`);
  } else {
    const tmpBase = mkdtempSync(join(tmpdir(), 'sdd-selftest-'));
    const cases = readdirSync(negativeDir).filter((d) => statSync(join(negativeDir, d)).isDirectory()).sort();
    for (const caseName of cases) {
      const caseDir = join(negativeDir, caseName);
      const root = join(tmpBase, caseName);
      cpSync(positiveDir, root, { recursive: true });
      const overlay = join(caseDir, 'files');
      if (existsSync(overlay)) cpSync(overlay, root, { recursive: true });
      const deleteList = join(caseDir, 'delete.txt');
      if (existsSync(deleteList)) {
        for (const line of readFileSync(deleteList, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean)) {
          rmSync(join(root, line), { force: true, recursive: true });
        }
      }
      // Позитивный кейс (expect-ok.txt): артефакты с допустимыми ссылками/формой
      // обязаны проходить — фиксирует контракт «объявление ≠ ссылка» и защищает
      // от ужесточения регэкспов до ложных срабатываний.
      const expectOkPath = join(caseDir, 'expect-ok.txt');
      const run = spawnSync(process.execPath, [SELF, '--root', root], { encoding: 'utf8' });
      const out = `${run.stdout ?? ''}\n${run.stderr ?? ''}`;
      if (existsSync(expectOkPath)) {
        if (run.status === 0) console.log(`  ok: ${caseName} — корректные артефакты проходят (контракт ссылок)`);
        else {
          selfErrors += 1;
          console.error(`  ошибка: ${caseName} — ложное срабатывание на допустимых ссылках (exit ${run.status}):\n${out}`);
        }
        continue;
      }
      const expected = readFileSync(join(caseDir, 'expect.txt'), 'utf8').trim();
      if (run.status !== 0 && out.includes(expected)) console.log(`  ok: ${caseName} — нарушение поймано`);
      else {
        selfErrors += 1;
        console.error(`  ошибка: ${caseName} — exit ${run.status}, ожидается ненулевой с диагностикой «${expected}»`);
      }
    }
    const positiveRun = spawnSync(process.execPath, [SELF, '--root', positiveDir], { encoding: 'utf8' });
    if (positiveRun.status === 0) console.log('  ok: sdd-positive — корректные артефакты проходят целиком');
    else {
      selfErrors += 1;
      console.error(`  ошибка: sdd-positive — ложное срабатывание (exit ${positiveRun.status}):\n${positiveRun.stdout ?? ''}${positiveRun.stderr ?? ''}`);
    }
    rmSync(tmpBase, { recursive: true, force: true });
    if (cases.length === 0) {
      selfErrors += 1;
      console.error('  ошибка: каталог tests/fixtures/sdd-negative пуст');
    }
  }
  console.log(`\nSelftest: ошибок ${selfErrors}`);
  process.exit(selfErrors + errors.length > 0 ? 1 : 0);
} else if (errors.length) {
  process.exit(1);
}
