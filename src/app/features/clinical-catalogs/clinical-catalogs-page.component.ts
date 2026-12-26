import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideCheck,
  lucidePencil,
  lucidePlus,
  lucideRotateCcw,
  lucideSearch,
  lucideSparkles,
  lucideX,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import {
  ClinicalCatalogCategory,
  ClinicalCatalogItem,
  ClinicalCatalogService,
  normalizeCatalogLabel,
} from '../../services/clinical-catalog.service';

@Component({
  selector: 'app-clinical-catalogs-page',
  imports: [
    FormsModule,
    HlmCardImports,
    HlmButton,
    HlmInput,
    HlmBadgeImports,
    HlmSwitch,
    HlmLabel,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucidePlus,
      lucideSearch,
      lucidePencil,
      lucideCheck,
      lucideX,
      lucideAlertCircle,
      lucideRotateCcw,
      lucideSparkles,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './clinical-catalogs-page.component.html',
})
export class ClinicalCatalogsPageComponent {
  protected readonly catalogService = inject(ClinicalCatalogService);

  protected readonly selectedCategory = signal<ClinicalCatalogCategory>('antecedente');
  protected readonly searchQuery = signal('');

  // Creación rápida
  protected readonly newLabel = signal('');
  protected readonly newIsFrequent = signal(false);
  protected readonly createFeedback = signal<{
    message: string;
    inactiveItemId?: string;
  } | null>(null);

  // Edición inline
  protected readonly editingItemId = signal<string | null>(null);
  protected readonly editingLabel = signal('');
  protected readonly editError = signal<string | null>(null);

  protected readonly currentCategoryMeta = computed(
    () =>
      this.catalogService.categories.find((c) => c.id === this.selectedCategory()) ??
      this.catalogService.categories[0],
  );

  protected readonly categoryItems = computed(() => {
    const category = this.selectedCategory();
    const q = normalizeCatalogLabel(this.searchQuery());

    return this.catalogService
      .items()
      .filter((item) => item.category === category)
      .filter((item) => !q || normalizeCatalogLabel(item.label).includes(q));
  });

  protected readonly frequentCountInCategory = computed(
    () =>
      this.catalogService
        .items()
        .filter((i) => i.category === this.selectedCategory() && i.isActive && i.isFrequent)
        .length,
  );

  protected selectCategory(category: ClinicalCatalogCategory): void {
    this.selectedCategory.set(category);
    this.searchQuery.set('');
    this.createFeedback.set(null);
    this.cancelInlineEdit();
  }

  protected handleAddItem(): void {
    this.createFeedback.set(null);
    const result = this.catalogService.addItem(
      this.selectedCategory(),
      this.newLabel(),
      this.newIsFrequent(),
    );

    if (result.ok) {
      this.newLabel.set('');
      this.newIsFrequent.set(false);
      return;
    }

    if (result.reason === 'empty') {
      this.createFeedback.set({ message: 'Escribe el nombre del término antes de agregar.' });
      return;
    }

    if (result.reason === 'offline') {
      this.createFeedback.set({ message: 'Sin conexión a internet para guardar el término.' });
      return;
    }

    if (result.reason === 'duplicate_active') {
      this.createFeedback.set({
        message: `"${result.existingItem.label}" ya existe y está activo en esta categoría.`,
      });
      return;
    }

    if (result.reason === 'duplicate_inactive') {
      this.createFeedback.set({
        message: `"${result.existingItem.label}" ya existe en esta categoría pero está inactivo.`,
        inactiveItemId: result.existingItem.id,
      });
    }
  }

  protected reactivateDuplicate(itemId: string): void {
    this.catalogService.reactivateItem(itemId, this.newIsFrequent() ? true : undefined);
    this.newLabel.set('');
    this.newIsFrequent.set(false);
    this.createFeedback.set(null);
  }

  protected startInlineEdit(item: ClinicalCatalogItem): void {
    this.editingItemId.set(item.id);
    this.editingLabel.set(item.label);
    this.editError.set(null);
  }

  protected cancelInlineEdit(): void {
    this.editingItemId.set(null);
    this.editingLabel.set('');
    this.editError.set(null);
  }

  protected saveInlineEdit(itemId: string): void {
    const result = this.catalogService.updateLabel(itemId, this.editingLabel());
    if (!result.ok) {
      this.editError.set(result.error ?? 'No se pudo actualizar el término.');
      return;
    }
    this.cancelInlineEdit();
  }
}
