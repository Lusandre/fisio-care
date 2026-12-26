import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBedDouble, lucideBellRing, lucideClock } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { Station, StationId } from '../../../../models/station.models';
import { TherapyTimerService } from '../../../../services/therapy-timer.service';

@Component({
  selector: 'app-station-beds-bar',
  imports: [NgIcon, HlmBadgeImports],
  providers: [provideIcons({ lucideBedDouble, lucideBellRing, lucideClock })],
  templateUrl: './station-beds-bar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StationBedsBarComponent {
  protected readonly timerService = inject(TherapyTimerService);

  readonly stations = input.required<Station[]>();
  readonly selectedStationId = input<StationId | null>(null);
  readonly preferredFreeBedId = input<StationId | null>(null);
  readonly patientNames = input<Record<string, string>>({});
  readonly nowMs = input.required<number>();

  readonly selectBed = output<StationId>();

  getPatientFirstName(patientId: string | null): string {
    if (!patientId) return '';
    const full = this.patientNames()[patientId];
    if (!full) return 'Paciente';
    return full.trim().split(/\s+/)[0] || 'Paciente';
  }

  formatElapsed(startedAtMs: number | null): string {
    if (!startedAtMs) return '';
    const mins = Math.max(0, Math.floor((this.nowMs() - startedAtMs) / 60000));
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hours}h ${rem}m`;
  }
}
