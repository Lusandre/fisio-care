# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are the internal clinical and administrative staff of **Somos Fisio** (physiotherapy clinic in Venezuela), operating across four role-based permissions:

- **Recepción (`recepcion`) & Administración (`admin`):** Manage the daily appointment schedule, patient intake, treatment budgets, service pricing, WhatsApp message templates, clinical catalogs (`admin`), user management (`admin`), and the multicurrency cashier.
- **Fisioterapeutas (`fisioterapeuta`) & Pasantes (`pasante`):** Consult their own read-only daily schedule, run bedside treatments at the treatment station (`Estación en Sala`), record clinical evolutions, pain/mobility scores, equipment applied, and initial medical evaluations.

Patient-facing portals are explicitly out of scope for now; patients interact with the clinic externally via WhatsApp messages and printed/PDF budgets.

## Product Purpose

**FisioCare** is the internal clinical management and operational control web application (PWA) built for **Somos Fisio**. It unifies the end-to-end daily clinic loop—scheduling, bedside treatment execution, medical records, budgeting, and multicurrency billing—into one synchronized system.

Daily operational success means:
- Zero billing leaks between the treatment floor and the front desk (completed sessions and `+Plus` high-tech equipment flow directly into Cashier).
- Exact multicurrency cashier reconciliation in USD and Bolívares (Bs) with frozen BCV exchange rates and mixed payments.
- Fast bedside clinical charting on phones and tablets without slowing down patient care.
- Complete traceability from initial medical evaluation and attached prescriptions/studies to patient budgets ready for WhatsApp or PDF.

## Positioning

Unlike generic medical ERPs or ad-hoc spreadsheets + WhatsApp workflows, FisioCare is purpose-built around the real floor-to-cashier handoff of a Venezuelan physiotherapy clinic:
- **Bedside-to-cashier atomic handoff:** Finalizing a session on a treatment bed (`C1`–`C6`) atomically saves clinical evolution, frees the bed, marks the appointment complete, and pre-fills Cashier with the treating physiotherapist, session, and `+Plus` equipment applied.
- **Native Venezuelan multicurrency billing:** Freezes USD amounts, the current BCV exchange rate, and Bs equivalents at payment time across 6 payment methods (`Efectivo USD`, `Zelle`, `Binance USDT`, `Pago Móvil`, `Transferencia Bancaria`, `Efectivo Bs`), including mixed payments and partial/full budget installments.

## Operating Context

- **Core daily workflow:** `Agenda (/agenda)` → `Estación en Sala (/estacion)` → `Caja Multimoneda (/caja)`, supported by `Pacientes e Historias (/pacientes)`, `Presupuestos (/presupuestos)`, `Configuración (/configuracion)`, `Usuarios (/usuarios)`, and `Ayuda (/ayuda)`.
- **Physical environment:** Active physiotherapy clinic floor with **6 fixed treatment beds (`C1`–`C6`)**, used on smartphones and tablets alongside patients (touch-first) as well as desktop computers at reception.
- **Connectivity:** Clinic Wi-Fi can be unstable on the treatment floor; the application operates as a resilient PWA (`ngsw-config.json`, `manifest.webmanifest`) with system/audio treatment timer notifications.
- **External touchpoints & artifacts:** Budgets copied as formatted text for WhatsApp or printed/exported as official PDFs with bank/Zelle details and professional signature; physical medical prescriptions (`récipes`), orders, and studies photographed on mobile (auto-resized to max 1200px grayscale high-contrast WebP) or uploaded as PDF.

## Capabilities and Constraints

- **Confirmed modules & capabilities:**
  - Drag-and-drop scheduling with quick patient creation (Venezuelan ID `V`/`E` or minors without ID) and automatic first-assessment (`Primera valoración`) preselection.
  - Bedside `Estación en Sala` for beds `C1`–`C6` with treatment timers (countdown `mm:ss`, audio + PWA notification), physical agents (`TENS`, `EMS`, `Ultrasonido`, etc.), `+Plus` high-tech equipment (`Ondas de Choque`, `Tecarterapia`, `Láser de Alta Potencia`), manual therapy (1-tap), `EVA (0–10)` pain scale, mobility, clinical safety context, and clinical notes.
  - Patient records with quick treatment audit (sessions completed, weeks in treatment, breakdown by equipment/technique), initial medical evaluations, and attached prescription/study viewer with zoom controls (`Ajustar`, `100%`, `150%`, `200%`).
  - Budget generator linked to initial evaluations, with searchable/filterable table, validity filters, PDF print view, and WhatsApp copy output.
  - Multicurrency cashier supporting session packages/advances, `+Plus` add-ons, budget installments/full payments, mixed payments across 6 methods, and real-time BCV rate conversion.
  - Configurable WhatsApp templates, service prices (USD with live Bs equivalent), and clinical catalogs.
- **Durable technical & operational constraints:**
  - **Internal-only scope:** Strictly for clinic staff; no patient portal at this stage.
  - **Fixed bed capacity:** 6 treatment beds (`C1`–`C6`); documentation references to `C1`–`C8` should be reconciled to `C1`–`C6`.
  - **Backend portability:** Must preserve the Repository Pattern (`src/app/core/repositories/`) decoupling UI and domain facades from Supabase so the backend adapter can be swapped (e.g., to a REST API) without rewriting UI components.
  - **Atomic server-side integrity:** Schedule conflicts, package session deductions, and multicurrency payment totals must be enforced atomically in the database, never trusted to client-side calculations or `localStorage`.
  - **Monetary formatting:** Display all monetary amounts and BCV exchange rates with 2 decimal places while keeping full precision in state and database.
  - **Language & locale:** Spanish (`es`), Venezuelan clinic conventions.
  - **Living user manual:** Feature changes in `src/app/features/` must keep `docs/manual-usuario/` and `scripts/capture-manual.mjs` in sync.

## Brand Commitments

- **Clinic brand:** **Somos Fisio** (used in the installed PWA name/short name).
- **System name:** **FisioCare** (used across page titles, documentation, and internal clinical tooling).
- **Voice & terminology:** Direct, practical, clinical Spanish tailored to Venezuelan physiotherapy operations (`camillas`, `Primera valoración`, `Estación en Sala`, `Caja Multimoneda`, `Tasa BCV`, `récipes`, `+Plus`, `EVA`).
- **Existing assets:** PWA icons and favicons in `public/` (`favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `public/icons/icon-*.png`).

## Evidence on Hand

- Living user manual and role-based operational guides: `docs/manual-usuario/README.md`, `docs/manual-usuario/01-flujo-diario.md`, `docs/manual-usuario/01-recepcion-agenda-y-caja.md`, `docs/manual-usuario/02-fisioterapeuta-estacion.md`, `docs/manual-usuario/03-pacientes-historias-y-presupuestos.md`.
- Desktop and mobile UI screenshots generated via Playwright (`npm run docs:screenshots`): `docs/manual-usuario/assets/`.
- Clinical tests catalog reference document: `docs/catalogo-pruebas-clinicas-fisiocare.docx`.
- **Absences not to fabricate:** No public marketing testimonials, press, external case studies, or multi-clinic pricing tiers exist (internal clinic tool).

## Product Principles

1. **Zero handoff friction from bed to cashier:** Clinical actions on the floor should automatically prepare accurate billing at reception without duplicate data entry.
2. **Speed at the bedside, precision at the desk:** Touch-first, glanceable workflows for physiotherapists moving between beds `C1`–`C6`; structured, auditable controls for reception and administration.
3. **Financial truth is atomic and immutable:** Every payment freezes USD, BCV rate, and Bs equivalent server-side so multicurrency reconciliation is always exact.
4. **Resilient in real clinic conditions:** Works reliably across phones, tablets, and desktops even under unstable clinic Wi-Fi.
5. **Architecture outlives the vendor:** Keep domain logic and UI portable behind repository boundaries rather than tightly coupled to one backend service.

## Accessibility & Inclusion

- Must meet **WCAG AA** minimums (focus management, color contrast, ARIA attributes) and pass **AXE** checks.
- **Mobile-first touch ergonomics:** Minimum `44px` (`min-h-11`) interactive targets for buttons, chips, and form controls used on phones and tablets in the clinic, with zero horizontal overflow across mobile (`< 768px`), tablet (`768px–1024px`), and desktop (`> 1024px`).
