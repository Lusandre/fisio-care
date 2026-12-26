import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClinicStateService } from './clinic-state.service';
import { DemoResetService } from './demo-reset.service';
import { MedicalHistoriesService } from './medical-histories.service';
import { PhysioStationService } from './physio-station.service';
import { UserManagementService } from './user-management.service';

describe('DemoResetService', () => {
  let service: DemoResetService;
  let clinicStateMock: { resetDemoData: ReturnType<typeof vi.fn> };
  let stationServiceMock: { resetDemo: ReturnType<typeof vi.fn> };
  let userServiceMock: { resetDemoUsers: ReturnType<typeof vi.fn> };
  let historiesServiceMock: { resetDemoHistories: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    clinicStateMock = { resetDemoData: vi.fn() };
    stationServiceMock = { resetDemo: vi.fn() };
    userServiceMock = { resetDemoUsers: vi.fn() };
    historiesServiceMock = { resetDemoHistories: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        DemoResetService,
        { provide: ClinicStateService, useValue: clinicStateMock },
        { provide: PhysioStationService, useValue: stationServiceMock },
        { provide: UserManagementService, useValue: userServiceMock },
        { provide: MedicalHistoriesService, useValue: historiesServiceMock },
      ],
    });

    service = TestBed.inject(DemoResetService);
  });

  it('delegates resetAll to all four domain services', () => {
    service.resetAll();

    expect(clinicStateMock.resetDemoData).toHaveBeenCalledTimes(1);
    expect(stationServiceMock.resetDemo).toHaveBeenCalledTimes(1);
    expect(userServiceMock.resetDemoUsers).toHaveBeenCalledTimes(1);
    expect(historiesServiceMock.resetDemoHistories).toHaveBeenCalledTimes(1);
  });
});
