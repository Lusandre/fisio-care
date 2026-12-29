import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideArrowLeft,
  lucideCalendarCheck,
  lucideCheckCircle2,
  lucideEye,
  lucideMessageCircle,
  lucidePlus,
  lucideRefreshCw,
  lucideRotateCcw,
  lucideSave,
  lucideTrash2,
  lucideWifiOff,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSeparator } from '@spartan-ng/helm/separator';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import {
  MESSAGE_TEMPLATE_SAMPLE_VARS,
  MessageBodySegment,
  MessageTemplate,
  MessageTemplateCategory,
  parseMessageSegments,
} from '../../../../models/message-template.models';
import { MessageTemplateService } from '../../../../services/message-template.service';
import {
  CustomTemplateDialogComponent,
  CustomTemplateDialogResult,
} from '../custom-template-dialog/custom-template-dialog.component';
import { MessageTemplateEditorComponent } from '../message-template-editor/message-template-editor.component';
import {
  MessagePreviewDialogComponent,
  MessagePreviewDialogContext,
} from '../../../../shared/components/message-preview-dialog/message-preview-dialog.component';

type CategoryFilter = 'all' | MessageTemplateCategory;
type PendingSwitch =
  | { type: 'template'; template: MessageTemplate }
  | { type: 'filter'; filter: CategoryFilter }
  | { type: 'mobileBack' };

@Component({
  selector: 'app-message-templates-settings',
  imports: [
    ReactiveFormsModule,
    HlmCardImports,
    HlmButton,
    HlmBadgeImports,
    HlmFieldImports,
    HlmInput,
    HlmSelectImports,
    HlmSwitch,
    HlmSpinner,
    HlmSeparator,
    MessageTemplateEditorComponent,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucidePlus,
      lucideSave,
      lucideRotateCcw,
      lucideTrash2,
      lucideMessageCircle,
      lucideCalendarCheck,
      lucideCheckCircle2,
      lucideAlertCircle,
      lucideEye,
      lucideArrowLeft,
      lucideRefreshCw,
      lucideWifiOff,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './message-templates-settings.component.html',
})
export class MessageTemplatesSettingsComponent {
  private readonly fb = inject(FormBuilder);
  private readonly dialogService = inject(HlmDialogService);
  protected readonly templateService = inject(MessageTemplateService);

  protected readonly categoryFilter = signal<CategoryFilter>('all');
  protected readonly mobileView = signal<'list' | 'editor'>('list');
  protected readonly submitted = signal(false);
  protected readonly confirmingDelete = signal(false);
  protected readonly confirmingReset = signal(false);
  protected readonly pendingSwitch = signal<PendingSwitch | null>(null);
  protected readonly feedbackMessage = signal<string | null>(null);
  protected readonly actionType = signal<'save' | 'reset' | 'delete' | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)]],
    category: ['confirmacion_cita' as MessageTemplateCategory, [Validators.required]],
    description: ['', [Validators.maxLength(160)]],
    body: [
      '',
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

  private readonly formChangeTick = toSignal(this.form.valueChanges, {
    initialValue: null,
  });

  private readonly dirtyOverride = signal(0);
  private lastPatchedKey: string | null = null;

  protected readonly isDirty = computed(() => {
    this.formChangeTick();
    this.dirtyOverride();
    return this.form.dirty;
  });

  protected readonly bodyLength = computed(() => this.bodyValue().length);

  protected readonly filteredTemplates = computed(() => {
    const filter = this.categoryFilter();
    const list = this.templateService.templates();
    if (filter === 'all') return list;
    return list.filter((tpl) => tpl.category === filter);
  });

  protected readonly selectedId = linkedSignal<MessageTemplate[], string | null>({
    source: this.filteredTemplates,
    computation: (list, previous) => {
      if (!list.length) return null;
      const prevId = previous?.value ?? null;
      return prevId && list.some((tpl) => tpl.id === prevId) ? prevId : list[0].id;
    },
  });

  protected readonly selectedTemplate = computed<MessageTemplate | null>(() => {
    const list = this.filteredTemplates();
    const currentId = this.selectedId();
    if (!list.length || !currentId) return null;
    return list.find((tpl) => tpl.id === currentId) ?? list[0];
  });

  protected readonly isBusy = computed(() => {
    const selected = this.selectedTemplate();
    return Boolean(selected && this.templateService.savingId() === selected.id);
  });

  protected readonly livePreview = computed(() =>
    this.templateService.renderMessage(this.bodyValue(), MESSAGE_TEMPLATE_SAMPLE_VARS),
  );

  constructor() {
    effect(() => {
      const selected = this.selectedTemplate();
      if (!selected) {
        this.lastPatchedKey = null;
        return;
      }
      const key = `${selected.id}|${selected.updatedAt}`;
      // Evita sobrescribir cambios en curso si ocurre un reload en segundo plano
      if (this.lastPatchedKey?.startsWith(`${selected.id}|`) && this.form.dirty) {
        return;
      }
      if (this.lastPatchedKey !== key) {
        this.lastPatchedKey = key;
        this.patchFormFromTemplate(selected);
      }
    });
  }

  protected setFilter(filter: CategoryFilter): void {
    if (filter === this.categoryFilter()) return;
    if (this.form.dirty) {
      this.pendingSwitch.set({ type: 'filter', filter });
      return;
    }
    this.applyFilter(filter);
  }

  protected selectTemplate(tpl: MessageTemplate): void {
    if (this.selectedTemplate()?.id === tpl.id) {
      this.mobileView.set('editor');
      return;
    }
    if (this.form.dirty) {
      this.pendingSwitch.set({ type: 'template', template: tpl });
      return;
    }
    this.applyTemplateSelection(tpl);
  }

  protected backToMobileList(): void {
    if (this.form.dirty) {
      this.pendingSwitch.set({ type: 'mobileBack' });
      return;
    }
    this.mobileView.set('list');
  }

  protected confirmPendingSwitch(): void {
    const pending = this.pendingSwitch();
    if (!pending) return;
    this.pendingSwitch.set(null);
    this.form.markAsPristine();
    this.dirtyOverride.update((v) => v + 1);

    if (pending.type === 'template') {
      this.applyTemplateSelection(pending.template);
    } else if (pending.type === 'filter') {
      this.applyFilter(pending.filter);
    } else {
      this.mobileView.set('list');
    }
  }

  protected cancelPendingSwitch(): void {
    this.pendingSwitch.set(null);
  }

  protected onCategoryChange(
    value: MessageTemplateCategory | MessageTemplateCategory[] | null | undefined,
  ): void {
    const next = Array.isArray(value) ? value[0] : value;
    if (next) {
      this.form.controls.category.setValue(next);
      this.form.controls.category.markAsDirty();
      this.dirtyOverride.update((v) => v + 1);
    }
  }

  protected onBodyChange(nextBody: string): void {
    this.form.controls.body.setValue(nextBody);
    this.form.controls.body.markAsDirty();
    this.dirtyOverride.update((v) => v + 1);
  }

  protected onBodyBlurred(): void {
    this.form.controls.body.markAsTouched();
  }

  protected getBodySegments(body: string): MessageBodySegment[] {
    return parseMessageSegments(body);
  }

  protected openPreviewDialog(): void {
    const current = this.selectedTemplate();
    const templateName = this.form.controls.name.value.trim() || current?.name || 'Plantilla';
    const context: MessagePreviewDialogContext = {
      templateName,
      recipientLabel: MESSAGE_TEMPLATE_SAMPLE_VARS.paciente,
      recipientSublabel: 'Ejemplo de chat de WhatsApp',
      message: this.livePreview(),
      isSample: true,
    };

    this.dialogService.open(MessagePreviewDialogComponent, {
      context,
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[460px] max-h-[90dvh] overflow-y-auto [scrollbar-gutter:stable] p-4 sm:p-6',
    });
  }

  protected openCreateDialog(): void {
    const dialogRef = this.dialogService.open(CustomTemplateDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[540px] max-h-[90dvh] overflow-y-auto [scrollbar-gutter:stable] p-4 sm:p-6',
    });

    dialogRef.closed$.subscribe((rawResult) => {
      const result = rawResult as CustomTemplateDialogResult | undefined;
      if (result?.created) {
        this.categoryFilter.set('all');
        this.selectedId.set(result.created.id);
        this.mobileView.set('editor');
        this.showFeedback(`Plantilla "${result.created.name}" creada correctamente.`);
      }
    });
  }

  protected async saveCurrent(): Promise<void> {
    const current = this.selectedTemplate();
    if (!current) return;

    this.submitted.set(true);
    this.feedbackMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.actionType.set('save');
    try {
      const value = this.form.getRawValue();
      const ok = await this.templateService.saveTemplate(current.id, {
        name: value.name.trim(),
        category: value.category,
        description: value.description.trim(),
        body: value.body.trim(),
        isActive: value.isActive,
      });

      if (ok) {
        this.form.markAsPristine();
        this.dirtyOverride.update((v) => v + 1);
        this.confirmingReset.set(false);
        this.pendingSwitch.set(null);
        this.showFeedback('Plantilla guardada y disponible inmediatamente en la Agenda.');
      }
    } finally {
      this.actionType.set(null);
    }
  }

  protected async resetCurrent(): Promise<void> {
    const current = this.selectedTemplate();
    if (!current || !current.isSystem) return;

    if (!this.confirmingReset()) {
      this.confirmingReset.set(true);
      return;
    }

    this.feedbackMessage.set(null);
    this.actionType.set('reset');
    try {
      const ok = await this.templateService.resetSystemTemplate(current);
      if (ok) {
        this.confirmingReset.set(false);
        this.form.markAsPristine();
        this.dirtyOverride.update((v) => v + 1);
        this.lastPatchedKey = null;
        const refreshed = this.selectedTemplate();
        if (refreshed) {
          this.lastPatchedKey = `${refreshed.id}|${refreshed.updatedAt}`;
          this.patchFormFromTemplate(refreshed);
        }
        this.showFeedback('Se restauró el mensaje predeterminado.');
      }
    } finally {
      this.actionType.set(null);
    }
  }

  protected async deleteCurrent(): Promise<void> {
    const current = this.selectedTemplate();
    if (!current || current.isSystem) return;

    if (!this.confirmingDelete()) {
      this.confirmingDelete.set(true);
      return;
    }

    this.feedbackMessage.set(null);
    this.actionType.set('delete');
    try {
      const ok = await this.templateService.deleteCustomTemplate(current.id);
      if (ok) {
        this.confirmingDelete.set(false);
        this.form.markAsPristine();
        this.dirtyOverride.update((v) => v + 1);
        this.lastPatchedKey = null;
        if (!this.filteredTemplates().length) {
          this.mobileView.set('list');
        }
        this.showFeedback(`Plantilla "${current.name}" eliminada.`);
      }
    } finally {
      this.actionType.set(null);
    }
  }

  protected retryReload(): void {
    this.feedbackMessage.set(null);
    void this.templateService.reload();
  }

  protected dismissFeedback(): void {
    this.feedbackMessage.set(null);
  }

  protected readonly categoryItemToString = (category: MessageTemplateCategory): string =>
    category === 'confirmacion_cita' ? 'Confirmación de cita' : 'Mensaje WhatsApp';

  protected categoryLabel(category: MessageTemplateCategory): string {
    return category === 'confirmacion_cita' ? 'Confirmación de cita' : 'WhatsApp';
  }

  private applyFilter(filter: CategoryFilter): void {
    this.categoryFilter.set(filter);
    this.confirmingDelete.set(false);
    this.confirmingReset.set(false);
    this.pendingSwitch.set(null);
    this.feedbackMessage.set(null);
  }

  private applyTemplateSelection(tpl: MessageTemplate): void {
    this.selectedId.set(tpl.id);
    this.mobileView.set('editor');
    this.submitted.set(false);
    this.confirmingDelete.set(false);
    this.confirmingReset.set(false);
    this.pendingSwitch.set(null);
    this.feedbackMessage.set(null);
    this.lastPatchedKey = `${tpl.id}|${tpl.updatedAt}`;
    this.patchFormFromTemplate(tpl);
  }

  private patchFormFromTemplate(tpl: MessageTemplate): void {
    this.form.reset(
      {
        name: tpl.name,
        category: tpl.category,
        description: tpl.description,
        body: tpl.body,
        isActive: tpl.isActive,
      },
      { emitEvent: true },
    );
    this.dirtyOverride.update((v) => v + 1);
  }

  private showFeedback(message: string): void {
    this.feedbackMessage.set(message);
  }
}
