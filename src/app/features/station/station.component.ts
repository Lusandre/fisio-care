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
  template: `
    <div class="space-y-5 pb-24 lg:pb-6">
      <!-- Top Header -->
      <div class="flex items-start justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">
            Estación de Atención (En Sala)
          </h1>
          <p class="text-sm text-slate-500">
            Control en tiempo real de camillas, terapias aplicadas y cierre rápido con WhatsApp
          </p>
        </div>

        <button
          type="button"
          (click)="handleReset()"
          class="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          @if (justReset()) {
            Demo reiniciada
          } @else {
            Reiniciar Demo
          }
        </button>
      </div>

      <!-- Mobile / Tablet Sticky Tabs (< 1024px) -->
      <div
        role="tablist"
        aria-label="Navegación de estación"
        class="sticky top-0 z-20 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white/95 p-1.5 shadow-xs backdrop-blur-xs lg:hidden"
      >
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="mobileTab() === 'stations'"
          (click)="mobileTab.set('stations')"
          [class]="
            mobileTab() === 'stations'
              ? 'bg-[#0F766E] text-white'
              : 'text-slate-600 hover:bg-slate-100'
          "
          class="min-h-11 rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
        >
          Camillas y Sala ({{ occupiedCount() }}/4)
        </button>
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="mobileTab() === 'attention'"
          (click)="mobileTab.set('attention')"
          [class]="
            mobileTab() === 'attention'
              ? 'bg-[#0F766E] text-white'
              : 'text-slate-600 hover:bg-slate-100'
          "
          class="min-h-11 rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
        >
          Atención Activa
        </button>
      </div>

      <!-- Main Responsive Split Layout: 35% Left / 65% Right on Desktop -->
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <!-- LEFT COLUMN (35% -> 4/12): Mapa de Camillas + Cola En Sala -->
        <aside
          [class.hidden]="mobileTab() !== 'stations'"
          class="space-y-5 lg:col-span-4 lg:block"
          aria-label="Mapa de camillas y cola en sala"
        >
          <!-- Mapa de 4 Estaciones -->
          <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold uppercase tracking-wide text-slate-700">
                Camillas y Estaciones
              </h2>
              <span class="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[#0F766E]">
                {{ occupiedCount() }} ocupadas
              </span>
            </div>

            <div class="space-y-3">
              @for (st of stationService.stations(); track st.id) {
                @let stPatient = stationService.getPatientById(st.patientId);
                @let isSelected = st.patientId && st.patientId === stationService.selectedPatientId();

                @if (st.status === 'Ocupada' && stPatient) {
                  <button
                    type="button"
                    (click)="openStationPatient(st.id)"
                    [class]="
                      isSelected
                        ? 'border-[#0F766E] bg-teal-50/70 ring-2 ring-[#0F766E]/20'
                        : 'border-slate-200 bg-white hover:border-teal-300'
                    "
                    class="w-full min-h-11 rounded-xl border p-3.5 text-left transition-all"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                        {{ st.name }}
                      </span>
                      <span
                        class="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 font-mono text-xs font-bold text-[#0F766E]"
                      >
                        <span class="size-1.5 animate-pulse rounded-full bg-[#0F766E]" aria-hidden="true"></span>
                        {{ stationService.formatElapsed(st.startedAtMs) }}
                      </span>
                    </div>

                    <p class="mt-1.5 text-sm font-bold text-slate-900">
                      {{ stPatient.fullName }}
                    </p>
                    <p class="mt-0.5 text-xs text-slate-600">
                      {{ stPatient.affectedZone }} · {{ st.therapistName }}
                    </p>
                  </button>
                } @else {
                  <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3.5">
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-bold uppercase tracking-wide text-slate-500">
                        {{ st.name }}
                      </span>
                      <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                        Libre
                      </span>
                    </div>

                    @if (assigningStationId() === st.id) {
                      <div class="mt-2.5 space-y-2">
                        @for (wp of stationService.waitingPatients(); track wp.id) {
                          <button
                            type="button"
                            (click)="assignToStation(wp.id, st.id)"
                            class="flex min-h-11 w-full items-center justify-between rounded-lg border border-teal-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-teal-50"
                          >
                            <span>{{ wp.fullName }} ({{ wp.affectedZone }})</span>
                            <span class="text-[#0F766E]">Asignar →</span>
                          </button>
                        } @empty {
                          <p class="text-xs text-slate-400">No hay pacientes esperando en sala.</p>
                        }
                        <button
                          type="button"
                          (click)="assigningStationId.set(null)"
                          class="text-xs font-medium text-slate-500 hover:underline"
                        >
                          Cancelar
                        </button>
                      </div>
                    } @else {
                      <button
                        type="button"
                        (click)="quickAssignClick(st.id)"
                        [disabled]="stationService.waitingPatients().length === 0"
                        class="mt-2.5 flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0F766E] hover:text-[#0F766E] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Asignar paciente en sala
                      </button>
                    }
                  </div>
                }
              }
            </div>
          </section>

          <!-- Cola de pacientes En Sala -->
          <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold uppercase tracking-wide text-slate-700">
                Cola en Sala de Espera
              </h2>
              <span class="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
                {{ stationService.waitingPatients().length }} en espera
              </span>
            </div>

            @for (wp of stationService.waitingPatients(); track wp.id) {
              <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p class="text-sm font-semibold text-slate-900">{{ wp.fullName }}</p>
                <p class="text-xs text-slate-600">
                  {{ wp.affectedZone }} · {{ wp.shortDiagnosis }}
                </p>

                @if (freeStations().length > 0) {
                  <div class="mt-2.5 flex flex-wrap gap-1.5">
                    @for (fs of freeStations(); track fs.id) {
                      <button
                        type="button"
                        (click)="assignToStation(wp.id, fs.id)"
                        class="min-h-11 rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-teal-50"
                      >
                        Pasar a {{ fs.shortLabel }}
                      </button>
                    }
                  </div>
                }
              </div>
            } @empty {
              <p class="py-4 text-center text-xs text-slate-400">
                No hay pacientes en sala de espera.
              </p>
            }
          </section>
        </aside>

        <!-- RIGHT COLUMN (65% -> 8/12): Panel Activo de Evolución -->
        <main
          [class.hidden]="mobileTab() !== 'attention'"
          class="space-y-5 lg:col-span-8 lg:block"
          aria-label="Panel activo de atención clínica"
        >
          @if (stationService.activePatient(); as patient) {
            @let draft = stationService.activeDraft()!;
            @let currentSt = stationService.activePatientStation();

            <!-- Cabecera del Paciente en Turno -->
            <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <div class="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <h2 class="text-xl font-bold text-slate-900">{{ patient.fullName }}</h2>
                    <span class="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {{ patient.age }} años
                    </span>
                    @if (patient.packageInfo; as pkg) {
                      <span class="rounded-full border border-teal-200 bg-teal-50 px-3 py-0.5 text-xs font-bold text-[#0F766E]">
                        Sesión {{ pkg.currentSession }} de {{ pkg.totalSessions }}
                      </span>
                    }
                  </div>
                  <p class="mt-1 text-sm text-slate-600">
                    <strong>Dx:</strong> {{ patient.shortDiagnosis }} ·
                    <span class="font-medium text-[#0F766E]">{{ patient.affectedZone }}</span>
                  </p>
                </div>

                <!-- Cambiar de camilla -->
                <div class="flex items-center gap-2">
                  <label for="move-station" class="text-xs font-semibold text-slate-500">
                    Camilla:
                  </label>
                  <select
                    id="move-station"
                    [ngModel]="currentSt?.id ?? ''"
                    (ngModelChange)="onMoveStation($event)"
                    class="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0F766E] focus:outline-none"
                  >
                    @if (currentSt) {
                      <option [value]="currentSt.id">{{ currentSt.name }} (Actual)</option>
                    }
                    @for (fs of freeStations(); track fs.id) {
                      <option [value]="fs.id">Mover a {{ fs.name }}</option>
                    }
                  </select>
                </div>
              </div>

              <!-- EVA 1-10 táctil con gradiente -->
              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Escala de Dolor EVA (1 al 10)
                  </span>
                  <span class="text-xs font-bold text-slate-800">
                    Nivel seleccionado: {{ draft.painScale }}/10
                  </span>
                </div>

                <div class="grid grid-cols-5 gap-2 sm:grid-cols-10">
                  @for (n of evaNumbers; track n) {
                    <button
                      type="button"
                      (click)="stationService.setPainScale(patient.id, n)"
                      [class]="evaButtonClass(n, draft.painScale === n)"
                      class="min-h-11 rounded-xl border text-sm font-bold transition-all"
                    >
                      {{ n }}
                    </button>
                  }
                </div>
              </div>

              <!-- Movilidad -->
              <div class="space-y-2">
                <span class="block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Nivel de Movilidad
                </span>
                <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  @for (lvl of mobilityLevels; track lvl) {
                    <button
                      type="button"
                      (click)="stationService.setMobilityLevel(patient.id, lvl)"
                      [class]="
                        draft.mobilityLevel === lvl
                          ? 'border-[#0F766E] bg-[#0F766E] text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      "
                      class="min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors"
                    >
                      {{ lvl }}
                    </button>
                  }
                </div>
              </div>

              <!-- Nota clínica breve -->
              <div>
                <label for="station-notes" class="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Nota Clínica de Evolución (Opcional)
                </label>
                <input
                  id="station-notes"
                  type="text"
                  [ngModel]="draft.clinicalNotes"
                  (ngModelChange)="stationService.setClinicalNotes(patient.id, $event)"
                  placeholder="Ej. Toleró bien la carga, disminución de espasmo al finalizar..."
                  class="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </section>

            <!-- Selector Rápido de Terapias (Chips de 1 Toque) -->
            <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-base font-bold text-slate-900">
                    Terapias, Equipos y Técnicas Aplicadas
                  </h3>
                  <p class="text-xs text-slate-500">
                    Toca para marcar múltiples opciones y registra zona o parámetros si aplica
                  </p>
                </div>

                @if (stationService.hasAdditionalTechSelected()) {
                  <span class="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
                    +$ Recargo Alta Tecnología
                  </span>
                }
              </div>

              @for (cat of therapyCategories; track cat) {
                @let options = optionsForCategory(cat);
                <div class="space-y-2.5">
                  <h4 class="text-xs font-bold uppercase tracking-wide text-slate-500">
                    {{ cat }}
                  </h4>

                  <div class="flex flex-wrap gap-2">
                    @for (opt of options; track opt.id) {
                      @let active = isTherapySelected(opt.id);
                      <button
                        type="button"
                        (click)="stationService.toggleTherapy(patient.id, opt)"
                        [class]="
                          active
                            ? 'border-[#0F766E] bg-[#0F766E] text-white shadow-xs'
                            : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-teal-300 hover:bg-teal-50/50'
                        "
                        class="inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors"
                      >
                        <span>{{ opt.name }}</span>
                        @if (opt.hasAdditionalCharge) {
                          <span
                            [class]="
                              active
                                ? 'bg-amber-300 text-amber-950'
                                : 'bg-amber-100 text-amber-800'
                            "
                            class="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                          >
                            +$ Adicional
                          </span>
                        }
                      </button>
                    }
                  </div>
                </div>
              }

              <!-- Detalle técnico desplegado para terapias activas -->
              @if (draft.appliedTherapies.length > 0) {
                <div class="space-y-2.5 border-t border-slate-200 pt-4">
                  <span class="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Detalle Técnico de Terapias Seleccionadas
                  </span>

                  @for (applied of draft.appliedTherapies; track applied.optionId) {
                    <div class="grid grid-cols-1 gap-2 rounded-xl border border-teal-200 bg-teal-50/40 p-3 sm:grid-cols-12 sm:items-center">
                      <div class="sm:col-span-4">
                        <p class="text-xs font-bold text-slate-900">{{ applied.name }}</p>
                      </div>
                      <div class="sm:col-span-3">
                        <input
                          type="text"
                          [ngModel]="applied.zone"
                          (ngModelChange)="
                            stationService.updateTherapyDetail(patient.id, applied.optionId, {
                              zone: $event,
                            })
                          "
                          placeholder="Zona"
                          aria-label="Zona aplicada"
                          class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>
                      <div class="sm:col-span-5">
                        <input
                          type="text"
                          [ngModel]="applied.parameters"
                          (ngModelChange)="
                            stationService.updateTherapyDetail(patient.id, applied.optionId, {
                              parameters: $event,
                            })
                          "
                          placeholder="Parámetros (ej. 2000 disparos / 2.5 bar)"
                          aria-label="Parámetros técnicos"
                          class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>
                    </div>
                  }
                </div>
              }
            </section>

            <!-- Rutina en Casa y Cierre -->
            <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h3 class="text-base font-bold text-slate-900">Rutina Rápida para la Casa</h3>
                <p class="text-xs text-slate-500">
                  Marca 2 a 4 ejercicios recomendados para enviar por WhatsApp al finalizar
                </p>
              </div>

              <div class="flex flex-wrap gap-2">
                @for (ex of stationService.exerciseCatalog; track ex.id) {
                  @let exActive = isExerciseSelected(ex.id);
                  <button
                    type="button"
                    (click)="stationService.toggleExercise(patient.id, ex)"
                    [class]="
                      exActive
                        ? 'border-[#0F766E] bg-teal-50 text-[#0F766E]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    "
                    class="min-h-11 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors"
                  >
                    @if (exActive) {
                      ✓
                    }
                    {{ ex.name }}
                  </button>
                }
              </div>

              @if (draft.homeExercises.length > 0) {
                <div class="space-y-2">
                  @for (item of draft.homeExercises; track item.exerciseId) {
                    <div class="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                      <span class="col-span-6 text-xs font-semibold text-slate-900">
                        {{ item.name }}
                      </span>
                      <div class="col-span-2">
                        <input
                          type="number"
                          min="1"
                          max="10"
                          [ngModel]="item.sets"
                          (ngModelChange)="
                            stationService.updateExercise(patient.id, item.exerciseId, {
                              sets: +$event,
                            })
                          "
                          aria-label="Series"
                          class="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs"
                        />
                      </div>
                      <div class="col-span-4">
                        <input
                          type="text"
                          [ngModel]="item.reps"
                          (ngModelChange)="
                            stationService.updateExercise(patient.id, item.exerciseId, {
                              reps: $event,
                            })
                          "
                          aria-label="Repeticiones"
                          class="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    </div>
                  }
                </div>
              }

              <!-- Desktop Finalizar Button -->
              <div class="hidden border-t border-slate-200 pt-4 lg:flex lg:items-center lg:justify-end">
                <button
                  type="button"
                  (click)="finalizeActiveSession()"
                  class="min-h-11 rounded-xl bg-[#0F766E] px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-teal-800"
                >
                  Finalizar Sesión y Enviar Rutina
                </button>
              </div>
            </section>
          } @else {
            <div class="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p class="text-base font-semibold text-slate-700">
                No hay ninguna camilla seleccionada en este momento
              </p>
              <p class="mt-1 text-xs text-slate-500">
                Selecciona una camilla ocupada o asigna un paciente en espera desde la columna izquierda.
              </p>
            </div>
          }
        </main>
      </div>
    </div>

    <!-- Mobile Fixed Bottom Action Bar (< 1024px) -->
    @if (stationService.activePatient() && mobileTab() === 'attention') {
      <div class="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-3 backdrop-blur-xs lg:hidden">
        <button
          type="button"
          (click)="finalizeActiveSession()"
          class="flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0F766E] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-800"
        >
          Finalizar Sesión y Enviar Rutina
        </button>
      </div>
    }

    <!-- Resumen Visual de Cierre + WhatsApp -->
    @if (stationService.lastCompletedSummary(); as summary) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="summary-title"
      >
        <div class="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
          <div class="flex items-start justify-between border-b border-slate-200 pb-3">
            <div>
              <span class="text-xs font-bold uppercase tracking-wide text-emerald-700">
                Sesión Finalizada
              </span>
              <h2 id="summary-title" class="text-lg font-bold text-slate-900">
                {{ summary.patientName }}
              </h2>
              <p class="text-xs text-slate-500">
                {{ summary.stationName }} liberada · Duración: {{ summary.durationFormatted }}
              </p>
            </div>
            <button
              type="button"
              (click)="stationService.dismissSummary()"
              class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              aria-label="Cerrar resumen"
            >
              ✕
            </button>
          </div>

          @if (summary.hasAdditionalTechCharge) {
            <div
              role="alert"
              class="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-semibold text-amber-950"
            >
              Aviso para Recepción / Caja: Se aplicó equipo de Alta Tecnología ({{
                summary.additionalTechNames.join(', ')
              }}). Cobrar recargo adicional.
            </div>
          }

          <div class="grid grid-cols-3 gap-2 text-center text-xs">
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <span class="block text-slate-500">Dolor EVA</span>
              <strong class="text-sm text-slate-900">{{ summary.painScale }}/10</strong>
            </div>
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <span class="block text-slate-500">Movilidad</span>
              <strong class="text-sm text-slate-900">{{ summary.mobilityLevel }}</strong>
            </div>
            <div class="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <span class="block text-slate-500">Paquete Rest.</span>
              <strong class="text-sm text-[#0F766E]">
                @if (summary.remainingPackageSessions !== null) {
                  {{ summary.remainingPackageSessions }}/{{ summary.totalPackageSessions }}
                } @else {
                  Particular
                }
              </strong>
            </div>
          </div>

          <div class="flex flex-col gap-2.5 pt-2 sm:flex-row">
            <a
              [href]="summary.whatsAppUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              Enviar Resumen por WhatsApp
            </a>
            <button
              type="button"
              (click)="stationService.dismissSummary()"
              class="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    }
  `,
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
