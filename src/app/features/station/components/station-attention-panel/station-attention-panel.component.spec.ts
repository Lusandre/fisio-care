import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { Subject } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  Station,
  StationSessionDraft,
  TherapyOption,
  WaitingRoomPatient,
} from '../../../../models/station.models';
import { TherapyTimerService } from '../../../../services/therapy-timer.service';
import { FinishSessionConfirmDialogResult } from '../finish-session-confirm-dialog/finish-session-confirm-dialog.component';
import { StationAttentionPanelComponent } from './station-attention-panel.component';

const MOCK_PATIENT: WaitingRoomPatient = {
  id: 'p1',
  fullName: 'María González',
  phone: '04141234567',
  shortDiagnosis: 'Tendinitis',
  affectedZone: 'Hombro Der.',
  assignedTherapist: 'Lcda. Ana',
  packageInfo: null,
  queueStatus: 'En camilla',
};

const MOCK_STATION: Station = {
  id: 'camilla-1',
  name: 'Camilla 1',
  shortLabel: 'C1',
  status: 'Ocupada',
  patientId: 'p1',
  appointmentId: 'a1',
  therapistId: 't1',
  therapistName: 'Lcda. Ana',
  startedAtMs: 1_000_000,
};

const MOCK_CATALOG: TherapyOption[] = [
  {
    id: 'tens',
    name: 'TENS',
    category: 'Agentes Físicos / Electroterapia',
    hasAdditionalCharge: false,
    defaultParamHint: '15 min',
  },
  {
    id: 'laser',
    name: 'Láser Alta Potencia',
    category: 'Alta Tecnología',
    hasAdditionalCharge: true,
    defaultParamHint: '8 min',
  },
];

describe('StationAttentionPanelComponent', () => {
  let fixture: ComponentFixture<StationAttentionPanelComponent>;
  let component: StationAttentionPanelComponent;
  let dialogClosed$: Subject<FinishSessionConfirmDialogResult | undefined>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    dialogClosed$ = new Subject<FinishSessionConfirmDialogResult | undefined>();
    dialogOpenMock = vi.fn().mockReturnValue({ closed$: dialogClosed$.asObservable() });

    await TestBed.configureTestingModule({
      imports: [StationAttentionPanelComponent],
      providers: [
        {
          provide: TherapyTimerService,
          useValue: {
            hasRunningTimersForPatient: vi.fn().mockReturnValue(false),
            getTimerForTherapy: vi.fn().mockReturnValue(null),
            formatRemaining: vi.fn().mockReturnValue('05:00'),
            cancelTimer: vi.fn(),
          },
        },
        {
          provide: HlmDialogService,
          useValue: { open: dialogOpenMock },
        },
      ],
    }).compileComponents();

    HTMLElement.prototype.scrollIntoView = vi.fn();
    fixture = TestBed.createComponent(StationAttentionPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('patient', MOCK_PATIENT);
    fixture.componentRef.setInput('station', MOCK_STATION);
    fixture.componentRef.setInput('draft', {
      patientId: 'p1',
      painScale: null,
      mobilityLevel: 'Moderada',
      clinicalNotes: '',
      appliedTherapies: [],
    } satisfies StationSessionDraft);
    fixture.componentRef.setInput('freeStations', []);
    fixture.componentRef.setInput('therapyCatalog', MOCK_CATALOG);
    fixture.componentRef.setInput('nowMs', 1_000_000 + 75 * 60_000);
    fixture.detectChanges();
  });

  it('should create, group therapies, and format elapsed time', () => {
    expect(component).toBeTruthy();
    expect(component.groupedTherapies()).toHaveLength(3);
    expect(component.groupedTherapies()[0].options).toHaveLength(1);
    expect(component.formatElapsed(1_000_000)).toBe('1h 15m');
    expect(component.formatElapsed(null)).toBe('0 min');
  });

  it('should set evaError when requesting finalize without painScale', () => {
    component.onRequestFinalize();
    expect(component.evaError()).toBe(true);
    expect(dialogOpenMock).not.toHaveBeenCalled();
  });

  it('should open confirm dialog and emit finalize when painScale is set', () => {
    const finalizeSpy = vi.fn();
    component.finalize.subscribe(finalizeSpy);

    fixture.componentRef.setInput('draft', {
      patientId: 'p1',
      painScale: 4,
      mobilityLevel: 'Funcional',
      clinicalNotes: 'Mejoría',
      appliedTherapies: [],
    } satisfies StationSessionDraft);
    fixture.detectChanges();

    component.onRequestFinalize();
    expect(component.evaError()).toBe(false);
    expect(dialogOpenMock).toHaveBeenCalledTimes(1);

    dialogClosed$.next({ confirmed: true });
    expect(finalizeSpy).toHaveBeenCalledTimes(1);
  });

  it('should handle release confirmation flow and move station', () => {
    const releaseSpy = vi.fn();
    const moveSpy = vi.fn();
    component.releaseStation.subscribe(releaseSpy);
    component.moveStation.subscribe(moveSpy);

    component.onRequestRelease();
    expect(component.confirmingRelease()).toBe(true);

    component.onCancelRelease();
    expect(component.confirmingRelease()).toBe(false);

    component.onConfirmRelease();
    expect(releaseSpy).toHaveBeenCalledTimes(1);

    component.onMoveStation('camilla-3');
    expect(moveSpy).toHaveBeenCalledWith('camilla-3');
    expect(component.moveSelectValue()).toBeNull();
  });
});
