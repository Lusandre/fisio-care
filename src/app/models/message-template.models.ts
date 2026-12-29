export type MessageTemplateCategory = 'confirmacion_cita' | 'whatsapp';

export type SystemMessageTemplateKey =
  | 'appointment_confirmation'
  | 'appointment_reminder'
  | 'appointment_reschedule'
  | 'whatsapp_general'
  | 'patient_discharge';

export interface MessageTemplate {
  id: string;
  templateKey: SystemMessageTemplateKey | null;
  name: string;
  category: MessageTemplateCategory;
  description: string;
  body: string;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface CreateMessageTemplateDto {
  name: string;
  category: MessageTemplateCategory;
  description: string;
  body: string;
  isActive: boolean;
}

export interface UpdateMessageTemplateDto {
  name: string;
  category: MessageTemplateCategory;
  description: string;
  body: string;
  isActive: boolean;
}

export interface MessageTemplateVariables {
  paciente: string;
  fecha: string;
  hora: string;
  terapeuta: string;
  terapia: string;
  clinica: string;
}

export interface MessageTemplateVariableMeta {
  key: keyof MessageTemplateVariables;
  token: string;
  label: string;
  sample: string;
}

export const MESSAGE_TEMPLATE_VARIABLES: readonly MessageTemplateVariableMeta[] = [
  { key: 'paciente', token: '{{paciente}}', label: 'Paciente', sample: 'María González' },
  { key: 'fecha', token: '{{fecha}}', label: 'Fecha', sample: '12/12/2026' },
  { key: 'hora', token: '{{hora}}', label: 'Hora', sample: '09:30' },
  { key: 'terapeuta', token: '{{terapeuta}}', label: 'Fisioterapeuta', sample: 'Lcda. Yudleydis León' },
  { key: 'terapia', token: '{{terapia}}', label: 'Terapia', sample: 'Terapia Manual' },
  { key: 'clinica', token: '{{clinica}}', label: 'Clínica', sample: 'Somos Fisio' },
];

export const MESSAGE_TEMPLATE_SAMPLE_VARS: MessageTemplateVariables = {
  paciente: 'María González',
  fecha: '12/12/2026',
  hora: '09:30',
  terapeuta: 'Lcda. Yudleydis León',
  terapia: 'Terapia Manual',
  clinica: 'Somos Fisio',
};

export interface MessageBodySegment {
  type: 'text' | 'variable';
  value: string;
  key?: keyof MessageTemplateVariables;
}

const VARIABLE_TOKEN_REGEX = /\{\{\s*(paciente|fecha|hora|terapeuta|terapia|clinica)\s*\}\}/gi;

export function getVariableLabel(key: keyof MessageTemplateVariables): string {
  return MESSAGE_TEMPLATE_VARIABLES.find((v) => v.key === key)?.label ?? key;
}

export function parseMessageSegments(body: string): MessageBodySegment[] {
  if (!body) return [];
  const segments: MessageBodySegment[] = [];
  let lastIndex = 0;

  for (const match of body.matchAll(VARIABLE_TOKEN_REGEX)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      segments.push({ type: 'text', value: body.slice(lastIndex, index) });
    }
    const key = match[1].toLowerCase() as keyof MessageTemplateVariables;
    segments.push({
      type: 'variable',
      key,
      value: getVariableLabel(key),
    });
    lastIndex = index + match[0].length;
  }

  if (lastIndex < body.length) {
    segments.push({ type: 'text', value: body.slice(lastIndex) });
  }

  return segments;
}

export const DEFAULT_SYSTEM_MESSAGE_TEMPLATES: readonly MessageTemplate[] = [
  {
    id: 'default-appointment-confirmation',
    templateKey: 'appointment_confirmation',
    name: 'Confirmación de cita',
    category: 'confirmacion_cita',
    description: 'Mensaje principal para solicitar o confirmar la asistencia del paciente a su cita.',
    body: 'Hola {{paciente}}, te escribimos de {{clinica}} para confirmar tu cita de {{terapia}} el {{fecha}} a las {{hora}} con {{terapeuta}}. Por favor responde SÍ para confirmar tu asistencia.',
    isSystem: true,
    isActive: true,
    sortOrder: 1,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'default-appointment-reminder',
    templateKey: 'appointment_reminder',
    name: 'Recordatorio de cita',
    category: 'confirmacion_cita',
    description: 'Recordatorio amigable antes de la sesión programada.',
    body: 'Hola {{paciente}}, te recordamos tu cita de {{terapia}} en {{clinica}} para el {{fecha}} a las {{hora}} con {{terapeuta}}. ¡Te esperamos!',
    isSystem: true,
    isActive: true,
    sortOrder: 2,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'default-appointment-reschedule',
    templateKey: 'appointment_reschedule',
    name: 'Reprogramación de cita',
    category: 'confirmacion_cita',
    description: 'Aviso cuando se modifica la fecha, hora o fisioterapeuta de una cita.',
    body: 'Hola {{paciente}}, te informamos desde {{clinica}} que tu cita fue actualizada para el {{fecha}} a las {{hora}} con {{terapeuta}}. Si necesitas otro horario, escríbenos por aquí.',
    isSystem: true,
    isActive: true,
    sortOrder: 3,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'default-whatsapp-general',
    templateKey: 'whatsapp_general',
    name: 'Seguimiento por WhatsApp',
    category: 'whatsapp',
    description: 'Mensaje rápido de contacto o seguimiento post-sesión con el paciente.',
    body: 'Hola {{paciente}}, te saludamos desde {{clinica}}. ¿Cómo te has sentido después de tu última sesión?',
    isSystem: true,
    isActive: true,
    sortOrder: 4,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'default-patient-discharge',
    templateKey: 'patient_discharge',
    name: 'Alta y recomendaciones',
    category: 'whatsapp',
    description: 'Mensaje de cierre de tratamiento y seguimiento tras el alta del paciente.',
    body: 'Hola {{paciente}}, desde {{clinica}} nos alegra haberte acompañado en tu recuperación. Te confirmamos tu alta con fecha {{fecha}}. Recuerda continuar con tus ejercicios en casa y escribirnos si necesitas una revisión en el futuro. ¡Mucho éxito!',
    isSystem: true,
    isActive: true,
    sortOrder: 5,
    updatedAt: '2026-12-26T00:00:00.000Z',
  },
];
