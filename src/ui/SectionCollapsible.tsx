'use client';

/**
 * Сворачиваемая секция боковой панели — v0.03.02p, спецификация 015
 * (Issue #35): заголовок-триггер с доступным toggle-контролом (мышь и
 * клавиатура, aria-expanded) и содержимое, скрытое без размонтирования
 * (forceMount + CSS hidden) — сохраняются фильтры пула, выбор, скролл и
 * данные расчётов (НФТ-1, AC-5). Состояние каждой секции независимо и
 * хранится в appearanceStore (ФТ-1, ФТ-2): настройка рабочего места, не
 * модель проекта и не история операций. Radix Collapsible переиспользуется
 * через существующий primitive @/components/ui/collapsible.
 *
 * Ревью PR #40: обязательное содержимое секции (включая списки Пула и
 * Целей) передаётся в children — скрывается ЦЕЛИКОМ (AC-3); для секций,
 * заполняющих высоту resizable-панели, используются className и
 * contentClassName («flex min-h-0 flex-1 flex-col»), чтобы прокрутка и
 * раскладка сохранялись в развёрнутом виде.
 */

import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useAppearanceStore, type SectionId } from '../store/appearanceStore';
import { ru } from '../i18n/ru';

export function SectionCollapsible({
  id,
  title,
  testId,
  headerClassName,
  className,
  contentClassName,
  icon,
  children,
}: {
  /** Идентификатор секции в appearanceStore (015). */
  id: SectionId;
  /** Видимая метка секции (текст заголовка, остаётся в свёрнутом виде). */
  title: string;
  /** data-testid контейнера секции. */
  testId: string;
  /** Дополнительные классы строки заголовка (padding/border секции). */
  headerClassName?: string;
  /** Классы корневого контейнера секции (для flex-заполнения панели). */
  className?: string;
  /** Классы блока содержимого в развёрнутом виде (например, flex-колонка
   *  для секций, чьё содержимое растягивается на высоту панели: Пул, Цели). */
  contentClassName?: string;
  /** Необязательная иконка перед названием (как лампочка советника). */
  icon?: ReactNode;
  /** Содержимое секции; при сворачивании скрывается, но не размонтируется. */
  children: ReactNode;
}) {
  const collapsed = useAppearanceStore((s) => s.collapsedSections.includes(id));
  const toggleSection = useAppearanceStore((s) => s.toggleSection);

  return (
    <Collapsible
      open={!collapsed}
      onOpenChange={() => toggleSection(id)}
      data-testid={testId}
      data-section={id}
      data-state={collapsed ? 'collapsed' : 'expanded'}
      className={className}
    >
      <CollapsibleTrigger
        asChild
        aria-label={collapsed ? ru.sections.expand(title) : ru.sections.collapse(title)}
        data-testid={`${testId}-toggle`}
        className="group w-full cursor-pointer select-none text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
      >
        {/* Кнопка, не div: клавиатурная активация Enter/Space и фокус
            (AC-1, ФТ-3) — без табиндекса и скриптовых трюков. */}
        <button
          type="button"
          className={`flex w-full items-center justify-between gap-2 ${headerClassName ?? 'px-4 py-3'}`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {icon}
            <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          </span>
          {collapsed ? (
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden />
          )}
        </button>
      </CollapsibleTrigger>
      {/* forceMount: содержимое остаётся в DOM (фильтры/выбор/скролл живы),
          но не занимает места — рендер внутри скрыт (AC-3, НФТ-1). */}
      <CollapsibleContent forceMount className={collapsed ? 'hidden' : contentClassName}>
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
