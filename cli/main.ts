/**
 * CLI «skib» — доступ к движку «Моделирование СКИБ» без браузера (v0.03.01,
 * интеграция с ИИ-агентами, топ-5 задача №1). Тот же код разбора, валидации
 * и расчётов, что и в приложении: parseStateYaml / validateProject /
 * computeMetrics / computeAdvice / serializeStateYaml.
 *
 * Команды (вывод — JSON в stdout; stderr для диагностических сообщений):
 * - validate <state.yaml>   — валидация файла (структура + ссылки, E-/W-коды
 *                             с fix_hint); код возврата 1 при ошибках;
 * - check <state.yaml>      — семантическая проверка «Проверить»
 *                             (трассировка цель → функция → домен E-501/E-502/W-006,
 *                             кросс-проверка ДП↔ДАП E-601/W-008, обоснование
 *                             forceTrusted W-013) и правила калибровки оценок
 *                             V1–V6 (v0.03.02b, W-021…W-026) с порогами
 *                             --calib-*;
 * - metrics <state.yaml>    — снимок метрик (C_системы, бюджет ДВБ, состав,
 *                             цели, ДП, ЛГ, советы, находки калибровки);
 * - advice <state.yaml>     — советы по архитектуре с оценкой экономии deltaC;
 * - iteration export <state.yaml> [--out путь] — запись итерации (A3):
 *                             версии, ревизия архитектуры, прогноз с разложением,
 *                             пустые поля под фактические затраты;
 * - iteration record <record.json> --actual-cost N [--actual-scope S]
 *                           [--volumes-initial N] [--volumes-recheck N]
 *                           [--notes T] [--changes T] — заполнить фактические
 *                             данные сертификации в записи (после и1);
 * - compare <baseline.yaml> <candidate.yaml> [--actual-baseline N]
 *                           [--actual-candidate N] [--scope S] — сравнение
 *                             «до/после» (A5): снижение прогноза, изменения
 *                             доменов, отклонение прогноза от факта;
 * - export <state.yaml>     --format state|plantuml [--out путь] — канонический
 *                             экспорт (пере-сериализация модели) или PlantUML ДАП;
 * - schema                  — JSON-схема state.yaml v1 (docs/state.schema.json);
 * - version                 — версия инструмента.
 *
 * Коды возврата: 0 — успех; 1 — ошибки валидации/разбора файла; 2 —
 * ошибка использования (нет файла, неизвестная команда).
 * Node ≥ 24: node cli/skib.mjs …; Node 22.12+: node --experimental-strip-types cli/skib.mjs …
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { parseStateYaml, serializeStateYaml } from '../src/io/stateFile';
import { serializePuml } from '../src/io/plantuml';
import { validateProject } from '../src/engine/audit';
import { computeMetrics } from '../src/engine/metrics';
import { computeAdvice, enumerateSplits, MAX_VARIANTS_PER_DOMAIN } from '../src/engine/advisor';
import { recalcCosts } from '../src/engine/cost';
import {
  validateEstimates,
  findingsToMessages,
  resolveThresholds,
  CALIBRATION_RULE_ID,
  type CalibrationThresholds,
} from '../src/engine/calibrate';
import {
  buildIterationRecord,
  applyActual,
  buildComparison,
  RECORD_KIND,
  RECORD_VERSION,
} from './iteration';
import { hintFor } from '../src/io/errors';
import { APP_VERSION } from '../src/engine/types';
import type { ImportMessage, Project } from '../src/engine/types';

/** Запись машиночитаемого вывода: код, текст, путь, строка и fix_hint. */
interface MessageJson {
  code: string;
  message: string;
  path?: string;
  line?: number;
  hint: string | null;
}

/** Успешный разбор state.yaml. */
interface LoadedState {
  ok: true;
  exit: 0;
  project: Project;
  errors: MessageJson[];
  warnings: MessageJson[];
  file: string;
}

/** Отказ разбора: результат уже сформирован и код возврата известен. */
interface FailedLoad {
  ok: false;
  exit: 1 | 2;
  result: Record<string, unknown>;
}

/** Сообщение валидации → машиночитаемая запись с fix_hint. */
function messageJson(message: ImportMessage): MessageJson {
  const out: MessageJson = {
    code: message.code,
    message: message.message,
    hint: hintFor(message.code),
  };
  if (message.path !== undefined) out.path = message.path;
  if (message.line !== undefined) out.line = message.line;
  return out;
}

/** Разбор state.yaml; при отказе — готовый результат и код возврата. */
function loadState(file: string): LoadedState | FailedLoad {
  if (!existsSync(file)) {
    return { ok: false, exit: 2, result: { ok: false, error: `файл не найден: ${file}` } };
  }
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    return { ok: false, exit: 2, result: { ok: false, error: `файл не прочитан: ${String(e)}` } };
  }
  const parsed = parseStateYaml(text);
  const errors = parsed.errors.map(messageJson);
  const warnings = parsed.warnings.map(messageJson);
  if (errors.length > 0 || !parsed.model) {
    return { ok: false, exit: 1, result: { command: 'validate', ok: false, file, errors, warnings } };
  }
  return { ok: true, exit: 0, project: parsed.model, errors, warnings, file };
}

function cmdValidate(file: string) {
  const loaded = loadState(file);
  if (!loaded.ok) return { exit: loaded.exit, result: loaded.result };
  // Валидация файла: структура и ссылки уже проверены парсером; сюда же —
  // предупреждения загрузки. Семантическая трассировка — команда check.
  const { systemCost } = recalcCosts(loaded.project);
  return {
    exit: 0,
    result: {
      command: 'validate',
      ok: true,
      file,
      errors: [],
      warnings: loaded.warnings,
      summary: { systemCost, domains: loaded.project.architecture.blocks.length },
    },
  };
}

function cmdCheck(file: string, thresholds: CalibrationThresholds) {
  const loaded = loadState(file);
  if (!loaded.ok) return { exit: loaded.exit, result: loaded.result };
  const messages = validateProject(loaded.project);
  const findings = validateEstimates(loaded.project, thresholds);
  const all = [...messages, ...findingsToMessages(findings)];
  const errors = all.filter((m) => m.code.startsWith('E-')).map(messageJson);
  const warnings = all.filter((m) => m.code.startsWith('W-')).map(messageJson);
  const byRule: Record<string, number> = {};
  for (const ruleId of Object.values(CALIBRATION_RULE_ID)) byRule[ruleId] = 0;
  for (const finding of findings) byRule[finding.ruleId] += 1;
  return {
    exit: errors.length > 0 ? 1 : 0,
    result: {
      command: 'check',
      ok: errors.length === 0,
      file,
      errors,
      warnings: [...loaded.warnings, ...warnings],
      // Машиночитаемый срез правил калибровки: пороги, счётчики и находки
      // целиком (формат раздела 5 внешнего задания) — для MCP/скриптов.
      calibration: { thresholds, count: findings.length, byRule, findings },
    },
  };
}

function cmdMetrics(file: string) {
  const loaded = loadState(file);
  if (!loaded.ok) return { exit: loaded.exit, result: loaded.result };
  return {
    exit: 0,
    result: { command: 'metrics', ok: true, file, warnings: loaded.warnings, metrics: computeMetrics(loaded.project) },
  };
}

function cmdAdvice(file: string) {
  const loaded = loadState(file);
  if (!loaded.ok) return { exit: loaded.exit, result: loaded.result };
  const findings = validateEstimates(loaded.project);
  const baselineFindings = findings.filter((x) => x.ruleId === CALIBRATION_RULE_ID.v2);
  const provisional = baselineFindings.length > 0;
  // Гейт оптимизации (v0.03.02f, задача #2 P2): при provisional-базовой
  // оценке экономическая оптимизация закрывается машиночитаемым полем;
  // диагностика и структурные варианты остаются доступны как справка.
  const problemDomains = [...new Set(baselineFindings.flatMap((x) => x.domains))];
  const advice = computeAdvice(loaded.project).map((a) => ({
    kind: a.kind, blocks: a.blocks, goals: a.goals, functions: a.functions,
    deltaC: a.deltaC,
    deltaCStatus: a.deltaC === null ? 'not-applicable' : provisional ? 'provisional' : 'calculated',
    params: a.params,
  }));
  // Структурные варианты разбиения (v0.03.02f, задача #2 P3): нейтральное
  // название structuralSplits вместо securitySplits — разделение не
  // заявляется доказанным повышением безопасности; полный состав кандидата
  // (исходный домен, части, перемещаемые ФБ, маршруты потоков, классы
  // доверия, deltaC, ограничения) из enumerateSplits; deltaC ≤ 0 не скрывается.
  const structuralSplits = baselineFindings.flatMap((finding) =>
    finding.domains.flatMap((domainId) =>
      enumerateSplits(loaded.project, domainId, true)
        .slice(0, MAX_VARIANTS_PER_DOMAIN)
        .map((variant) => ({
          kind: variant.kind,
          sourceDomain: variant.source,
          parts: variant.parts,
          movedFunctions: variant.movedFunctions,
          flows: variant.flows,
          deltaC: variant.deltaC,
          deltaCStatus: 'provisional' as const,
          motivation: 'structural' as const,
          constraints: variant.constraints,
          reason:
            'структурный кандидат показан независимо от знака экономии; базовая оценка потенциально занижена; ' +
            'разделение не заявляется доказанным повышением безопасности',
        })),
    ),
  );
  const baseline = {
    status: provisional ? 'provisional' : 'validated',
    economicsReliable: !provisional,
    diagnostics: baselineFindings,
    correctionGuidance: provisional
      ? 'Экономическая оптимизация остановлена гейтом (optimizationAllowed = false): не считайте deltaC ' +
        'подтверждённой экономией. Проверьте C_блока доверенных доменов из problemDomains — W-022 указывает ' +
        'домен, ориентир после ручной проверки — не ниже 2; либо явно разрешите provisional-режим осознанным ' +
        'решением и продолжайте с пометкой deltaCStatus = provisional. Затем повторите skib advice для ' +
        'пересчёта. Диагностика и структурные варианты доступны как справка.'
      : null,
  };
  return { exit: 0, result: {
    command: 'advice', ok: true, file, baseline,
    optimizationAllowed: !provisional,
    problemDomains,
    warnings: [...loaded.warnings, ...findingsToMessages(findings).map(messageJson)],
    advice, structuralSplits,
  }};
}

function cmdExport(file: string, format: string, out: string | null) {
  const loaded = loadState(file);
  if (!loaded.ok) return { exit: loaded.exit, result: loaded.result };
  const project = loaded.project;
  let content;
  if (format === 'plantuml') {
    content = serializePuml(project.architecture);
  } else if (format === 'state') {
    // Каноническая пере-сериализация: модель разбирается и собирается заново
    // (стабильный порядок полей, без неизвестных ключей) — round-trip.
    content = serializeStateYaml(project);
  } else {
    return {
      exit: 2,
      result: { command: 'export', ok: false, error: `неизвестный формат: ${format} (допустимо state, plantuml)` },
    };
  }
  if (out) {
    writeFileSync(out, content, 'utf8');
    return { exit: 0, result: { command: 'export', ok: true, file, format, out } };
  }
  return { exit: 0, result: { command: 'export', ok: true, file, format, content } };
}

function cmdSchema() {
  const schemaPath = new URL('../docs/state.schema.json', import.meta.url);
  const content = readFileSync(schemaPath, 'utf8');
  return { exit: 0, result: { command: 'schema', ok: true, schema: JSON.parse(content) } };
}

/** A3: запись итерации по файлу state.yaml. */
function cmdIterationExport(file: string, out: string | null) {
  const loaded = loadState(file);
  if (!loaded.ok) return { exit: loaded.exit, result: loaded.result };
  const record = buildIterationRecord(loaded.project);
  if (out) {
    writeFileSync(out, JSON.stringify(record, null, 2) + '\n', 'utf8');
    return { exit: 0, result: { command: 'iteration', action: 'export', ok: true, file, out } };
  }
  return { exit: 0, result: { command: 'iteration', action: 'export', ok: true, file, record } };
}

/** A3: заполнение фактических данных сертификации в записи итерации. */
function cmdIterationRecord(file: string, options: Record<string, string>, out: string | null) {
  if (!existsSync(file)) {
    return { exit: 2, result: { command: 'iteration', ok: false, error: `файл не найден: ${file}` } };
  }
  let record;
  try {
    record = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    return { exit: 1, result: { command: 'iteration', ok: false, error: `файл записи не разобран (JSON): ${String(e)}` } };
  }
  const costRaw = options['actual-cost'];
  if (costRaw === undefined) {
    return { exit: 2, result: { command: 'iteration', ok: false, error: 'укажите --actual-cost N — фактическая стоимость сертификации' } };
  }
  const number = (name: string): number | null => {
    const raw = options[name];
    if (raw === undefined) return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`опция --${name}: ожидается число, не меньше 0`);
    }
    return value;
  };
  try {
    const updated = applyActual(record, {
      certificationCost: Number(costRaw),
      scope: options['actual-scope'],
      initialChecks: number('volumes-initial'),
      rechecks: number('volumes-recheck'),
      notes: options.notes ?? null,
      postImplementationChanges: options.changes ?? null,
    });
    const target = out ?? file;
    writeFileSync(target, JSON.stringify(updated, null, 2) + '\n', 'utf8');
    return {
      exit: 0,
      result: { command: 'iteration', action: 'record', ok: true, file, out: target, record: updated },
    };
  } catch (e) {
    return { exit: 1, result: { command: 'iteration', ok: false, error: String(e instanceof Error ? e.message : e) } };
  }
}

/** A5: сравнение «до/после» двух ревизий архитектуры. */
function cmdCompare(baselineFile: string, candidateFile: string, options: Record<string, string>) {
  const loadedBaseline = loadState(baselineFile);
  if (!loadedBaseline.ok) return { exit: loadedBaseline.exit, result: loadedBaseline.result };
  const loadedCandidate = loadState(candidateFile);
  if (!loadedCandidate.ok) return { exit: loadedCandidate.exit, result: loadedCandidate.result };
  const number = (name: string): number | undefined => {
    const raw = options[name];
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`опция --${name}: ожидается число, не меньше 0`);
    }
    return value;
  };
  try {
    const report = buildComparison(loadedBaseline.project, loadedCandidate.project, {
      baselineFile,
      candidateFile,
      actualBaseline: number('actual-baseline'),
      actualCandidate: number('actual-candidate'),
      scope: options.scope,
    });
    return {
      exit: 0,
      result: { command: 'compare', ok: true, record: RECORD_KIND, recordVersion: RECORD_VERSION, ...report },
    };
  } catch (e) {
    return { exit: 2, result: { command: 'compare', ok: false, error: String(e instanceof Error ? e.message : e) } };
  }
}

/** Пороги правил калибровки из CLI-флагов --calib-* (см. calibrate.ts). */
function thresholdsFrom(options: Record<string, string>): CalibrationThresholds | string {
  const value = (name: string, min: number): number | string | null => {
    const raw = options[name];
    if (raw === undefined) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < min) {
      return `опция --${name}: ожидается число, не меньше ${min}`;
    }
    return parsed;
  };
  const checks: Array<[string, number]> = [
    ['calib-v2-max', 0],
    ['calib-v4-fn-tol', 0],
    ['calib-v4-edge-tol', 0],
    ['calib-v4-ratio', 1],
    ['calib-v5-edge-min', 1],
    ['calib-v5-complexity-max', 0],
    ['calib-v5-ratio', 1],
  ];
  for (const [name, min] of checks) {
    const result = value(name, min);
    if (typeof result === 'string') return result;
  }
  const overrides: Partial<CalibrationThresholds> = {};
  const assign = (name: string, key: keyof CalibrationThresholds) => {
    const raw = options[name];
    if (raw !== undefined) overrides[key] = Number(raw);
  };
  assign('calib-v2-max', 'v2ComplexityMax');
  assign('calib-v4-fn-tol', 'v4FunctionTolerance');
  assign('calib-v4-edge-tol', 'v4EdgeTolerance');
  assign('calib-v4-ratio', 'v4EstimateRatio');
  assign('calib-v5-edge-min', 'v5EdgeMin');
  assign('calib-v5-complexity-max', 'v5ComplexityMax');
  assign('calib-v5-ratio', 'v5MedianRatio');
  return resolveThresholds(overrides);
}

const HELP = `skib — CLI «Моделирование СКИБ» v${APP_VERSION}

Использование: node cli/skib.mjs <команда> <state.yaml> [опции]

Команды:
  validate <файл>      валидация state.yaml (коды E-/W- с подсказкой fix_hint)
  check <файл>         семантическая проверка «Проверить» (цели E-501/E-502/W-006,
                       кросс-проверка ДП↔ДАП E-601/W-008, forceTrusted W-013) и
                       правила калибровки оценок V1–V6 (W-021…W-026)
  metrics <файл>       метрики: C_системы, бюджет ДВБ, состав, цели, ДП, ЛГ,
                       советы, находки калибровки
  advice <файл>        советы по архитектуре с оценкой экономии deltaC
  iteration export <файл> [--out путь]
                       запись итерации (A3): версии, ревизия архитектуры,
                       прогноз с разложением, поля под факт сертификации
  iteration record <record.json> --actual-cost N [--actual-scope S]
                       [--volumes-initial N] [--volumes-recheck N]
                       [--notes T] [--changes T] — фактические данные (после и1)
  compare <baseline.yaml> <candidate.yaml>
                       [--actual-baseline N] [--actual-candidate N] [--scope S]
                       сравнение «до/после» (A5): снижение прогноза, изменения
                       доменов, отклонение прогноза от факта
  export <файл>        --format state|plantuml [--out путь] — канонический экспорт
  schema               JSON-схема state.yaml v1 (docs/state.schema.json)
  version              версия инструмента

Опции: --pretty — отступы в JSON; --out <путь> — записать файл экспорта.
Пороги правил калибровки (по умолчанию — константы движка):
  --calib-v2-max N, --calib-v4-fn-tol N, --calib-v4-edge-tol N,
  --calib-v4-ratio N, --calib-v5-edge-min N, --calib-v5-complexity-max N,
  --calib-v5-ratio N.
Коды возврата: 0 — успех, 1 — ошибки файла, 2 — ошибка использования.
Документация для ИИ-агентов: docs/ai-integration.md`;

/** Точка входа CLI: возвращает код возврата процесса. */
export function run(args) {
  const parsed: {
    command: string | null;
    file: string | null;
    second: string | null;
    format: string;
    out: string | null;
    pretty: boolean;
    options: Record<string, string>;
  } = { command: null, file: null, second: null, format: 'state', out: null, pretty: false, options: {} };
  const positional: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--pretty') parsed.pretty = true;
    else if (arg === '--help' || arg === '-h') parsed.command = 'help';
    else if (arg.startsWith('--')) {
      // Значимая опция: имя без «--», значение — следующий аргумент (может быть пустым).
      parsed.options[arg.slice(2)] = args[i + 1] ?? '';
      i += 1;
    } else positional.push(arg);
  }
  parsed.out = parsed.options.out ?? null;
  parsed.format = parsed.options.format ?? 'state';
  parsed.command = parsed.command ?? positional.shift() ?? null;
  parsed.file = positional[0] ?? null;
  parsed.second = positional[1] ?? null;

  if (!parsed.command || parsed.command === 'help') {
    process.stdout.write(HELP + '\n');
    return Promise.resolve(parsed.command ? 0 : 2);
  }

  let outcome;
  switch (parsed.command) {
    case 'validate':
      if (!parsed.file) return Promise.resolve(usage('укажите файл state.yaml'));
      outcome = cmdValidate(parsed.file);
      break;
    case 'check': {
      if (!parsed.file) return Promise.resolve(usage('укажите файл state.yaml'));
      const thresholds = thresholdsFrom(parsed.options);
      if (typeof thresholds === 'string') return Promise.resolve(usage(thresholds));
      outcome = cmdCheck(parsed.file, thresholds);
      break;
    }
    case 'metrics':
      if (!parsed.file) return Promise.resolve(usage('укажите файл state.yaml'));
      outcome = cmdMetrics(parsed.file);
      break;
    case 'advice':
      if (!parsed.file) return Promise.resolve(usage('укажите файл state.yaml'));
      outcome = cmdAdvice(parsed.file);
      break;
    case 'iteration': {
      const sub = positional[0] ?? null;
      const target = positional[1] ?? null;
      if (!sub || !target) {
        return Promise.resolve(usage('укажите подкоманду и файл: iteration export <state.yaml> | iteration record <record.json>'));
      }
      if (sub === 'export') outcome = cmdIterationExport(target, parsed.out);
      else if (sub === 'record') outcome = cmdIterationRecord(target, parsed.options, parsed.out);
      else return Promise.resolve(usage(`неизвестная подкоманда iteration: ${sub} (допустимо export, record)`));
      break;
    }
    case 'compare': {
      if (!parsed.file || !parsed.second) {
        return Promise.resolve(usage('укажите два файла: compare <baseline.yaml> <candidate.yaml>'));
      }
      outcome = cmdCompare(parsed.file, parsed.second, parsed.options);
      break;
    }
    case 'export':
      if (!parsed.file) return Promise.resolve(usage('укажите файл state.yaml'));
      outcome = cmdExport(parsed.file, parsed.format, parsed.out);
      break;
    case 'schema':
      outcome = cmdSchema();
      break;
    case 'version':
      outcome = { exit: 0, result: { command: 'version', ok: true, version: APP_VERSION } };
      break;
    default:
      return Promise.resolve(usage(`неизвестная команда: ${parsed.command}`));
  }

  const json = JSON.stringify(outcome.result, null, parsed.pretty ? 2 : 0);
  process.stdout.write(json + '\n');
  return Promise.resolve(outcome.exit);
}

function usage(message) {
  process.stderr.write(JSON.stringify({ ok: false, error: message }) + '\n');
  process.stderr.write('Запустите с --help для списка команд.\n');
  return 2;
}
