# Canvas model-element creation entry points

<!-- Архивировано 23.12.2026: UX-набросок вне SDD-конвейера (не по шаблону .agents/templates/spec-template.md). Контент сохранён без изменений. Для реализации — переоформить по SDD-шаблону со статусом из словаря жизненного цикла и трассировкой AC/ФТ, затем вернуть в .specify/specs/. Причина переноса: check_sdd проверяет каждый каталог в .specify/specs/ как SDD-спецификацию, набросок ломал CI на main (11 ошибок). -->

**Status:** Proposed  
**Type:** UX specification  
**Scope:** Architecture diagram editor (ДАП)

## Problem

Creation actions for Domain, External System, and LG are currently presented in side-panel controls, while the model itself is edited on the canvas. This separates a core model-editing action from its visual context and makes the control hierarchy feel inconsistent. Moving three persistent buttons onto the canvas, however, would consume useful workspace and add visual clutter.

## Goal

Make creation of the three primary model element types discoverable and contextually connected to the canvas, while preserving maximum usable diagram area and keeping existing model-editing behavior intact.

## UX decision

Use a compact canvas-level **Add (+)** entry point that opens a small menu with:
- Domain
- External System
- LG

Do not add three permanently visible canvas buttons or a large floating toolbar.

The existing side-panel creation controls may remain as secondary/alternative entry points during the initial implementation; their removal or relocation is not part of this specification unless usability evidence supports it.

## Functional requirements

- The Add entry point is available in the diagram editing context and visually subordinate to the model.
- The menu provides direct selection of each supported element type, without requiring the user to switch to another panel.
- Choosing a type starts the existing creation flow or creates the element using the current editor convention; do not introduce a new placement or defaulting behavior without confirming it against the existing implementation.
- Creation must preserve current validation, IDs, persistence, undo/redo, selection, and model semantics.
- The menu closes predictably after selection, cancellation, or click-away; keyboard accessibility and focus behavior follow existing UI conventions.
- The entry point must not obscure diagram content, interfere with pan/zoom/selection, or materially reduce canvas viewport.
- On narrow viewports or constrained layouts, the control must remain usable without covering important model content.
- Existing side-panel workflows remain functional while the new entry point is evaluated.

## Non-goals

- Redesign of the whole toolbar or side-panel information architecture.
- Changes to domain/external system/LG data models or architecture validation.
- New element types, bulk creation, or drag-and-drop palette.
- Removing alternate creation paths before usability review.

## Acceptance criteria

1. A user can create Domain, External System, and LG from the canvas without opening or switching to the creation section of a side panel.
2. The canvas has at most one persistent compact Add control; the three type actions appear only in its menu.
3. The control and menu do not overlap model content in a way that blocks ordinary editing, and do not noticeably shrink the usable canvas.
4. Creation outcomes and undo/redo behavior match the current creation flows.
5. The existing side-panel creation path still works during the initial rollout.
6. Keyboard focus, escape-to-close, and accessible names are supported according to existing project UI conventions.
7. Tests cover opening/closing the menu, each creation action, and regression of existing creation paths.
8. UX review compares discoverability and canvas-space impact; if the persistent Add control proves intrusive, use a canvas context-menu entry as fallback rather than adding more permanent controls.

## Implementation notes

Before implementation, inspect the current creation commands and editor layout. Reuse existing actions and avoid duplicating model mutation logic. Prefer a small, reversible UI change with tests and screenshots/evidence at representative viewport sizes.

## Traceability

- Backlog issue: to be linked after creation.
