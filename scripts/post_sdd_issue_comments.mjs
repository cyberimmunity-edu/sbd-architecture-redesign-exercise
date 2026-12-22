#!/usr/bin/env node
/**
 * Публикация прямых ссылок на SDD-спецификации и текущих стадий в Issues #5–#10.
 *
 * Безопасность: токен передаётся только через GITHUB_TOKEN; не читать .git/config
 * и не сохранять секрет в репозитории. Нужны права Issues: read/write.
 * Повторный запуск идемпотентен: существующий комментарий с MARKER пропускается.
 */
const REPO = 'cyberimmunity-edu/sbd-architecture-redesign-exercise';
const TOKEN = process.env.GITHUB_TOKEN;
const MARKER = '**SDD-трассировка (Issue #11, remediation-план — блок D)**';
const PLAN = 'https://github.com/' + REPO + '/blob/docs/sdd-remediation-acceptance-sync/docs/architecture/sdd-agent-remediation-plan.md';

if (!TOKEN) {
  console.error('Задайте GITHUB_TOKEN с правами Issues: read/write.');
  process.exit(1);
}

const entries = {
  5: ['001-dp-scenario-preservation', 'Пилотная спецификация полного формата: AC/ФТ и матрица трассировки; остаются 3 открытых вопроса.', 'Утверждение владельцем, затем plan/readiness/test-plan, тесты T-U-01…06, реализация, review и evidence.'],
  6: ['006-methodology-integration', 'Облегчённая спецификация эпика: декомпозиция #7–#10, зависимости и AC-обвязка.', 'Утверждение владельцем; завершение #7–#10 по их собственным DoD и evidence.'],
  7: ['007-methodology-inventory', 'Скелет спецификации: цель, scope, AC/ФТ, граничные случаи и 3 открытых вопроса.', 'Утверждение; фактическая инвентаризация, матрица соответствий, тесты, review и evidence.'],
  8: ['008-methodology-catalog-resolver', 'Скелет спецификации: схема каталога, валидация, resolver, AC/ФТ и офлайн-требования; 3 открытых вопроса.', 'Утверждение; зависимость от #7, затем каталог/resolver, офлайн-тесты, review и evidence.'],
  9: ['009-analysis-methodology-ui', 'Скелет спецификации UI «Анализ и методика» на существующих результатах; немутативность и 3 открытых вопроса.', 'Утверждение; зависимость от #8, затем plan/readiness, E2E-тесты, реализация, review и evidence.'],
  10: ['010-methodology-docs-e2e', 'Облегчённая документационно-тестовая спецификация: документация трёх ролей, сквозные офлайн-проверки и 3 открытых вопроса.', 'Утверждение; зависимости от #8 и #9, затем документация, E2E, review и evidence.'],
};

async function github(path, options = {}) {
  const response = await fetch('https://api.github.com/repos/' + REPO + path, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!response.ok) throw new Error('GitHub API HTTP ' + response.status + ' for ' + path + ': ' + (await response.text()).slice(0, 300));
  return response.status === 204 ? null : response.json();
}

for (const [number, [directory, description, missing]] of Object.entries(entries)) {
  const comments = await github('/issues/' + number + '/comments?per_page=100');
  if (comments.some(comment => comment.body?.includes(MARKER))) {
    console.log('Issue #' + number + ': комментарий уже есть, пропуск.');
    continue;
  }
  const specPath = '.specify/specs/' + directory + '/spec.md';
  const body = [
    MARKER,
    '',
    '- Спецификация: [`' + specPath + '`](https://github.com/' + REPO + '/blob/main/' + specPath + ') — ' + description,
    '- **Текущая стадия SDD: Draft (черновик).** Спецификация ожидает утверждения владельцем; Issue остаётся открытой.',
    '- **Не хватает до завершения:** ' + missing,
    '- Матрица соответствия и ответственные: [remediation-план](' + PLAN + ').',
  ].join('\\n');
  await github('/issues/' + number + '/comments', { method: 'POST', body: JSON.stringify({ body }) });
  console.log('Issue #' + number + ': комментарий опубликован.');
}
