import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CashierSummaryCardsComponent } from './cashier-summary-cards.component';

describe('CashierSummaryCardsComponent', () => {
  let fixture: ComponentFixture<CashierSummaryCardsComponent>;
  let component: CashierSummaryCardsComponent;
  let saveBcvSpy: ReturnType<typeof vi.fn<(newRate: number) => Promise<boolean>>>;

  beforeEach(async () => {
    saveBcvSpy = vi.fn<(newRate: number) => Promise<boolean>>().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [CashierSummaryCardsComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CashierSummaryCardsComponent);
    fixture.componentRef.setInput('usdTotal', 120);
    fixture.componentRef.setInput('bsTotal', 4500);
    fixture.componentRef.setInput('movementsCount', 4);
    fixture.componentRef.setInput('todayIso', '2026-12-26');
    fixture.componentRef.setInput('bcvRate', 50);
    fixture.componentRef.setInput('bcvSource', 'dolarapi');
    fixture.componentRef.setInput('canEditBcv', true);
    fixture.componentRef.setInput('saveBcvRate', saveBcvSpy);
    fixture.detectChanges();

    component = fixture.componentInstance;
  });

  it('should create and format todayIso as DD/MM/YYYY', () => {
    expect(component).toBeTruthy();
    expect(component.formattedToday()).toBe('26/12/2026');
  });

  it('should not allow editing when canEditBcv is false', () => {
    fixture.componentRef.setInput('canEditBcv', false);
    fixture.detectChanges();

    component.startEditingBcv();
    expect(component.editingBcv()).toBe(false);
  });

  it('should start and cancel BCV rate editing', () => {
    component.startEditingBcv();
    expect(component.editingBcv()).toBe(true);
    expect(component.bcvDraft()).toBe('50.00');

    component.onRateInput({ target: { value: '55.5' } } as unknown as Event);
    expect(component.bcvDraft()).toBe('55.5');

    component.cancelEditingBcv();
    expect(component.editingBcv()).toBe(false);
    expect(component.bcvDraft()).toBe('50.00');
  });

  it('should ignore invalid or unchanged rates on commitRate', async () => {
    component.startEditingBcv();
    component.bcvDraft.set('-5');
    await component.commitRate();
    expect(saveBcvSpy).not.toHaveBeenCalled();
    expect(component.editingBcv()).toBe(false);

    component.startEditingBcv();
    component.bcvDraft.set('50.00');
    await component.commitRate();
    expect(saveBcvSpy).not.toHaveBeenCalled();
    expect(component.editingBcv()).toBe(false);
  });

  it('should commit valid changed rate and close editor on success', async () => {
    component.startEditingBcv();
    component.bcvDraft.set('54.25');

    await component.commitRate();

    expect(saveBcvSpy).toHaveBeenCalledWith(54.25);
    expect(component.editingBcv()).toBe(false);
    expect(component.savingBcv()).toBe(false);
  });

  it('should restore draft and stay open if saveBcvRate returns false', async () => {
    saveBcvSpy.mockResolvedValueOnce(false);
    component.startEditingBcv();
    component.bcvDraft.set('60.00');

    await component.commitRate();

    expect(component.editingBcv()).toBe(true);
    expect(component.bcvDraft()).toBe('50.00');
  });
});
