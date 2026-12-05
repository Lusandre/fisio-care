import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import {
  AdmissionOrigin,
  AffectedZone,
  Laterality,
  Patient,
} from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { EvaluationSummaryModalComponent } from '../initial-evaluation/evaluation-summary-modal.component';
import { InitialEvaluationComponent } from '../initial-evaluation/initial-evaluation.component';
import { InitialEvaluationRecord } from '../initial-evaluation/initial-evaluation.models';
import { PainChartComponent } from './pain-chart.component';

type PatientTab = 'datos' | 'historias' | 'evolucion';
type ViewMode = 'detail' | 'create' | 'edit';

const LATERALITIES: Laterality[] = ['Izquierda', 'Derecha', 'Bilateral'];

@Component({
  selector: 'app-patients',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    PainChartComponent,
    InitialEvaluationComponent,
    EvaluationSummaryModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (viewMode() !== 'detail') {
      <app-initial-evaluation
        [initialRecord]="editingHistory()"
        [nextHistoryNumber]="historiesService.getNextHistoryNumber()"
        (saved)="onHistorySaved($event)"
        (cancelled)="closeWizard()"
      />
    } @else {
      <div class="space-y-6">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-slate-900">
              Pacientes e Historias Clínicas
            </h1>
            <p class="text-sm text-slate-500">
              Búsqueda instantánea, paquetes, historias médicas (evaluación inicial) y evolución
            </p>
          </div>

          @if (canManageHistories()) {
            <button
              type="button"
              (click)="openCreateHistory()"
              class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
            >
              <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Nueva Historia Clínica
            </button>
          }
        </div>

        <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <!-- Lista de pacientes + Buscador -->
          <section
            aria-label="Lista de pacientes"
            class="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4"
          >
            <div>
              <label for="patient-search" class="sr-only">Buscar por nombre o cédula</label>
              <div class="relative">
                <svg
                  class="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  id="patient-search"
                  type="search"
                  [ngModel]="searchQuery()"
                  (ngModelChange)="searchQuery.set($event)"
                  placeholder="Buscar por nombre o cédula (V-...)"
                  class="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div class="max-h-[34rem] space-y-1.5 overflow-y-auto pr-1">
              @for (patient of filteredPatients(); track patient.id) {
                <button
                  type="button"
                  (click)="selectPatient(patient.id)"
                  [class]="
                    selectedPatient().id === patient.id
                      ? 'border-[#0F766E] bg-teal-50/70'
                      : 'border-slate-200/70 bg-white hover:bg-slate-50'
                  "
                  class="w-full rounded-xl border p-3 text-left transition-colors"
                >
                  <div class="flex items-start justify-between gap-2">
                    <p class="text-sm font-semibold text-slate-900">{{ patient.fullName }}</p>
                    @if (patient.activePackage; as pkg) {
                      <span class="shrink-0 rounded-md bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E]">
                        {{ pkg.remainingSessions }}/{{ pkg.totalSessions }}
                      </span>
                    }
                  </div>
                  <p class="mt-0.5 text-xs text-slate-500">{{ patient.cedula }} · {{ patient.phone }}</p>
                </button>
              } @empty {
                <p class="py-8 text-center text-xs text-slate-400">
                  No se encontraron pacientes con "{{ searchQuery() }}".
                </p>
              }
            </div>
          </section>

          <!-- Ficha del Paciente -->
          <section
            aria-label="Ficha clínica del paciente"
            class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8"
          >
            @if (selectedPatient(); as patient) {
              <!-- Cabecera del paciente -->
              <div class="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 class="text-xl font-bold text-slate-900">{{ patient.fullName }}</h2>
                  <p class="text-xs text-slate-500">
                    {{ patient.cedula }} · {{ patient.phone }}
                    @if (patient.email) {
                      · {{ patient.email }}
                    }
                  </p>
                </div>
                <span
                  class="inline-flex w-fit items-center rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0F766E]"
                >
                  {{ patient.clinicalAssessment.origin }}
                </span>
              </div>

              <!-- Tabs -->
              <div role="tablist" class="mt-4 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeTab() === 'datos'"
                  (click)="activeTab.set('datos')"
                  [class]="tabClass('datos')"
                >
                  Datos y Paquetes
                </button>
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeTab() === 'historias'"
                  (click)="activeTab.set('historias')"
                  [class]="tabClass('historias')"
                >
                  Historias Médicas ({{ patientHistories().length }})
                </button>
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeTab() === 'evolucion'"
                  (click)="activeTab.set('evolucion')"
                  [class]="tabClass('evolucion')"
                >
                  Historial de Evolución ({{ patientEvolutions().length }})
                </button>
              </div>

              <!-- Tab 1: Datos y Paquetes -->
              @if (activeTab() === 'datos') {
                <div class="mt-5 space-y-5">
                  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                      <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Contacto del Paciente
                      </h3>
                      <dl class="mt-2 space-y-1.5 text-sm">
                        <div class="flex justify-between">
                          <dt class="text-slate-500">Cédula:</dt>
                          <dd class="font-medium text-slate-900">{{ patient.cedula }}</dd>
                        </div>
                        <div class="flex justify-between">
                          <dt class="text-slate-500">Teléfono:</dt>
                          <dd class="font-medium text-slate-900">{{ patient.phone }}</dd>
                        </div>
                        <div class="flex justify-between">
                          <dt class="text-slate-500">Correo:</dt>
                          <dd class="font-medium text-slate-900">{{ patient.email ?? 'No registrado' }}</dd>
                        </div>
                      </dl>
                    </div>

                    <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                      <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Contacto de Emergencia
                      </h3>
                      <dl class="mt-2 space-y-1.5 text-sm">
                        <div class="flex justify-between">
                          <dt class="text-slate-500">Familiar / Contacto:</dt>
                          <dd class="font-medium text-slate-900">{{ patient.emergencyContactName }}</dd>
                        </div>
                        <div class="flex justify-between">
                          <dt class="text-slate-500">Teléfono:</dt>
                          <dd class="font-medium text-slate-900">{{ patient.emergencyContactPhone }}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  <!-- Paquete activo -->
                  @if (patient.activePackage; as pkg) {
                    @let pct = (pkg.remainingSessions / pkg.totalSessions) * 100;
                    <div class="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/80 to-white p-5">
                      <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <span class="text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                            Paquete Activo
                          </span>
                          <h3 class="text-base font-bold text-slate-900">
                            {{ pkg.name }}: {{ pkg.remainingSessions }} de {{ pkg.totalSessions }} sesiones disponibles
                          </h3>
                        </div>
                        <span class="text-xs font-medium text-slate-500">
                          Adquirido: {{ pkg.purchasedAt }}
                        </span>
                      </div>

                      <div class="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-teal-100">
                        <div
                          class="h-full rounded-full bg-[#0F766E] transition-all duration-300"
                          [style.width.%]="pct"
                        ></div>
                      </div>
                    </div>
                  } @else {
                    <div class="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
                      <p class="text-sm font-medium text-slate-700">
                        Este paciente no tiene un paquete de sesiones activo.
                      </p>
                      <p class="mt-1 text-xs text-slate-500">
                        Puedes venderle un paquete de 10 sesiones desde el módulo de Caja Multimoneda.
                      </p>
                    </div>
                  }
                </div>
              }

              <!-- Tab 2: Historias Médicas + Valoración Rápida -->
              @if (activeTab() === 'historias') {
                <div class="mt-5 space-y-6">
                  <!-- Listado de Historias Clínicas (Evaluación Inicial) -->
                  <div class="space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 class="text-sm font-bold text-slate-900">
                          Historias Médicas Registradas
                        </h3>
                        <p class="text-xs text-slate-500">
                          Evaluaciones iniciales completas asociadas a {{ patient.fullName }}
                        </p>
                      </div>
                      @if (canManageHistories()) {
                        <button
                          type="button"
                          (click)="openCreateHistoryForPatient(patient)"
                          class="rounded-xl border border-[#0F766E] bg-teal-50 px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-teal-100"
                        >
                          + Registrar Historia
                        </button>
                      }
                    </div>

                    @for (hist of patientHistories(); track hist.historyNumber) {
                      <article class="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div class="space-y-1">
                          <div class="flex flex-wrap items-center gap-2">
                            <span class="rounded-md bg-[#0F766E] px-2 py-0.5 text-[11px] font-bold text-white">
                              {{ hist.historyNumber }}
                            </span>
                            <span class="text-xs font-medium text-slate-500">
                              Ingreso: {{ hist.admissionDate }}
                            </span>
                            <span class="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                              EVA {{ hist.evaIntensity }}/10
                            </span>
                          </div>
                          <p class="text-sm font-semibold text-slate-900">
                            {{ hist.medicalDiagnosis }}
                          </p>
                          <p class="text-xs text-slate-600">
                            <strong>Zonas:</strong> {{ hist.affectedZones.join(', ') }} ·
                            <strong>Plan:</strong> {{ hist.recommendedSessions }} sesiones
                          </p>
                        </div>

                        <div class="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            (click)="previewHistory.set(hist)"
                            class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Ver / Imprimir
                          </button>
                          @if (canManageHistories()) {
                            <button
                              type="button"
                              (click)="openEditHistory(hist)"
                              class="rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                              Editar
                            </button>
                          }
                        </div>
                      </article>
                    } @empty {
                      <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
                        <p class="text-xs font-medium text-slate-600">
                          Este paciente aún no tiene una Historia Médica completa registrada.
                        </p>
                        @if (canManageHistories()) {
                          <button
                            type="button"
                            (click)="openCreateHistoryForPatient(patient)"
                            class="mt-2 rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                          >
                            Registrar Evaluación Inicial
                          </button>
                        }
                      </div>
                    }
                  </div>

                  <!-- Antropometría / Valoración Rápida -->
                  <form
                    [formGroup]="assessmentForm"
                    (ngSubmit)="saveAssessment(patient)"
                    class="space-y-4 border-t border-slate-200 pt-5"
                  >
                    <h3 class="text-sm font-bold text-slate-900">
                      Resumen Antropométrico y Zonas Activas
                    </h3>

                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label for="val-weight" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Peso (kg)
                        </label>
                        <input
                          id="val-weight"
                          type="number"
                          step="0.1"
                          formControlName="weightKg"
                          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label for="val-height" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Altura (cm)
                        </label>
                        <input
                          id="val-height"
                          type="number"
                          formControlName="heightCm"
                          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>

                      <div class="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-2.5">
                        <span class="block text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
                          IMC Calculado
                        </span>
                        <div class="mt-0.5 flex items-baseline gap-2">
                          <span class="text-xl font-bold text-slate-900">{{ computedBmi().value }}</span>
                          <span class="text-xs font-medium text-teal-800">{{ computedBmi().label }}</span>
                        </div>
                      </div>
                    </div>

                    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label for="val-origin" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Origen de Ingreso
                        </label>
                        <select
                          id="val-origin"
                          formControlName="origin"
                          class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                        >
                          <option value="Remisión médica">Remisión médica</option>
                          <option value="Particular">Particular</option>
                        </select>
                      </div>

                      <div>
                        <label for="val-diag" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Diagnóstico Médico
                        </label>
                        <input
                          id="val-diag"
                          type="text"
                          formControlName="medicalDiagnosis"
                          class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label for="val-symptom" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Síntoma Principal
                      </label>
                      <textarea
                        id="val-symptom"
                        rows="2"
                        formControlName="mainSymptom"
                        class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                      ></textarea>
                    </div>

                    <div class="space-y-2">
                      <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Zonas Anatómicas y Lateralidad
                      </span>

                      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                        @for (zone of state.anatomicalZones; track zone.id) {
                          @let selected = findSelectedZone(zone.id);
                          <div
                            [class]="
                              selected
                                ? 'border-[#0F766E] bg-teal-50/70'
                                : 'border-slate-200 bg-white'
                            "
                            class="rounded-xl border p-2.5 transition-colors"
                          >
                            <button
                              type="button"
                              (click)="toggleZone(zone.id, zone.name)"
                              class="text-left text-xs font-semibold text-slate-800 hover:text-[#0F766E]"
                            >
                              @if (selected) {
                                ✓
                              }
                              {{ zone.name }}
                            </button>

                            @if (selected) {
                              <div class="mt-2 flex flex-wrap gap-1">
                                @for (lat of lateralities; track lat) {
                                  <button
                                    type="button"
                                    (click)="setZoneLaterality(zone.id, lat)"
                                    [class]="
                                      selected.laterality === lat
                                        ? 'bg-[#0F766E] text-white'
                                        : 'bg-white text-slate-600 border border-slate-200'
                                    "
                                    class="rounded-md px-2 py-0.5 text-[10px] font-medium"
                                  >
                                    {{ lat }}
                                  </button>
                                }
                              </div>
                            }
                          </div>
                        }
                      </div>
                    </div>

                    <div class="flex items-center justify-between border-t border-slate-200 pt-4">
                      @if (assessmentSaved()) {
                        <span class="text-xs font-semibold text-emerald-700">
                          Valoración rápida actualizada.
                        </span>
                      } @else {
                        <span class="text-xs text-slate-400">
                          Última actualización: {{ patient.clinicalAssessment.updatedAt }}
                        </span>
                      }

                      <button
                        type="submit"
                        [disabled]="assessmentForm.invalid"
                        class="rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        Guardar Valoración Rápida
                      </button>
                    </div>
                  </form>
                </div>
              }

              <!-- Tab 3: Historial de Evolución -->
              @if (activeTab() === 'evolucion') {
                <div class="mt-5 space-y-5">
                  <app-pain-chart [evolutions]="patientEvolutions()" />

                  <div class="space-y-3">
                    <h3 class="text-sm font-semibold text-slate-900">Línea de Tiempo Clínica</h3>

                    @for (ev of patientEvolutionsDesc(); track ev.id) {
                      @let therapist = state.getTherapistById(ev.therapistId);
                      <article class="relative rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div class="flex items-center gap-2">
                            <span class="rounded-md bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-800">
                              {{ ev.date }}
                            </span>
                            <span class="text-xs font-medium text-slate-600">
                              {{ therapist?.fullName ?? 'Fisioterapeuta' }}
                            </span>
                          </div>

                          <div class="flex items-center gap-2">
                            <span class="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-[#0F766E] border border-teal-200">
                              Movilidad: {{ ev.mobilityLevel }}
                            </span>
                            <span
                              [class]="
                                ev.painScale >= 7
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : ev.painScale >= 4
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              "
                              class="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                            >
                              EVA {{ ev.painScale }}/10
                            </span>
                          </div>
                        </div>

                        <p class="mt-2 text-sm text-slate-800">{{ ev.clinicalNotes }}</p>
                        @if (ev.mobilityNotes) {
                          <p class="mt-1 text-xs text-slate-500">
                            <strong>Movilidad:</strong> {{ ev.mobilityNotes }}
                          </p>
                        }
                        @if (ev.homeRoutine.length > 0) {
                          <div class="mt-2 flex flex-wrap gap-1.5">
                            @for (ex of ev.homeRoutine; track ex.exerciseId) {
                              <span class="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700">
                                {{ ex.name }} ({{ ex.sets }}×{{ ex.reps }})
                              </span>
                            }
                          </div>
                        }
                      </article>
                    } @empty {
                      <p class="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                        No hay evoluciones registradas para este paciente.
                      </p>
                    }
                  </div>
                </div>
              }
            }
          </section>
        </div>
      </div>
    }

    @if (previewHistory(); as preview) {
      <app-evaluation-summary-modal
        [record]="preview"
        (close)="previewHistory.set(null)"
      />
    }
  `,
})
export class PatientsComponent {
  protected readonly state = inject(ClinicStateService);
  protected readonly historiesService = inject(MedicalHistoriesService);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly lateralities = LATERALITIES;
  protected readonly searchQuery = signal('');
  protected readonly activeTab = signal<PatientTab>('datos');
  protected readonly viewMode = signal<ViewMode>('detail');
  protected readonly editingHistory = signal<InitialEvaluationRecord | null>(null);
  protected readonly previewHistory = signal<InitialEvaluationRecord | null>(null);
  protected readonly assessmentSaved = signal(false);
  protected readonly draftZones = signal<AffectedZone[]>([]);

  protected readonly canManageHistories = computed(() =>
    this.auth.hasAnyRole(['admin', 'fisioterapeuta', 'pasante']),
  );

  protected readonly assessmentForm = this.fb.nonNullable.group({
    weightKg: [70, [Validators.required, Validators.min(20), Validators.max(300)]],
    heightCm: [170, [Validators.required, Validators.min(80), Validators.max(240)]],
    origin: ['Particular' as AdmissionOrigin, Validators.required],
    medicalDiagnosis: ['', Validators.required],
    mainSymptom: ['', Validators.required],
  });

  private readonly formValueSignal = toSignal(this.assessmentForm.valueChanges, {
    initialValue: this.assessmentForm.getRawValue(),
  });

  protected readonly computedBmi = computed(() => {
    const val = this.formValueSignal();
    const weight = Number(val?.weightKg ?? 0);
    const heightM = Number(val?.heightCm ?? 0) / 100;
    if (weight <= 0 || heightM <= 0) {
      return { value: '—', label: '' };
    }
    const bmi = weight / (heightM * heightM);
    const rounded = bmi.toFixed(1);
    let label = 'Normal';
    if (bmi < 18.5) label = 'Bajo peso';
    else if (bmi >= 25 && bmi < 30) label = 'Sobrepeso';
    else if (bmi >= 30) label = 'Obesidad';
    return { value: rounded, label };
  });

  protected readonly filteredPatients = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.state.patients();
    return this.state
      .patients()
      .filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.cedula.toLowerCase().includes(q),
      );
  });

  protected readonly selectedPatient = computed(() => {
    const id = this.state.selectedPatientId();
    return this.state.getPatientById(id) ?? this.state.patients()[0] ?? null;
  });

  protected readonly patientHistories = computed(() => {
    const p = this.selectedPatient();
    if (!p) return [];
    return this.historiesService.getHistoriesByCedula(p.cedula);
  });

  protected readonly patientEvolutions = computed(() => {
    const pid = this.selectedPatient()?.id;
    if (!pid) return [];
    return this.state.evolutions().filter((e) => e.patientId === pid);
  });

  protected readonly patientEvolutionsDesc = computed(() =>
    [...this.patientEvolutions()].reverse(),
  );

  constructor() {
    effect(() => {
      const patient = this.selectedPatient();
      if (!patient) return;
      this.assessmentForm.patchValue(
        {
          weightKg: patient.clinicalAssessment.weightKg,
          heightCm: patient.clinicalAssessment.heightCm,
          origin: patient.clinicalAssessment.origin,
          medicalDiagnosis: patient.clinicalAssessment.medicalDiagnosis,
          mainSymptom: patient.clinicalAssessment.mainSymptom,
        },
        { emitEvent: true },
      );
      this.draftZones.set([...patient.clinicalAssessment.affectedZones]);
      this.assessmentSaved.set(false);
    });
  }

  protected selectPatient(id: string): void {
    this.state.selectedPatientId.set(id);
  }

  protected tabClass(tab: PatientTab): string {
    const isActive = this.activeTab() === tab;
    return isActive
      ? 'rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white'
      : 'rounded-lg bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200';
  }

  protected openCreateHistory(): void {
    this.editingHistory.set(null);
    this.viewMode.set('create');
  }

  protected openCreateHistoryForPatient(patient: Patient): void {
    const prefix = patient.cedula.startsWith('E-') ? 'E-' : 'V-';
    const num = patient.cedula.replace(/^(V-|E-)/i, '');
    this.editingHistory.set({
      historyNumber: this.historiesService.getNextHistoryNumber(),
      admissionDate: this.state.todayIso,
      fullName: patient.fullName,
      cedulaPrefix: prefix,
      cedulaNumber: num,
      birthDate: '',
      age: 0,
      dominantHand: 'Diestro',
      occupation: '',
      mobilePhone: patient.phone,
      homePhone: '',
      address: '',
      email: patient.email ?? '',
      referredBy: patient.clinicalAssessment.origin,
      medicalDiagnosis: patient.clinicalAssessment.medicalDiagnosis,
      personalHistoryTags: [],
      personalHistoryNotes: '',
      pharmacologicalTags: [],
      pharmacologicalNotes: '',
      anamnesis: patient.clinicalAssessment.mainSymptom,
      affectedZones: [],
      evaIntensity: 0,
      painTypes: [],
      painDepth: 'Profundo',
      painPhase: 'Aguda',
      anomalousSensations: [],
      painBehaviorTags: [],
      painBehaviorNotes: '',
      interruptsSleep: false,
      sleepNotes: '',
      aggravatingFactors: [],
      aggravatingNotes: '',
      mitigatingFactors: [],
      mitigatingNotes: '',
      functionalLimitations: [],
      functionalLimitationsNotes: '',
      paraclinicalTags: [],
      paraclinicalNotes: '',
      gaitPostureTags: [],
      gaitPostureNotes: '',
      amaMeasurements: [],
      palpationNotes: '',
      specialTests: [],
      neurologicalTags: [],
      neurologicalNotes: '',
      functionalDiagnosis: '',
      suggestedTherapies: [],
      recommendedSessions: 10,
    });
    this.viewMode.set('create');
  }

  protected openEditHistory(hist: InitialEvaluationRecord): void {
    this.editingHistory.set(hist);
    this.viewMode.set('edit');
  }

  protected closeWizard(): void {
    this.editingHistory.set(null);
    this.viewMode.set('detail');
  }

  protected onHistorySaved(record: InitialEvaluationRecord): void {
    const isEdit = this.viewMode() === 'edit';
    this.historiesService.saveHistory(record, isEdit);
    this.editingHistory.set(null);
    this.viewMode.set('detail');
    this.activeTab.set('historias');
  }

  protected findSelectedZone(zoneId: string): AffectedZone | undefined {
    return this.draftZones().find((z) => z.zoneId === zoneId);
  }

  protected toggleZone(zoneId: string, zoneName: string): void {
    this.draftZones.update((zones) => {
      const exists = zones.some((z) => z.zoneId === zoneId);
      if (exists) {
        return zones.filter((z) => z.zoneId !== zoneId);
      }
      return [...zones, { zoneId, zoneName, laterality: 'Derecha' }];
    });
  }

  protected setZoneLaterality(zoneId: string, laterality: Laterality): void {
    this.draftZones.update((zones) =>
      zones.map((z) => (z.zoneId === zoneId ? { ...z, laterality } : z)),
    );
  }

  protected saveAssessment(patient: Patient): void {
    if (this.assessmentForm.invalid) return;
    const raw = this.assessmentForm.getRawValue();
    this.state.updatePatientAssessment(patient.id, {
      weightKg: Number(raw.weightKg),
      heightCm: Number(raw.heightCm),
      origin: raw.origin,
      medicalDiagnosis: raw.medicalDiagnosis.trim(),
      mainSymptom: raw.mainSymptom.trim(),
      affectedZones: this.draftZones(),
      updatedAt: this.state.todayIso,
    });
    this.assessmentSaved.set(true);
    setTimeout(() => this.assessmentSaved.set(false), 2500);
  }
}
