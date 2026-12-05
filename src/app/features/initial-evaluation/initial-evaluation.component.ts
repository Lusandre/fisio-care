import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { formatIsoDate } from '../../data/mock-clinic.data';
import { BodyMapSvgComponent } from './body-map-svg.component';
import { EvaluationCatalogService } from './evaluation-catalog.service';
import { EvaluationSummaryModalComponent } from './evaluation-summary-modal.component';
import {
  AGGRAVATING_CHIPS,
  ANOMALOUS_SENSATION_CHIPS,
  CedulaPrefix,
  DIAGNOSIS_QUICK_CHIPS,
  DominantHand,
  FUNCTIONAL_LIMITATION_CHIPS,
  GAIT_POSTURE_CHIPS,
  InitialEvaluationRecord,
  MITIGATING_CHIPS,
  NEUROLOGICAL_CHIPS,
  PAIN_BEHAVIOR_CHIPS,
  PAIN_TYPE_CHIPS,
  PARACLINICAL_CHIPS,
  PERSONAL_HISTORY_CHIPS,
  PERSONAL_HISTORY_REQUIRES_DETAIL,
  PHARMACOLOGICAL_CHIPS,
  PainDepth,
  PainPhase,
  SUGGESTED_THERAPY_OPTIONS,
  calculateAgeFromBirthDate,
  formatCedulaThousands,
} from './initial-evaluation.models';

const EVA_SCALE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DANIELS_GRADES = [0, 1, 2, 3, 4, 5];
const DOMINANT_HANDS: DominantHand[] = ['Diestro', 'Zurdo', 'Ambidiestro'];

function notFutureDateValidator(todayIso: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '');
    if (!val) return null;
    return val > todayIso ? { futureDate: true } : null;
  };
}

function birthDateValidator(todayIso: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '');
    if (!val) return null;
    if (val > todayIso) return { futureDate: true };
    const age = calculateAgeFromBirthDate(val, todayIso);
    if (age < 0 || age > 110) return { invalidAge: true };
    return null;
  };
}

function cedulaDigitsValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const digits = String(control.value ?? '').replace(/\D/g, '');
    if (!digits) return null;
    return digits.length >= 6 && digits.length <= 9 ? null : { cedulaLength: true };
  };
}

function venezuelanMobileValidator(): ValidatorFn {
  const regex = /^(?:\+58[\s-]?)?(?:0)?(412|414|416|424|426)[\s-]?\d{7}$/;
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '').trim();
    if (!val) return null;
    return regex.test(val) ? null : { invalidVzlaMobile: true };
  };
}

function optionalHomePhoneValidator(): ValidatorFn {
  const regex = /^02\d{2}[\s-]?\d{7}$/;
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '').trim();
    if (!val) return null;
    return regex.test(val) ? null : { invalidHomePhone: true };
  };
}

@Component({
  selector: 'app-initial-evaluation',
  imports: [ReactiveFormsModule, BodyMapSvgComponent, EvaluationSummaryModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-6xl space-y-5 pb-24 md:pb-8">
      <!-- Header -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">
            @if (initialRecord(); as rec) {
              Editar Historia Clínica · {{ rec.historyNumber }}
            } @else {
              Nueva Historia Clínica
            }
          </h1>
          <p class="text-sm text-slate-500">
            Evaluación inicial fisioterapéutica en 4 pasos
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="loadMockPatient()"
            class="min-h-11 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-teal-100"
          >
            Autorellenar (Prueba)
          </button>
          <button
            type="button"
            (click)="cancelled.emit()"
            class="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            ← Volver al listado
          </button>
        </div>
      </div>

      <!-- Resumen persistente en Desktop (> 1024px) -->
      @if (step1Values().fullName) {
        <div class="hidden rounded-2xl border border-teal-200 bg-teal-50/50 px-5 py-3 lg:flex lg:items-center lg:justify-between">
          <div class="flex flex-wrap items-center gap-4 text-xs text-slate-700">
            <span class="font-bold text-[#0F766E]">{{ step1Form.controls.historyNumber.value }}</span>
            <span><strong>Paciente:</strong> {{ step1Values().fullName }}</span>
            @if (step1Values().cedulaNumber) {
              <span><strong>C.I.:</strong> {{ step1Values().cedulaPrefix }}{{ step1Values().cedulaNumber }}</span>
            }
            @if (computedAge() > 0) {
              <span><strong>Edad:</strong> {{ computedAge() }} años</span>
            }
            @if (step1Values().mobilePhone) {
              <span><strong>Tel:</strong> {{ step1Values().mobilePhone }}</span>
            }
          </div>
          <span class="text-xs font-semibold text-[#0F766E]">
            Paso {{ currentStep() }} de 4
          </span>
        </div>
      }

      <!-- Stepper Bar -->
      <nav aria-label="Progreso de evaluación" class="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
        <div class="flex items-center justify-between md:hidden">
          <span class="text-xs font-bold text-[#0F766E]">Paso {{ currentStep() }} de 4</span>
          <span class="text-xs font-semibold text-slate-700">{{ stepTitles[currentStep() - 1] }}</span>
        </div>
        <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 md:hidden">
          <div
            class="h-full rounded-full bg-[#0F766E] transition-all duration-200"
            [style.width.%]="(currentStep() / 4) * 100"
          ></div>
        </div>

        <ol class="hidden grid-cols-4 gap-2 md:grid">
          @for (title of stepTitles; track $index) {
            @let stepNum = $index + 1;
            <li>
              <button
                type="button"
                (click)="goToStep(stepNum)"
                [class]="
                  currentStep() === stepNum
                    ? 'border-[#0F766E] bg-teal-50 text-[#0F766E]'
                    : currentStep() > stepNum
                      ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-500'
                "
                class="flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors"
              >
                <span
                  [class]="
                    currentStep() === stepNum
                      ? 'bg-[#0F766E] text-white'
                      : currentStep() > stepNum
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                  "
                  class="flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                >
                  {{ stepNum }}
                </span>
                <span class="truncate">{{ title }}</span>
              </button>
            </li>
          }
        </ol>
      </nav>

      <!-- PASO 1: Filiación y Datos Personales -->
      @if (currentStep() === 1) {
        <section
          [formGroup]="step1Form"
          class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5"
        >
          <h2 class="text-lg font-bold text-slate-900">1. Filiación y Datos Personales</h2>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label for="ev-hist" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                N° Historia
              </label>
              <input
                id="ev-hist"
                type="text"
                formControlName="historyNumber"
                readonly
                class="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700"
              />
            </div>

            <div>
              <label for="ev-adm" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Fecha de Ingreso *
              </label>
              <input
                id="ev-adm"
                type="date"
                formControlName="admissionDate"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
              @if (showError(step1Form.controls.admissionDate)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Fecha requerida (no puede ser futura).
                </p>
              }
            </div>

            <div>
              <label for="ev-name" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Nombres y Apellidos *
              </label>
              <input
                id="ev-name"
                type="text"
                formControlName="fullName"
                placeholder="Ej. María Alejandra Pérez"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
              @if (showError(step1Form.controls.fullName)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Requerido (mínimo 3 letras, solo letras y espacios).
                </p>
              }
            </div>

            <!-- Cédula -->
            <div>
              <label for="ev-ci" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Cédula de Identidad *
              </label>
              <div class="flex gap-2">
                <select
                  formControlName="cedulaPrefix"
                  aria-label="Prefijo de cédula"
                  class="min-h-11 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="V-">V-</option>
                  <option value="E-">E-</option>
                </select>
                <input
                  id="ev-ci"
                  type="text"
                  inputmode="numeric"
                  formControlName="cedulaNumber"
                  (input)="onCedulaInput()"
                  placeholder="27.450.123"
                  class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              @if (showError(step1Form.controls.cedulaNumber)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Ingresa entre 6 y 9 dígitos numéricos.
                </p>
              }
            </div>

            <!-- Fecha Nacimiento + Edad -->
            <div>
              <label for="ev-birth" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Fecha de Nacimiento *
              </label>
              <div class="flex items-center gap-2">
                <input
                  id="ev-birth"
                  type="date"
                  formControlName="birthDate"
                  class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
                <span class="shrink-0 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs font-bold text-[#0F766E]">
                  {{ computedAge() }} años
                </span>
              </div>
              @if (showError(step1Form.controls.birthDate)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Fecha válida requerida (máx. 110 años, no futura).
                </p>
              }
            </div>

            <!-- Mano Dominante -->
            <div>
              <span class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Mano Dominante *
              </span>
              <div class="grid grid-cols-3 gap-1.5">
                @for (hand of dominantHands; track hand) {
                  <button
                    type="button"
                    (click)="step1Form.controls.dominantHand.setValue(hand)"
                    [class]="
                      step1Form.controls.dominantHand.value === hand
                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    "
                    class="min-h-11 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors"
                  >
                    {{ hand }}
                  </button>
                }
              </div>
            </div>

            <div>
              <label for="ev-occ" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Profesión / Oficio *
              </label>
              <input
                id="ev-occ"
                type="text"
                formControlName="occupation"
                placeholder="Ej. Ingeniero / Docente"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
              @if (showError(step1Form.controls.occupation)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Requerido (mínimo 2 caracteres).
                </p>
              }
            </div>

            <div>
              <label for="ev-mobile" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Teléfono Celular (+58) *
              </label>
              <input
                id="ev-mobile"
                type="tel"
                formControlName="mobilePhone"
                placeholder="+58 414-3958194"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
              @if (showError(step1Form.controls.mobilePhone)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Operadora válida (0412/0414/0416/0424/0426), ej. +58 414-3958194.
                </p>
              }
            </div>

            <div>
              <label for="ev-home-phone" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Teléfono Habitación (Opcional)
              </label>
              <input
                id="ev-home-phone"
                type="tel"
                formControlName="homePhone"
                placeholder="0212-5551234"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
              @if (showError(step1Form.controls.homePhone)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Formato nacional 02XX-XXXXXXX.
                </p>
              }
            </div>

            <div class="sm:col-span-2">
              <label for="ev-addr" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Dirección de Habitación *
              </label>
              <input
                id="ev-addr"
                type="text"
                formControlName="address"
                placeholder="Urb. / Sector, Calle, Municipio"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
              @if (showError(step1Form.controls.address)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Requerida (mínimo 5 caracteres).
                </p>
              }
            </div>

            <div>
              <label for="ev-email" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                E-mail (Opcional)
              </label>
              <input
                id="ev-email"
                type="email"
                formControlName="email"
                placeholder="correo@ejemplo.com"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
              @if (showError(step1Form.controls.email)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Ingresa un correo electrónico válido.
                </p>
              }
            </div>

            <div class="sm:col-span-2 lg:col-span-3 space-y-2">
              <label for="ev-ref" class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Referido por (Opcional)
              </label>
              <div class="flex flex-wrap gap-1.5">
                @for (doc of catalogService.referringDoctors(); track doc) {
                  <button
                    type="button"
                    (click)="step1Form.controls.referredBy.setValue(doc)"
                    [class]="chipClass(step1Form.controls.referredBy.value === doc)"
                    class="min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                  >
                    {{ doc }}
                  </button>
                }
              </div>
              <div class="flex flex-col gap-2 sm:flex-row">
                <input
                  id="ev-ref"
                  type="text"
                  formControlName="referredBy"
                  placeholder="Ej. Dr. Juan Mendoza (Traumatología) o Particular"
                  class="min-h-11 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
                @if (!catalogService.hasReferringDoctor(step1Form.controls.referredBy.value)) {
                  <button
                    type="button"
                    (click)="catalogService.addReferringDoctor(step1Form.controls.referredBy.value)"
                    class="min-h-11 shrink-0 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-teal-100"
                  >
                    + Guardar médico en catálogo
                  </button>
                }
              </div>
            </div>
          </div>
        </section>
      }

      <!-- PASO 2: Subjetivo -->
      @if (currentStep() === 2) {
        <section
          [formGroup]="step2Form"
          class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5"
        >
          <h2 class="text-lg font-bold text-slate-900">2. Subjetivo (Motivo y Anamnesis)</h2>

          <div>
            <label for="ev-dx" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              DX Médico / Motivo de Consulta *
            </label>
            <div class="mb-2 flex flex-wrap gap-1.5">
              @for (chip of catalogService.diagnoses(); track chip) {
                <button
                  type="button"
                  (click)="appendDiagnosisChip(chip)"
                  class="min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#0F766E] hover:bg-teal-50 hover:text-[#0F766E]"
                >
                  + {{ chip }}
                </button>
              }
            </div>
            <div class="flex flex-col gap-2 sm:flex-row">
              <input
                id="ev-dx"
                type="text"
                formControlName="medicalDiagnosis"
                placeholder="Ej. Lumbalgia mecánica aguda / Tendinitis del supraespinoso"
                class="min-h-11 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
              @if (!catalogService.hasDiagnosis(step2Form.controls.medicalDiagnosis.value)) {
                <button
                  type="button"
                  (click)="catalogService.addDiagnosis(step2Form.controls.medicalDiagnosis.value)"
                  class="min-h-11 shrink-0 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-teal-100"
                >
                  + Guardar motivo en catálogo
                </button>
              }
            </div>
            @if (showError(step2Form.controls.medicalDiagnosis)) {
              <p class="mt-1 text-xs font-medium text-rose-700">
                Requerido (mínimo 5 caracteres).
              </p>
            }
          </div>

          <!-- Antecedentes -->
          <div class="space-y-2">
            <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Antecedentes Personales / Familiares / Tratamientos Previos
            </span>
            <div class="flex flex-wrap gap-2">
              @for (item of personalHistoryChips; track item) {
                @let active = personalHistoryTags().includes(item);
                <button
                  type="button"
                  (click)="toggleSignalChip(personalHistoryTags, item)"
                  [class]="chipClass(active)"
                  class="min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors"
                >
                  {{ item }}
                </button>
              }
            </div>
            <textarea
              rows="2"
              formControlName="personalHistoryNotes"
              [placeholder]="
                requiresPersonalHistoryDetail()
                  ? 'Obligatorio: especifica alergias, cirugías o implantes marcados...'
                  : 'Detalle adicional de antecedentes (opcional)...'
              "
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            ></textarea>
            @if (step2Attempted() && requiresPersonalHistoryDetail() && !step2Form.controls.personalHistoryNotes.value.trim()) {
              <p class="text-xs font-medium text-rose-700">
                Debes especificar los detalles para Alergias, Cirugías previas o Marcapasos / Implantes.
              </p>
            }
          </div>

          <!-- Tratamiento Farmacológico -->
          <div class="space-y-2">
            <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Tratamiento Farmacológico Actual
            </span>
            <div class="flex flex-wrap gap-2">
              @for (med of pharmacologicalChips; track med) {
                @let active = pharmacologicalTags().includes(med);
                <button
                  type="button"
                  (click)="toggleSignalChip(pharmacologicalTags, med)"
                  [class]="chipClass(active)"
                  class="min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors"
                >
                  {{ med }}
                </button>
              }
            </div>
            <input
              type="text"
              formControlName="pharmacologicalNotes"
              placeholder="Dosis, frecuencia o nombre comercial (opcional)"
              aria-label="Detalle farmacológico"
              class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <!-- Anamnesis -->
          <div>
            <label for="ev-anam" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Anamnesis *
            </label>
            <textarea
              id="ev-anam"
              rows="4"
              formControlName="anamnesis"
              placeholder="Describe cómo inició la molestia, mecanismo de lesión, tiempo de evolución y tratamientos previos..."
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            ></textarea>
            @if (showError(step2Form.controls.anamnesis)) {
              <p class="mt-1 text-xs font-medium text-rose-700">
                Requerida (mínimo 15 caracteres).
              </p>
            }
          </div>
        </section>
      }

      <!-- PASO 3: Mapa Corporal y Semiología del Dolor -->
      @if (currentStep() === 3) {
        <div class="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-start">
          <!-- Izquierda (Tablet/Desktop): Silueta SVG fija -->
          <div class="md:sticky md:top-4 md:col-span-5">
            <app-body-map-svg
              [selectedZones]="affectedZones()"
              (toggleZone)="toggleAffectedZone($event)"
            />
            @if (step3Attempted() && affectedZones().length === 0) {
              <p role="alert" class="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                Debes marcar al menos 1 zona afectada en el mapa corporal.
              </p>
            }
          </div>

          <!-- Derecha: Semiología del Dolor -->
          <section
            [formGroup]="step3Form"
            class="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs md:col-span-7"
          >
            <h2 class="text-lg font-bold text-slate-900">3. Semiología del Dolor</h2>

            <!-- EVA 0-10 -->
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Intensidad (Escala EVA 0–10) *
                </span>
                @if (evaIntensity() !== null) {
                  <span class="text-xs font-bold text-slate-900">
                    Seleccionado: {{ evaIntensity() }} / 10
                  </span>
                }
              </div>
              <div class="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
                @for (n of evaScale; track n) {
                  <button
                    type="button"
                    (click)="evaIntensity.set(n)"
                    [class]="evaButtonClass(n, evaIntensity() === n)"
                    class="min-h-11 rounded-xl border text-sm font-bold transition-all"
                  >
                    {{ n }}
                  </button>
                }
              </div>
              @if (step3Attempted() && evaIntensity() === null) {
                <p class="text-xs font-medium text-rose-700">
                  Selecciona un valor en la escala EVA (0–10).
                </p>
              }
            </div>

            <!-- Profundidad y Fase -->
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span class="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Profundidad
                </span>
                <div class="grid grid-cols-2 gap-1.5">
                  @for (d of ['Superficial', 'Profundo']; track d) {
                    <button
                      type="button"
                      (click)="painDepth.set($any(d))"
                      [class]="chipClass(painDepth() === d)"
                      class="min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold"
                    >
                      {{ d }}
                    </button>
                  }
                </div>
              </div>

              <div>
                <span class="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Fase del Dolor
                </span>
                <div class="grid grid-cols-2 gap-1.5">
                  @for (ph of ['Aguda', 'Crónica']; track ph) {
                    <button
                      type="button"
                      (click)="painPhase.set($any(ph))"
                      [class]="chipClass(painPhase() === ph)"
                      class="min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold"
                    >
                      {{ ph }}
                    </button>
                  }
                </div>
              </div>
            </div>

            <!-- Tipo de Dolor -->
            <div class="space-y-1.5">
              <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Tipo de Dolor
              </span>
              <div class="flex flex-wrap gap-1.5">
                @for (t of painTypeChips; track t) {
                  <button
                    type="button"
                    (click)="toggleSignalChip(painTypes, t)"
                    [class]="chipClass(painTypes().includes(t))"
                    class="min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                  >
                    {{ t }}
                  </button>
                }
              </div>
            </div>

            <!-- Sensaciones Anómalas -->
            <div class="space-y-1.5">
              <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Sensaciones Anómalas
              </span>
              <div class="flex flex-wrap gap-1.5">
                @for (s of anomalousChips; track s) {
                  <button
                    type="button"
                    (click)="toggleSignalChip(anomalousSensations, s)"
                    [class]="chipClass(anomalousSensations().includes(s))"
                    class="min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                  >
                    {{ s }}
                  </button>
                }
              </div>
            </div>

            <!-- Comportamiento -->
            <div class="space-y-1.5">
              <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Comportamiento del Dolor
              </span>
              <div class="flex flex-wrap gap-1.5">
                @for (b of painBehaviorChips; track b) {
                  <button
                    type="button"
                    (click)="toggleSignalChip(painBehaviorTags, b)"
                    [class]="chipClass(painBehaviorTags().includes(b))"
                    class="min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                  >
                    {{ b }}
                  </button>
                }
              </div>
              <input
                type="text"
                formControlName="painBehaviorNotes"
                placeholder="Notas cortas de comportamiento (ej. empeora al final de la tarde)"
                aria-label="Notas de comportamiento del dolor"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <!-- Noche / Sueño -->
            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold text-slate-800">
                  Noche / Sueño: ¿Interrumpe el sueño?
                </span>
                <div class="flex gap-1.5">
                  <button
                    type="button"
                    (click)="interruptsSleep.set(false)"
                    [class]="chipClass(!interruptsSleep())"
                    class="min-h-11 rounded-lg border px-3 py-1 text-xs font-semibold"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    (click)="interruptsSleep.set(true)"
                    [class]="chipClass(interruptsSleep())"
                    class="min-h-11 rounded-lg border px-3 py-1 text-xs font-semibold"
                  >
                    Sí
                  </button>
                </div>
              </div>
              @if (interruptsSleep()) {
                <input
                  type="text"
                  formControlName="sleepNotes"
                  placeholder="Especifica en qué postura o momento despierta al paciente *"
                  class="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#0F766E] focus:outline-none"
                />
                @if (step3Attempted() && !step3Form.controls.sleepNotes.value.trim()) {
                  <p class="text-xs font-medium text-rose-700">
                    Especifica cómo interrumpe el sueño.
                  </p>
                }
              }
            </div>

            <!-- Agravantes y Mitigantes -->
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div class="space-y-1.5">
                <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Agravantes
                </span>
                <div class="flex flex-wrap gap-1.5">
                  @for (ag of aggravatingChips; track ag) {
                    <button
                      type="button"
                      (click)="toggleSignalChip(aggravatingFactors, ag)"
                      [class]="chipClass(aggravatingFactors().includes(ag))"
                      class="min-h-11 rounded-xl border px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {{ ag }}
                    </button>
                  }
                </div>
                <input
                  type="text"
                  formControlName="aggravatingNotes"
                  placeholder="Otro agravante..."
                  aria-label="Otro agravante"
                  class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div class="space-y-1.5">
                <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Mitigantes
                </span>
                <div class="flex flex-wrap gap-1.5">
                  @for (mt of mitigatingChips; track mt) {
                    <button
                      type="button"
                      (click)="toggleSignalChip(mitigatingFactors, mt)"
                      [class]="chipClass(mitigatingFactors().includes(mt))"
                      class="min-h-11 rounded-xl border px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {{ mt }}
                    </button>
                  }
                </div>
                <input
                  type="text"
                  formControlName="mitigatingNotes"
                  placeholder="Otro mitigante..."
                  aria-label="Otro mitigante"
                  class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <!-- Limitaciones Funcionales -->
            <div class="space-y-1.5">
              <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Limitaciones Funcionales
              </span>
              <div class="flex flex-wrap gap-1.5">
                @for (lim of limitationChips; track lim) {
                  <button
                    type="button"
                    (click)="toggleSignalChip(functionalLimitations, lim)"
                    [class]="chipClass(functionalLimitations().includes(lim))"
                    class="min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                  >
                    {{ lim }}
                  </button>
                }
              </div>
              <input
                type="text"
                formControlName="functionalLimitationsNotes"
                placeholder="Detalle funcional adicional..."
                aria-label="Detalle de limitaciones funcionales"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </section>
        </div>
      }

      <!-- PASO 4: Objetivo, Evaluación Funcional y Plan -->
      @if (currentStep() === 4) {
        <section
          [formGroup]="step4Form"
          class="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-6"
        >
          <div class="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 class="text-lg font-bold text-slate-900">
              4. Objetivo, Evaluación Funcional y Plan
            </h2>
            <button
              type="button"
              (click)="autocompleteNormalFindings()"
              class="min-h-11 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-teal-100"
            >
              Autocompletar hallazgos normales
            </button>
          </div>

          <!-- Paraclínicos -->
          <div class="space-y-2">
            <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Pruebas / Estudios Paraclínicos
            </span>
            <div class="flex flex-wrap gap-1.5">
              @for (p of paraclinicalChips; track p) {
                <button
                  type="button"
                  (click)="toggleSignalChip(paraclinicalTags, p)"
                  [class]="chipClass(paraclinicalTags().includes(p))"
                  class="min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                >
                  {{ p }}
                </button>
              }
            </div>
            <input
              type="text"
              formControlName="paraclinicalNotes"
              placeholder="Descripción de hallazgos relevantes en estudios..."
              aria-label="Hallazgos paraclínicos"
              class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <!-- Marcha y Postura -->
          <div class="space-y-2">
            <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Marcha y Postura
            </span>
            <div class="flex flex-wrap gap-1.5">
              @for (gp of gaitPostureChips; track gp) {
                <button
                  type="button"
                  (click)="toggleSignalChip(gaitPostureTags, gp)"
                  [class]="chipClass(gaitPostureTags().includes(gp))"
                  class="min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                >
                  {{ gp }}
                </button>
              }
            </div>
            <input
              type="text"
              formControlName="gaitPostureNotes"
              placeholder="Observaciones de postura o marcha..."
              aria-label="Notas de marcha y postura"
              class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <!-- Sugerencia contextual desde Mapa Corporal (Paso 3) -->
          @if (zonePresets(); as preset) {
            <div class="flex flex-col gap-2 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div class="text-xs text-slate-700">
                <strong class="text-[#0F766E]">Sugerencia para {{ preset.label }}:</strong>
                precargar {{ preset.movements.length }} movimientos AMA y {{ preset.tests.length }} pruebas especiales.
              </div>
              <button
                type="button"
                (click)="applyZonePresets(preset)"
                class="min-h-11 shrink-0 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Cargar sugerencias
              </button>
            </div>
          }

          <!-- Lista Dinámica AMA y Daniels -->
          <datalist id="ama-catalog-list">
            @for (m of catalogService.amaMovements(); track m) {
              <option [value]="m"></option>
            }
          </datalist>
          <datalist id="special-tests-catalog-list">
            @for (t of catalogService.specialTests(); track t) {
              <option [value]="t"></option>
            }
          </datalist>

          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wide text-slate-600">
                Valoración del Movimiento, AMA (°) y Fuerza (Daniels 0–5)
              </span>
              <button
                type="button"
                (click)="addAmaRow()"
                class="min-h-11 rounded-xl border border-[#0F766E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-teal-50"
              >
                + Agregar Valoración
              </button>
            </div>

            <div formArrayName="amaMeasurements" class="space-y-2.5">
              @for (row of amaArray.controls; track $index) {
                <div
                  [formGroupName]="$index"
                  class="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 md:grid-cols-12 md:items-center"
                >
                  <div class="md:col-span-4 space-y-1">
                    <label class="mb-1 block text-[10px] font-bold uppercase text-slate-500 md:hidden">
                      Articulación / Movimiento *
                    </label>
                    <input
                      type="text"
                      list="ama-catalog-list"
                      formControlName="joint"
                      placeholder="Ej. Flexión Hombro Der."
                      class="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    @if (!catalogService.hasAmaMovement(row.controls.joint.value)) {
                      <button
                        type="button"
                        (click)="catalogService.addAmaMovement(row.controls.joint.value)"
                        class="text-[11px] font-semibold text-[#0F766E] hover:underline"
                      >
                        + Guardar "{{ row.controls.joint.value }}" en catálogo
                      </button>
                    }
                  </div>
                  <div class="grid grid-cols-2 gap-2 md:col-span-4">
                    <div>
                      <label class="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                        AMA Activo (°)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="360"
                        formControlName="activeRom"
                        class="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label class="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                        AMA Pasivo (°)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="360"
                        formControlName="passiveRom"
                        class="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-2 md:col-span-3">
                    <div>
                      <label class="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                        Daniels (0-5)
                      </label>
                      <select
                        formControlName="danielsStrength"
                        class="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        @for (g of danielsGrades; track g) {
                          <option [ngValue]="g">{{ g }}/5</option>
                        }
                      </select>
                    </div>
                    <div class="flex flex-col justify-end">
                      <button
                        type="button"
                        (click)="row.controls.painOnMovement.setValue(!row.controls.painOnMovement.value)"
                        [class]="
                          row.controls.painOnMovement.value
                            ? 'border-rose-300 bg-rose-50 text-rose-800'
                            : 'border-slate-200 bg-white text-slate-600'
                        "
                        class="min-h-11 rounded-lg border px-2 py-1.5 text-xs font-semibold"
                      >
                        Dolor: {{ row.controls.painOnMovement.value ? 'Sí' : 'No' }}
                      </button>
                    </div>
                  </div>
                  <div class="flex justify-end md:col-span-1">
                    <button
                      type="button"
                      (click)="amaArray.removeAt($index)"
                      class="min-h-11 rounded-lg px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      aria-label="Eliminar valoración"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- Palpación -->
          <div>
            <label for="ev-palp" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Palpación
            </label>
            <textarea
              id="ev-palp"
              rows="2"
              formControlName="palpationNotes"
              placeholder="Contracturas, puntos gatillo miofasciales, temperatura o edema..."
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            ></textarea>
          </div>

          <!-- Pruebas Especiales -->
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wide text-slate-600">
                Pruebas Especiales
              </span>
              <button
                type="button"
                (click)="addSpecialTestRow()"
                class="min-h-11 rounded-xl border border-[#0F766E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-teal-50"
              >
                + Agregar Prueba
              </button>
            </div>

            <div formArrayName="specialTests" class="space-y-2">
              @for (testRow of specialTestsArray.controls; track $index) {
                <div
                  [formGroupName]="$index"
                  class="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center"
                >
                  <div class="flex-1 space-y-1">
                    <input
                      type="text"
                      list="special-tests-catalog-list"
                      formControlName="name"
                      placeholder="Nombre de la prueba (ej. Neer, Lachman, Lasègue) *"
                      class="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    @if (!catalogService.hasSpecialTest(testRow.controls.name.value)) {
                      <button
                        type="button"
                        (click)="catalogService.addSpecialTest(testRow.controls.name.value)"
                        class="text-[11px] font-semibold text-[#0F766E] hover:underline"
                      >
                        + Guardar "{{ testRow.controls.name.value }}" en catálogo
                      </button>
                    }
                  </div>
                  <div class="flex gap-1.5">
                    <button
                      type="button"
                      (click)="testRow.controls.result.setValue('Positivo (+)')"
                      [class]="
                        testRow.controls.result.value === 'Positivo (+)'
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      "
                      class="min-h-11 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                    >
                      Positivo (+)
                    </button>
                    <button
                      type="button"
                      (click)="testRow.controls.result.setValue('Negativo (-)')"
                      [class]="
                        testRow.controls.result.value === 'Negativo (-)'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      "
                      class="min-h-11 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                    >
                      Negativo (-)
                    </button>
                    <button
                      type="button"
                      (click)="specialTestsArray.removeAt($index)"
                      class="min-h-11 rounded-lg px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      aria-label="Eliminar prueba especial"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- Pruebas Neurológicas -->
          <div class="space-y-2">
            <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Pruebas Neurológicas
            </span>
            <div class="flex flex-wrap gap-1.5">
              @for (n of neurologicalChips; track n) {
                <button
                  type="button"
                  (click)="toggleSignalChip(neurologicalTags, n)"
                  [class]="chipClass(neurologicalTags().includes(n))"
                  class="min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                >
                  {{ n }}
                </button>
              }
            </div>
            <input
              type="text"
              formControlName="neurologicalNotes"
              placeholder="Notas neurológicas (dermatomas, miotomas, ROT)..."
              aria-label="Notas neurológicas"
              class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <!-- Diagnóstico Funcional y Plan -->
          <div class="space-y-4 border-t border-slate-200 pt-4">
            <div>
              <label for="ev-func-dx" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Diagnóstico Funcional Fisioterapéutico *
              </label>
              <div class="mb-2 flex flex-wrap gap-1.5">
                @for (tpl of diagnosisTemplates; track tpl.label) {
                  <button
                    type="button"
                    (click)="applyFunctionalTemplate(tpl.template)"
                    class="min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#0F766E] hover:bg-teal-50 hover:text-[#0F766E]"
                  >
                    Plantilla: {{ tpl.label }}
                  </button>
                }
              </div>
              <textarea
                id="ev-func-dx"
                rows="3"
                formControlName="functionalDiagnosis"
                placeholder="Ej. Deficiencia de movilidad y fuerza en complejo articular de hombro derecho secundaria a tendinopatía del supraespinoso..."
                class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              ></textarea>
              @if (showError(step4Form.controls.functionalDiagnosis)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Requerido (mínimo 10 caracteres).
                </p>
              }
            </div>

            <div class="space-y-2">
              <span class="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Terapias Sugeridas para Sala * (mínimo 1)
              </span>
              <div class="flex flex-wrap gap-2">
                @for (th of suggestedTherapiesList; track th.label) {
                  @let active = suggestedTherapies().includes(th.label);
                  <button
                    type="button"
                    (click)="toggleSignalChip(suggestedTherapies, th.label)"
                    [class]="chipClass(active)"
                    class="inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors"
                  >
                    <span>{{ th.label }}</span>
                    @if (th.isPlus) {
                      <span
                        [class]="active ? 'bg-amber-300 text-amber-950' : 'bg-amber-100 text-amber-800'"
                        class="rounded px-1.5 py-0.5 text-[10px] font-bold"
                      >
                        +Plus
                      </span>
                    }
                  </button>
                }
              </div>
              @if (step4Attempted() && suggestedTherapies().length === 0) {
                <p class="text-xs font-medium text-rose-700">
                  Selecciona al menos 1 terapia sugerida.
                </p>
              }
            </div>

            <div class="max-w-xs">
              <label for="ev-sessions" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Sesiones Recomendadas (1–60) *
              </label>
              <input
                id="ev-sessions"
                type="number"
                min="1"
                max="60"
                formControlName="recommendedSessions"
                class="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-[#0F766E] focus:border-[#0F766E] focus:outline-none"
              />
              @if (showError(step4Form.controls.recommendedSessions)) {
                <p class="mt-1 text-xs font-medium text-rose-700">
                  Ingresa un número entre 1 y 60.
                </p>
              }
            </div>
          </div>
        </section>
      }

      <!-- Barra de Navegación Inferior (Sticky en móvil, normal en tablet/desktop) -->
      <div class="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 p-3 backdrop-blur-xs md:static md:rounded-2xl md:border md:p-4">
        <button
          type="button"
          (click)="prevStep()"
          [disabled]="currentStep() === 1"
          class="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 md:flex-none"
        >
          ← Anterior
        </button>

        @if (currentStep() < 4) {
          <button
            type="button"
            (click)="nextStep()"
            class="min-h-11 flex-1 rounded-xl bg-[#0F766E] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 md:flex-none"
          >
            Siguiente Paso →
          </button>
        } @else {
          <button
            type="button"
            (click)="finalizeEvaluation()"
            class="min-h-11 flex-1 rounded-xl bg-[#0F766E] px-6 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-teal-800 md:flex-none"
          >
            Revisar y Guardar Historia
          </button>
        }
      </div>
    </div>

    @if (previewRecord(); as summary) {
      <app-evaluation-summary-modal
        [record]="summary"
        [confirmMode]="true"
        [confirmLabel]="initialRecord() ? 'Confirmar y Guardar Cambios' : 'Confirmar y Guardar Historia'"
        (confirmed)="confirmAndSave(summary)"
        (close)="previewRecord.set(null)"
      />
    }
  `,
})
export class InitialEvaluationComponent {
  private readonly fb = inject(FormBuilder);
  protected readonly catalogService = inject(EvaluationCatalogService);
  private readonly todayIso = formatIsoDate(new Date());

  readonly initialRecord = input<InitialEvaluationRecord | null>(null);
  readonly nextHistoryNumber = input<string>('HIST-2026-001');
  readonly saved = output<InitialEvaluationRecord>();
  readonly cancelled = output<void>();

  protected readonly stepTitles = [
    'Filiación',
    'Subjetivo',
    'Mapa y Dolor',
    'Objetivo y Plan',
  ];

  protected readonly diagnosisTemplates = [
    {
      label: 'Limitación articular + dolor',
      template:
        'Deficiencia de movilidad articular y dolor al movimiento activo en [zona] que limita las actividades de la vida diaria.',
    },
    {
      label: 'Déficit de fuerza + inestabilidad',
      template:
        'Déficit de fuerza muscular y control propioceptivo en [zona] secundario a lesión musculoesquelética, con limitación para la carga.',
    },
    {
      label: 'Síndrome miofascial / contractura',
      template:
        'Disfunción miofascial y restricción de tejido blando en [zona] asociada a sobrecarga postural, con dolor irradiado/localizado.',
    },
  ];

  protected readonly dominantHands = DOMINANT_HANDS;
  protected readonly diagnosisChips = DIAGNOSIS_QUICK_CHIPS;
  protected readonly personalHistoryChips = PERSONAL_HISTORY_CHIPS;
  protected readonly pharmacologicalChips = PHARMACOLOGICAL_CHIPS;
  protected readonly evaScale = EVA_SCALE;
  protected readonly painTypeChips = PAIN_TYPE_CHIPS;
  protected readonly anomalousChips = ANOMALOUS_SENSATION_CHIPS;
  protected readonly painBehaviorChips = PAIN_BEHAVIOR_CHIPS;
  protected readonly aggravatingChips = AGGRAVATING_CHIPS;
  protected readonly mitigatingChips = MITIGATING_CHIPS;
  protected readonly limitationChips = FUNCTIONAL_LIMITATION_CHIPS;
  protected readonly paraclinicalChips = PARACLINICAL_CHIPS;
  protected readonly gaitPostureChips = GAIT_POSTURE_CHIPS;
  protected readonly neurologicalChips = NEUROLOGICAL_CHIPS;
  protected readonly suggestedTherapiesList = SUGGESTED_THERAPY_OPTIONS;
  protected readonly danielsGrades = DANIELS_GRADES;

  protected readonly currentStep = signal<number>(1);
  protected readonly step1Attempted = signal(false);
  protected readonly step2Attempted = signal(false);
  protected readonly step3Attempted = signal(false);
  protected readonly step4Attempted = signal(false);
  protected readonly previewRecord = signal<InitialEvaluationRecord | null>(null);

  // Step 1 Form
  protected readonly step1Form = this.fb.nonNullable.group({
    historyNumber: ['HIST-2026-089'],
    admissionDate: [this.todayIso, [Validators.required, notFutureDateValidator(this.todayIso)]],
    fullName: [
      '',
      [
        Validators.required,
        Validators.minLength(3),
        Validators.pattern(/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s]+$/),
      ],
    ],
    cedulaPrefix: ['V-' as CedulaPrefix, Validators.required],
    cedulaNumber: ['', [Validators.required, cedulaDigitsValidator()]],
    birthDate: ['', [Validators.required, birthDateValidator(this.todayIso)]],
    dominantHand: ['Diestro' as DominantHand, Validators.required],
    occupation: ['', [Validators.required, Validators.minLength(2)]],
    mobilePhone: ['', [Validators.required, venezuelanMobileValidator()]],
    homePhone: ['', [optionalHomePhoneValidator()]],
    address: ['', [Validators.required, Validators.minLength(5)]],
    email: ['', [Validators.email]],
    referredBy: [''],
  });

  // Step 2 Form & Signals
  protected readonly step2Form = this.fb.nonNullable.group({
    medicalDiagnosis: ['', [Validators.required, Validators.minLength(5)]],
    personalHistoryNotes: [''],
    pharmacologicalNotes: [''],
    anamnesis: ['', [Validators.required, Validators.minLength(15)]],
  });

  protected readonly personalHistoryTags = signal<string[]>([]);
  protected readonly pharmacologicalTags = signal<string[]>([]);

  // Step 3 Form & Signals
  protected readonly step3Form = this.fb.nonNullable.group({
    painBehaviorNotes: [''],
    sleepNotes: [''],
    aggravatingNotes: [''],
    mitigatingNotes: [''],
    functionalLimitationsNotes: [''],
  });

  protected readonly affectedZones = signal<string[]>([]);
  protected readonly evaIntensity = signal<number | null>(null);
  protected readonly painTypes = signal<string[]>([]);
  protected readonly painDepth = signal<PainDepth>('Profundo');
  protected readonly painPhase = signal<PainPhase>('Aguda');
  protected readonly anomalousSensations = signal<string[]>([]);
  protected readonly painBehaviorTags = signal<string[]>([]);
  protected readonly interruptsSleep = signal(false);
  protected readonly aggravatingFactors = signal<string[]>([]);
  protected readonly mitigatingFactors = signal<string[]>([]);
  protected readonly functionalLimitations = signal<string[]>([]);

  // Step 4 Form & Signals
  protected readonly step4Form = this.fb.nonNullable.group({
    paraclinicalNotes: [''],
    gaitPostureNotes: [''],
    amaMeasurements: this.fb.array<
      FormGroup<{
        joint: FormControl<string>;
        activeRom: FormControl<number>;
        passiveRom: FormControl<number>;
        danielsStrength: FormControl<number>;
        painOnMovement: FormControl<boolean>;
      }>
    >([]),
    palpationNotes: [''],
    specialTests: this.fb.array<
      FormGroup<{
        name: FormControl<string>;
        result: FormControl<'Positivo (+)' | 'Negativo (-)'>;
      }>
    >([]),
    neurologicalNotes: [''],
    functionalDiagnosis: ['', [Validators.required, Validators.minLength(10)]],
    recommendedSessions: [10, [Validators.required, Validators.min(1), Validators.max(60)]],
  });

  protected readonly paraclinicalTags = signal<string[]>([]);
  protected readonly gaitPostureTags = signal<string[]>([]);
  protected readonly neurologicalTags = signal<string[]>([]);
  protected readonly suggestedTherapies = signal<string[]>([]);

  protected readonly step1Values = toSignal(this.step1Form.valueChanges, {
    initialValue: this.step1Form.getRawValue(),
  });

  protected readonly computedAge = computed(() => {
    const bd = this.step1Values()?.birthDate ?? '';
    return calculateAgeFromBirthDate(bd, this.todayIso);
  });

  protected readonly requiresPersonalHistoryDetail = computed(() =>
    this.personalHistoryTags().some((t) => PERSONAL_HISTORY_REQUIRES_DETAIL.has(t)),
  );

  protected readonly zonePresets = computed(() =>
    this.catalogService.getPresetsForZones(this.affectedZones()),
  );

  protected get amaArray() {
    return this.step4Form.controls.amaMeasurements;
  }

  protected get specialTestsArray() {
    return this.step4Form.controls.specialTests;
  }

  protected showError(control: AbstractControl): boolean {
    const attempted =
      (this.currentStep() === 1 && this.step1Attempted()) ||
      (this.currentStep() === 2 && this.step2Attempted()) ||
      (this.currentStep() === 3 && this.step3Attempted()) ||
      (this.currentStep() === 4 && this.step4Attempted());
    return control.invalid && (control.touched || attempted);
  }

  protected onCedulaInput(): void {
    const ctrl = this.step1Form.controls.cedulaNumber;
    const formatted = formatCedulaThousands(ctrl.value);
    if (formatted !== ctrl.value) {
      ctrl.setValue(formatted, { emitEvent: false });
    }
  }

  protected appendDiagnosisChip(chip: string): void {
    const ctrl = this.step2Form.controls.medicalDiagnosis;
    const current = ctrl.value.trim();
    if (!current) {
      ctrl.setValue(chip);
    } else if (!current.toLowerCase().includes(chip.toLowerCase())) {
      ctrl.setValue(`${current}, ${chip}`);
    }
  }

  protected toggleSignalChip(
    target: ReturnType<typeof signal<string[]>>,
    value: string,
  ): void {
    target.update((list) =>
      list.includes(value) ? list.filter((i) => i !== value) : [...list, value],
    );
  }

  protected toggleAffectedZone(zoneId: string): void {
    this.toggleSignalChip(this.affectedZones, zoneId);
  }

  protected chipClass(active: boolean): string {
    return active
      ? 'border-[#0F766E] bg-[#0F766E] text-white'
      : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50';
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

  protected addAmaRow(): void {
    this.amaArray.push(
      this.fb.nonNullable.group({
        joint: ['', Validators.required],
        activeRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
        passiveRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
        danielsStrength: [4, [Validators.required, Validators.min(0), Validators.max(5)]],
        painOnMovement: [false],
      }),
    );
  }

  protected addSpecialTestRow(): void {
    this.specialTestsArray.push(
      this.fb.nonNullable.group({
        name: ['', Validators.required],
        result: ['Negativo (-)' as 'Positivo (+)' | 'Negativo (-)'],
      }),
    );
  }

  protected autocompleteNormalFindings(): void {
    this.gaitPostureTags.set(['Marcha normal']);
    this.step4Form.controls.gaitPostureNotes.setValue(
      'Postura simétrica en planos frontal y sagital, marcha independiente sin claudicación.',
    );
    this.neurologicalTags.set([
      'Reflejos conservados',
      'Sensibilidad conservada',
      'Fuerza distal conservada',
    ]);
    this.step4Form.controls.neurologicalNotes.setValue(
      'Sin déficit sensitivo ni motor distal; reflejos osteotendinosos normorreflécticos.',
    );
    if (!this.step4Form.controls.palpationNotes.value.trim()) {
      this.step4Form.controls.palpationNotes.setValue(
        'Sin signos inflamatorios agudos ni edema palpable.',
      );
    }
  }

  protected applyZonePresets(preset: { movements: string[]; tests: string[] }): void {
    const existingJoints = new Set(
      this.amaArray.controls.map((c) => c.controls.joint.value.trim().toLowerCase()),
    );
    for (const mov of preset.movements) {
      if (!existingJoints.has(mov.toLowerCase())) {
        this.amaArray.push(
          this.fb.nonNullable.group({
            joint: [mov, Validators.required],
            activeRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
            passiveRom: [0, [Validators.required, Validators.min(0), Validators.max(360)]],
            danielsStrength: [4, [Validators.required, Validators.min(0), Validators.max(5)]],
            painOnMovement: [false],
          }),
        );
      }
    }

    const existingTests = new Set(
      this.specialTestsArray.controls.map((c) => c.controls.name.value.trim().toLowerCase()),
    );
    for (const tst of preset.tests) {
      if (!existingTests.has(tst.toLowerCase())) {
        this.specialTestsArray.push(
          this.fb.nonNullable.group({
            name: [tst, Validators.required],
            result: ['Negativo (-)' as 'Positivo (+)' | 'Negativo (-)'],
          }),
        );
      }
    }
  }

  protected applyFunctionalTemplate(template: string): void {
    const zonesText = this.affectedZones().join(', ') || 'la zona afectada';
    const filled = template.replace('[zona]', zonesText);
    this.step4Form.controls.functionalDiagnosis.setValue(filled);
  }

  constructor() {
    effect(() => {
      const rec = this.initialRecord();
      if (rec) {
        this.populateFromRecord(rec);
      } else {
        this.resetForm(this.nextHistoryNumber());
      }
    });
  }

  private validateCurrentStep(): boolean {
    const step = this.currentStep();
    if (step === 1) {
      this.step1Attempted.set(true);
      this.step1Form.markAllAsTouched();
      return this.step1Form.valid;
    }
    if (step === 2) {
      this.step2Attempted.set(true);
      this.step2Form.markAllAsTouched();
      const needsDetail =
        this.requiresPersonalHistoryDetail() &&
        !this.step2Form.controls.personalHistoryNotes.value.trim();
      return this.step2Form.valid && !needsDetail;
    }
    if (step === 3) {
      this.step3Attempted.set(true);
      const hasZone = this.affectedZones().length > 0;
      const hasEva = this.evaIntensity() !== null;
      const sleepValid =
        !this.interruptsSleep() ||
        Boolean(this.step3Form.controls.sleepNotes.value.trim());
      return hasZone && hasEva && sleepValid;
    }
    if (step === 4) {
      this.step4Attempted.set(true);
      this.step4Form.markAllAsTouched();
      return this.step4Form.valid && this.suggestedTherapies().length > 0;
    }
    return true;
  }

  protected goToStep(target: number): void {
    if (target < this.currentStep()) {
      this.currentStep.set(target);
      return;
    }
    if (target === this.currentStep() + 1 && this.validateCurrentStep()) {
      this.currentStep.set(target);
    }
  }

  protected nextStep(): void {
    if (!this.validateCurrentStep()) return;
    this.currentStep.update((s) => Math.min(4, s + 1));
  }

  protected prevStep(): void {
    this.currentStep.update((s) => Math.max(1, s - 1));
  }

  protected finalizeEvaluation(): void {
    if (!this.validateCurrentStep()) return;

    const s1 = this.step1Form.getRawValue();
    const s2 = this.step2Form.getRawValue();
    const s3 = this.step3Form.getRawValue();
    const s4 = this.step4Form.getRawValue();

    this.previewRecord.set({
      historyNumber: s1.historyNumber,
      admissionDate: s1.admissionDate,
      fullName: s1.fullName.trim(),
      cedulaPrefix: s1.cedulaPrefix,
      cedulaNumber: s1.cedulaNumber,
      birthDate: s1.birthDate,
      age: this.computedAge(),
      dominantHand: s1.dominantHand,
      occupation: s1.occupation.trim(),
      mobilePhone: s1.mobilePhone.trim(),
      homePhone: s1.homePhone.trim(),
      address: s1.address.trim(),
      email: s1.email.trim(),
      referredBy: s1.referredBy.trim(),

      medicalDiagnosis: s2.medicalDiagnosis.trim(),
      personalHistoryTags: this.personalHistoryTags(),
      personalHistoryNotes: s2.personalHistoryNotes.trim(),
      pharmacologicalTags: this.pharmacologicalTags(),
      pharmacologicalNotes: s2.pharmacologicalNotes.trim(),
      anamnesis: s2.anamnesis.trim(),

      affectedZones: this.affectedZones(),
      evaIntensity: this.evaIntensity() ?? 0,
      painTypes: this.painTypes(),
      painDepth: this.painDepth(),
      painPhase: this.painPhase(),
      anomalousSensations: this.anomalousSensations(),
      painBehaviorTags: this.painBehaviorTags(),
      painBehaviorNotes: s3.painBehaviorNotes.trim(),
      interruptsSleep: this.interruptsSleep(),
      sleepNotes: s3.sleepNotes.trim(),
      aggravatingFactors: this.aggravatingFactors(),
      aggravatingNotes: s3.aggravatingNotes.trim(),
      mitigatingFactors: this.mitigatingFactors(),
      mitigatingNotes: s3.mitigatingNotes.trim(),
      functionalLimitations: this.functionalLimitations(),
      functionalLimitationsNotes: s3.functionalLimitationsNotes.trim(),

      paraclinicalTags: this.paraclinicalTags(),
      paraclinicalNotes: s4.paraclinicalNotes.trim(),
      gaitPostureTags: this.gaitPostureTags(),
      gaitPostureNotes: s4.gaitPostureNotes.trim(),
      amaMeasurements: s4.amaMeasurements.map((m) => ({
        joint: String(m.joint),
        activeRom: Number(m.activeRom),
        passiveRom: Number(m.passiveRom),
        danielsStrength: Number(m.danielsStrength),
        painOnMovement: Boolean(m.painOnMovement),
      })),
      palpationNotes: s4.palpationNotes.trim(),
      specialTests: s4.specialTests.map((t) => ({
        name: String(t.name),
        result: t.result as 'Positivo (+)' | 'Negativo (-)',
      })),
      neurologicalTags: this.neurologicalTags(),
      neurologicalNotes: s4.neurologicalNotes.trim(),
      functionalDiagnosis: s4.functionalDiagnosis.trim(),
      suggestedTherapies: this.suggestedTherapies(),
      recommendedSessions: Number(s4.recommendedSessions),
    });
  }

  protected confirmAndSave(record: InitialEvaluationRecord): void {
    this.previewRecord.set(null);
    this.saved.emit(record);
  }

  protected loadMockPatient(): void {
    this.step1Form.patchValue({
      historyNumber: this.step1Form.controls.historyNumber.value || this.nextHistoryNumber(),
      admissionDate: this.todayIso,
      fullName: 'Carlos Eduardo Mendoza',
      cedulaPrefix: 'V-',
      cedulaNumber: '27.450.123',
      birthDate: '1994-05-18',
      dominantHand: 'Diestro',
      occupation: 'Arquitecto / Deportista recreativo',
      mobilePhone: '+58 414-3958194',
      homePhone: '0212-5554820',
      address: 'Urb. Los Palos Grandes, Av. Andrés Bello, Chacao',
      email: 'carlos.mendoza@correo.com',
      referredBy: 'Dr. Luis Herrera (Traumatología)',
    });

    this.step2Form.patchValue({
      medicalDiagnosis: 'Tendinitis manguito rotador (Hombro Derecho)',
      personalHistoryNotes: 'Apendicectomía en 2018 sin complicaciones.',
      pharmacologicalNotes: 'Ibuprofeno 400mg cada 8h por 5 días.',
      anamnesis:
        'Paciente refiere inicio insidioso de dolor en hombro derecho hace 3 semanas tras entrenamiento de natación. Empeora al elevar el brazo por encima de 90 grados.',
    });
    this.personalHistoryTags.set(['Cirugías previas']);
    this.pharmacologicalTags.set(['AINEs']);

    this.affectedZones.set(['Hombro Der.', 'Brazo / Codo Der.']);
    this.evaIntensity.set(6);
    this.painTypes.set(['Pinchazo', 'Sordo']);
    this.painDepth.set('Profundo');
    this.painPhase.set('Aguda');
    this.painBehaviorTags.set(['PM']);
    this.step3Form.patchValue({
      painBehaviorNotes: 'Aumenta al final de la jornada laboral y al dormir sobre el lado derecho.',
      sleepNotes: 'Despierta al girar sobre el hombro derecho.',
    });
    this.interruptsSleep.set(true);
    this.aggravatingFactors.set(['Esfuerzo físico']);
    this.mitigatingFactors.set(['Reposo', 'Frío']);
    this.functionalLimitations.set(['Levantar peso', 'Vestirse']);

    this.paraclinicalTags.set(['Ecografía']);
    this.gaitPostureTags.set(['Asimetría de hombros']);
    this.neurologicalTags.set(['Reflejos conservados', 'Sensibilidad conservada']);
    this.suggestedTherapies.set([
      'Ultrasonido',
      'Ejercicio Terapéutico',
      'Terapia Manual',
      'Kinesiotape (+Plus)',
    ]);

    this.amaArray.clear();
    this.amaArray.push(
      this.fb.nonNullable.group({
        joint: ['Abducción Hombro Der.', Validators.required],
        activeRom: [115, [Validators.required, Validators.min(0), Validators.max(360)]],
        passiveRom: [155, [Validators.required, Validators.min(0), Validators.max(360)]],
        danielsStrength: [3, [Validators.required, Validators.min(0), Validators.max(5)]],
        painOnMovement: [true],
      }),
    );

    this.specialTestsArray.clear();
    this.specialTestsArray.push(
      this.fb.nonNullable.group({
        name: ['Test de Neer', Validators.required],
        result: ['Positivo (+)' as 'Positivo (+)' | 'Negativo (-)'],
      }),
    );

    this.step4Form.patchValue({
      paraclinicalNotes: 'Ecografía reporta engrosamiento tendinoso del supraespinoso sin rotura.',
      gaitPostureNotes: 'Ligero ascenso escapular derecho en reposo.',
      palpationNotes: 'Dolor puntual en troquíter y contractura en trapecio superior derecho.',
      neurologicalNotes: 'ROT y sensibilidad distal conservados.',
      functionalDiagnosis:
        'Disfunción escapulohumeral derecha con arco doloroso y déficit de fuerza en abducción secundaria a tendinopatía del supraespinoso.',
      recommendedSessions: 10,
    });
  }

  private populateFromRecord(rec: InitialEvaluationRecord): void {
    this.currentStep.set(1);
    this.step1Attempted.set(false);
    this.step2Attempted.set(false);
    this.step3Attempted.set(false);
    this.step4Attempted.set(false);

    this.step1Form.patchValue({
      historyNumber: rec.historyNumber,
      admissionDate: rec.admissionDate,
      fullName: rec.fullName,
      cedulaPrefix: rec.cedulaPrefix,
      cedulaNumber: rec.cedulaNumber,
      birthDate: rec.birthDate,
      dominantHand: rec.dominantHand,
      occupation: rec.occupation,
      mobilePhone: rec.mobilePhone,
      homePhone: rec.homePhone,
      address: rec.address,
      email: rec.email,
      referredBy: rec.referredBy,
    });

    this.step2Form.patchValue({
      medicalDiagnosis: rec.medicalDiagnosis,
      personalHistoryNotes: rec.personalHistoryNotes,
      pharmacologicalNotes: rec.pharmacologicalNotes,
      anamnesis: rec.anamnesis,
    });
    this.personalHistoryTags.set([...rec.personalHistoryTags]);
    this.pharmacologicalTags.set([...rec.pharmacologicalTags]);

    this.affectedZones.set([...rec.affectedZones]);
    this.evaIntensity.set(rec.evaIntensity);
    this.painTypes.set([...rec.painTypes]);
    this.painDepth.set(rec.painDepth);
    this.painPhase.set(rec.painPhase);
    this.anomalousSensations.set([...rec.anomalousSensations]);
    this.painBehaviorTags.set([...rec.painBehaviorTags]);
    this.interruptsSleep.set(rec.interruptsSleep);
    this.aggravatingFactors.set([...rec.aggravatingFactors]);
    this.mitigatingFactors.set([...rec.mitigatingFactors]);
    this.functionalLimitations.set([...rec.functionalLimitations]);
    this.step3Form.patchValue({
      painBehaviorNotes: rec.painBehaviorNotes,
      sleepNotes: rec.sleepNotes,
      aggravatingNotes: rec.aggravatingNotes,
      mitigatingNotes: rec.mitigatingNotes,
      functionalLimitationsNotes: rec.functionalLimitationsNotes,
    });

    this.amaArray.clear();
    for (const m of rec.amaMeasurements) {
      this.amaArray.push(
        this.fb.nonNullable.group({
          joint: [m.joint, Validators.required],
          activeRom: [m.activeRom, [Validators.required, Validators.min(0), Validators.max(360)]],
          passiveRom: [m.passiveRom, [Validators.required, Validators.min(0), Validators.max(360)]],
          danielsStrength: [m.danielsStrength, [Validators.required, Validators.min(0), Validators.max(5)]],
          painOnMovement: [m.painOnMovement],
        }),
      );
    }

    this.specialTestsArray.clear();
    for (const t of rec.specialTests) {
      this.specialTestsArray.push(
        this.fb.nonNullable.group({
          name: [t.name, Validators.required],
          result: [t.result],
        }),
      );
    }

    this.paraclinicalTags.set([...rec.paraclinicalTags]);
    this.gaitPostureTags.set([...rec.gaitPostureTags]);
    this.neurologicalTags.set([...rec.neurologicalTags]);
    this.suggestedTherapies.set([...rec.suggestedTherapies]);

    this.step4Form.patchValue({
      paraclinicalNotes: rec.paraclinicalNotes,
      gaitPostureNotes: rec.gaitPostureNotes,
      palpationNotes: rec.palpationNotes,
      neurologicalNotes: rec.neurologicalNotes,
      functionalDiagnosis: rec.functionalDiagnosis,
      recommendedSessions: rec.recommendedSessions,
    });
  }

  protected resetForm(historyNumber = 'HIST-2026-001'): void {
    this.currentStep.set(1);
    this.step1Attempted.set(false);
    this.step2Attempted.set(false);
    this.step3Attempted.set(false);
    this.step4Attempted.set(false);

    this.step1Form.reset({
      historyNumber,
      admissionDate: this.todayIso,
      fullName: '',
      cedulaPrefix: 'V-',
      cedulaNumber: '',
      birthDate: '',
      dominantHand: 'Diestro',
      occupation: '',
      mobilePhone: '',
      homePhone: '',
      address: '',
      email: '',
      referredBy: '',
    });

    this.step2Form.reset();
    this.personalHistoryTags.set([]);
    this.pharmacologicalTags.set([]);

    this.step3Form.reset();
    this.affectedZones.set([]);
    this.evaIntensity.set(null);
    this.painTypes.set([]);
    this.painDepth.set('Profundo');
    this.painPhase.set('Aguda');
    this.anomalousSensations.set([]);
    this.painBehaviorTags.set([]);
    this.interruptsSleep.set(false);
    this.aggravatingFactors.set([]);
    this.mitigatingFactors.set([]);
    this.functionalLimitations.set([]);

    this.step4Form.reset({
      paraclinicalNotes: '',
      gaitPostureNotes: '',
      palpationNotes: '',
      neurologicalNotes: '',
      functionalDiagnosis: '',
      recommendedSessions: 10,
    });
    this.amaArray.clear();
    this.specialTestsArray.clear();
    this.paraclinicalTags.set([]);
    this.gaitPostureTags.set([]);
    this.neurologicalTags.set([]);
    this.suggestedTherapies.set([]);
  }
}
