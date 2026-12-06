import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MobilityLevel } from '../../models/clinic.models';
import {
  StationId,
  TherapyCategory,
  TherapyOption,
} from '../../models/station.models';
import { PhysioStationService } from '../../services/physio-station.service';

type MobileTab = 'stations' | 'attention';

const MOBILITY_LEVELS: MobilityLevel[] = [
  'Muy limitada',
  'Moderada',
  'Funcional',
  'Completa',
];

const THERAPY_CATEGORIES: TherapyCategory[] = [
  'Agentes Físicos / Electroterapia',
  'Alta Tecnología',
  'Terapia Manual y Vendajes',
];

const EVA_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

@Component({
  selector: 'app-station',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './station.component.html',
})
export class StationComponent {
  protected readonly stationService = inject(PhysioStationService);

  protected readonly mobileTab = signal<MobileTab>('attention');
  protected readonly assigningStationId = signal<StationId | null>(null);
  protected readonly justReset = signal(false);

  protected readonly evaNumbers = EVA_NUMBERS;
  protected readonly mobilityLevels = MOBILITY_LEVELS;
  protected readonly therapyCategories = THERAPY_CATEGORIES;

  protected readonly occupiedCount = computed(
    () => this.stationService.stations().filter((s) => s.status === 'Ocupada').length,
  );

  protected readonly freeStations = computed(() =>
    this.stationService.stations().filter((s) => s.status === 'Libre'),
  );

  protected optionsForCategory(category: TherapyCategory): TherapyOption[] {
    return this.stationService.therapyCatalog.filter((t) => t.category === category);
  }

  protected isTherapySelected(optionId: string): boolean {
    return (
      this.stationService
        .activeDraft()
        ?.appliedTherapies.some((t) => t.optionId === optionId) ?? false
    );
  }

  protected isExerciseSelected(exerciseId: string): boolean {
    return (
      this.stationService
        .activeDraft()
        ?.homeExercises.some((e) => e.exerciseId === exerciseId) ?? false
    );
  }

  protected openStationPatient(stationId: StationId): void {
    this.stationService.selectStation(stationId);
    this.mobileTab.set('attention');
  }

  protected quickAssignClick(stationId: StationId): void {
    const waiting = this.stationService.waitingPatients();
    if (waiting.length === 1) {
      this.assignToStation(waiting[0].id, stationId);
      return;
    }
    this.assigningStationId.set(stationId);
  }

  protected assignToStation(patientId: string, stationId: StationId): void {
    this.stationService.assignPatientToStation(patientId, stationId);
    this.assigningStationId.set(null);
    this.mobileTab.set('attention');
  }

  protected onMoveStation(stationId: string): void {
    if (!stationId) return;
    this.stationService.moveActivePatientToStation(stationId as StationId);
  }

  protected evaButtonClass(level: number, isSelected: boolean): string {
    if (level <= 3) {
      return isSelected
        ? 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-500/30'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100';
    }
    if (level <= 6) {
      return isSelected
        ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-500/30'
        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100';
    }
    return isSelected
      ? 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-500/30'
      : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100';
  }

  protected finalizeActiveSession(): void {
    const pid = this.stationService.selectedPatientId();
    if (!pid) return;
    this.stationService.finalizeSession(pid);
  }

  protected handleReset(): void {
    this.stationService.resetDemo();
    this.justReset.set(true);
    setTimeout(() => this.justReset.set(false), 2000);
  }
}
