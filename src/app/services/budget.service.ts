import { Injectable, effect, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { toFriendlyNetworkError } from '../core/network/network-status.service';
import { BUDGET_REPOSITORY } from '../core/repositories/budget.repository';
import {
  BudgetDocument,
  BudgetItem,
  CreateBudgetDto,
} from '../models/budget.models';

const BUDGETS_STORAGE_KEY = 'fisio_budgets_v1';

const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const UNITS_ES = [
  'cero',
  'un',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve',
  'diez',
  'once',
  'doce',
  'trece',
  'catorce',
  'quince',
  'dieciséis',
  'diecisiete',
  'dieciocho',
  'diecinueve',
  'veinte',
  'veintiún',
  'veintidós',
  'veintitrés',
  'veinticuatro',
  'veinticinco',
  'veintiséis',
  'veintisiete',
  'veintiocho',
  'veintinueve',
];

const TENS_ES = [
  '',
  '',
  'veinte',
  'treinta',
  'cuarenta',
  'cincuenta',
  'sesenta',
  'setenta',
  'ochenta',
  'noventa',
];

export function spanishNumberWord(n: number): string {
  const num = Math.max(0, Math.floor(n));
  if (num < UNITS_ES.length) return UNITS_ES[num];
  if (num < 100) {
    const t = Math.floor(num / 10);
    const u = num % 10;
    return u === 0 ? TENS_ES[t] : `${TENS_ES[t]} y ${UNITS_ES[u]}`;
  }
  return String(num);
}

export function formatSpanishDateLong(isoDate: string): string {
  const parts = isoDate.split('-').map((p) => Number(p));
  if (parts.length !== 3 || parts.some((p) => !Number.isFinite(p))) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const monthName = MONTHS_ES[month - 1] ?? '';
  const dd = String(day).padStart(2, '0');
  return `${dd} de ${monthName} del ${year}`;
}

export function formatStepText(index: number, item: BudgetItem): {
  label: string;
  subtotal: number;
} {
  const qty = Math.max(1, Math.floor(item.quantity));
  const unit = Math.max(0, Number(item.unitPriceUsd));
  const subtotal = qty * unit;
  const desc = item.description.trim() || 'Sesión de fisioterapia';
  const word = spanishNumberWord(qty);
  const capitalizedWord = word.charAt(0).toUpperCase() + word.slice(1);
  const isFirst = index === 0;
  const qtyText =
    qty === 1
      ? '(1)'
      : `${isFirst ? capitalizedWord : word} (${qty})`;

  // Si empieza con "Aplicación de", insertamos la cantidad después de "Aplicación de"
  const lower = desc.toLowerCase();
  let phrase: string;
  if (lower.startsWith('aplicación de ')) {
    const rest = desc.slice('aplicación de '.length);
    phrase = `Aplicación de ${qtyText} ${rest}`;
  } else {
    phrase = `${qtyText} ${desc}`;
  }

  return {
    label: `Paso ${index + 1} ${phrase} ${unit}c/u.`,
    subtotal,
  };
}

@Injectable({
  providedIn: 'root',
})
export class BudgetService {
  private readonly repo = inject(BUDGET_REPOSITORY, { optional: true });
  private readonly auth = inject(AuthService);

  readonly budgets = signal<BudgetDocument[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);

  constructor() {
    effect(() => {
      const user = this.auth.user();
      if (environment.useSupabase && user) {
        void this.loadBudgets();
      } else {
        this.loadLocalBudgets();
      }
    });
  }

  async loadBudgets(): Promise<void> {
    if (!environment.useSupabase || !this.repo || !this.auth.user()) {
      this.loadLocalBudgets();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const rows = await this.repo.loadBudgets();
      this.budgets.set(rows);
    } catch (err) {
      this.errorMessage.set(
        err instanceof Error ? err.message : 'No se pudieron cargar los presupuestos.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  async createBudget(dto: CreateBudgetDto): Promise<BudgetDocument | null> {
    if (this.saving()) return null;
    this.saving.set(true);
    this.errorMessage.set(null);

    try {
      if (environment.useSupabase && this.repo && this.auth.user()) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          this.errorMessage.set(
            'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
          );
          return null;
        }
        const created = await this.repo.createBudget(dto);
        this.budgets.update((list) => [created, ...list]);
        return created;
      }

      const localDoc: BudgetDocument = {
        ...dto,
        id: `pres-${Date.now()}`,
        budgetCode: `PRES-${String(this.budgets().length + 1).padStart(4, '0')}`,
        createdAt: new Date().toISOString(),
      };
      this.budgets.update((list) => {
        const next = [localDoc, ...list];
        this.saveLocalBudgets(next);
        return next;
      });
      return localDoc;
    } catch (err) {
      this.errorMessage.set(
        toFriendlyNetworkError(err, 'No se pudo guardar el presupuesto.'),
      );
      return null;
    } finally {
      this.saving.set(false);
    }
  }

  async deleteBudget(id: string): Promise<boolean> {
    this.errorMessage.set(null);
    try {
      if (environment.useSupabase && this.repo && this.auth.user()) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          this.errorMessage.set(
            'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
          );
          return false;
        }
        await this.repo.deleteBudget(id);
      }
      this.budgets.update((list) => {
        const next = list.filter((b) => b.id !== id);
        if (!environment.useSupabase) {
          this.saveLocalBudgets(next);
        }
        return next;
      });
      return true;
    } catch (err) {
      this.errorMessage.set(
        toFriendlyNetworkError(err, 'No se pudo eliminar el presupuesto.'),
      );
      return false;
    }
  }

  buildPlainText(
    doc: Omit<BudgetDocument, 'id' | 'budgetCode' | 'createdAt'>,
  ): string {
    const city = doc.city.trim().toUpperCase() || 'PUERTO LA CRUZ';
    const dateStr = formatSpanishDateLong(doc.issuedDate);
    const docText = doc.patientDocument.trim() || 'S/C';
    const ageText = doc.patientAge > 0 ? `de ${doc.patientAge} años de edad, ` : '';
    const diagText = doc.medicalDiagnosis.trim() || 'Evaluación fisioterapéutica';

    const lines: string[] = [
      `${city}, ${dateStr}`,
      'PRESUPUESTO',
      `Se trata de paciente ${doc.patientGender} ${doc.patientName.trim()} ${ageText}C.I: ${docText} quien cursa con diagnóstico médico: ${diagText}`,
      'PLAN DE REHABILITACIÓN FÍSICA:',
    ];

    doc.items.forEach((item, idx) => {
      const { label, subtotal } = formatStepText(idx, item);
      lines.push(`${label} .......... ${subtotal.toFixed(0)}$`);
    });

    lines.push(`TOTAL .......... ${doc.totalUsd.toFixed(0)}$`);
    lines.push('NOTA: Toda terapia debe ser cancelada antes de realizarse, SIN EXCEPCIÓN.');
    if (doc.paymentBeneficiary.trim()) {
      lines.push(`Favor emitir pago a nombre de ${doc.paymentBeneficiary.trim()}`);
    }
    lines.push(
      `El pago debe ser realizado por el monto expresado en EFECTIVO o al CAMBIO del día que se realizará la transferencia. Este presupuesto tiene una vigencia por ${doc.validityDays} Días.`,
    );
    if (doc.zelleEmail.trim()) {
      lines.push(`Cuenta Zelle: ${doc.zelleEmail.trim()}`);
    }
    if (doc.extraNote.trim()) {
      lines.push(doc.extraNote.trim());
    }
    lines.push(doc.therapistName.trim());
    lines.push(doc.therapistTitle.trim());
    lines.push(doc.therapistCredentials.trim());

    return lines.join('\n');
  }

  private loadLocalBudgets(): void {
    try {
      const raw = localStorage.getItem(BUDGETS_STORAGE_KEY);
      if (raw) {
        this.budgets.set(JSON.parse(raw) as BudgetDocument[]);
      }
    } catch {
      this.budgets.set([]);
    }
  }

  private saveLocalBudgets(list: BudgetDocument[]): void {
    try {
      localStorage.setItem(BUDGETS_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignorar
    }
  }
}
