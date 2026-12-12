import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ComponentRef } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { VendorSharingCard } from '../vendor-sharing-card';

const MockTranslocoService = {
  translate: jest.fn((key: string): string => key),
  config: { reRenderOnLangChange: false },
  langChanges$: of('en'),
  _loadDependencies: jest.fn(() => of({})),
};

describe(VendorSharingCard.name, () => {
  let fixture: ComponentFixture<VendorSharingCard>;
  let compRef: ComponentRef<VendorSharingCard>;

  const query = (testId: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

  const hint = (): string =>
    fixture.nativeElement
      .querySelector('.vendor-sharing-card__hint')
      ?.textContent.trim();

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    });
    fixture = TestBed.createComponent(VendorSharingCard);
    compRef = fixture.componentRef;
    compRef.setInput('vendorName', 'Bánh Mì Cart');
  });

  it('should name the vendor and explain sharing while it is off', () => {
    fixture.detectChanges();

    expect(query('vendor-sharing-name')?.textContent).toContain('Bánh Mì Cart');
    expect(hint()).toBe('vendor-sharing-hint-off');
    expect(query('vendor-sharing-problem')).toBeNull();
  });

  it('should say how often it reports while sharing', () => {
    compRef.setInput('sharing', true);
    fixture.detectChanges();

    expect(hint()).toBe('vendor-sharing-hint-on');
  });

  it('should warn that the position is not reaching guests while stalled', () => {
    compRef.setInput('sharing', true);
    compRef.setInput('stalled', true);
    fixture.detectChanges();

    expect(hint()).toBe('vendor-sharing-hint-stalled');
    expect(
      query('vendor-sharing-card')?.classList.contains(
        'vendor-sharing-card--stalled',
      ),
    ).toBe(true);
  });

  it('should not warn on a card that is not sharing', () => {
    compRef.setInput('stalled', true);
    fixture.detectChanges();

    expect(hint()).toBe('vendor-sharing-hint-off');
  });

  it('should say why sharing did not start', () => {
    compRef.setInput('problem', 'permission-denied');
    fixture.detectChanges();

    expect(query('vendor-sharing-problem')?.textContent.trim()).toBe(
      'vendor-sharing-permission-denied',
    );
  });

  it('should show progress and lock the switch while starting', () => {
    compRef.setInput('starting', true);
    fixture.detectChanges();

    expect(query('vendor-sharing-starting')).not.toBeNull();
  });

  it('should pass on the flip and show the true state, not the tap', () => {
    const emitted: boolean[] = [];
    fixture.componentInstance.shareChange.subscribe((share) =>
      emitted.push(share),
    );
    const target = { checked: true } as HTMLIonToggleElement;

    fixture.componentInstance.onToggle({
      target,
      detail: { checked: true },
    } as unknown as CustomEvent<{ checked: boolean }>);

    expect(emitted).toEqual([true]);
    expect(target.checked).toBe(false);
  });

  describe('keep sharing in the background', () => {
    it('should offer the switch only while sharing', () => {
      fixture.detectChanges();
      expect(query('vendor-sharing-background-toggle')).toBeNull();

      compRef.setInput('sharing', true);
      fixture.detectChanges();
      expect(query('vendor-sharing-background-toggle')).not.toBeNull();
    });

    it('should say sharing goes on in the background while it does', () => {
      compRef.setInput('sharing', true);
      compRef.setInput('background', true);
      fixture.detectChanges();

      expect(hint()).toBe('vendor-sharing-hint-background');
      expect(
        (
          query(
            'vendor-sharing-background-toggle',
          ) as HTMLIonToggleElement | null
        )?.checked,
      ).toBe(true);
    });

    it('should show it is asking for background access', () => {
      compRef.setInput('sharing', true);
      compRef.setInput('backgroundStarting', true);
      fixture.detectChanges();

      expect(query('vendor-sharing-background-starting')).not.toBeNull();
    });

    it('should say why when background access was refused', () => {
      compRef.setInput('sharing', true);
      compRef.setInput('problem', 'background-refused');
      fixture.detectChanges();

      expect(query('vendor-sharing-problem')?.textContent?.trim()).toBe(
        'vendor-sharing-background-refused',
      );
      expect(hint()).toBe('vendor-sharing-hint-on');
    });

    it('should emit the flip and show only what is true', () => {
      compRef.setInput('sharing', true);
      fixture.detectChanges();
      const emitted: boolean[] = [];
      fixture.componentInstance.backgroundChange.subscribe((value) =>
        emitted.push(value),
      );
      const toggle = query(
        'vendor-sharing-background-toggle',
      ) as HTMLIonToggleElement;

      toggle.dispatchEvent(
        new CustomEvent('ionChange', { detail: { checked: true } }),
      );

      expect(emitted).toEqual([true]);
      expect(toggle.checked).toBe(false);
    });
  });
});
