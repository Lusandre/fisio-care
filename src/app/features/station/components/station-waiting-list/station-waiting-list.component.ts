import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight, lucideClock, lucideUserCheck, lucideUsers } from '@ng-icons/lucide';
import { BrnSelectImports } from '@spartan-ng/brain/select';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { Station, StationId, WaitingRoomPatient } from '../../../../models/station.models';

@Component({
  selector: 'app-station-waiting-list',
  imports: [
    NgIcon,
    BrnSelectImports,
    HlmSelectImports,
    HlmButtonImports,
    HlmBadgeImports,
    HlmCardImports,
    HlmSpinner,
  ],
  providers: [provideIcons({ lucideUsers, lucideClock, lucideArrowRight, lucideUserCheck })],
  templateUrl: './station-waiting-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StationWaitingListComponent {
  readonly waitingPatients = input.required<WaitingRoomPatient[]>();
  readonly freeStations = input.required<Station[]>();
  readonly preferredBedId = input<StationId | null>(null);
  readonly isAdminView = input<boolean>(false);
  readonly therapistOptions = input<{ id: string; fullName: string }[]>([]);
  readonly selectedTherapistFilter = input<string>('all');
  readonly saving = input<boolean>(false);
  readonly assigningAppointmentId = input<string | null>(null);

  readonly therapistFilterChange = output<string>();
  readonly assignPatient = output<{ appointmentId: string; stationId: StationId }>();

  private readonly chosenBedByAppointment = signal<Record<string, StationId>>({});

  readonly defaultFreeStationId = computed<StationId | null>(() => {
    const preferred = this.preferredBedId();
    if (preferred && this.freeStations().some((s) => s.id === preferred)) {
      return preferred;
    }
    return this.freeStations()[0]?.id ?? null;
  });

  readonly therapistItemToString = (id: string): string => {
    if (id === 'all') return 'Todos los fisios';
    return this.therapistOptions().find((t) => t.id === id)?.fullName ?? 'Fisioterapeuta';
  };

  readonly stationItemToString = (id: StationId): string => {
    return this.freeStations().find((s) => s.id === id)?.shortLabel ?? id;
  };

  getSelectedBed(appointmentId: string | undefined): StationId | null {
    if (!appointmentId) return this.defaultFreeStationId();
    const chosen = this.chosenBedByAppointment()[appointmentId];
    if (chosen && this.freeStations().some((s) => s.id === chosen)) {
      return chosen;
    }
    return this.defaultFreeStationId();
  }

  onBedChange(appointmentId: string | undefined, stationId: StationId | null | undefined): void {
    if (!appointmentId || !stationId) return;
    this.chosenBedByAppointment.update((map) => ({
      ...map,
      [appointmentId]: stationId,
    }));
  }

  onTherapistChange(value: string | null | undefined): void {
    if (value) {
      this.therapistFilterChange.emit(value);
    }
  }

  onAssign(appointmentId: string | undefined): void {
    if (!appointmentId) return;
    const stationId = this.getSelectedBed(appointmentId);
    if (!stationId) return;
    this.assignPatient.emit({ appointmentId, stationId });
  }
}
