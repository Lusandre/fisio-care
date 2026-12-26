import { Signal, WritableSignal, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AddCatalogItemResult,
  CLINICAL_CATALOG_CATEGORIES,
  ClinicalCatalogCategory,
  ClinicalCatalogItem,
  ClinicalCatalogService,
} from '../../services/clinical-catalog.service';
import { ClinicalCatalogsPageComponent } from './clinical-catalogs-page.component';

interface TestableCatalogsPage {
  selectedCategory: WritableSignal<ClinicalCatalogCategory>;
  searchQuery: WritableSignal<string>;
  newLabel: WritableSignal<string>;
  newIsFrequent: WritableSignal<boolean>;
  createFeedback: WritableSignal<{ message: string; inactiveItemId?: string } | null>;
  editingItemId: WritableSignal<string | null>;
  editingLabel: WritableSignal<string>;
  editError: WritableSignal<string | null>;
  currentCategoryMeta: Signal<{ id: ClinicalCatalogCategory; label: string; description: string }>;
  categoryItems: Signal<ClinicalCatalogItem[]>;
  frequentCountInCategory: Signal<number>;
  selectCategory(category: ClinicalCatalogCategory): void;
  handleAddItem(): void;
  reactivateDuplicate(itemId: string): void;
  startInlineEdit(item: ClinicalCatalogItem): void;
  cancelInlineEdit(): void;
  saveInlineEdit(itemId: string): void;
}

describe('ClinicalCatalogsPageComponent', () => {
  let fixture: ComponentFixture<ClinicalCatalogsPageComponent>;
  let component: TestableCatalogsPage;
  let itemsSignal: WritableSignal<ClinicalCatalogItem[]>;
  let catalogServiceMock: {
    categories: typeof CLINICAL_CATALOG_CATEGORIES;
    items: Signal<ClinicalCatalogItem[]>;
    activeCountByCategory: Signal<Record<ClinicalCatalogCategory, number>>;
    addItem: ReturnType<typeof vi.fn>;
    reactivateItem: ReturnType<typeof vi.fn>;
    updateLabel: ReturnType<typeof vi.fn>;
    toggleFrequent: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
  };

  const sampleItems: ClinicalCatalogItem[] = [
    {
      id: 'item-1',
      category: 'antecedente',
      label: 'Hipertensión arterial',
      isFrequent: true,
      isActive: true,
    },
    {
      id: 'item-2',
      category: 'antecedente',
      label: 'Diabetes mellitus',
      isFrequent: false,
      isActive: false,
    },
    {
      id: 'item-3',
      category: 'agravante',
      label: 'Caminar distancias largas',
      isFrequent: true,
      isActive: true,
    },
  ];

  beforeEach(async () => {
    itemsSignal = signal<ClinicalCatalogItem[]>([...sampleItems]);
    const activeCountByCategory = computed(() => {
      const counts = {} as Record<ClinicalCatalogCategory, number>;
      for (const cat of CLINICAL_CATALOG_CATEGORIES) {
        counts[cat.id] = itemsSignal().filter(
          (i) => i.category === cat.id && i.isActive,
        ).length;
      }
      return counts;
    });

    catalogServiceMock = {
      categories: CLINICAL_CATALOG_CATEGORIES,
      items: itemsSignal.asReadonly(),
      activeCountByCategory,
      addItem: vi.fn(),
      reactivateItem: vi.fn(),
      updateLabel: vi.fn(),
      toggleFrequent: vi.fn(),
      toggleActive: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ClinicalCatalogsPageComponent],
      providers: [{ provide: ClinicalCatalogService, useValue: catalogServiceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(ClinicalCatalogsPageComponent);
    component = fixture.componentInstance as unknown as TestableCatalogsPage;
    fixture.detectChanges();
  });

  it('should create and filter items by default category antecedente', () => {
    expect(fixture.componentInstance).toBeTruthy();
    expect(component.selectedCategory()).toBe('antecedente');
    expect(component.categoryItems().length).toBe(2);
    expect(component.frequentCountInCategory()).toBe(1);
    expect(component.currentCategoryMeta().id).toBe('antecedente');
  });

  it('should filter category items by normalized searchQuery', () => {
    component.searchQuery.set('hipertension');
    expect(component.categoryItems().map((i) => i.id)).toEqual(['item-1']);
  });

  it('should switch category and reset search, feedback, and inline edit', () => {
    component.searchQuery.set('abc');
    component.createFeedback.set({ message: 'error' });
    component.startInlineEdit(sampleItems[0]);

    component.selectCategory('agravante');

    expect(component.selectedCategory()).toBe('agravante');
    expect(component.searchQuery()).toBe('');
    expect(component.createFeedback()).toBeNull();
    expect(component.editingItemId()).toBeNull();
    expect(component.categoryItems().map((i) => i.id)).toEqual(['item-3']);
  });

  it('should clear inputs when handleAddItem succeeds', () => {
    const okResult: AddCatalogItemResult = {
      ok: true,
      item: {
        id: 'item-4',
        category: 'antecedente',
        label: 'Asma',
        isFrequent: true,
        isActive: true,
      },
    };
    catalogServiceMock.addItem.mockReturnValue(okResult);
    component.newLabel.set('Asma');
    component.newIsFrequent.set(true);

    component.handleAddItem();

    expect(catalogServiceMock.addItem).toHaveBeenCalledWith('antecedente', 'Asma', true);
    expect(component.newLabel()).toBe('');
    expect(component.newIsFrequent()).toBe(false);
    expect(component.createFeedback()).toBeNull();
  });

  it('should display feedback for empty, duplicate_active, and duplicate_inactive results', () => {
    catalogServiceMock.addItem.mockReturnValue({ ok: false, reason: 'empty' });
    component.handleAddItem();
    expect(component.createFeedback()?.message).toContain('Escribe el nombre');

    catalogServiceMock.addItem.mockReturnValue({
      ok: false,
      reason: 'duplicate_active',
      existingItem: sampleItems[0],
    });
    component.handleAddItem();
    expect(component.createFeedback()?.message).toContain('ya existe y está activo');

    catalogServiceMock.addItem.mockReturnValue({
      ok: false,
      reason: 'duplicate_inactive',
      existingItem: sampleItems[1],
    });
    component.handleAddItem();
    expect(component.createFeedback()?.inactiveItemId).toBe('item-2');
  });

  it('should reactivate duplicate item and reset form fields', () => {
    component.newLabel.set('Diabetes mellitus');
    component.newIsFrequent.set(true);
    component.createFeedback.set({ message: 'inactivo', inactiveItemId: 'item-2' });

    component.reactivateDuplicate('item-2');

    expect(catalogServiceMock.reactivateItem).toHaveBeenCalledWith('item-2', true);
    expect(component.newLabel()).toBe('');
    expect(component.newIsFrequent()).toBe(false);
    expect(component.createFeedback()).toBeNull();
  });

  it('should handle inline edit start, error, save, and cancel', () => {
    component.startInlineEdit(sampleItems[0]);
    expect(component.editingItemId()).toBe('item-1');
    expect(component.editingLabel()).toBe('Hipertensión arterial');

    catalogServiceMock.updateLabel.mockReturnValue({ ok: false, error: 'Duplicado' });
    component.saveInlineEdit('item-1');
    expect(component.editError()).toBe('Duplicado');
    expect(component.editingItemId()).toBe('item-1');

    catalogServiceMock.updateLabel.mockReturnValue({ ok: true });
    component.editingLabel.set('HTA controlada');
    component.saveInlineEdit('item-1');
    expect(catalogServiceMock.updateLabel).toHaveBeenCalledWith('item-1', 'HTA controlada');
    expect(component.editingItemId()).toBeNull();
    expect(component.editError()).toBeNull();
  });
});
