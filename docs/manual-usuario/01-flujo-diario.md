# 01. Flujo Diario por Módulo

## 1. Agenda del Día (`/agenda`)
- **Recepción / Admin:** puede crear, editar, reprogramar (arrastrando bloques) y filtrar citas por fisioterapeuta.
- **Fisioterapeutas / Pasantes:** ven **Mi Agenda** en modo solo lectura con sus propias citas.

![Agenda Desktop](./assets/01-agenda-desktop.png)

---

## 2. Estación en Sala (`/estacion`)
- Gestiona las **8 camillas (`C1`–`C8`)** y los pacientes con cita **Confirmada** de hoy.
- Al finalizar una sesión, el fisioterapeuta registra **Equipos y Técnicas Aplicadas** (incluyendo tratamientos `+Plus`), **EVA (1–10)**, **Movilidad** y notas clínicas.
- La cita pasa automáticamente a **Completada** y se libera la camilla.

![Estación en Sala Móvil](./assets/02-estacion-mobile.png)

---

## 3. Pacientes e Historias (`/pacientes`)
- Muestra la **Auditoría Rápida de Tratamiento** (sesiones realizadas, semanas en tratamiento y desglose por equipo/técnica aplicada).
- Desde **Historias Médicas**, cada evaluación inicial tiene el botón **Crear presupuesto** para cotizar el plan directamente.

![Pacientes e Historias](./assets/03-pacientes-desktop.png)

---

## 4. Presupuestos (`/presupuestos`)
- Vista principal en tabla con búsqueda, filtros de vigencia e historia inicial vinculada, y paginación.
- Al hacer clic en **Crear presupuesto**, genera el documento oficial con pasos numerados, datos bancarios/Zelle y firma profesional, listo para imprimir en PDF o copiar para WhatsApp.

![Presupuestos](./assets/04-presupuestos-desktop.png)

---

## 5. Caja Multimoneda (`/caja`)
- Si el paciente acaba de finalizar su sesión hoy, **Caja** autocompleta al fisioterapeuta, la sesión y los tratamientos `+Plus` marcados en sala.
- Soporta cobros de sesiones/adelantos, tratamientos adicionales, abonos o pago completo de presupuestos y **Pagos Mixtos** entre los 6 métodos (`Efectivo USD`, `Zelle`, `Binance USDT`, `Pago Móvil`, `Transferencia Bancaria`, `Efectivo Bs`), congelando la tasa BCV del momento.

![Caja Multimoneda](./assets/05-caja-desktop.png)
