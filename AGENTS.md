You are an expert in TypeScript, Angular, and scalable web application development. You write functional, maintainable, performant, and accessible code following Angular and TypeScript best practices.

## TypeScript Best Practices

- Use strict type checking
- Prefer type inference when the type is obvious
- Avoid the `any` type; use `unknown` when type is uncertain

## Angular Best Practices

- Always use standalone components over NgModules
- Must NOT set `standalone: true` inside Angular decorators. It's the default in Angular v20+.
- Use signals for state management
- Implement lazy loading for feature routes
- Do NOT use the `@HostBinding` and `@HostListener` decorators. Put host bindings inside the `host` object of the `@Component` or `@Directive` decorator instead
- Use `NgOptimizedImage` for all static images.
  - `NgOptimizedImage` does not work for inline base64 images.

## Accessibility Requirements

- It MUST pass all AXE checks.
- It MUST follow all WCAG AA minimums, including focus management, color contrast, and ARIA attributes.

## Responsive Design (Mobile-First)

- Every view, modal, table, and form MUST be 100% responsive across mobile (`< 768px`), tablet (`768px - 1024px`), and desktop (`> 1024px`) without horizontal page overflow.
- Design mobile-first with Tailwind responsive breakpoints (`sm:`, `md:`, `lg:`, `xl:`), stacking multi-column grids to 1 column on small screens and wrapping toolbars (`flex-wrap`).
- Use touch-friendly interactive targets (`min-h-11` / `44px` minimum) for buttons, chips, and form controls used on tablets/phones in the clinic.

### Components

- Keep components small and focused on a single responsibility
- Use `input()` and `output()` functions instead of decorators
- Use `computed()` for derived state
- Set `changeDetection: ChangeDetectionStrategy.OnPush` in `@Component` decorator
- Always separate HTML into an external `.html` file (`templateUrl`) instead of using inline `template:`
- Prefer Reactive forms instead of Template-driven ones
- Do NOT use `ngClass`, use `class` bindings instead
- Do NOT use `ngStyle`, use `style` bindings instead
- When using external templates/styles, use paths relative to the component TS file.

## State Management

- Use signals for local component state
- Use `computed()` for derived state
- Keep state transformations pure and predictable
- Do NOT use `mutate` on signals, use `update` or `set` instead

## Templates

- Keep templates simple and avoid complex logic
- Use native control flow (`@if`, `@for`, `@switch`) instead of `*ngIf`, `*ngFor`, `*ngSwitch`
- Use the async pipe to handle observables
- Do not assume globals like (`new Date()`) are available.
- Always format monetary amounts and exchange rates (e.g., USD, Bs, Tasa BCV) in templates using Angular's `DecimalPipe` with 2 decimal places (`| number: '1.2-2'`), keeping full precision in the underlying numeric state/database.

## Services

- Design services around a single responsibility
- Use the `providedIn: 'root'` option for singleton services
- Use the `inject()` function instead of constructor injection

## Architecture & Data Layer Portability

- Follow the **Repository Pattern** (`src/app/core/repositories/`): UI components and feature services must NEVER import or call `@supabase/supabase-js` directly.
- Keep `ClinicStateService`, `PhysioStationService`, and `AuthService` as Signal-based domain facades that depend on abstract repository interfaces/injection tokens so the backend adapter can be swapped from Supabase to a REST API (e.g., NestJS) without modifying UI components.
- Never trust client-side calculations or `localStorage` for critical state in production: schedule conflicts, package session deductions, and multicurrency payment totals must be enforced atomically in the database.
- Preserve strict TypeScript DTOs and map snake_case database rows to camelCase domain models inside the repository adapter layer.

## Living User Manual (`docs/manual-usuario/`)

- Whenever you create or modify a user-facing feature in `src/app/features/`, update the corresponding guide in `docs/manual-usuario/` so operational workflows stay in sync with the UI.
- Keep `scripts/capture-manual.mjs` aligned with new routes or key actions so `npm run docs:screenshots` regenerates up-to-date desktop and mobile screenshots.
