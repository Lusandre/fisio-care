import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BodyMapSvgComponent } from './body-map-svg.component';

describe('BodyMapSvgComponent', () => {
  let fixture: ComponentFixture<BodyMapSvgComponent>;
  let component: BodyMapSvgComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BodyMapSvgComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(BodyMapSvgComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('selectedZones', []);
    fixture.detectChanges();
  });

  it('should create with anterior view by default', () => {
    expect(component).toBeTruthy();
    const internal = component as unknown as {
      view: () => string;
      currentRegions: () => { id: string }[];
    };
    expect(internal.view()).toBe('anterior');
    expect(internal.currentRegions().length).toBeGreaterThan(20);
    expect(internal.currentRegions().some((r) => r.id === 'Hombro Der.')).toBe(true);
  });

  it('should switch to posterior regions when view changes', () => {
    const internal = component as unknown as {
      view: { set: (v: 'anterior' | 'posterior') => void };
      currentRegions: () => { id: string }[];
    };
    internal.view.set('posterior');
    fixture.detectChanges();

    expect(internal.currentRegions().some((r) => r.id === 'Columna Lumbar')).toBe(true);
    expect(internal.currentRegions().some((r) => r.id === 'Hombro Der.')).toBe(false);
  });

  it('should correctly report selected zones via isSelected', () => {
    fixture.componentRef.setInput('selectedZones', ['Hombro Der.', 'Rodilla Izq.']);
    fixture.detectChanges();

    const internal = component as unknown as { isSelected: (id: string) => boolean };
    expect(internal.isSelected('Hombro Der.')).toBe(true);
    expect(internal.isSelected('Rodilla Izq.')).toBe(true);
    expect(internal.isSelected('Codo Der.')).toBe(false);
  });

  it('should emit toggleZone when a zone path is clicked', () => {
    const spy = vi.fn();
    component.toggleZone.subscribe(spy);

    const pathEl = fixture.nativeElement.querySelector('svg path') as SVGPathElement | null;
    expect(pathEl).toBeTruthy();
    pathEl?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(spy).toHaveBeenCalledTimes(1);
    expect(typeof spy.mock.calls[0][0]).toBe('string');
  });
});
