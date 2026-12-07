import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export type SpecialTestOutcome = 'Positivo (+)' | 'Negativo (-)';

export interface ShoulderTestCategory {
  category: string;
  tests: string[];
}

export const SHOULDER_TEST_CATEGORIES: ShoulderTestCategory[] = [
  {
    category: 'Espacio Subacromial',
    tests: ['Arco Doloroso', 'Impingement Neer', 'Hawkins-Kennedy', 'Yocum'],
  },
  {
    category: 'Supraespinoso',
    tests: ['Supraespinoso', 'Jobe', 'Brazo Caído'],
  },
  {
    category: 'Infraespinoso',
    tests: ['Infraespinoso', 'Patte', 'RE Contra resistencia'],
  },
  {
    category: 'Subescapular',
    tests: ['SUBE', 'Sig. Napoleón', 'Gerber / Lift-off'],
  },
  {
    category: 'PLB',
    tests: ['PLB', 'Speed', 'Yergason', 'Popeye'],
  },
  {
    category: 'Inestabilidad',
    tests: [
      'Inestabilidad Ant/Post',
      'Crank',
      'Cajón Ant/Post',
      'Test Surco Neer',
      'Recolocación de Jobe',
      'Jerk',
    ],
  },
  {
    category: 'AAC',
    tests: ['AAC', "O'Brien", 'Palpación AAC'],
  },
];

export const SHOULDER_BATTERY_TEST_SET = new Set(
  SHOULDER_TEST_CATEGORIES.flatMap((c) => c.tests),
);

@Component({
  selector: 'app-shoulder-tests-battery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shoulder-tests-battery.component.html',
})
export class ShoulderTestsBatteryComponent {
  readonly results = input<Record<string, SpecialTestOutcome>>({});
  readonly toggleResult = output<{ name: string; result: SpecialTestOutcome | null }>();

  protected readonly categories = SHOULDER_TEST_CATEGORIES;

  protected currentResult(testName: string): SpecialTestOutcome | null {
    return this.results()[testName] ?? null;
  }

  protected onSelect(testName: string, outcome: SpecialTestOutcome): void {
    const next = this.currentResult(testName) === outcome ? null : outcome;
    this.toggleResult.emit({ name: testName, result: next });
  }
}
