import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBedDouble, lucideClock } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { Station, StationId } from '../../../../models/station.models';

@Component({
  selector: 'app-station-beds-bar',
  imports: [NgIcon, HlmBadgeImports],
  providers: [provideIcons({ lucideBedDouble, lucideClock })],
  templateUrl: './station-beds-bar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StationBedsBarComponent {
  readonly stations = input.required<Station[]>();
  readonly selectedStationId = input<StationId | null>(null);
  readonly patientNames = input<Record<string, string>>({});
  readonly hasWaitingPatients = input<boolean>(false);

  readonly selectBed = output<StationId>();

  getPatientFirstName(patientId: string | null): string {
    if (!patientId) return '';
    const full = this.patientNames()[patientId];
    if (!full) return 'Paciente';
    return full.trim().split(/\s+/)[0] || 'Paciente';
  }

  formatElapsed(startedAtMs: number | null): string {
    if (!startedAtMs) return '';
    const mins = Math.max(0, Math.floor((Date.now() - startedAtMs) / 60000));
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hours}h ${rem}m`;
  }
}
