#!/usr/bin/env node
/**
 * Генератор отрицательных фикстур самопроверки checker (remediation B).
 * Создаёт tests/fixtures/sdd-negative/<case>/ поверх позитивной фикстуры:
 *   files/  — файлы, накладываемые поверх sdd-positive (перезапись);
 *   delete.txt — пути, удаляемые из копии (по строке на путь);
 *   expect.txt — подстрока ожидаемой диагностики checker (обязателен).
 * Фикстуры регистрируются в git как обычные файлы; скрипт идемпотентен.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const POS = join(ROOT, 'tests/fixtures/sdd-positive');
const NEG = join(ROOT, 'tests/fixtures/sdd-negative');

/** Спецификация с дублирующимся AC-ID (замена позитивной). */
const SPEC_DUP_AC = `# Спецификация: дубли AC (отрицательная фикстура)

> Каталог фичи: \`.specify/specs/001-positive-demo/\` · Статус: черновик
> Связанный Issue: https://github.com/cyberimmunity-edu/sbd-architecture-redesign-exercise/issues/99

## Проблема, цель, scope

- Проблема: дубли AC-ID.
- Цель: фикстура.
- Scope: тест / Non-goals: код.

## Пользовательские истории

1. Как проверяющий, я хочу ловить дубли, чтобы AC был уникален.

## Критерии приёмки

- AC-1. Given корректная спецификация, when checker запускается, then ошибок нет.
- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.

## Функциональные требования

- ФТ-1. AC уникальны в пределах спецификации.

## Нефункциональные требования

- Офлайн (К-05).

## Граничные случаи и отказы

- Дублирование ID — нарушение.

## Трассировка

| AC | Требование (ФТ) | Тест (файл, имя) | Статус |
|---|---|---|---|
| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |

## Открытые вопросы (не более трёх, далее — фаза уточнений)

1. Нет.

## Уточнения (вопрос, ответ, дата ответа)

| Вопрос | Ответ | Дата |
|---|---|---|

## Приёмка (заполняется при закрытии)

- Утверждена/принята: — · Заключение review: — · Evidence: —
`;

/** Позитивная спека с перекрёстными ссылками AC в тексте критериев (не дубли). */
const SPEC_WITH_REFS = `# Спецификация: перекрёстные ссылки AC (позитивная фикстура ссылок)

> Каталог фичи: \`.specify/specs/001-positive-demo/\` · Статус: черновик
> Связанный Issue: https://github.com/cyberimmunity-edu/sbd-architecture-redesign-exercise/issues/99

## Проблема, цель, scope

- Проблема: ссылки на существующие AC внутри текста критериев ошибочно считались дубликатами объявлений.
- Цель: фикстура контракта «объявление ≠ ссылка».
- Scope: тест / Non-goals: код.

## Пользовательские истории

1. Как автор спецификации, я хочу ссылаться на AC-1 и AC-2 внутри текста других критериев, чтобы не дублировать условия.

## Критерии приёмки

- AC-1. Given корректная спецификация, when checker запускается, then ошибок нет.
- AC-2. Given сценарий содержит составную конструкцию, when проверка выполняется, then стрелки проверяются по правилам AC-1, а отказ взаимодействия трактуется как в AC-2.
- AC-3. (негативный) Given шаг ссылается на отсутствующее взаимодействие, when обе стороны разрешены, then применяется FAIL по AC-2; поведение не меняется от упоминания AC-1.

## Функциональные требования

- ФТ-1. Ссылки на AC в тексте критериев не являются объявлениями; уникальность проверяется только для объявлений (согласно ФТ-1, повторное объявление — дефект).
- ФТ-2. Каждое упоминание должно ссылаться на существующее объявление.

## Нефункциональные требования

- Офлайн (К-05).

## Граничные случаи и отказы

- Упоминание AC-3 внутри AC-1 допустимо.

## Трассировка

| AC | Требование (ФТ) | Тест (файл, имя) | Статус |
|---|---|---|---|
| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |
| AC-2 | ФТ-1, ФТ-2 | tests/unit/demo.test.ts — T-U-02 | план |
| AC-3 | ФТ-2 | tests/unit/demo.test.ts — T-U-03 | план |

## Открытые вопросы (не более трёх, далее — фаза уточнений)

1. Нет.

## Уточнения (вопрос, ответ, дата ответа)

| Вопрос | Ответ | Дата |
|---|---|---|

## Приёмка (заполняется при закрытии)

- Утверждена/принята: — · Заключение review: — · Evidence: —
`;

/** Спецификация с дублирующимся ФТ-1. */
const SPEC_DUP_FT = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n- ФТ-1. Требования тоже уникальны.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Спецификация без раздела «Граничные случаи и отказы». */
const SPEC_MISSING_SECTION = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('## Граничные случаи и отказы\n\n- Дублирование ID — нарушение.\n\n', '')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Спецификация с AC, отсутствующим в трассировке. */
const SPEC_AC_NO_TRACE = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |');

/** Спецификация с ФТ-2 без покрытия AC. */
const SPEC_FT_UNCOVERED = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n- ФТ-2. Непокрытое требование.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Спецификация с заполнителем «тесты будут добавлены». */
const SPEC_PLACEHOLDER_TEST = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | тесты будут добавлены | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Спецификация «в работе» без readiness.md/test-plan.md (открытые вопросы закрыты). */
const SPEC_IN_PROGRESS = SPEC_DUP_AC
  .replace('> Каталог фичи: `.specify/specs/001-positive-demo/` · Статус: черновик\n', '> Каталог фичи: `.specify/specs/001-positive-demo/` · Статус: в работе\n')
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Черновик с 4 открытыми вопросами (превышение лимита 3). */
const SPEC_OPEN_QUESTIONS_OVER = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('## Открытые вопросы (не более трёх, далее — фаза уточнений)\n\n1. Нет.\n', '## Открытые вопросы (не более трёх, далее — фаза уточнений)\n\n1. Первый.\n2. Второй.\n3. Третий.\n4. Четвёртый — превышение лимита.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Трассировка ссылается на несуществующее ФТ-9. */
const SPEC_TRACE_TO_MISSING_FT = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1, ФТ-9 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Дублирующаяся строка трассировки для AC-1. */
const SPEC_DUP_TRACE_ROW = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Readiness с пустой отметкой и отложенной проверкой (пробел = запрет перехода). */
const READINESS_WITH_GAP = `# Готовность: демонстрационная фикстура

| # | Область проверки | Вопрос | Отметка | Пробел/комментарий |
|---|---|---|---|---|
| 1 | Полнота спецификации | истории, AC, отказы, границы? | да | |
| 2 | Отсутствие технологий | решения не просочились в AC? |  | не проверено, вернёмся позже |
| 3 | Сверка с конституцией | нарушения К-01…К-09? | да | |

Итог: готово к тестам.
`;

/** Статус «утверждена» без даты. */
const SPEC_APPROVED_NO_DATE = SPEC_DUP_AC
  .replace('> Каталог фичи: `.specify/specs/001-positive-demo/` · Статус: черновик\n', '> Каталог фичи: `.specify/specs/001-positive-demo/` · Статус: утверждена\n')
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Спецификация «закрыта» без записи об утверждении. */
const SPEC_CLOSED_NO_APPROVAL = SPEC_DUP_AC
  .replace('> Каталог фичи: `.specify/specs/001-positive-demo/` · Статус: черновик\n', '> Каталог фичи: `.specify/specs/001-positive-demo/` · Статус: закрыта\n')
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('## Открытые вопросы (не более трёх, далее — фаза уточнений)\n\n1. Демонстрационный вопрос — рекомендованный ответ: не влияет на фикстуру.\n', '## Открытые вопросы (не более трёх, далее — фаза уточнений)\n\n1. Нет.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/other.test.ts — T-U-01 | готов |\n| AC-2 | ФТ-1 | tests/unit/other.test.ts — T-U-02 | готов |');

/** Спецификация со статусом PASS, но несуществующим файлом теста. */
const SPEC_PASS_MISSING_FILE = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/missing-file.test.ts — T-U-01 | PASS 22.12.2026 |\n| AC-2 | ФТ-1 | tests/unit/missing-file.test.ts — T-U-02 | PASS 22.12.2026 |');

/** Спецификация «на проверке» без review.md/evidence.md. */
const SPEC_REVIEW_STAGE = SPEC_DUP_AC
  .replace('> Каталог фичи: `.specify/specs/001-positive-demo/` · Статус: черновик\n', '> Каталог фичи: `.specify/specs/001-positive-demo/` · Статус: на проверке\n')
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/other.test.ts — T-U-01 | готов |\n| AC-2 | ФТ-1 | tests/unit/other.test.ts — T-U-02 | готов |');

/** Спецификация с битой md-ссылкой. */
const SPEC_BROKEN_LINK = SPEC_DUP_AC
  .replace('- AC-1. (дубль) Given повтор AC-1, when checker запускается, then ошибка уникальности.\n', '- AC-2. Given негативный случай, when checker запускается, then ошибка есть.\n')
  .replace('- ФТ-1. AC уникальны в пределах спецификации.\n', '- ФТ-1. AC уникальны в пределах спецификации.\n')
  .replace('## Уточнения (вопрос, ответ, дата ответа)\n\n| Вопрос | Ответ | Дата |\n|---|---|---|\n', '## Уточнения (вопрос, ответ, дата ответа)\n\n| Вопрос | Ответ | Дата |\n|---|---|---|\n\nСсылка на [несуществующий документ](./no-such-file.md) — битая.\n')
  .replace('| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |', '| AC-1 | ФТ-1 | tests/unit/demo.test.ts — T-U-01 | план |\n| AC-2 | ФТ-1 | tests/unit/demo.test.ts — T-U-02 | план |');

/** Журнал заявок с конфликтом: две активные заявки на один файл. */
const CLAIMS_CONFLICT = `# Журнал заявок на файлы

> Один файл в один момент — один агент. Шаблон: \`.agents/templates/claim-file-template.md\`.

| Файл | Фича/задача | Исполнитель | Взято | Срок | Статус |
|---|---|---|---|---|---|
| src/engine/demo.ts | 001 | agent-a | 22.12 | сессия | активна |
| src/engine/demo.ts | 001 | agent-b | 22.12 | сессия | активна |
`;

const CASES = [
  { name: 'dup-ac-id', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_DUP_AC }, expect: 'дублирующиеся AC-ID' },
  { name: 'dup-req-id', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_DUP_FT }, expect: 'дублирующиеся ID требований' },
  { name: 'missing-required-section', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_MISSING_SECTION }, expect: 'нет обязательного раздела' },
  { name: 'ac-missing-from-trace', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_AC_NO_TRACE }, expect: 'AC-2 отсутствует в трассировке' },
  { name: 'req-uncovered-by-ac', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_FT_UNCOVERED }, expect: 'не покрыто ни одним AC' },
  { name: 'placeholder-test', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_PLACEHOLDER_TEST }, expect: 'тест-заполнитель' },
  { name: 'in-progress-no-readiness', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_IN_PROGRESS }, expect: 'требует readiness.md' },
  { name: 'open-questions-over-limit', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_OPEN_QUESTIONS_OVER }, expect: 'лимит 3' },
  { name: 'trace-to-missing-req', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_TRACE_TO_MISSING_FT }, expect: 'отсутствующий в разделе функциональных требований' },
  { name: 'dup-trace-row', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_DUP_TRACE_ROW }, expect: 'дублирующаяся строка трассировки' },
  { name: 'readiness-gap-not-blocked', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_IN_PROGRESS, '.specify/specs/001-positive-demo/readiness.md': READINESS_WITH_GAP, '.specify/specs/001-positive-demo/test-plan.md': '# Тест-план\n\n| AC | Слой | Файл | Кейс | Фикстуры | Статус |\n|---|---|---|---|---|---|\n| AC-1 | unit | tests/unit/demo.test.ts | T-U-01 | — | план |\n| AC-2 | unit | tests/unit/demo.test.ts | T-U-02 | — | план |\n' }, expect: 'пробел запрещает переход' },
  { name: 'approved-without-date', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_APPROVED_NO_DATE }, expect: 'без даты утверждения' },
  { name: 'closed-no-approval', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_CLOSED_NO_APPROVAL, '.specify/specs/001-positive-demo/review.md': '# Заключение\n\n- принято — демонстрационная фикстура, прогоны приложены ниже.\n', '.specify/specs/001-positive-demo/evidence.md': '# Evidence\n\n- make check пройден 22.12.2026.\n', '.specify/specs/001-positive-demo/readiness.md': '# Готовность\n\n| # | Область | Вопрос | Отметка | Комментарий |\n|---|---|---|---|---|\n| 1 | Полнота | всё? | да | |\n\nИтог: готово к тестам.\n', '.specify/specs/001-positive-demo/test-plan.md': '# Тест-план\n\n| AC | Слой | Файл | Кейс | Фикстуры | Статус |\n|---|---|---|---|---|---|\n| AC-1 | unit | tests/unit/other.test.ts | T-U-01 | — | PASS |\n| AC-2 | unit | tests/unit/other.test.ts | T-U-02 | — | PASS |\n', 'tests/unit/other.test.ts': '// фикстура\n' }, expect: 'без записи об утверждении/приёмке' },
  { name: 'pass-status-missing-test-file', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_PASS_MISSING_FILE }, expect: 'требует существующий тест-файл' },
  { name: 'review-stage-no-artifacts', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_REVIEW_STAGE, '.specify/specs/001-positive-demo/readiness.md': '# Готовность\n\n| # | Область | Вопрос | Отметка | Комментарий |\n|---|---|---|---|---|\n| 1 | Полнота | всё? | да | |\n\nИтог: готово к тестам.\n', '.specify/specs/001-positive-demo/test-plan.md': '# Тест-план\n\n| AC | Слой | Файл | Кейс | Фикстуры | Статус |\n|---|---|---|---|---|---|\n| AC-1 | unit | tests/unit/other.test.ts | T-U-01 | — | PASS |\n| AC-2 | unit | tests/unit/other.test.ts | T-U-02 | — | PASS |\n', 'tests/unit/other.test.ts': '// фикстура\n' }, expect: 'требует review.md' },
  { name: 'broken-md-link', overlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_BROKEN_LINK }, expect: 'битая ссылка' },
  { name: 'file-claims-conflict', overlay: { '.specify/state/file-claims.md': CLAIMS_CONFLICT }, expect: 'конфликт' },
  { name: 'missing-spec', delete: ['.specify/specs/001-positive-demo/spec.md'], expect: 'спецификация отсутствует' },
  // Позитивный контракт «объявление ≠ ссылка»: перекрёстные ссылки AC-N/ФТ-N
  // в тексте критериев и требований — НЕ дубликаты и НЕ должны ронять гейт.
  // Selftest прогоняет эту спеку как обычную негативную директорию, но с
  // ожиданием УСПЕХА (expect-ok.txt), чтобы контракт был зафиксирован рядом
  // с негативными и не зависел от смены базовой позитивной фикстуры.
  { name: 'ac-references-in-text-ok', positiveOverlay: { '.specify/specs/001-positive-demo/spec.md': SPEC_WITH_REFS }, expectOk: true },
];

rmSync(NEG, { recursive: true, force: true });
for (const c of CASES) {
  const dir = join(NEG, c.name);
  mkdirSync(join(dir, 'files'), { recursive: true });
  const overlay = c.overlay ?? c.positiveOverlay;
  for (const [rel, content] of Object.entries(overlay ?? {})) {
    const p = join(dir, 'files', rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, content);
  }
  if (c.delete) writeFileSync(join(dir, 'delete.txt'), `${c.delete.join('\n')}\n`);
  if (c.expectOk) writeFileSync(join(dir, 'expect-ok.txt'), 'ok\n');
  else writeFileSync(join(dir, 'expect.txt'), `${c.expect}\n`);
}
console.log(`Создано ${CASES.length} фикстур (негативные + позитивная ссылок): ${CASES.map((c) => c.name).join(', ')}`);
void POS;
