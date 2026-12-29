import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { Subject } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MessageTemplate } from '../../../../models/message-template.models';
import { MessageTemplateService } from '../../../../services/message-template.service';
import { MessageTemplatesSettingsComponent } from './message-templates-settings.component';

const TEMPLATES: MessageTemplate[] = [
  {
    id: 'sys-1',
    templateKey: 'appointment_confirmation',
    name: 'Confirmación',
    category: 'confirmacion_cita',
    description: 'Confirma cita',
    body: 'Hola {{paciente}}, cita confirmada.',
    isSystem: true,
    isActive: true,
    sortOrder: 1,
    updatedAt: '2026-06-01',
  },
  {
    id: 'custom-1',
    templateKey: null,
    name: 'Seguimiento',
    category: 'whatsapp',
    description: 'Post sesión',
    body: 'Hola {{paciente}}, ¿cómo sigues?',
    isSystem: false,
    isActive: true,
    sortOrder: 2,
    updatedAt: '2026-06-01',
  },
];

describe('MessageTemplatesSettingsComponent', () => {
  let fixture: ComponentFixture<MessageTemplatesSettingsComponent>;
  let component: MessageTemplatesSettingsComponent;
  let templatesSig: ReturnType<typeof signal<MessageTemplate[]>>;
  let saveTemplateMock: ReturnType<typeof vi.fn>;
  let resetSystemTemplateMock: ReturnType<typeof vi.fn>;
  let deleteCustomTemplateMock: ReturnType<typeof vi.fn>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    templatesSig = signal<MessageTemplate[]>(TEMPLATES);
    saveTemplateMock = vi.fn().mockResolvedValue(true);
    resetSystemTemplateMock = vi.fn().mockResolvedValue(true);
    deleteCustomTemplateMock = vi.fn().mockResolvedValue(true);
    dialogOpenMock = vi.fn().mockReturnValue({ closed$: new Subject().asObservable() });

    await TestBed.configureTestingModule({
      imports: [MessageTemplatesSettingsComponent],
      providers: [
        {
          provide: MessageTemplateService,
          useValue: {
            templates: templatesSig,
            confirmationTemplates: signal(TEMPLATES.filter((t) => t.category === 'confirmacion_cita')),
            whatsappTemplates: signal(TEMPLATES.filter((t) => t.category === 'whatsapp')),
            savingId: signal<string | null>(null),
            loading: signal(false),
            usingLocalFallback: signal(false),
            errorMessage: signal<string | null>(null),
            reload: vi.fn().mockResolvedValue(undefined),
            renderMessage: (body: string) => body.replace('{{paciente}}', 'María González'),
            saveTemplate: saveTemplateMock,
            resetSystemTemplate: resetSystemTemplateMock,
            deleteCustomTemplate: deleteCustomTemplateMock,
          },
        },
        {
          provide: HlmDialogService,
          useValue: { open: dialogOpenMock },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MessageTemplatesSettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create, select first template, and filter by category', () => {
    const internal = component as unknown as {
      selectedTemplate: () => MessageTemplate | null;
      filteredTemplates: () => MessageTemplate[];
      setFilter: (f: 'all' | 'confirmacion_cita' | 'whatsapp') => void;
    };

    expect(component).toBeTruthy();
    expect(internal.selectedTemplate()?.id).toBe('sys-1');
    expect(internal.filteredTemplates()).toHaveLength(2);

    internal.setFilter('whatsapp');
    fixture.detectChanges();
    expect(internal.filteredTemplates()).toHaveLength(1);
    expect(internal.selectedTemplate()?.id).toBe('custom-1');
  });

  it('should save current template and show feedback', async () => {
    const internal = component as unknown as {
      saveCurrent: () => Promise<void>;
      feedbackMessage: () => string | null;
    };

    await internal.saveCurrent();
    expect(saveTemplateMock).toHaveBeenCalledWith('sys-1', expect.objectContaining({ name: 'Confirmación' }));
    expect(internal.feedbackMessage()).toContain('Plantilla guardada');
  });

  it('should require two-step confirm for resetting system template and deleting custom template', async () => {
    const internal = component as unknown as {
      resetCurrent: () => Promise<void>;
      selectTemplate: (t: MessageTemplate) => void;
      deleteCurrent: () => Promise<void>;
      confirmingReset: () => boolean;
      confirmingDelete: () => boolean;
      feedbackMessage: () => string | null;
    };

    await internal.resetCurrent();
    expect(internal.confirmingReset()).toBe(true);
    expect(resetSystemTemplateMock).not.toHaveBeenCalled();

    await internal.resetCurrent();
    expect(resetSystemTemplateMock).toHaveBeenCalledWith(TEMPLATES[0]);
    expect(internal.confirmingReset()).toBe(false);

    internal.selectTemplate(TEMPLATES[1]);
    await internal.deleteCurrent();
    expect(internal.confirmingDelete()).toBe(true);
    expect(deleteCustomTemplateMock).not.toHaveBeenCalled();

    await internal.deleteCurrent();
    expect(deleteCustomTemplateMock).toHaveBeenCalledWith('custom-1');
    expect(internal.confirmingDelete()).toBe(false);
    expect(internal.feedbackMessage()).toContain('eliminada');
  });

  it('should open preview and create dialogs', () => {
    const internal = component as unknown as {
      openPreviewDialog: () => void;
      openCreateDialog: () => void;
    };

    internal.openPreviewDialog();
    internal.openCreateDialog();
    expect(dialogOpenMock).toHaveBeenCalledTimes(2);
  });
});
