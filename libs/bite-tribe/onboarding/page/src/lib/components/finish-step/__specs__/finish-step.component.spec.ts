import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { FinishStepComponent } from '../finish-step.component';

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: vi.fn(),
  },
  langChanges$: of(),
};

describe(FinishStepComponent.name, () => {
  let fixture: ComponentFixture<FinishStepComponent>;

  const query = (testId: string): HTMLElement | null =>
    (fixture.debugElement.nativeElement as HTMLElement).querySelector(
      `[data-testid="${testId}"]`,
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FinishStepComponent],
      providers: [
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FinishStepComponent);
  });

  it('previews what the app opens onto next', () => {
    fixture.detectChanges();

    const nativeElement = fixture.debugElement.nativeElement as HTMLElement;

    expect(
      nativeElement.querySelectorAll('.finish-step__highlights li'),
    ).toHaveLength(3);
  });

  it('greets the user with the generic title when no display name is set', () => {
    fixture.detectChanges();

    expect(query('onboarding-finish-title')).not.toBeNull();
    expect(query('onboarding-finish-title-named')).toBeNull();
  });

  it('personalises the greeting when a display name is available', () => {
    fixture.componentRef.setInput('displayName', 'Foodie');

    fixture.detectChanges();

    expect(query('onboarding-finish-title-named')).not.toBeNull();
    expect(query('onboarding-finish-title')).toBeNull();
  });

  describe('as the first-Bite prompt (issue #2496)', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('firstBitePrompt', true);
      fixture.detectChanges();
    });

    it('asks for a first Bite instead of listing what the app offers', () => {
      const nativeElement = fixture.debugElement.nativeElement as HTMLElement;

      expect(query('onboarding-first-bite-copy')).not.toBeNull();
      expect(
        nativeElement.querySelectorAll('.finish-step__highlights li'),
      ).toHaveLength(0);
    });

    it('shows a camera instead of the check mark', () => {
      // `name` is bound as a property, which the Ionic element reads.
      const icon = (
        fixture.debugElement.nativeElement as HTMLElement
      ).querySelector<HTMLElement & { name?: string }>(
        '.finish-step__badge ion-icon',
      );

      expect(icon?.name).toBe('camera-outline');
    });
  });
});
