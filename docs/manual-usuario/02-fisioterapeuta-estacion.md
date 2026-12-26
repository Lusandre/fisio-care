# 02. Fisioterapeuta: Mi Agenda y Estación en Sala

**Roles:** `fisioterapeuta`, `pasante`, `admin`

## 1. Mi Agenda (`/agenda`)

- Los fisioterapeutas y pasantes ven **Mi Agenda** en modo **solo lectura**, filtrada automáticamente con sus propias citas de la semana o del día.

---

## 2. Estación en Sala (`/estacion`)

Diseñada **mobile-first** para usar desde teléfono o tablet junto a las **6 camillas (`C1`–`C6`)**:

1. **Pasar a camilla:** en **En Espera Hoy**, elige una camilla libre (`C1`–`C6`) —o toca primero una camilla libre arriba para preseleccionarla— y presiona **Pasar a C#**. Si asignaste por error a un paciente, usa **Devolver a espera** para liberar la camilla sin descontar sesión ni generar cobro.
2. **Contexto clínico a pie de camilla:** la tarjeta del paciente activo muestra sus **antecedentes/fármacos**, el **EVA y movilidad de su última sesión** y un acceso directo **Ver ficha**.
3. **Registrar equipos y técnicas:** los equipos con tiempo (`TENS`, `EMS`, `Ultrasonido`, `Magnetoterapia`, `Ondas de Choque`, `Tecarterapia`, `Láser Alta Potencia`) abren el modal con **parámetros clínicos estructurados** (chips de modo/frecuencia y campos numéricos con unidad fija como `W/cm²`, `Hz`, `Gauss`, `Bar`, `%`, `J/cm²`) y temporizador; las técnicas de **Terapia Manual** (*Masoterapia*, *Kinesiotape*, *Movilización Articular*) se agregan en **1 toque directo** con chips rápidos de técnica. Si quitas una terapia por error, aparece un aviso con **Deshacer**.
4. **Evolución rápida:** selecciona el nivel de dolor **EVA (0–10)** (`0 Sin dolor` – `10 Dolor máximo`), **Movilidad al cierre** y escribe tus notas clínicas.
5. **Finalizar Sesión (cierre seguro):** al presionar **Finalizar Sesión**, verás un resumen de confirmación con los tratamientos **`+Plus`** que se precargarán en Caja y avisos si hay temporizadores activos o 0 terapias marcadas. Al confirmar, la evolución se guarda de forma atómica en Supabase, la camilla queda **Libre**, la cita pasa a **Completada** y queda lista para cobro en Caja.

![Estación en Sala Desktop](./assets/02-estacion-desktop.png)


## Temporizador de Tratamientos y Notificaciones PWA (`/estacion`)
- Al seleccionar un equipo con tiempo en **Equipos y Técnicas Aplicadas**, se abre un modal para confirmar la zona, los parámetros y activar opcionalmente un **temporizador** con la duración deseada (prellenada según la terapia o personalizable en minutos).
- Mientras el temporizador corre, la cuenta regresiva (`mm:ss`) se muestra tanto junto al tratamiento aplicado como en el chip de la camilla en la barra superior (`C1`–`C6`).
- Al cumplirse el tiempo, la PWA envía una **notificación del sistema** (si el permiso está concedido), reproduce un aviso sonoro suave y muestra una alerta visible en la parte superior con acceso directo **Ir a C#**.
