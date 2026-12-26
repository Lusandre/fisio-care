import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppointmentStatus } from '../../models/clinic.models';
import { StatusBadgeComponent } from './status-badge.component';

describe('StatusBadgeComponent', () => {
  let fixture: ComponentFixture<StatusBadgeComponent>;
  let component: StatusBadgeComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StatusBadgeComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(StatusBadgeComponent);
    component = fixture.componentInstance;
  });

  it('should create with required status input', () => {
    fixture.componentRef.setInput('status', 'Pendiente');
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  const statusCases: readonly { status: AppointmentStatus; expectedClasses: string[] }[] = [
    { status: 'Pendiente', expectedClasses: ['bg-amber-50', 'text-amber-800', 'border-amber-200'] },
    { status: 'Confirmada', expectedClasses: ['bg-sky-50', 'text-sky-800', 'border-sky-200'] },
    { status: 'En sala', expectedClasses: ['bg-teal-50', 'text-teal-800', 'border-teal-200'] },
    {
      status: 'Completada',
      expectedClasses: ['bg-emerald-50', 'text-emerald-800', 'border-emerald-200'],
    },
    {
      status: 'Cancelada',
      expectedClasses: ['bg-slate-100', 'text-slate-600', 'border-slate-200'],
    },
    { status: 'No asistió', expectedClasses: ['bg-rose-50', 'text-rose-800', 'border-rose-200'] },
  ];

  for (const { status, expectedClasses } of statusCases) {
    it(`should render "${status}" with expected style classes`, () => {
      fixture.componentRef.setInput('status', status);
      fixture.detectChanges();

      const badge = (fixture.nativeElement as HTMLElement).querySelector('span');
      expect(badge).not.toBeNull();
      expect(badge?.textContent?.trim()).toBe(status);
      for (const cls of expectedClasses) {
        expect(badge?.classList.contains(cls)).toBe(true);
      }
    });
  }

  it('should update text and classes reactively when status input changes', () => {
    fixture.componentRef.setInput('status', 'Pendiente');
    fixture.detectChanges();

    const badge = (fixture.nativeElement as HTMLElement).querySelector('span');
    expect(badge?.classList.contains('bg-amber-50')).toBe(true);

    fixture.componentRef.setInput('status', 'Completada');
    fixture.detectChanges();

    expect(badge?.textContent?.trim()).toBe('Completada');
    expect(badge?.classList.contains('bg-emerald-50')).toBe(true);
    expect(badge?.classList.contains('bg-amber-50')).toBe(false);
  });
});
