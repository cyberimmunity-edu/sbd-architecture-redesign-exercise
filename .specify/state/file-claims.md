# Журнал заявок на файлы

> Один файл в один момент — один агент. Срок по умолчанию — одна рабочая сессия; истёкшая заявка освобождается автоматически; завершение/прерывание — освободить записью. Шаблон: `.agents/templates/claim-file-template.md`.

| Файл | Фича/задача | Исполнитель | Взято | Срок | Статус |
|---|---|---|---|---|---|
| docs/ai-dev-process-improvements-hints.md | SDD-анализ и подсказки (z.ai агент, задача из AGENTS.md §«Правила для агентов») | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| docs/architecture/auto-layout-improvement-goal.md | Постановка цели: доработка автораскладки — компактность периметра (без реализации) | z.ai агент | 22.12.2026 | одна сессия | освобождена 22.12.2026 |
| .specify/specs/011-autolayout-compactness/ (spec, plan, readiness, test-plan, tasks, implementation, review, evidence) | Спецификация и артефакты SDD фичи «компактность периметра» | z.ai агент | 22.12.2026 | одна сессия | активна |
| src/engine/layout.ts | Реализация: compactPerimeter, усадка полос, плотность | z.ai агент | 22.12.2026 | одна сессия | активна |
| src/store/projectStore.ts | Действие compactPerimeterNow (история) | z.ai агент | 22.12.2026 | одна сессия | активна |
| src/ui/Canvas.tsx | Кнопка «Уплотнить» на канве | z.ai агент | 22.12.2026 | одна сессия | активна |
| src/i18n/ru.ts | Строки команды «Уплотнить» | z.ai агент | 22.12.2026 | одна сессия | активна |
| tests/unit/layout.test.ts | Тесты T-U-01…T-U-06 из приёмки | z.ai агент | 22.12.2026 | одна сессия | активна |
| tests/e2e/compact-perimeter.spec.ts | E2E команды «Уплотнить» | z.ai агент | 22.12.2026 | одна сессия | активна |
| docs/user-guide.md, docs/developer-guide.md | Документация команды и алгоритма | z.ai агент | 22.12.2026 | одна сессия | активна |
| package.json, src/engine/types.ts, Makefile, Dockerfile, CHANGELOG.md | Бамп версии 0.03.02i и запись CHANGELOG | z.ai агент | 22.12.2026 | одна сессия | активна |
