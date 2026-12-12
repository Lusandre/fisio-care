import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../core/auth/auth.service';
import {
  MESSAGE_TEMPLATE_REPOSITORY,
  MessageTemplateRepository,
} from '../core/repositories/message-template.repository';
import {
  CreateMessageTemplateDto,
  DEFAULT_SYSTEM_MESSAGE_TEMPLATES,
  MessageTemplate,
  UpdateMessageTemplateDto,
  parseMessageSegments,
} from '../models/message-template.models';
import { MessageTemplateService } from './message-template.service';

class MockMessageTemplateRepository implements MessageTemplateRepository {
  private rows: MessageTemplate[] = DEFAULT_SYSTEM_MESSAGE_TEMPLATES.map((t) => ({ ...t }));

  async loadTemplates(): Promise<MessageTemplate[]> {
    return this.rows.map((t) => ({ ...t }));
  }

  async createTemplate(dto: CreateMessageTemplateDto): Promise<MessageTemplate> {
    const created: MessageTemplate = {
      id: `custom-${this.rows.length + 1}`,
      templateKey: null,
      name: dto.name.trim(),
      category: dto.category,
      description: dto.description.trim(),
      body: dto.body.trim(),
      isSystem: false,
      isActive: dto.isActive,
      sortOrder: 100,
      updatedAt: new Date().toISOString(),
    };
    this.rows = [...this.rows, created];
    return { ...created };
  }

  async updateTemplate(id: string, dto: UpdateMessageTemplateDto): Promise<MessageTemplate> {
    const existing = this.rows.find((r) => r.id === id);
    if (!existing) throw new Error('Not found');
    const updated: MessageTemplate = {
      ...existing,
      name: dto.name.trim(),
      category: dto.category,
      description: dto.description.trim(),
      body: dto.body.trim(),
      isActive: dto.isActive,
      updatedAt: new Date().toISOString(),
    };
    this.rows = this.rows.map((r) => (r.id === id ? updated : r));
    return { ...updated };
  }

  async deleteTemplate(id: string): Promise<void> {
    this.rows = this.rows.filter((r) => r.id !== id || r.isSystem);
  }
}

describe('MessageTemplateService', () => {
  let service: MessageTemplateService;

  beforeEach(() => {
    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        MessageTemplateService,
        { provide: MESSAGE_TEMPLATE_REPOSITORY, useClass: MockMessageTemplateRepository },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: signal(false),
          },
        },
      ],
    });

    service = TestBed.inject(MessageTemplateService);
  });

  it('interpolates all appointment and clinic placeholders', () => {
    const rendered = service.renderMessage(
      'Hola {{paciente}}, cita de {{terapia}} en {{clinica}} el {{fecha}} a las {{hora}} con {{terapeuta}}.',
      {
        paciente: 'Carlos Pérez',
        terapia: 'Terapia Manual',
        clinica: 'FisioCare',
        fecha: '12/12/2026',
        hora: '10:00',
        terapeuta: 'Lcda. Ana Ruiz',
      },
    );

    expect(rendered).toBe(
      'Hola Carlos Pérez, cita de Terapia Manual en FisioCare el 12/12/2026 a las 10:00 con Lcda. Ana Ruiz.',
    );
  });

  it('defaults clinic name to Somos Fisio and parses visual segments', () => {
    const rendered = service.renderMessage('Bienvenido a {{clinica}}, {{paciente}}.', {
      paciente: 'Luis',
    });
    expect(rendered).toBe('Bienvenido a Somos Fisio, Luis.');

    const segments = parseMessageSegments('Hola {{paciente}}, te esperamos en {{clinica}}.');
    expect(segments).toEqual([
      { type: 'text', value: 'Hola ' },
      { type: 'variable', key: 'paciente', value: 'Paciente' },
      { type: 'text', value: ', te esperamos en ' },
      { type: 'variable', key: 'clinica', value: 'Clínica' },
      { type: 'text', value: '.' },
    ]);
  });

  it('formats ISO date to DD/MM/YYYY', () => {
    expect(service.formatIsoDateToDisplay('2026-12-12')).toBe('12/12/2026');
  });

  it('loads, updates, creates, resets, and deletes custom templates via repository', async () => {
    await service.reload();
    expect(service.templates().length).toBe(4);
    expect(service.confirmationTemplates().length).toBe(3);
    expect(service.whatsappTemplates().length).toBe(1);

    const confirmation = service.getTemplateByKey('appointment_confirmation');
    expect(confirmation).toBeDefined();

    const updatedOk = await service.saveTemplate(confirmation!.id, {
      name: 'Confirmación personalizada',
      category: 'confirmacion_cita',
      description: 'Descripción editada',
      body: 'Hola {{paciente}}, confirma tu cita del {{fecha}}.',
      isActive: true,
    });
    expect(updatedOk).toBe(true);
    expect(service.getTemplateByKey('appointment_confirmation')?.name).toBe(
      'Confirmación personalizada',
    );

    const resetOk = await service.resetSystemTemplate(
      service.getTemplateByKey('appointment_confirmation')!,
    );
    expect(resetOk).toBe(true);
    expect(service.getTemplateByKey('appointment_confirmation')?.name).toBe(
      'Confirmación de cita',
    );

    const created = await service.createCustomTemplate({
      name: 'Ubicación de la clínica',
      category: 'whatsapp',
      description: 'Dirección exacta',
      body: 'Hola {{paciente}}, estamos ubicados en Av. Principal.',
      isActive: true,
    });
    expect(created).not.toBeNull();
    expect(service.templates().length).toBe(5);

    const deletedSystem = await service.deleteCustomTemplate(confirmation!.id);
    expect(deletedSystem).toBe(false);

    const deletedCustom = await service.deleteCustomTemplate(created!.id);
    expect(deletedCustom).toBe(true);
    expect(service.templates().length).toBe(4);
  });
});
