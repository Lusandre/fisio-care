# 03. Pacientes, Historias Iniciales y Presupuestos

**Roles:** `admin`, `recepcion`, `fisioterapeuta`, `pasante`

## 1. Pacientes e Historias (`/pacientes`)

- **Cabecera clínica y acciones rápidas:** muestra alertas clínicas de seguridad (marcapasos, implantes, alergias o cirugías registradas en sus historias) de forma permanente en todas las pestañas, además de accesos directos a **WhatsApp**, **Presupuestos**, **Exportar para IA** (copia únicamente la información clínica estructurada en texto, sin prompts, con opción de omitir cédula y teléfono), **Editar datos** (incluyendo dirección y datos del representante en menores), **Dar de alta / Nuevo ingreso** (`admin`, `fisioterapeuta` y `recepcion`) y **Caja** (preseleccionando automáticamente al paciente).
- **Alta de pacientes y Episodios de Atención (Reingresos):**
  - La lista de pacientes inicia filtrada por **Activos** para mantener limpia la operación diaria; incluye el filtro **Inactivos +30d** (pacientes activos con más de 30 días sin asistir y sin citas futuras) y **De alta**. Aunque un paciente esté de alta, siempre aparece al escribir su nombre o cédula para evitar duplicados.
  - Al presionar **Dar de alta** puedes elegir el motivo (*Alta terapéutica* y *Referido a especialista* reservados a `fisioterapeuta`/`admin`; *Alta voluntaria* y *Otro* disponibles también para `recepcion`), agregar una nota de cierre, cancelar citas futuras automáticamente y, si tiene sesiones a favor, elegir si las conserva o si se liquidan/expiran en 0.
  - Desde la ficha de un paciente dado de alta puedes abrir el **Resumen de alta** (imprimible en PDF, texto copiable o envío por WhatsApp con plantilla de cierre), **Editar cierre**, **Revertir alta** (si fue por error, reabriendo el mismo episodio sin crear uno nuevo) o registrar un **Nuevo ingreso** (que también se activa automáticamente desde Agenda, Historias Médicas o con el interruptor en Caja).
  - En **Resumen y Saldos** aparece la tarjeta **Control de Visitas e Ingresos** con el total de episodios, visitas asistidas y fecha de última consulta; en **Historial de Evolución** y en **Exportar para IA** puedes filtrar por episodio específico o ver todos combinados.
- **Resumen y Saldos:** visualiza cuántas sesiones y tratamientos `+Plus` ha pagado, aplicado y tiene pendientes o a favor, junto con las semanas en tratamiento y estado de ficha.
- **Historias Médicas:** registra y edita la evaluación inicial completa. Desde cualquier historia puedes presionar **Crear presupuesto** para abrir el generador prellenado con los datos del paciente y diagnóstico.

### Flujo de Valoración Inicial en 5 Pasos (Historia Clínica)

Cada paso se guarda automáticamente en la base de datos al avanzar (`en_progreso` hasta completar el Paso 5):

1. **Filiación y Datos Personales:** registra identificación, edad automática, mano dominante, ocupación y contacto. Si se abre desde el botón general de Pacientes sin paciente preseleccionado, ofrece un buscador rápido por nombre o cédula para precargar datos. Incluye el interruptor **Menor sin cédula** para pacientes pediátricos.
2. **Subjetivo (Motivo y Anamnesis):** diagnóstico médico, referencia a historias previas del mismo paciente con opción de **Copiar antecedentes**, antecedentes personales (con detalle obligatorio si se marca *Alergias*, *Cirugías previas* o *Marcapasos / Implantes metálicos*), familiares, tratamientos previos, medicación actual y anamnesis.
3. **Mapa Corporal y Semiología del Dolor:** silueta anatómica anterior/posterior interactiva, escala **EVA 0–10** (*0 Sin dolor · 1–3 Leve · 4–6 Moderado · 7–10 Severo*), profundidad, fase, tipo de dolor, sensaciones anómalas, interrupción del sueño, agravantes, mitigantes y limitaciones funcionales.
4. **Objetivo y Examen Físico:** estudios paraclínicos, marcha y postura, **AMA (°)** y fuerza **Daniels (0–5)** (con precarga de movimientos según la zona afectada del Paso 3), palpación, **Baterías Clínicas por Región** (hombro, columna, rodilla, tobillo, etc., además de pruebas adicionales fuera del catálogo) y pruebas neurológicas. Los atajos que sobrescriben datos existentes solicitan confirmación previa.
5. **Diagnóstico Funcional y Plan de Sala:** diagnóstico fisioterapéutico (con plantillas opcionales), terapias sugeridas (incluyendo opciones `+Plus` como *Ondas de Choque*, *Tecarterapia* y *Láser de Alta Potencia*) y sesiones recomendadas (`1–60`). Al finalizar se abre el resumen clínico listo para **Copiar para WhatsApp** o **Imprimir / Guardar PDF**.

![Pacientes e Historias](./assets/03-pacientes-desktop.png)

---

## 2. Presupuestos (`/presupuestos`)

- **Tabla principal:** busca por paciente, cédula, código (`PRES-...`) o historia (`HIST-...`), filtra por vigencia (calculada en **días hábiles**, sin contar sábados ni domingos) o historia vinculada, y muestra los totales en **USD** y su equivalente en **Bs.** a la tasa BCV vigente. Desde cada fila o tarjeta móvil puedes abrir **Ver / Imprimir**, enviar por **WhatsApp**, **Copiar texto** o (solo `admin`) **Eliminar** con confirmación previa.
- **Ver presupuesto guardado (`Ver / Imprimir`):** abre el documento en modo de solo lectura con barra de acciones directa (**Imprimir / PDF**, **WhatsApp**, **Copiar texto** y **Duplicar como nuevo** para emitir una nueva cotización sin sobrescribir ni duplicar por error la anterior).
- **Crear presupuesto:**
  1. Filtra y selecciona al paciente (con soporte para menores sin cédula) y vincula su **Historia Inicial** (autocompleta nombre, cédula, edad, diagnóstico y sesiones recomendadas).
  2. Agrega los pasos del **Plan de Rehabilitación Física** (*Sesiones de fisioterapia*, *Ondas de Choque +Plus*, *Tecarterapia +Plus*, *Láser de Alta Potencia +Plus* o *Paso libre*) con precios en USD y referencia en Bs.
  3. Opcionalmente ajusta datos de pago, vigencia en días hábiles y firma profesional (reflejados al instante en la vista previa y en el texto de WhatsApp).
  4. En móvil/PWA puedes alternar entre **Editar** y **Documento** manteniendo siempre visibles **Guardar**, **Imprimir / PDF**, **WhatsApp** y **Copiar texto**.

![Presupuestos Desktop](./assets/04-presupuestos-desktop.png)


## Documentos y Récipes Adjuntos (`/pacientes` > Historias Médicas)
- En la pestaña **Historias Médicas** de cada paciente se pueden adjuntar fotos de récipes, órdenes médicas, informes o estudios en **PDF** arrastrando el archivo sobre la tarjeta **Documentos y Récipes** o mediante **Subir archivo / foto** (en teléfonos y tablets permite elegir galería, archivo o abrir la cámara nativa).
- Las fotografías se procesan automáticamente en el navegador antes de subirse: se redimensionan a un máximo de **1200 px** de ancho, se convierten a **escala de grises** con contraste mejorado y se exportan en formato **WebP** ligero.
- Cada documento puede abrirse en el visor integrado con controles de **Zoom (`Ajustar`, `100%`, `150%`, `200%`)** para leer letra pequeña con claridad.
