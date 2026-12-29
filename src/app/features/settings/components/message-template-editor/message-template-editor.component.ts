import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import {
  MESSAGE_TEMPLATE_VARIABLES,
  MessageTemplateVariables,
  getVariableLabel,
  parseMessageSegments,
} from '../../../../models/message-template.models';

@Component({
  selector: 'app-message-template-editor',
  imports: [HlmButton, NgIcon],
  providers: [provideIcons({ lucidePlus })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './message-template-editor.component.html',
})
export class MessageTemplateEditorComponent {
  readonly value = input<string>('');
  readonly inputId = input<string>('message-template-editor');
  readonly labelledBy = input<string | null>(null);
  readonly describedBy = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly placeholder = input<string>('Escribe el mensaje...');
  readonly invalid = input<boolean>(false);

  readonly valueChange = output<string>();
  readonly blurred = output<void>();

  protected readonly variables = MESSAGE_TEMPLATE_VARIABLES;
  protected readonly isEmpty = signal(true);

  private readonly editorRef = viewChild<ElementRef<HTMLDivElement>>('editorEl');
  private lastEmittedValue: string | null = null;
  private savedRange: Range | null = null;

  constructor() {
    effect(() => {
      const incoming = this.value();
      const el = this.editorRef()?.nativeElement;
      if (!el) return;

      if (incoming === this.lastEmittedValue) {
        return;
      }

      this.renderValueToDom(el, incoming);
      this.lastEmittedValue = incoming;
      this.isEmpty.set(incoming.trim().length === 0);
    });
  }

  focusEditor(): void {
    this.editorRef()?.nativeElement.focus();
  }

  protected onInput(): void {
    const el = this.editorRef()?.nativeElement;
    if (!el) return;

    this.captureSelection();
    const serialized = this.serializeDomToValue(el);
    this.lastEmittedValue = serialized;
    this.isEmpty.set(serialized.trim().length === 0);
    this.valueChange.emit(serialized);
  }

  protected onBlur(): void {
    this.captureSelection();
    this.blurred.emit();
  }

  protected onKeyUpOrMouseUp(): void {
    this.captureSelection();
  }

  protected onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (!text) return;

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    range.deleteContents();
    const textNode = document.createTextNode(text);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);

    this.onInput();
  }

  protected preventFocusLoss(event: Event): void {
    event.preventDefault();
  }

  protected insertVariable(key: keyof MessageTemplateVariables): void {
    const el = this.editorRef()?.nativeElement;
    if (!el) return;

    el.focus();
    const selection = window.getSelection();
    if (!selection) return;

    let range: Range;
    if (
      selection.rangeCount > 0 &&
      el.contains(selection.getRangeAt(0).commonAncestorContainer)
    ) {
      range = selection.getRangeAt(0);
    } else if (this.savedRange && el.contains(this.savedRange.commonAncestorContainer)) {
      range = this.savedRange;
      selection.removeAllRanges();
      selection.addRange(range);
    } else {
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    range.deleteContents();

    const pill = this.createPillElement(key);
    const trailingSpace = document.createTextNode(' ');

    range.insertNode(trailingSpace);
    range.insertNode(pill);

    range.setStartAfter(trailingSpace);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);

    this.onInput();
  }

  private captureSelection(): void {
    const el = this.editorRef()?.nativeElement;
    const selection = window.getSelection();
    if (!el || !selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      this.savedRange = range.cloneRange();
    }
  }

  private renderValueToDom(el: HTMLDivElement, raw: string): void {
    el.innerHTML = '';
    const segments = parseMessageSegments(raw);

    for (const seg of segments) {
      if (seg.type === 'variable' && seg.key) {
        el.appendChild(this.createPillElement(seg.key));
      } else {
        const lines = seg.value.split('\n');
        lines.forEach((line, idx) => {
          if (idx > 0) {
            el.appendChild(document.createElement('br'));
          }
          if (line.length > 0) {
            el.appendChild(document.createTextNode(line));
          }
        });
      }
    }
  }

  private createPillElement(key: keyof MessageTemplateVariables): HTMLSpanElement {
    const span = document.createElement('span');
    span.setAttribute('contenteditable', 'false');
    span.setAttribute('data-var', key);
    span.className =
      'border-primary/25 bg-primary/10 text-primary mx-0.5 inline-flex items-center rounded-md border px-1.5 py-0.5 align-baseline text-xs font-semibold select-none';
    span.textContent = getVariableLabel(key);
    return span;
  }

  private serializeDomToValue(root: Node): string {
    const parts: string[] = [];

    const walk = (node: Node, isRootChild: boolean): void => {
      if (node.nodeType === Node.TEXT_NODE) {
        parts.push((node.textContent ?? '').replace(/\u200B/g, ''));
        return;
      }

      if (node.nodeType !== Node.ELEMENT_NODE) return;

      const element = node as HTMLElement;
      const varKey = element.getAttribute('data-var');
      if (varKey) {
        parts.push(`{{${varKey}}}`);
        return;
      }

      if (element.tagName === 'BR') {
        parts.push('\n');
        return;
      }

      const isBlock = element.tagName === 'DIV' || element.tagName === 'P';
      if (isBlock && isRootChild && parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
        parts.push('\n');
      }

      element.childNodes.forEach((child) => walk(child, false));
    };

    root.childNodes.forEach((child) => walk(child, true));

    return parts.join('').replace(/\n+$/, '');
  }
}
