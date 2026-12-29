import { Patient, PatientEpisode, SessionEvolution } from '../../../models/clinic.models';
import { formatClinicalTestResultSummary } from '../../../models/clinical-tests.models';
import {
  InitialEvaluationRecord,
  calculateAgeFromBirthDate,
  isPlusTherapy,
  isStepCompleted,
} from '../../initial-evaluation/initial-evaluation.models';
import { formatEsDate } from '../patients.utils';

export interface PatientAiExportInput {
  patient: Patient;
  histories: readonly InitialEvaluationRecord[];
  evolutions: readonly SessionEvolution[];
  episodes?: readonly PatientEpisode[];
  resolveTherapistName: (therapistId: string) => string;
  safetyAlerts: readonly string[];
  todayIso: string;
  omitSensitiveIds: boolean;
}

export function buildPatientClinicalExportText(input: PatientAiExportInput): string {
  const {
    patient,
    histories,
    evolutions,
    episodes = [],
    resolveTherapistName,
    safetyAlerts,
    todayIso,
    omitSensitiveIds,
  } = input;

  const sections: string[] = [];

  // 1. Datos generales del paciente
  const age = patient.birthDate ? calculateAgeFromBirthDate(patient.birthDate, todayIso) : 0;
  const patientLines: string[] = [
    '# EXPEDIENTE CLÍNICO · SOMOS FISIO',
    `- **Fecha de exportación:** ${formatEsDate(todayIso)}`,
    `- **Paciente:** ${patient.fullName}`,
  ];

  if (!omitSensitiveIds) {
    patientLines.push(
      `- **Cédula:** ${patient.isMinorWithoutId ? 'Menor sin C.I.' : patient.cedula}`,
    );
    if (patient.phone) {
      patientLines.push(`- **Teléfono:** ${patient.phone}`);
    }
  }
  if (age > 0) {
    patientLines.push(`- **Edad:** ${age} años`);
  }
  if (patient.dominantHand) {
    patientLines.push(`- **Mano dominante:** ${patient.dominantHand}`);
  }
  if (patient.occupation) {
    patientLines.push(`- **Ocupación:** ${patient.occupation}`);
  }
  if (patient.clinicalAssessment?.origin) {
    patientLines.push(`- **Origen:** ${patient.clinicalAssessment.origin}`);
  }
  if (patient.referredBy) {
    patientLines.push(`- **Referido por:** ${patient.referredBy}`);
  }
  if (safetyAlerts.length > 0) {
    patientLines.push(`- **Alertas clínicas de seguridad:** ${safetyAlerts.join(', ')}`);
  }
  if (patient.careStatus === 'discharged') {
    const disParts = ['De alta'];
    if (patient.dischargeReason) disParts.push(patient.dischargeReason);
    if (patient.dischargedAt) disParts.push(formatEsDate(patient.dischargedAt.slice(0, 10)));
    patientLines.push(`- **Estado de atención:** ${disParts.join(' · ')}`);
    if (patient.dischargeNotes?.trim()) {
      patientLines.push(`- **Nota de alta:** ${patient.dischargeNotes.trim()}`);
    }
  } else {
    patientLines.push(`- **Estado de atención:** En tratamiento activo`);
  }
  sections.push(patientLines.join('\n'));

  // 1.5 Episodios de atención (si hay más de uno o hay cierre registrado)
  if (episodes.length > 1 || episodes.some((e) => e.status === 'discharged')) {
    const epLines = ['## EPISODIOS DE ATENCIÓN'];
    const orderedEps = [...episodes].sort((a, b) => a.episodeNumber - b.episodeNumber);
    for (const ep of orderedEps) {
      const statusLabel =
        ep.status === 'discharged'
          ? `De alta${ep.dischargeReason ? ` (${ep.dischargeReason})` : ''}${ep.closedAt ? ` el ${formatEsDate(ep.closedAt)}` : ''}`
          : 'Activo';
      epLines.push(
        `- **Episodio #${ep.episodeNumber}** (${formatEsDate(ep.openedAt)}): ${ep.reason} — ${statusLabel}${ep.dischargeNotes ? ` · "${ep.dischargeNotes}"` : ''}`,
      );
    }
    sections.push(epLines.join('\n'));
  }

  // 2. Resumen cuantitativo de evolución
  const orderedEvs = [...evolutions].sort((a, b) => a.date.localeCompare(b.date));
  const latestHistory = histories[0] ?? null;
  const initialEva =
    latestHistory && isStepCompleted(latestHistory, 3) && latestHistory.evaIntensity !== null
      ? latestHistory.evaIntensity
      : orderedEvs.length > 0
        ? orderedEvs[0].painScale
        : null;
  const lastEv = orderedEvs.length > 0 ? orderedEvs[orderedEvs.length - 1] : null;

  const therapyCounts = new Map<string, { count: number; isPlus: boolean }>();
  for (const ev of orderedEvs) {
    for (const th of ev.appliedTherapies ?? []) {
      const current = therapyCounts.get(th.name);
      if (current) {
        current.count += 1;
      } else {
        therapyCounts.set(th.name, { count: 1, isPlus: th.hasAdditionalCharge });
      }
    }
  }

  const summaryLines: string[] = ['## RESUMEN CUANTITATIVO DEL TRATAMIENTO'];
  summaryLines.push(`- **Sesiones registradas:** ${orderedEvs.length}`);
  if (orderedEvs.length > 0) {
    const firstDate = orderedEvs[0].date;
    const lastDate = orderedEvs[orderedEvs.length - 1].date;
    summaryLines.push(
      `- **Periodo de atención:** ${formatEsDate(firstDate)} al ${formatEsDate(lastDate)}`,
    );
  }
  if (initialEva !== null && lastEv) {
    summaryLines.push(
      `- **Evolución del dolor (EVA):** ${initialEva}/10 (inicio) → ${lastEv.painScale}/10 (última sesión)`,
    );
  } else if (initialEva !== null) {
    summaryLines.push(`- **Dolor inicial (EVA):** ${initialEva}/10`);
  }
  if (lastEv) {
    summaryLines.push(`- **Movilidad en última sesión:** ${lastEv.mobilityLevel}`);
  }
  if (therapyCounts.size > 0) {
    const breakdown = Array.from(therapyCounts.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .map(([name, info]) => `${name}${info.isPlus ? ' (+Plus)' : ''}: ${info.count}x`)
      .join(' · ');
    summaryLines.push(`- **Modalidades aplicadas:** ${breakdown}`);
  }
  sections.push(summaryLines.join('\n'));

  // 3. Historias / Valoraciones iniciales
  if (histories.length > 0) {
    const historyBlocks: string[] = ['## VALORACIONES INICIALES / HISTORIAS CLÍNICAS'];
    for (const hist of histories) {
      const lines: string[] = [
        `### ${hist.historyNumber} (${formatEsDate(hist.admissionDate)})${hist.historyKind === 'hombro' ? ' · Historia de Hombro' : ''}${hist.status === 'en_progreso' ? ' [Borrador en progreso]' : ''}`,
      ];
      if (isStepCompleted(hist, 2)) {
        if (hist.medicalDiagnosis) lines.push(`- **DX Médico:** ${hist.medicalDiagnosis}`);
        if (hist.anamnesis) lines.push(`- **Anamnesis:** ${hist.anamnesis}`);
        if (hist.personalHistoryTags.length > 0 || hist.personalHistoryNotes) {
          lines.push(
            `- **Antecedentes personales:** ${[hist.personalHistoryTags.join(', '), hist.personalHistoryNotes].filter(Boolean).join(' — ')}`,
          );
        }
        if ((hist.previousTreatmentsTags?.length ?? 0) > 0 || hist.previousTreatmentsNotes) {
          lines.push(
            `- **Tratamientos previos:** ${[(hist.previousTreatmentsTags ?? []).join(', '), hist.previousTreatmentsNotes].filter(Boolean).join(' — ')}`,
          );
        }
        if (hist.pharmacologicalTags.length > 0 || hist.pharmacologicalNotes) {
          lines.push(
            `- **Medicación actual:** ${[hist.pharmacologicalTags.join(', '), hist.pharmacologicalNotes].filter(Boolean).join(' — ')}`,
          );
        }
      }
      if (isStepCompleted(hist, 3)) {
        if (hist.affectedZones.length > 0) {
          lines.push(`- **Zonas afectadas:** ${hist.affectedZones.join(', ')}`);
        }
        if (hist.evaIntensity !== null) {
          const meta = [hist.painDepth, hist.painPhase].filter(Boolean).join(', ');
          lines.push(`- **Dolor inicial (EVA):** ${hist.evaIntensity}/10${meta ? ` (${meta})` : ''}`);
        }
        if (hist.painTypes.length > 0) {
          lines.push(`- **Tipo de dolor:** ${hist.painTypes.join(', ')}`);
        }
        if (hist.functionalLimitations.length > 0) {
          lines.push(`- **Limitaciones funcionales:** ${hist.functionalLimitations.join(', ')}`);
        }
      }
      if (isStepCompleted(hist, 4)) {
        if (hist.paraclinicalTags.length > 0 || hist.paraclinicalNotes) {
          lines.push(
            `- **Paraclínicos:** ${[hist.paraclinicalTags.join(', '), hist.paraclinicalNotes].filter(Boolean).join(' — ')}`,
          );
        }
        if (hist.gaitPostureTags.length > 0 || hist.gaitPostureNotes) {
          lines.push(
            `- **Marcha y postura:** ${[hist.gaitPostureTags.join(', '), hist.gaitPostureNotes].filter(Boolean).join(' — ')}`,
          );
        }
        if (hist.amaMeasurements.length > 0) {
          const amaList = hist.amaMeasurements
            .map((m) => {
              const side = m.laterality ? ` (${m.laterality})` : '';
              const act = m.activeRom !== null && m.activeRom !== undefined ? `${m.activeRom}°` : '—';
              const pas = m.passiveRom !== null && m.passiveRom !== undefined ? `${m.passiveRom}°` : '—';
              return `${m.joint}${side}: Activo ${act}, Pasivo ${pas}, Daniels ${m.danielsStrength}/5${m.painOnMovement ? ', con dolor' : ''}`;
            })
            .join('; ');
          lines.push(`- **AMA y Fuerza (Daniels):** ${amaList}`);
        }
        if ((hist.palpationTags?.length ?? 0) > 0 || hist.palpationNotes) {
          lines.push(
            `- **Palpación:** ${[(hist.palpationTags ?? []).join(', '), hist.palpationNotes].filter(Boolean).join(' — ')}`,
          );
        }
        if ((hist.examResults?.length ?? 0) > 0) {
          const testsSummary = (hist.examResults ?? [])
            .map((r) => `${r.label}${r.laterality ? ` (${r.laterality})` : ''}: ${formatClinicalTestResultSummary(r)}`)
            .join('; ');
          lines.push(`- **Baterías clínicas:** ${testsSummary}`);
        }
        if (hist.specialTests.length > 0) {
          const freeTests = hist.specialTests
            .map((t) => `${t.name}${t.laterality ? ` (${t.laterality})` : ''}: ${t.result}`)
            .join('; ');
          lines.push(`- **Pruebas adicionales:** ${freeTests}`);
        }
        if (hist.neurologicalTags.length > 0 || hist.neurologicalNotes) {
          lines.push(
            `- **Pruebas neurológicas:** ${[hist.neurologicalTags.join(', '), hist.neurologicalNotes].filter(Boolean).join(' — ')}`,
          );
        }
      }
      if (isStepCompleted(hist, 5)) {
        if (hist.functionalDiagnosis) {
          lines.push(`- **Diagnóstico funcional:** ${hist.functionalDiagnosis}`);
        }
        if (hist.suggestedTherapies.length > 0) {
          const therapies = hist.suggestedTherapies
            .map((t) => (isPlusTherapy(t) ? `${t} (+Plus)` : t))
            .join(', ');
          lines.push(`- **Terapias sugeridas:** ${therapies}`);
        }
        if (hist.recommendedSessions !== null) {
          lines.push(`- **Sesiones recomendadas:** ${hist.recommendedSessions}`);
        }
      }
      historyBlocks.push(lines.join('\n'));
    }
    sections.push(historyBlocks.join('\n\n'));
  } else if (patient.clinicalAssessment?.medicalDiagnosis || patient.clinicalAssessment?.mainSymptom) {
    const basicLines = ['## DATOS CLÍNICOS DE INGRESO'];
    if (patient.clinicalAssessment.medicalDiagnosis) {
      basicLines.push(`- **DX Médico:** ${patient.clinicalAssessment.medicalDiagnosis}`);
    }
    if (patient.clinicalAssessment.mainSymptom) {
      basicLines.push(`- **Motivo principal:** ${patient.clinicalAssessment.mainSymptom}`);
    }
    sections.push(basicLines.join('\n'));
  }

  // 4. Evoluciones cronológicas en sala
  if (orderedEvs.length > 0) {
    const evBlocks: string[] = ['## EVOLUCIONES POR SESIÓN (ORDEN CRONOLÓGICO)'];
    orderedEvs.forEach((ev, idx) => {
      const therapist = resolveTherapistName(ev.therapistId);
      const therapiesText = (ev.appliedTherapies ?? [])
        .map((t) => {
          const details = [t.zone, t.parameters].filter(Boolean).join(' · ');
          return `${t.name}${t.hasAdditionalCharge ? ' (+Plus)' : ''}${details ? ` [${details}]` : ''}`;
        })
        .join(', ');

      const lines = [
        `### Sesión ${idx + 1} · ${formatEsDate(ev.date)} · ${therapist}`,
        `- **EVA:** ${ev.painScale}/10 · **Movilidad:** ${ev.mobilityLevel}`,
      ];
      if (therapiesText) {
        lines.push(`- **Tratamiento aplicado:** ${therapiesText}`);
      }
      if (ev.clinicalNotes?.trim()) {
        lines.push(`- **Notas clínicas:** ${ev.clinicalNotes.trim()}`);
      }
      evBlocks.push(lines.join('\n'));
    });
    sections.push(evBlocks.join('\n\n'));
  } else {
    sections.push('## EVOLUCIONES POR SESIÓN\nSin sesiones registradas en sala todavía.');
  }

  return sections.join('\n\n---\n\n');
}
