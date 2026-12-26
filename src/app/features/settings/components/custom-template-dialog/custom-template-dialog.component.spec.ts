import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MessageTemplate } from '../../../../models/message-template.models';
import { MessageTemplateService } from '../../../../services/message-template.service';
import { CustomTemplateDialogComponent } from './custom-template-dialog.component';

describe('CustomTemplateDialogComponent', () => {
  let fixture: ComponentFixture<CustomTemplateDialogComponent>;
  let component: CustomTemplateDialogComponent;
  let createCustomTemplateMock: ReturnType<typeof vi.fn>;
  let errorMessageSig: ReturnType<typeof signal<string | null>>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  beforeEach(async () => {
    createCustomTemplateMock = vi.fn();
    errorMessageSig = signal<string | null>(null);
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    await TestBed.configureTestingModule({
      imports: [CustomTemplateDialogComponent],
      providers: [
        { provide: BrnDialogRef, useValue: dialogRefMock },
        {
          provide: MessageTemplateService,
          useValue: {
            renderMessage: (body: string) => body.replace('{{paciente}}', 'María González'),
            createCustomTemplate: createCustomTemplateMock,
            errorMessage: errorMessageSig,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomTemplateDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create with default body preview and block submit when name is empty', async () => {
    const internal = component as unknown as {
      previewText: () => string;
      submit: () => Promise<void>;
      submitted: () => boolean;
    };

    expect(component).toBeTruthy();
    expect(internal.previewText()).toContain('María González');

    await internal.submit();
    expect(internal.submitted()).toBe(true);
    expect(createCustomTemplateMock).not.toHaveBeenCalled();
  });

  it('should create custom template and close dialog with result on valid submit', async () => {
    const created: MessageTemplate = {
      id: 'tpl-new',
      templateKey: null,
      name: 'Bienvenida',
      category: 'whatsapp',
      description: 'Saludo',
      body: 'Hola {{paciente}}!',
      isSystem: false,
      isActive: true,
      sortOrder: 10,
      updatedAt: '2026-06-15',
    };
    createCustomTemplateMock.mockResolvedValue(created);

    const internal = component as unknown as {
      form: { patchValue: (v: Record<string, unknown>) => void };
      onCategoryChange: (c: 'whatsapp' | 'confirmacion_cita') => void;
      onBodyChange: (b: string) => void;
      submit: () => Promise<void>;
    };

    internal.form.patchValue({ name: 'Bienvenida', description: 'Saludo' });
    internal.onCategoryChange('whatsapp');
    internal.onBodyChange('Hola {{paciente}}!');

    await internal.submit();
    expect(createCustomTemplateMock).toHaveBeenCalledTimes(1);
    expect(dialogRefMock.close).toHaveBeenCalledWith({ created });
  });

  it('should show error when createCustomTemplate returns null and close on cancel', async () => {
    createCustomTemplateMock.mockResolvedValue(null);
    errorMessageSig.set('Error guardando plantilla');

    const internal = component as unknown as {
      form: { patchValue: (v: Record<string, unknown>) => void };
      submit: () => Promise<void>;
      submitError: () => string | null;
      cancel: () => void;
    };

    internal.form.patchValue({ name: 'Prueba' });
    await internal.submit();
    expect(internal.submitError()).toBe('Error guardando plantilla');

    internal.cancel();
    expect(dialogRefMock.close).toHaveBeenCalledWith({});
  });
});
