import { describe, expect, it } from 'vitest';
import { Patient, SessionEvolution } from '../../../models/clinic.models';
import { InitialEvaluationRecord } from '../../initial-evaluation/initial-evaluation.models';
import { buildPatientClinicalExportText } from './patient-ai-export.utils';

function makePatient(overrides: Partial<Patient> = {}): Patient {
  return {
    id: 'p-1',
    fullName: 'María Gómez',
    cedula: 'V-18.500.123',
    birthDate: '1990-06-15',
    phone: '+58 414 1234567',
    dominantHand: 'Diestro',
    occupation: 'Diseñadora',
    referredBy: 'Dr. Pérez',
    clinicalAssessment: {
      medicalDiagnosis: 'Lumbalgia mecánica',
      mainSymptom: 'Dolor lumbar bajo',
      origin: 'Traumático',
    },
    ...overrides,
  } as Patient;
}

function makeHistory(overrides: Partial<InitialEvaluationRecord> = {}): InitialEvaluationRecord {
  return {
    historyKind: 'general',
    status: 'completada',
    lastCompletedStep: 5,
    historyNumber: 'HC-001',
    admissionDate: '2026-12-01',
    fullName: 'María Gómez',
    cedulaPrefix: 'V-',
    cedulaNumber: '18.500.123',
    birthDate: '1990-06-15',
    age: 36,
    dominantHand: 'Diestro',
    occupation: 'Diseñadora',
    mobilePhone: '+58 414 1234567',
    address: 'Caracas',
    email: 'maria@example.com',
    referredBy: 'Dr. Pérez',
    medicalDiagnosis: 'Lumbalgia mecánica',
    personalHistoryTags: ['Alergias'],
    personalHistoryNotes: 'Penicilina',
    pharmacologicalTags: ['Ibuprofeno'],
    pharmacologicalNotes: '400mg',
    anamnesis: 'Dolor de 2 semanas',
    affectedZones: ['Zona lumbar'],
    evaIntensity: 8,
    painTypes: ['Sordo'],
    painDepth: 'Profundo',
    painPhase: 'Aguda',
    anomalousSensations: [],
    painBehaviorTags: [],
    painBehaviorNotes: '',
    interruptsSleep: false,
    sleepNotes: '',
    aggravatingFactors: [],
    mitigatingFactors: [],
    functionalLimitations: ['Caminar'],
    paraclinicalTags: ['RMN'],
    paraclinicalNotes: 'Protrusión L4-L5',
    gaitPostureTags: ['Antálgica'],
    gaitPostureNotes: '',
    amaMeasurements: [
      {
        joint: 'Flexión lumbar',
        laterality: 'Bilateral',
        activeRom: 60,
        passiveRom: 70,
        danielsStrength: 4,
        painOnMovement: true,
      },
    ],
    palpationTags: ['Contractura'],
    palpationNotes: 'Paravertebral',
    specialTests: [{ name: 'Lasègue', laterality: 'Derecha', result: 'Positivo (+)' }],
    examResults: [
      {
        testKey: 'lumbar_radic_1',
        label: 'Lasègue (SLR)',
        region: 'lumbar',
        category: 'Tensión Neural',
        kind: 'binary',
        rightValue: 'Positivo (+)',
      },
    ],
    neurologicalTags: ['ROT normal'],
    neurologicalNotes: '',
    functionalDiagnosis: 'Limitación de flexión lumbar',
    suggestedTherapies: ['Electroterapia', 'Ondas de Choque'],
    recommendedSessions: 10,
    ...overrides,
  };
}

describe('buildPatientClinicalExportText', () => {
  it('builds a complete markdown clinical export with sensitive IDs, histories, and sorted evolutions', () => {
    const evolutions: SessionEvolution[] = [
      {
        id: 'ev-2',
        patientId: 'p-1',
        therapistId: 't-1',
        date: '2026-12-10',
        painScale: 3,
        mobilityLevel: 'Funcional',
        mobilityNotes: '',
        clinicalNotes: 'Buena tolerancia',
        homeRoutine: [],
        appliedTherapies: [
          {
            optionId: 'ondas-choque',
            name: 'Ondas de Choque',
            hasAdditionalCharge: true,
            zone: 'Lumbar',
            parameters: '2000 disparos',
          },
        ],
      },
      {
        id: 'ev-1',
        patientId: 'p-1',
        therapistId: 't-1',
        date: '2026-12-03',
        painScale: 7,
        mobilityLevel: 'Muy limitada',
        mobilityNotes: '',
        clinicalNotes: 'Primera sesión',
        homeRoutine: [],
        appliedTherapies: [
          {
            optionId: 'tens',
            name: 'TENS',
            hasAdditionalCharge: false,
            zone: 'Lumbar',
            parameters: '100 Hz',
          },
        ],
      },
    ];

    const text = buildPatientClinicalExportText({
      patient: makePatient(),
      histories: [makeHistory()],
      evolutions,
      resolveTherapistName: () => 'Lcda. Ana Ruiz',
      safetyAlerts: ['Alergias'],
      todayIso: '2026-12-26',
      omitSensitiveIds: false,
    });

    expect(text).toContain('# EXPEDIENTE CLÍNICO · SOMOS FISIO');
    expect(text).toContain('V-18.500.123');
    expect(text).toContain('+58 414 1234567');
    expect(text).toContain('**Edad:** 36 años');
    expect(text).toContain('**Alertas clínicas de seguridad:** Alergias');
    expect(text).toContain('8/10 (inicio) → 3/10 (última sesión)');
    expect(text).toContain('Ondas de Choque (+Plus)');
    expect(text).toContain('### Sesión 1 · 03/12/2026 · Lcda. Ana Ruiz');
    expect(text).toContain('### Sesión 2 · 10/12/2026 · Lcda. Ana Ruiz');
  });

  it('omits cedula and phone when omitSensitiveIds is true and handles empty histories/evolutions', () => {
    const text = buildPatientClinicalExportText({
      patient: makePatient(),
      histories: [],
      evolutions: [],
      resolveTherapistName: () => 'Terapeuta',
      safetyAlerts: [],
      todayIso: '2026-12-26',
      omitSensitiveIds: true,
    });

    expect(text).not.toContain('V-18.500.123');
    expect(text).not.toContain('+58 414 1234567');
    expect(text).toContain('## DATOS CLÍNICOS DE INGRESO');
    expect(text).toContain('Sin sesiones registradas en sala todavía.');
  });
});
