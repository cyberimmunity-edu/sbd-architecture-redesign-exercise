# ADR-0002: текущий размер логической группы в модели проекта

> Статус: **предложено; не утверждено**
> Дата: 2026-12-24 · Решение принимает: владелец проекта
> Контекст: Issue #37, продуктовые решения Q1–Q89.

## Контекст

Геометрия развёрнутой ЛГ сейчас выводится из прямоугольников доменов и вложенных ЛГ. Для ручного resize и сохранения выбранной геометрии между сессиями проекту необходимо хранить размер рамки. Размер имеет архитектурный смысл и должен переноситься вместе с state.yaml, а не жить только в localStorage настроек интерфейса.

Исследование текущего кода выявило важное ограничение: projectStore использует commitHistory, который записывает глобальный snapshot проекта на каждый значимый commit, а undo/redo восстанавливают целый снимок. Эта модель не обеспечивает scoped geometry history, требуемую Q28–Q54.

## Решение (предложение)

1. Добавить в DomainGroup опциональное поле size: { width: number; height: number } в координатных единицах канвы.
2. size означает один текущий размер рамки, а не минимум/предпочтение. Если size отсутствует, используется legacy automatic geometry.
3. Любое фактическое ручное или автоматическое изменение текущей рамки обновляет то же поле size. Не вводить отдельные userSize/effectiveSize/minSize.
4. Пустая развёрнутая ЛГ использует position как левый верхний anchor и size как ширину/высоту. Свёрнутая ЛГ не имеет resize affordance.
5. Поле входит в type, zod schema, parse, canonical export, docs/state.schema.json и IO tests. Старые файлы без size читаются без миграции. Потеря нового поля старыми версиями при экспорте документируется.
6. Размеры доменных карточек не масштабируются. Для constrained fit и nested/neighbor reflow создаётся отдельный pure engine solver; обычный auto-layout 012 не меняет контракт.
7. Resize preview не мутирует persistent project/history. Успешный drag после завершения каскада фиксируется одной транзакцией; cancel/error/no-op не создают history.

## Последствия

Положительные:
- выбранная геометрия переносится в файле проекта;
- размеры ВЛГ и родителей согласованы с фактическим состоянием;
- старые файлы остаются читаемыми;
- обычная автоукладка 012 остаётся независимой от resize solver.

Отрицательные и риски:
- модель содержит явное поле текущего размера, которое необходимо синхронизировать при всех geometry mutations;
- IO и JSON schema требуют согласованного обновления;
- старая версия приложения может проигнорировать и потерять поле при каноническом экспорте;
- scoped/grouped history — отдельная сложная архитектурная работа, не реализуемая текущим global snapshot commitHistory без существенного расширения.

## Совместимость

- Отсутствие size означает прежнее поведение; миграция старых файлов не требуется.
- size является необязательным полем версии 1; старые приложения могут не сохранить его при повторном экспорте.
- Никакие cost/trust/validation/sequences поля или семантики не меняются.

## Проверка

- IO: schema/parser/canonical export/state.schema.json consistency, round-trip с size и без size, invalid size normalization.
- Geometry: current size reconciliation, empty/collapsed groups, nested shrink/grow.
- Solver: constrained fit, no overlap, deterministic scoring, neighbor cascade.
- Store/history: preview silent, commit once, rollback, scoped group merge/isolation, independent redo, rename separate, save and editor-close semantics.
- Regression: 012 and full make check.

## Статус

Это предложение для архитектурного решения. Оно не даёт разрешения на runtime-реализацию. После независимого аудита и утверждения владельцем ADR должен быть принят и синхронизирован с docs/architecture/invariants.md согласно adr-process.
