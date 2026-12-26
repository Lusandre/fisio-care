import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { SessionEvolution } from '../../models/clinic.models';
import { PainChartComponent } from './pain-chart.component';

function makeEvolution(id: string, date: string, painScale: number): SessionEvolution {
  return {
    id,
    patientId: 'p1',
    therapistId: 't1',
    date,
    painScale,
    mobilityLevel: 'Moderada',
    mobilityNotes: '',
    clinicalNotes: '',
    homeRoutine: [],
  };
}

describe('PainChartComponent', () => {
  let fixture: ComponentFixture<PainChartComponent>;
  let component: PainChartComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PainChartComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PainChartComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('evolutions', []);
    fixture.detectChanges();
  });

  it('should create with empty evolutions and descriptive aria label', () => {
    const internal = component as unknown as {
      points: () => unknown[];
      polylinePoints: () => string;
      chartAriaLabel: () => string;
    };

    expect(component).toBeTruthy();
    expect(internal.points()).toEqual([]);
    expect(internal.polylinePoints()).toBe('');
    expect(internal.chartAriaLabel()).toContain('sin sesiones registradas');
  });

  it('should compute centered point for a single evolution', () => {
    fixture.componentRef.setInput('evolutions', [makeEvolution('e1', '2026-06-10', 8)]);
    fixture.detectChanges();

    const internal = component as unknown as {
      points: () => { x: number; y: number; pain: number; shortDate: string }[];
      chartAriaLabel: () => string;
    };

    const pts = internal.points();
    expect(pts).toHaveLength(1);
    expect(pts[0].x).toBe(220);
    expect(pts[0].shortDate).toBe('10/06');
    expect(internal.chartAriaLabel()).toContain('1 sesión');
  });

  it('should compute polyline coordinates and clamp pain values between 1 and 10', () => {
    fixture.componentRef.setInput('evolutions', [
      makeEvolution('e1', '2026-06-01', 10),
      makeEvolution('e2', '2026-06-08', 1),
    ]);
    fixture.detectChanges();

    const internal = component as unknown as {
      points: () => { x: number; y: number; pain: number }[];
      polylinePoints: () => string;
      yForPain: (pain: number) => number;
      chartAriaLabel: () => string;
    };

    const pts = internal.points();
    expect(pts[0].x).toBe(44);
    expect(pts[0].y).toBe(22);
    expect(pts[1].x).toBe(396);
    expect(pts[1].y).toBe(120);
    expect(internal.polylinePoints()).toBe('44,22 396,120');
    expect(internal.yForPain(0)).toBe(120);
    expect(internal.yForPain(15)).toBe(22);
    expect(internal.chartAriaLabel()).toContain('inicio 10/10');
    expect(internal.chartAriaLabel()).toContain('último 1/10');
  });
});
