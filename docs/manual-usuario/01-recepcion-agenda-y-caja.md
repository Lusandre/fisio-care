# 01. Recepción: Agenda y Caja Multimoneda

**Roles:** `admin`, `recepcion`

## 1. Agenda del Día (`/agenda`)

- **Crear cita:** haz clic en un horario vacío o en **+ Nueva Cita**, elige primero al fisioterapeuta y luego al paciente (o crea un paciente rápido con cédula `V`/`E` o menor sin cédula).
- **Primera cita:** al crear un paciente nuevo se preselecciona automáticamente **Primera valoración**.
- **Reprogramar:** arrastra la tarjeta de la cita a otro horario o día en la vista semanal/diaria.
- **Confirmar llegada:** abre la cita y cambia su estado a **Confirmada** para que aparezca en la cola de **Estación en Sala**.

![Agenda Desktop](./assets/01-agenda-desktop.png)

---

## 2. Caja Multimoneda (`/caja`)

### Cobro automático al terminar sesión
- Si el paciente acaba de finalizar su sesión hoy en camilla, aparecerá arriba en **Sesiones finalizadas hoy por cobrar**.
- Al seleccionarlo, Caja autocompleta al **fisioterapeuta que lo atendió**, **1 sesión** y los **tratamientos adicionales (`+Plus`)** marcados en sala.

### Cobros editables, abonos y pagos mixtos
- **Sesiones / Extras:** cobra 1, 3, 5, 10 o cualquier cantidad de sesiones por adelantado junto con equipos adicionales (*Ondas de Choque*, *Tecarterapia*, *Láser*, *Punción Seca*).
- **Presupuesto (Total / Abono):** selecciona un presupuesto guardado para cobrar el 100% o un abono parcial; el sistema muestra el total, lo abonado y el saldo pendiente.
- **Pagos Mixtos:** haz clic en **+ Pago mixto** para dividir el cobro entre cualquiera de los **6 métodos** (`Efectivo USD`, `Zelle`, `Binance USDT`, `Pago Móvil`, `Transferencia Bancaria`, `Efectivo Bs`).
- **Tasa BCV:** todos los cobros congelan los USD, la tasa BCV y el equivalente en Bolívares al momento del registro.

![Caja Multimoneda Desktop](./assets/05-caja-desktop.png)


## Configuración de Sesiones y Precios (`/configuracion/sesiones`)
- Desde **Configuración > Sesiones y Precios**, Administración y Recepción pueden consultar y actualizar la tarifa base en USD de la **Sesión de Fisioterapia** y de los tratamientos adicionales (**Ondas de Choque**, **Tecarterapia**, **Láser de Alta Potencia**, **Punción Seca**).
- Cada tarjeta muestra en tiempo real su equivalente en Bolívares según la **Tasa BCV** vigente y permite actualizar el precio directamente o editar los detalles del servicio.
- También es posible crear nuevas sesiones o servicios personalizados mediante el botón **Nueva sesión / servicio**, así como activar o desactivar tarifas sin perder su historial. Los valores configurados se aplican por defecto en **Caja Multimoneda** y **Presupuestos**.
