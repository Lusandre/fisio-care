import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMessageCircle } from '@ng-icons/lucide';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import {
  MESSAGE_TEMPLATE_SAMPLE_VARS,
  MessageTemplate,
  MessageTemplateCategory,
} from '../../../../models/message-template.models';
import { MessageTemplateService } from '../../../../services/message-template.service';
import { MessageTemplateEditorComponent } from '../message-template-editor/message-template-editor.component';

export interface CustomTemplateDialogResult {
  created?: MessageTemplate;
}

@Component({
  selector: 'app-custom-template-dialog',
  imports: [
    ReactiveFormsModule,
    HlmDialogImports,
    HlmFieldImports,
    HlmInput,
    HlmSelectImports,
    HlmSwitch,
    HlmButton,
    HlmSpinner,
    MessageTemplateEditorComponent,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucideMessageCircle,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full min-w-0',
  },
  templateUrl: './custom-template-dialog.component.html',
})
export class CustomTemplateDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(MessageTemplateService);
  private readonly dialogRef = inject<BrnDialogRef<CustomTemplateDialogResult>>(BrnDialogRef);

  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly submitError = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)]],
    category: ['whatsapp' as MessageTemplateCategory, [Validators.required]],
    description: ['', [Validators.maxLength(160)]],
    body: [
      'Hola {{paciente}}, te escribimos desde {{clinica}}.',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.minLength(5),
        Validators.maxLength(1000),
      ],
    ],
    isActive: [true],
  });

  private readonly bodyValue = toSignal(this.form.controls.body.valueChanges, {
    initialValue: this.form.controls.body.value,
  });

  protected readonly bodyLength = computed(() => this.bodyValue().length);

  protected readonly previewText = computed(() =>
    this.service.renderMessage(this.bodyValue(), MESSAGE_TEMPLATE_SAMPLE_VARS),
  );

  protected readonly categoryItemToString = (category: MessageTemplateCategory): string =>
    category === 'confirmacion_cita' ? 'Confirmación de cita' : 'Mensaje WhatsApp';

  protected onCategoryChange(
    value: MessageTemplateCategory | MessageTemplateCategory[] | null | undefined,
  ): void {
    const next = Array.isArray(value) ? value[0] : value;
    if (next) {
      this.form.controls.category.setValue(next);
    }
  }

  protected onBodyChange(nextBody: string): void {
    this.form.controls.body.setValue(nextBody);
    this.form.controls.body.markAsDirty();
  }

  protected onBodyBlurred(): void {
    this.form.controls.body.markAsTouched();
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.submitError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    try {
      const value = this.form.getRawValue();
      const created = await this.service.createCustomTemplate({
        name: value.name.trim(),
        category: value.category,
        description: value.description.trim(),
        body: value.body.trim(),
        isActive: value.isActive,
      });

      if (!created) {
        this.submitError.set(this.service.errorMessage() ?? 'No se pudo crear la plantilla.');
        return;
      }

      this.dialogRef.close({ created });
    } finally {
      this.saving.set(false);
    }
  }

  protected cancel(): void {
    this.dialogRef.close({});
  }
}
