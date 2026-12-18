# 03. Pacientes, Historias Iniciales y Presupuestos

**Roles:** `admin`, `recepcion`, `fisioterapeuta`, `pasante`

## 1. Pacientes e Historias (`/pacientes`)

- **Auditoría Rápida de Tratamiento:** en la pestaña **Datos**, visualiza cuántas sesiones realizadas lleva el paciente, cuántas **semanas de tratamiento** tiene desde su primera sesión y el desglose exacto de cuántas sesiones lleva de cada equipo o técnica (marcando los `+Plus`).
- **Historias Médicas:** registra y edita la evaluación inicial completa. Desde cualquier historia puedes presionar **Crear presupuesto** para abrir el generador prellenado con los datos del paciente y diagnóstico.

![Pacientes e Historias](./assets/03-pacientes-desktop.png)

---

## 2. Presupuestos (`/presupuestos`)

- **Tabla principal:** busca por paciente, cédula, código (`PRES-...`) o historia (`HIST-...`), y filtra por vigencia o historia vinculada.
- **Crear presupuesto:**
  1. Selecciona al paciente y vincula su **Historia Inicial** (autocompleta nombre, cédula, edad, diagnóstico y sesiones recomendadas).
  2. Agrega los pasos del **Plan de Rehabilitación Física** (*Sesiones de fisioterapia*, *Onda de Choque*, *Tecarterapia*, etc.).
  3. Usa **Guardar Presupuesto**, **Copiar texto** (listo para WhatsApp) o **Imprimir / PDF**.

![Presupuestos Desktop](./assets/04-presupuestos-desktop.png)


## Documentos y Récipes Adjuntos (`/pacientes` > Historias Médicas)
- En la pestaña **Historias Médicas** de cada paciente se pueden adjuntar fotos de récipes, órdenes médicas, informes o estudios en **PDF** mediante **Subir archivo / foto** (en teléfonos y tablets permite elegir galería, archivo o abrir la cámara nativa).
- Las fotografías se procesan automáticamente en el navegador antes de subirse: se redimensionan a un máximo de **1200 px** de ancho, se convierten a **escala de grises** con contraste mejorado y se exportan en formato **WebP** ligero.
- Cada documento puede abrirse en el visor integrado con controles de **Zoom (`Ajustar`, `100%`, `150%`, `200%`)** para leer letra pequeña con claridad.
