import { Injectable, inject } from '@angular/core';
import { ClinicStateService } from './clinic-state.service';
import { MedicalHistoriesService } from './medical-histories.service';
import { PhysioStationService } from './physio-station.service';
import { UserManagementService } from './user-management.service';

@Injectable({
  providedIn: 'root',
})
export class DemoResetService {
  private readonly clinicState = inject(ClinicStateService);
  private readonly stationService = inject(PhysioStationService);
  private readonly userService = inject(UserManagementService);
  private readonly historiesService = inject(MedicalHistoriesService);

  /** Restaura todos los módulos de demostración a su estado inicial. */
  resetAll(): void {
    this.clinicState.resetDemoData();
    this.stationService.resetDemo();
    this.userService.resetDemoUsers();
    this.historiesService.resetDemoHistories();
  }
}
