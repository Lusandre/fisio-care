import { Injectable, effect, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { MEDICAL_HISTORY_REPOSITORY } from '../core/repositories/medical-history.repository';
import { formatIsoDate } from '../shared/utils/date.utils';
import {
  HistoryKind,
  InitialEvaluationRecord,
} from '../features/initial-evaluation/initial-evaluation.models';
import { ClinicStateService } from './clinic-state.service';

const HISTORIES_STORAGE_KEY = 'fisio_medical_histories_v1';

function createInitialHistories(): InitialEvaluationRecord[] {
  const today = formatIsoDate(new Date());
  return [
    {
      historyNumber: 'HIST-2026-001',
      admissionDate: today,
      fullName: 'María Alejandra González',
      cedulaPrefix: 'V-',
      cedulaNumber: '19.482.310',
      birthDate: '1991-03-14',
      age: 35,
      dominantHand: 'Diestro',
      occupation: 'Contadora Pública',
      mobilePhone: '+58 414 555 1284',
      homePhone: '',
      address: 'Urb. El Rosal, Calle Guaicaipuro, Chacao',
      email: 'm.gonzalez@correo.com',
      referredBy: 'Dr. Carlos Navarro (Traumatología)',

      medicalDiagnosis: 'Post-operatorio reconstrucción LCA (4 semanas)',
      personalHistoryTags: ['Cirugías previas'],
      personalHistoryNotes: 'Plastia de LCA rodilla derecha hace 4 semanas.',
      pharmacologicalTags: ['Analgésicos'],
      pharmacologicalNotes: 'Acetaminofén 500mg SOS.',
      anamnesis:
        'Paciente acude a rehabilitación post-operatoria de rodilla derecha tras lesión deportiva en pádel. Presenta limitación para flexión > 95° y edema leve.',

      affectedZones: ['Rodilla Der.'],
      evaIntensity: 4,
      painTypes: ['Opresivo', 'Sordo'],
      painDepth: 'Profundo',
      painPhase: 'Aguda',
      anomalousSensations: [],
      painBehaviorTags: ['PM'],
      painBehaviorNotes: 'Aumenta al final del día tras caminar.',
      interruptsSleep: false,
      sleepNotes: '',
      aggravatingFactors: ['Marcha', 'Bipedestación'],
      aggravatingNotes: '',
      mitigatingFactors: ['Reposo', 'Frío'],
      mitigatingNotes: '',
      functionalLimitations: ['Caminar', 'Subir escaleras'],
      functionalLimitationsNotes: '',

      paraclinicalTags: ['RMN'],
      paraclinicalNotes: 'RMN pre-operatoria con rotura completa de LCA.',
      gaitPostureTags: ['Marcha antálgica'],
      gaitPostureNotes: 'Uso de una muleta para trayectos largos.',
      amaMeasurements: [
        {
          joint: 'Flexión Rodilla Der.',
          activeRom: 95,
          passiveRom: 105,
          danielsStrength: 3,
          painOnMovement: true,
        },
      ],
      palpationNotes: 'Edema leve periarticular, cicatriz limpia sin signos de infección.',
      specialTests: [{ name: 'Test de Lachman', result: 'Negativo (-)' }],
      neurologicalTags: ['Reflejos conservados', 'Sensibilidad conservada'],
      neurologicalNotes: '',
      functionalDiagnosis:
        'Limitación funcional de rodilla derecha en fase subaguda post-quirúrgica con déficit de flexión y fuerza de cuádriceps.',
      suggestedTherapies: ['Electroterapia', 'Ejercicio Terapéutico', 'Termoterapia / Crioterapia'],
      recommendedSessions: 10,
    },
    {
      historyNumber: 'HIST-2026-002',
      admissionDate: today,
      fullName: 'Andrea Valentina Torres',
      cedulaPrefix: 'V-',
      cedulaNumber: '24.891.045',
      birthDate: '1995-08-22',
      age: 31,
      dominantHand: 'Diestro',
      occupation: 'Diseñadora Gráfica',
      mobilePhone: '+58 424 555 7712',
      homePhone: '',
      address: 'Av. Bolívar Norte, Valencia',
      email: 'andrea.torres@correo.com',
      referredBy: 'Particular',

      medicalDiagnosis: 'Tendinopatía del supraespinoso',
      personalHistoryTags: [],
      personalHistoryNotes: '',
      pharmacologicalTags: ['AINEs'],
      pharmacologicalNotes: 'Ibuprofeno 400mg c/8h.',
      anamnesis:
        'Dolor progresivo en cara lateral del hombro derecho desde hace 3 semanas al elevar el brazo y dormir de lado.',

      affectedZones: ['Hombro Der.'],
      evaIntensity: 6,
      painTypes: ['Pinchazo'],
      painDepth: 'Profundo',
      painPhase: 'Aguda',
      anomalousSensations: [],
      painBehaviorTags: ['AM → PM'],
      painBehaviorNotes: '',
      interruptsSleep: true,
      sleepNotes: 'Despierta al acostarse sobre el hombro derecho.',
      aggravatingFactors: ['Esfuerzo físico'],
      aggravatingNotes: '',
      mitigatingFactors: ['Reposo', 'Frío'],
      mitigatingNotes: '',
      functionalLimitations: ['Levantar peso', 'Vestirse'],
      functionalLimitationsNotes: '',

      paraclinicalTags: ['Ecografía'],
      paraclinicalNotes: 'Tendinosis leve sin desgarro.',
      gaitPostureTags: ['Asimetría de hombros'],
      gaitPostureNotes: '',
      amaMeasurements: [
        {
          joint: 'Abducción Hombro Der.',
          activeRom: 110,
          passiveRom: 155,
          danielsStrength: 3,
          painOnMovement: true,
        },
      ],
      palpationNotes: 'Punto gatillo activo en supraespinoso y trapecio superior derecho.',
      specialTests: [{ name: 'Test de Neer', result: 'Positivo (+)' }],
      neurologicalTags: ['Reflejos conservados', 'Sensibilidad conservada'],
      neurologicalNotes: '',
      functionalDiagnosis:
        'Síndrome de pinzamiento subacromial derecho con arco doloroso y debilidad de manguito rotador.',
      suggestedTherapies: ['Ultrasonido', 'Terapia Manual', 'Kinesiotape'],
      recommendedSessions: 10,
    },
    {
      historyKind: 'general',
      historyNumber: 'HIST-2026-003',
      admissionDate: today,
      fullName: 'Lusandre Marcano',
      cedulaPrefix: 'V-',
      cedulaNumber: '28349644',
      birthDate: '2001-01-01',
      age: 25,
      dominantHand: 'Diestro',
      occupation: 'Paciente particular',
      mobilePhone: '+58 4143958194',
      homePhone: '',
      address: 'Puerto La Cruz, Edo. Anzoátegui',
      email: '',
      referredBy: 'Particular',
      medicalDiagnosis: '1) Cervicalgia',
      personalHistoryTags: [],
      personalHistoryNotes: '',
      pharmacologicalTags: [],
      pharmacologicalNotes: '',
      anamnesis:
        'Paciente masculino de 25 años que acude por dolor cervical persistente y rigidez muscular que limita la movilidad del cuello.',
      affectedZones: ['Cervical'],
      evaIntensity: 6,
      painTypes: ['Opresivo'],
      painDepth: 'Profundo',
      painPhase: 'Aguda',
      anomalousSensations: [],
      painBehaviorTags: ['PM'],
      painBehaviorNotes: 'Aumenta al mantener posturas prolongadas.',
      interruptsSleep: false,
      sleepNotes: '',
      aggravatingFactors: ['Postura prolongada'],
      aggravatingNotes: '',
      mitigatingFactors: ['Reposo', 'Calor'],
      mitigatingNotes: '',
      functionalLimitations: ['Rotación cervical'],
      functionalLimitationsNotes: '',
      paraclinicalTags: [],
      paraclinicalNotes: '',
      gaitPostureTags: ['Cabeza adelantada'],
      gaitPostureNotes: '',
      amaMeasurements: [
        {
          joint: 'Rotación Cervical Bilat.',
          activeRom: 55,
          passiveRom: 70,
          danielsStrength: 4,
          painOnMovement: true,
        },
      ],
      palpationNotes: 'Contractura en trapecio superior y musculatura paravertebral cervical.',
      specialTests: [{ name: 'Test de Spurling', result: 'Negativo (-)' }],
      neurologicalTags: ['Reflejos conservados', 'Sensibilidad conservada'],
      neurologicalNotes: '',
      functionalDiagnosis:
        'Cervicalgia mecánica con contractura paravertebral y restricción de movilidad cervical.',
      suggestedTherapies: [
        'Fisioterapia convencional',
        'Onda de Choque',
        'Tecarterapia Radiofrecuencia Selectiva',
      ],
      recommendedSessions: 15,
    },
  ];
}

@Injectable({
  providedIn: 'root',
})
export class MedicalHistoriesService {
  private readonly clinicState = inject(ClinicStateService);
  private readonly auth = inject(AuthService);
  private readonly repo = inject(MEDICAL_HISTORY_REPOSITORY, { optional: true });
  private readonly _histories = signal<InitialEvaluationRecord[]>(
    environment.useSupabase ? [] : this.loadInitial(),
  );

  readonly histories = this._histories.asReadonly();
  readonly loading = signal(false);

  private hydratedFromRemote = false;

  constructor() {
    effect(() => {
      if (environment.useSupabase && this.repo) {
        if (this.auth.user()) {
          if (!this.hydratedFromRemote) {
            this.hydratedFromRemote = true;
            void this.refreshFromRepository();
          }
        } else {
          this.hydratedFromRemote = false;
          this._histories.set([]);
        }
        return;
      }

      const snapshot = this._histories();
      try {
        localStorage.setItem(HISTORIES_STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignorar errores de almacenamiento
      }
    });
  }

  async refreshFromRepository(): Promise<void> {
    if (!this.repo) return;
    this.loading.set(true);
    try {
      const remote = await this.repo.loadAll();
      this._histories.set(remote);
    } catch {
      this.hydratedFromRemote = false;
    } finally {
      this.loading.set(false);
    }
  }

  private loadInitial(): InitialEvaluationRecord[] {
    const seeds = createInitialHistories();
    try {
      const raw = localStorage.getItem(HISTORIES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as InitialEvaluationRecord[];
        if (Array.isArray(parsed)) {
          const existingNumbers = new Set(parsed.map((h) => h.historyNumber));
          const missingSeeds = seeds.filter((s) => !existingNumbers.has(s.historyNumber));
          return [...parsed, ...missingSeeds];
        }
      }
    } catch {
      // Fallback
    }
    return seeds;
  }

  getNextHistoryNumber(kind: HistoryKind = 'general'): string {
    const year = new Date().getFullYear();
    const prefix = kind === 'hombro' ? 'HOMB' : 'HIST';
    const maxNum = this._histories()
      .filter((h) => h.historyNumber.startsWith(`${prefix}-`))
      .reduce((max, h) => {
        const parts = h.historyNumber.split('-');
        const n = Number(parts[parts.length - 1]);
        return Number.isFinite(n) && n > max ? n : max;
      }, 0);
    return `${prefix}-${year}-${String(maxNum + 1).padStart(3, '0')}`;
  }

  getHistoriesByCedula(cedulaWithPrefix: string): InitialEvaluationRecord[] {
    const normalized = this.normalizeCedula(cedulaWithPrefix);
    if (!normalized) return [];
    return this._histories().filter(
      (h) => this.normalizeCedula(`${h.cedulaPrefix}${h.cedulaNumber}`) === normalized,
    );
  }

  private normalizeCedula(raw: string): string {
    const clean = (raw ?? '').trim().toUpperCase();
    const match = /^(V-|E-)?(.*)$/.exec(clean);
    const prefix = match?.[1] ?? '';
    const digits = (match?.[2] ?? clean).replace(/\D/g, '');
    return digits ? `${prefix}${digits}` : '';
  }

  getHistoryByNumber(historyNumber: string): InitialEvaluationRecord | undefined {
    const target = historyNumber.trim().toUpperCase();
    return this._histories().find(
      (h) => h.historyNumber.trim().toUpperCase() === target,
    );
  }

  async upsertHistory(record: InitialEvaluationRecord): Promise<InitialEvaluationRecord> {
    const saved =
      environment.useSupabase && this.repo
        ? await this.repo.upsert(record)
        : record;

    this._histories.update((list) => {
      const exists = list.some((h) => h.historyNumber === saved.historyNumber);
      return exists
        ? list.map((h) => (h.historyNumber === saved.historyNumber ? saved : h))
        : [saved, ...list];
    });

    // Sincronizar paciente, filiación completa y diagnóstico con ClinicStateService (Agenda / Estación En Sala)
    this.clinicState.upsertPatientFromHistory({
      historyNumber: saved.historyNumber,
      fullName: saved.fullName,
      cedula: `${saved.cedulaPrefix}${saved.cedulaNumber}`,
      phone: saved.mobilePhone,
      homePhone: saved.homePhone,
      email: saved.email,
      birthDate: saved.birthDate,
      dominantHand: saved.dominantHand,
      occupation: saved.occupation,
      address: saved.address,
      referredBy: saved.referredBy,
      medicalDiagnosis: saved.medicalDiagnosis,
      mainSymptom: saved.anamnesis.slice(0, 140),
      affectedZoneLabels: saved.affectedZones,
    });

    return saved;
  }

  saveHistory(record: InitialEvaluationRecord, _isEdit: boolean): void {
    void this.upsertHistory(record);
  }

  resetDemoHistories(): void {
    try {
      localStorage.removeItem(HISTORIES_STORAGE_KEY);
    } catch {
      // Ignorar
    }
    this._histories.set(createInitialHistories());
  }
}
