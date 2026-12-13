# 02. Fisioterapeuta: Mi Agenda y Estación en Sala

**Roles:** `fisioterapeuta`, `pasante`, `admin`

## 1. Mi Agenda (`/agenda`)

- Los fisioterapeutas y pasantes ven **Mi Agenda** en modo **solo lectura**, filtrada automáticamente con sus propias citas de la semana o del día.

---

## 2. Estación en Sala (`/estacion`)

Diseñada **mobile-first** para usar desde teléfono o tablet junto a las **8 camillas (`C1`–`C8`)**:

1. **Pasar a camilla:** en **En Espera Hoy**, elige una camilla libre (`C1`–`C8`) y presiona **Pasar a C#**.
2. **Registrar equipos y técnicas:** marca los agentes físicos aplicados (`TENS`, `EMS`, `Ultrasonido`, etc.), equipos de **Alta Tecnología (`+Plus`)** (*Ondas de Choque*, *Tecarterapia*, *Láser Alta Potencia*) y **Terapia Manual**, indicando zona/parámetros si aplica.
3. **Evolución rápida:** selecciona el nivel de dolor **EVA (1–10)**, **Movilidad** y escribe tus notas clínicas.
4. **Finalizar Sesión:** al presionar **Finalizar Sesión**, la evolución se guarda de forma atómica en Supabase, la camilla queda **Libre**, la cita pasa a **Completada** y queda lista para cobro en Caja.

![Estación en Sala Desktop](./assets/02-estacion-desktop.png)
