# 01. Recepción: Agenda y Caja Multimoneda

**Roles:** `admin`, `recepcion`

## 1. Agenda del Día (`/agenda`)

- **Crear cita:** haz clic en un horario vacío o en **+ Nueva Cita** (atajo `N` en escritorio), elige primero al fisioterapeuta y luego al paciente (o crea un paciente rápido con cédula `V`/`E` o menor sin cédula). El formulario advierte si el fisioterapeuta tiene otro paciente en ese horario (mostrando nombre y hora) o si la clínica alcanza las **6 camillas (`C1`–`C6`)** ocupadas en esa franja. Si seleccionas (al crear o editar) o reactivas una cita de un paciente que estaba **De alta**, el sistema abre automáticamente un nuevo episodio clínico antes de activar la cita.
- **Primera cita:** al crear un paciente nuevo se preselecciona automáticamente **Primera valoración**.
- **Reprogramar:** arrastra la tarjeta de la cita a otro horario o día futuro en la vista semanal/diaria (no se permite arrastrar hacia fechas u horas pasadas); el sistema muestra un aviso de confirmación con opción **Deshacer** por si necesitas revertir el movimiento.
- **Filtros, búsqueda y camillas:** usa el buscador por nombre/cédula, el filtro de fisioterapeuta/estado y el indicador en vivo **Camillas: X/6**. En escritorio puedes navegar con `T` (Hoy), `←` / `→` (período anterior/siguiente) y la vista, fecha y filtros se conservan en la URL al visitar **Ver ficha**, **Caja** o **Estación**.
- **Confirmar llegada:** abre la cita y cambia su estado a **Confirmada** para que aparezca en la cola de **Estación en Sala**. Cada bloque del calendario muestra un punto de color con su estado y marca las **Primeras valoraciones (`1ª val.`)**.
- **Excepciones y cierre seguro:** las acciones de **No asistió**, **Cancelar cita**, **Marcar Completada (sin Estación)** y **Corregir estado** se agrupan bajo **Más opciones y excepciones** con confirmación explícita para evitar cierres sin evolución clínica ni registro de `+Plus`.

![Agenda Desktop](./assets/01-agenda-desktop.png)

---

## 2. Caja Multimoneda (`/caja`)

### Cobro automático al terminar sesión
- Si el paciente acaba de finalizar su sesión hoy en camilla con monto pendiente, aparecerá arriba en **Sesiones finalizadas hoy por cobrar** (las sesiones 100% cubiertas por saldo a favor se muestran aparte en **Cubiertas por saldo hoy**).
- Al seleccionarlo, Caja autocompleta al **fisioterapeuta que lo atendió**, **1 sesión** y los **tratamientos adicionales (`+Plus`)** marcados en sala. Si se anula un cobro del mismo día, la sesión regresa automáticamente a la cola por cobrar.

### Cobros editables, abonos y pagos mixtos
- **Buscador de paciente:** selecciona al paciente buscando por nombre o cédula (sin autoselección accidental).
- **Sesiones / Extras:** cobra 1, 3, 5, 10 o cualquier cantidad de sesiones por adelantado junto con equipos adicionales (*Ondas de Choque*, *Tecarterapia*, *Láser de Alta Potencia*).
- **Presupuesto (Total / Abono):** muestra únicamente los presupuestos asociados al paciente seleccionado para cobrar el 100% o un abono parcial; impide sobrepagar o volver a cobrar presupuestos ya saldados.
- **Pagos Mixtos:** haz clic en **+ Pago mixto** para dividir el cobro entre cualquiera de los **6 métodos** (`Efectivo USD`, `Zelle`, `Binance USDT`, `Pago Móvil`, `Transferencia Bancaria`, `Efectivo Bs`), con botón **Completar** para asignar el saldo restante en 1 toque.
- **Tasa BCV y Cierre de Caja:** todos los cobros congelan los USD, la tasa BCV y el equivalente en Bolívares al momento del registro. La tasa manual se edita con confirmación explícita (`Editar` → `Guardar`/`Cancelar`) y el **Cierre de Caja** permite imprimir el reporte limpio o exportar CSV con fisioterapeuta, referencias y tasa BCV congelada.

![Caja Multimoneda Desktop](./assets/05-caja-desktop.png)


## Configuración de Sesiones y Precios (`/configuracion/sesiones`)
- Desde **Configuración > Sesiones y Precios**, Administración y Recepción pueden consultar y actualizar la tarifa base en USD de la **Sesión de Fisioterapia** y de los tratamientos adicionales (**Ondas de Choque**, **Tecarterapia**, **Láser de Alta Potencia**).
- Cada tarjeta muestra en tiempo real su equivalente en Bolívares según la **Tasa BCV** vigente y permite actualizar el precio directamente o editar los detalles del servicio.
- También es posible crear nuevas sesiones o servicios personalizados mediante el botón **Nueva sesión / servicio**, así como activar o desactivar tarifas sin perder su historial. Los valores configurados se aplican por defecto en **Caja Multimoneda** y **Presupuestos**.
