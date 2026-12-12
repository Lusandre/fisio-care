import { Injectable, inject } from '@angular/core';
import { Station, StationId, StationStatus } from '../../../models/station.models';
import {
  FinalizeStationSessionDto,
  SaveStationEvolutionDto,
  SessionAlreadyFinalizedError,
  StationRepository,
} from '../station.repository';
import { SupabaseClientService } from './supabase-client.service';

@Injectable({
  providedIn: 'root',
})
export class SupabaseStationRepository implements StationRepository {
  private readonly supabase = inject(SupabaseClientService).client;

  async loadStations(): Promise<Station[]> {
    const { data: rows, error } = await this.supabase
      .from('stations')
      .select('id, name, short_label, status, patient_id, appointment_id, therapist_id, started_at')
      .order('id');

    if (error) throw new Error(error.message);

    const therapistIds = Array.from(
      new Set((rows ?? []).map((r) => r.therapist_id as string | null).filter(Boolean)),
    ) as string[];

    const therapistNameById = new Map<string, string>();
    if (therapistIds.length > 0) {
      const { data: profiles } = await this.supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', therapistIds);
      for (const prof of profiles ?? []) {
        therapistNameById.set(prof.id as string, prof.full_name as string);
      }
    }

    return (rows ?? []).map((row) => {
      const therapistId = (row.therapist_id as string | null) ?? null;
      const startedAt = row.started_at ? Date.parse(row.started_at as string) : null;
      return {
        id: row.id as StationId,
        name: row.name as string,
        shortLabel: row.short_label as string,
        status: row.status as StationStatus,
        patientId: (row.patient_id as string | null) ?? null,
        appointmentId: (row.appointment_id as string | null) ?? null,
        therapistId,
        therapistName: therapistId ? (therapistNameById.get(therapistId) ?? null) : null,
        startedAtMs: Number.isFinite(startedAt) ? startedAt : null,
      };
    });
  }

  async assignStation(
    stationId: StationId,
    payload: { patientId: string; appointmentId?: string; therapistId: string },
  ): Promise<void> {
    const { error } = await this.supabase
      .from('stations')
      .update({
        status: 'Ocupada',
        patient_id: payload.patientId,
        appointment_id: payload.appointmentId ?? null,
        therapist_id: payload.therapistId,
        started_at: new Date().toISOString(),
      })
      .eq('id', stationId);

    if (error) throw new Error(error.message);
  }

  async releaseStation(stationId: StationId): Promise<void> {
    const { error } = await this.supabase
      .from('stations')
      .update({
        status: 'Libre',
        patient_id: null,
        appointment_id: null,
        therapist_id: null,
        started_at: null,
      })
      .eq('id', stationId);

    if (error) throw new Error(error.message);
  }

  async saveSessionEvolution(dto: SaveStationEvolutionDto): Promise<void> {
    const { error } = await this.supabase.from('session_evolutions').insert({
      appointment_id: dto.appointmentId ?? null,
      patient_id: dto.patientId,
      therapist_id: dto.therapistId,
      pain_scale: dto.painScale,
      mobility_level: dto.mobilityLevel,
      mobility_notes: '',
      clinical_notes: dto.clinicalNotes.trim() || 'Sesión completada en sala.',
      applied_therapies: dto.appliedTherapies,
      home_routine: [],
    });

    if (error) throw new Error(error.message);
  }

  async finalizeSessionAtomic(
    dto: FinalizeStationSessionDto,
  ): Promise<{ evolutionId: string; packageDeducted: boolean }> {
    const { data, error } = await this.supabase.rpc('finalize_station_session_atomic', {
      p_station_id: dto.stationId,
      p_appointment_id: dto.appointmentId ?? null,
      p_patient_id: dto.patientId,
      p_therapist_id: dto.therapistId,
      p_pain_scale: dto.painScale,
      p_mobility_level: dto.mobilityLevel,
      p_clinical_notes: dto.clinicalNotes,
      p_applied_therapies: dto.appliedTherapies,
    });

    if (error) {
      const msg = error.message ?? '';
      if (error.code === '23505' || msg.includes('SESSION_ALREADY_FINALIZED')) {
        throw new SessionAlreadyFinalizedError(
          'Esta sesión ya fue registrada anteriormente.',
        );
      }
      throw new Error(msg || 'No se pudo finalizar la sesión.');
    }

    const row = (data ?? {}) as { evolution_id?: string; package_deducted?: boolean };
    return {
      evolutionId: row.evolution_id ?? '',
      packageDeducted: Boolean(row.package_deducted),
    };
  }
}
