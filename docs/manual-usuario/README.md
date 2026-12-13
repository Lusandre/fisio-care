# Manual de Usuario — FisioCare

Guía operativa viva del sistema clínico **FisioCare**, organizada por rol para que el equipo encuentre cada proceso en segundos.

## Flujo Diario de la Clínica

```mermaid
flowchart LR
  A["1. Agenda (/agenda)"] -->|"Cita Confirmada"| B["2. Estación en Sala (/estacion)"]
  B -->|"Finalizar Sesión + Equipos"| C["3. Caja Multimoneda (/caja)"]
  A -->|"Primera Valoración"| D["Pacientes e Historias (/pacientes)"]
  D -->|"Crear Presupuesto"| E["Presupuestos (/presupuestos)"]
  E -->|"Abono o Pago Completo"| C
```

## Guías por Rol

1. [01. Recepción: Agenda y Caja Multimoneda](./01-recepcion-agenda-y-caja.md)
2. [02. Fisioterapeuta: Mi Agenda y Estación en Sala](./02-fisioterapeuta-estacion.md)
3. [03. Pacientes, Historias Iniciales y Presupuestos](./03-pacientes-historias-y-presupuestos.md)

## Regenerar Capturas Automáticamente

Las capturas en `docs/manual-usuario/assets/` se generan en Desktop (`1280×800`) y Móvil (`390×844`) con Playwright:

```bash
npm run docs:screenshots
```
