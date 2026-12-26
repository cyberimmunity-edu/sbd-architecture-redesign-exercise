/**
 * Геометрия вертикальной группы левой панели (Пул + Цели + поглотитель) —
 * Issue #56, v0.03.02r. Чистые функции без доступа к DOM: движок отделён
 * от интерфейса (правило 5.2 AGENTS.md), логика покрыта unit-тестами.
 *
 * Зачем модулю существовать: императивные collapse()/expand() панелей
 * библиотеки react-resizable-panels не решают задачу секций целиком —
 * воспроизведено на main (скрипт-исследование Issue #56):
 * - expand() разворачивает панель только на размер, записанный движком
 *   при imperative collapse() (panelSizeBeforeCollapseRef). После
 *   сворачивания перетаскиванием записи нет, и разворот toggle-ом
 *   становится no-op: секция «expanded», панель застряла на minSize
 *   (замер: Goals 46px = 8% при data-state="expanded");
 * - панель Целей (средняя в группе) в паре пивотов связана только со
 *   следующим звеном — поглотителем. При maxSize={80} поглотителя панели
 *   не хватает места дойти до collapsedSize, и последующий expand()
 *   тоже no-op (замер: [10%, 10%, 80% пустоты] — жалоба владельца);
 * - восстановленный из localStorage layout применяется как есть:
 *   сохранённый [52, 20, 28] даёт Goals 20% без пересчёта.
 *
 * Поэтому ToolApp управляет группой через ImperativePanelGroupHandle.setLayout:
 * цель вычисляется здесь, движок валидирует и применяет. Инварианты:
 * сумма размеров = 100; поглотитель отличен от нуля только когда обе
 * секции свёрнуты; развёрнутая секция занимает всё место кроме соседей
 * (пустота под заголовком не возникает — семантика «место отдаётся
 * соседней секции», ревью PR #40, и AC Issue #56).
 */

/** Секции левой панели, управляемые этим модулем. */
export type SectionPanelId = 'pool' | 'goals';

/** Высота заголовка свёрнутой секции, % высоты группы (015, v0.03.02p). */
export const SECTION_COLLAPSED_SIZE: Readonly<Record<SectionPanelId, number>> = {
  pool: 10,
  goals: 8,
};

/** Дефолтный сплит развёрнутых секций, % высоты группы (v0.01.10). */
export const SECTION_DEFAULT_SIZE: Readonly<Record<SectionPanelId, number>> = {
  pool: 52,
  goals: 48,
};

/**
 * Вертикальная группа левой панели: [pool, goals, absorber], % высоты.
 * Индексы фиксированы порядком панелей в ToolApp.
 */
export type LeftLayout = [number, number, number];

/** Секция свёрнута, если её размер совпадает с высотой заголовка. */
export function isSectionCollapsed(id: SectionPanelId, size: number): boolean {
  return Math.abs(size - SECTION_COLLAPSED_SIZE[id]) < 0.5;
}

/** Индекс секции в layout группы. */
function sectionIndex(id: SectionPanelId): 0 | 1 {
  return id === 'pool' ? 0 : 1;
}

/** Индекс соседней секции (для pool — goals, для goals — pool). */
function otherIndex(id: SectionPanelId): 0 | 1 {
  return id === 'pool' ? 1 : 0;
}

/**
 * Свернуть секцию: освободившееся место отдаётся соседней секции, если
 * она развёрнута (поглотитель обнуляется), иначе — поглотителю (комбинация
 * Pool−/Goals−). Идемпотентно для уже свёрнутой секции.
 */
export function collapseSectionLayout(layout: LeftLayout, id: SectionPanelId): LeftLayout {
  const i = sectionIndex(id);
  const o = otherIndex(id);
  const freed = Math.max(layout[i] - SECTION_COLLAPSED_SIZE[id], 0);
  const next: LeftLayout = [...layout];
  next[i] = SECTION_COLLAPSED_SIZE[id];
  if (isSectionCollapsed(id === 'pool' ? 'goals' : 'pool', layout[o])) {
    // Сосед тоже свёрнут — место принимает поглотитель.
    next[2] = layout[2] + freed;
  } else {
    // Развёрнутый сосед забирает всё освободившееся место.
    next[o] = layout[o] + freed;
    next[2] = 0;
  }
  return next;
}

/**
 * Развернуть секцию до дефолтного размера (52/48): место берётся сначала
 * у поглотителя, затем у соседа (но сосед-секция не опускается ниже
 * высоты своего заголовка). Если сосед свёрнут, секция занимает всё
 * доступное место кроме его заголовка — поглотитель обнуляется. Идемпотентно
 * для уже развёрнутой секции без поглотителя.
 *
 * Issue #56: разворот возвращает ДЕФОЛТНЫЙ сплит, а не «запомненный при
 * сворачивании» размер. Снапшоты при toggle устаревают: после
 * перетаскиваний и циклов соседних секций восстановление старого снимка
 * схлопывало бы соседа (цель 90% при развёрнутом соседе 92% вынуждает
 * его к заголовку). Дефолт 52/48 — требование AC Issue #56
 * («default split approximately Pool 52% / Goals 48%»), пользовательские
 * пропорции сохраняются перетаскиванием и autosave до следующего toggle.
 */
export function expandSectionLayout(
  layout: LeftLayout,
  id: SectionPanelId,
  target: number,
): LeftLayout {
  const i = sectionIndex(id);
  const o = otherIndex(id);
  const otherId: SectionPanelId = id === 'pool' ? 'goals' : 'pool';
  const next: LeftLayout = [...layout];

  // Целевой размер: не меньше заголовка своей секции и не больше
  // «всё, кроме заголовка соседа».
  const desired = Math.min(
    Math.max(target, SECTION_COLLAPSED_SIZE[id]),
    100 - SECTION_COLLAPSED_SIZE[otherId],
  );
  let deficit = desired - next[i];
  if (deficit <= 0 && next[2] <= 0) return next; // уже развёрнута, пустоты нет

  // 1) Место берётся у поглотителя.
  const fromAbsorber = Math.min(next[2], Math.max(deficit, 0));
  next[2] -= fromAbsorber;
  deficit -= fromAbsorber;

  // 2) Недостающее — у соседа, но не ниже его свёрнутого заголовка.
  if (deficit > 0.01) {
    const floor = SECTION_COLLAPSED_SIZE[otherId];
    const taken = Math.min(deficit, next[o] - floor);
    next[o] -= taken;
    deficit -= taken;
  }

  // 3) Сосед свёрнут — секция дополнительно забирает весь остаток
  //    поглотителя (после разворота пустота под заголовком не нужна).
  if (isSectionCollapsed(otherId, next[o])) {
    next[i] += next[2];
    next[2] = 0;
  }

  // Баланс: сумма всегда 100 (остаток поглотителя — самой секции).
  next[i] = 100 - next[o] - next[2];
  return next;
}
