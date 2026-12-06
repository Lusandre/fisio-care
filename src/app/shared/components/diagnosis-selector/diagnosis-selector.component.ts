import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  output,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';

@Component({
  selector: 'app-diagnosis-selector',
  imports: [HlmPopoverImports, HlmButtonImports, HlmInputImports, HlmFieldImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DiagnosisSelectorComponent),
      multi: true,
    },
  ],
  templateUrl: './diagnosis-selector.component.html',
})
export class DiagnosisSelectorComponent implements ControlValueAccessor {
  readonly inputId = input<string>('ev-dx');
  readonly options = input.required<string[]>();
  readonly placeholder = input<string>('Seleccionar diagnóstico o motivo de consulta...');
  readonly addOptionLabel = input<string>('+ Agregar nuevo diagnóstico / motivo');

  readonly optionAdded = output<string>();

  protected readonly selectedItems = signal<string[]>([]);
  protected readonly searchQuery = signal<string>('');
  protected readonly disabled = signal<boolean>(false);

  protected readonly isAddModalOpen = signal<boolean>(false);
  protected readonly newDiagnosisText = signal<string>('');
  protected readonly modalError = signal<string>('');

  protected readonly availableOptions = computed(() => {
    const selectedLower = new Set(this.selectedItems().map((s) => s.toLowerCase()));
    const q = this.searchQuery().trim().toLowerCase();
    return this.options().filter((opt) => {
      if (selectedLower.has(opt.toLowerCase())) return false;
      if (!q) return true;
      return opt.toLowerCase().includes(q);
    });
  });

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null): void {
    const raw = (value ?? '').trim();
    if (!raw) {
      this.selectedItems.set([]);
      return;
    }
    const parsed = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    this.selectedItems.set(parsed);
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.searchQuery.set(target?.value ?? '');
  }

  protected selectOption(option: string, closeFn: () => void): void {
    this.addSelectedItem(option);
    this.searchQuery.set('');
    this.onTouched();
    closeFn();
  }

  protected openAddFromDropdown(closeFn: () => void): void {
    this.searchQuery.set('');
    closeFn();
    this.openAddModal();
  }

  protected removeItem(item: string): void {
    if (this.disabled()) return;
    this.selectedItems.update((list) =>
      list.filter((entry) => entry.toLowerCase() !== item.toLowerCase()),
    );
    this.emitCombined();
    this.onTouched();
  }

  protected openAddModal(): void {
    this.newDiagnosisText.set('');
    this.modalError.set('');
    this.isAddModalOpen.set(true);
  }

  protected closeAddModal(): void {
    this.isAddModalOpen.set(false);
    this.modalError.set('');
    this.onTouched();
  }

  protected onNewDiagnosisInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.newDiagnosisText.set(target?.value ?? '');
    if (this.modalError()) {
      this.modalError.set('');
    }
  }

  protected submitNewDiagnosis(event?: Event): void {
    event?.preventDefault();
    const clean = this.newDiagnosisText().trim();
    if (clean.length < 3) {
      this.modalError.set('Ingresa al menos 3 caracteres para registrar el diagnóstico.');
      return;
    }

    this.optionAdded.emit(clean);
    this.addSelectedItem(clean);
    this.isAddModalOpen.set(false);
    this.newDiagnosisText.set('');
    this.modalError.set('');
    this.onTouched();
  }

  private addSelectedItem(value: string): void {
    const clean = value.trim();
    if (!clean) return;
    this.selectedItems.update((list) => {
      const exists = list.some((item) => item.toLowerCase() === clean.toLowerCase());
      return exists ? list : [...list, clean];
    });
    this.emitCombined();
  }

  private emitCombined(): void {
    this.onChange(this.selectedItems().join(', '));
  }
}
