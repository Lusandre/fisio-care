import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MessageTemplateEditorComponent } from './message-template-editor.component';

describe('MessageTemplateEditorComponent', () => {
  let fixture: ComponentFixture<MessageTemplateEditorComponent>;
  let component: MessageTemplateEditorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MessageTemplateEditorComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(MessageTemplateEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('value', 'Hola {{paciente}}, nos vemos en {{clinica}}.');
    fixture.detectChanges();
  });

  it('should render variable pills into contenteditable DOM and track isEmpty', () => {
    const internal = component as unknown as { isEmpty: () => boolean };
    expect(component).toBeTruthy();
    expect(internal.isEmpty()).toBe(false);

    const pills = fixture.nativeElement.querySelectorAll('[data-var]') as NodeListOf<HTMLElement>;
    expect(pills.length).toBe(2);
    expect(pills[0].getAttribute('data-var')).toBe('paciente');
    expect(pills[1].getAttribute('data-var')).toBe('clinica');
  });

  it('should emit serialized value on input and blurred on blur', () => {
    const changeSpy = vi.fn();
    const blurSpy = vi.fn();
    component.valueChange.subscribe(changeSpy);
    component.blurred.subscribe(blurSpy);

    const internal = component as unknown as {
      onInput: () => void;
      onBlur: () => void;
    };

    internal.onInput();
    expect(changeSpy).toHaveBeenCalledWith('Hola {{paciente}}, nos vemos en {{clinica}}.');

    internal.onBlur();
    expect(blurSpy).toHaveBeenCalledTimes(1);
  });

  it('should insert a variable pill and emit updated serialized text', () => {
    const changeSpy = vi.fn();
    component.valueChange.subscribe(changeSpy);

    const internal = component as unknown as {
      insertVariable: (key: 'hora' | 'fecha') => void;
    };

    internal.insertVariable('hora');
    expect(changeSpy).toHaveBeenCalledTimes(1);
    expect(changeSpy.mock.calls[0][0]).toContain('{{hora}}');
  });
});
