import { InjectionToken, inject } from '@angular/core';
import { BudgetDocument, CreateBudgetDto } from '../../models/budget.models';
import { SupabaseBudgetRepository } from './supabase/supabase-budget.repository';

export interface BudgetRepository {
  loadBudgets(): Promise<BudgetDocument[]>;
  createBudget(dto: CreateBudgetDto): Promise<BudgetDocument>;
  deleteBudget(id: string): Promise<void>;
}

export const BUDGET_REPOSITORY = new InjectionToken<BudgetRepository>(
  'BUDGET_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(SupabaseBudgetRepository),
  },
);
