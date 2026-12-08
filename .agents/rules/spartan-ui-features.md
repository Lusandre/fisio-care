---
trigger: model_decision
description: Conventions for FisioCare feature UIs using Spartan UI (hlm-*), modular components/ dialogs, Lucide icons, semantic theme tokens, accessible form validation, and loading spinners on async buttons.
---

# Spartan UI & Feature Architecture Rules (FisioCare)

When creating or refactoring any feature view, form, or dialog in `src/app/features/**`, load and follow the `spartan` skill (`.agents/skills/spartan/SKILL.md`) and apply these project conventions:

## 1. Modular Feature Structure
- Keep the main feature component lean by extracting dialogs, toolbars, and subviews into `src/app/features/<feature>/components/<component-name>/`.
- Do not write inline `<div role="dialog">` overlays or native `<select>` elements when Spartan UI equivalents (`HlmDialogService`, `HlmSelect`, `HlmNativeSelect`) are available in `libs/ui/`.

## 2. Spartan UI & Semantic Theme Tokens
- Use existing components from `@spartan-ng/helm/*` (`HlmCardImports`, `HlmButton`, `HlmInput`, `HlmFieldImports`, `HlmSelectImports`, `HlmBadgeImports`, `HlmSwitch`, `HlmDialogImports`, `HlmSpinner`).
- Use semantic Tailwind/Spartan tokens (`bg-background`, `bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`, `text-primary`, `bg-primary`, `bg-muted`, `bg-accent`) instead of hardcoded palette classes (`bg-white`, `border-slate-200`, `text-slate-900`, `bg-[#0F766E]`).
- Use `@ng-icons/lucide` (`<ng-icon name="lucide..." />` with `provideIcons`) instead of hand-written inline SVGs.

## 3. Forms, Validation & Async Loading Spinners
- Wrap form controls with `hlmField` + `hlmFieldLabel` and display validation messages with `<hlm-field-error>`.
- **Never** disable the submit button with `[disabled]="form.invalid"`. Instead, allow clicking submit, call `form.markAllAsTouched()` (and track a `submitted` signal), and surface inline errors on all invalid fields.
- **Loading state on async buttons:** Every button that triggers an async save, confirmation, or network action (e.g., *Guardar*, *Confirmar*, *Desactivar*) MUST disable only while the async operation is in progress (`[disabled]="saving()"`) and render `<hlm-spinner />` alongside a clear label (e.g., `"Guardando..."`).

## 4. Layout Stability
- Prefer `flex` / `grid` with `gap-*` instead of `space-y-*` / `space-x-*`.
- Apply `[scrollbar-gutter:stable]` on scrollable containers (`overflow-y-auto`) to prevent horizontal layout shifts.
