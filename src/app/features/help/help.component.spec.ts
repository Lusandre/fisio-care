import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { HelpComponent } from './help.component';

describe('HelpComponent', () => {
  let fixture: ComponentFixture<HelpComponent>;
  let component: HelpComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HelpComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(HelpComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and show all 5 help guide sections by default', () => {
    expect(component).toBeTruthy();
    expect(component.filteredSections().length).toBe(5);
  });

  it('should filter sections by roleFilter', () => {
    component.roleFilter.set('recepcion');
    expect(component.filteredSections().map((s) => s.id)).toEqual(['agenda', 'caja']);

    component.roleFilter.set('fisioterapeuta');
    expect(component.filteredSections().map((s) => s.id)).toEqual(['estacion']);

    component.roleFilter.set('general');
    expect(component.filteredSections().map((s) => s.id)).toEqual([
      'pacientes',
      'presupuestos',
    ]);
  });

  it('should filter sections by searchQuery case-insensitively', () => {
    const event = { target: { value: 'CAMILLAS' } } as unknown as Event;
    component.onSearchInput(event);

    expect(component.searchQuery()).toBe('CAMILLAS');
    expect(component.filteredSections().map((s) => s.id)).toEqual(['estacion']);
  });

  it('should combine roleFilter and searchQuery', () => {
    component.roleFilter.set('recepcion');
    component.searchQuery.set('multimoneda');

    expect(component.filteredSections().map((s) => s.id)).toEqual(['caja']);
  });

  it('should return empty array when no section matches search', () => {
    component.searchQuery.set('termino-inexistente-xyz');
    expect(component.filteredSections()).toEqual([]);
  });

  it('should track missing images via onImageError', () => {
    expect(component.missingImages()['agenda']).toBeUndefined();

    component.onImageError('agenda');
    expect(component.missingImages()['agenda']).toBe(true);
  });
});
