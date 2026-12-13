import { InjectionToken, inject } from '@angular/core';
import { MobilityLevel } from '../../models/clinic.models';
import { AppliedTherapy, Station, StationId } from '../../models/station.models';
import { SupabaseStationRepository } from './supabase/supabase-station.repository';

export class SessionAlreadyFinalizedError extends Error {
  constructor(message = 'Esta sesión ya fue registrada y finalizada.') {
    super(message);
    this.name = 'SessionAlreadyFinalizedError';
  }
}

export interface SaveStationEvolutionDto {
  appointmentId?: string;
  patientId: string;
  therapistId: string;
  painScale: number;
  mobilityLevel: MobilityLevel;
  clinicalNotes: string;
  appliedTherapies: AppliedTherapy[];
}

export interface FinalizeStationSessionDto extends SaveStationEvolutionDto {
  stationId: StationId;
}

export interface StationRepository {
  loadStations(): Promise<Station[]>;
  assignStation(
    stationId: StationId,
    payload: {
      patientId: string;
      appointmentId?: string;
      therapistId: string;
    },
  ): Promise<void>;
  releaseStation(stationId: StationId): Promise<void>;
  saveSessionEvolution(dto: SaveStationEvolutionDto): Promise<void>;
  finalizeSessionAtomic(
    dto: FinalizeStationSessionDto,
  ): Promise<{ evolutionId: string; packageDeducted: boolean }>;
}

export const STATION_REPOSITORY = new InjectionToken<StationRepository>(
  'STATION_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(SupabaseStationRepository),
  },
);
