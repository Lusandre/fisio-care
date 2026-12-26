import { DIALOG_DATA } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MessagePreviewDialogComponent,
  MessagePreviewDialogContext,
} from './message-preview-dialog.component';

function createMockDialogRef() {
  return {
    dialogId: 1,
    close: vi.fn(),
    registerDescription: vi.fn(),
    unregisterDescription: vi.fn(),
  };
}

describe('MessagePreviewDialogComponent', () => {
  let mockDialogRef: ReturnType<typeof createMockDialogRef>;

  async function setup(context: MessagePreviewDialogContext): Promise<ComponentFixture<MessagePreviewDialogComponent>> {
    mockDialogRef = createMockDialogRef();

    await TestBed.configureTestingModule({
      imports: [MessagePreviewDialogComponent],
      providers: [
        { provide: DIALOG_DATA, useValue: context },
        { provide: BrnDialogRef, useValue: mockDialogRef },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(MessagePreviewDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should render context details, sample badge, and WhatsApp link when provided', async () => {
    const fixture = await setup({
      templateName: 'Recordatorio de cita',
      recipientLabel: 'Ana Pérez',
      recipientSublabel: '+58 414-3958194',
      message: 'Hola Ana, te recordamos tu cita mañana a las 09:00.',
      whatsAppUrl: 'https://wa.me/584143958194?text=Hola',
      isSample: true,
    });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Recordatorio de cita');
    expect(el.textContent).toContain('Ana Pérez');
    expect(el.textContent).toContain('+58 414-3958194');
    expect(el.textContent).toContain('Hola Ana, te recordamos tu cita mañana a las 09:00.');
    expect(el.textContent).toContain('Datos de ejemplo');

    const waLink = el.querySelector<HTMLAnchorElement>('a[target="_blank"]');
    expect(waLink).not.toBeNull();
    expect(waLink?.href).toBe('https://wa.me/584143958194?text=Hola');
  });

  it('should render Cerrar button when whatsAppUrl is absent and call dialogRef.close()', async () => {
    const fixture = await setup({
      templateName: 'Presupuesto',
      recipientLabel: 'Carlos Ruiz',
      message: 'Tu presupuesto está listo.',
      whatsAppUrl: null,
      isSample: false,
    });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('Datos de ejemplo');
    expect(el.querySelector('a[target="_blank"]')).toBeNull();

    const buttons = Array.from(el.querySelectorAll('button'));
    const closeBtn = buttons.find((b) => b.textContent?.trim() === 'Cerrar');
    expect(closeBtn).toBeDefined();
    closeBtn?.click();

    expect(mockDialogRef.close).toHaveBeenCalledTimes(1);
  });

  it('should copy message to clipboard and reset copied state after 2000ms', async () => {
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextSpy },
      configurable: true,
    });

    const fixture = await setup({
      templateName: 'Confirmación',
      recipientLabel: 'Luis Gómez',
      message: 'Cita confirmada.',
    });

    const el = fixture.nativeElement as HTMLElement;
    const copyBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Copiar texto'),
    );
    expect(copyBtn).toBeDefined();

    copyBtn?.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(writeTextSpy).toHaveBeenCalledWith('Cita confirmada.');
    expect(copyBtn?.textContent).toContain('Texto copiado');

    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(copyBtn?.textContent).toContain('Copiar texto');
  });

  it('should ignore clipboard errors gracefully', async () => {
    const writeTextSpy = vi.fn().mockRejectedValue(new Error('Clipboard blocked'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextSpy },
      configurable: true,
    });

    const fixture = await setup({
      templateName: 'Confirmación',
      recipientLabel: 'Luis Gómez',
      message: 'Cita confirmada.',
    });

    const copyBtn = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((b) => b.textContent?.includes('Copiar texto'));

    copyBtn?.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(copyBtn?.textContent).toContain('Copiar texto');
  });
});
