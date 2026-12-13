import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import {
  type SharedVendor,
  VendorSharingService,
} from 'bite-tribe/vendor-sharing-data-access';
import {
  VENDOR_SHARING_BODY_CLASS,
  VendorSharingBannerContainer,
} from '../vendor-sharing-banner.container';

const MockTranslocoService = {
  translate: jest.fn((key: string): string => key),
  config: { reRenderOnLangChange: false },
  langChanges$: of('en'),
  _loadDependencies: jest.fn(() => of({})),
};

describe(VendorSharingBannerContainer.name, () => {
  const sharing = signal<SharedVendor | undefined>(undefined);
  const stalled = signal(false);
  const service = {
    sharing,
    stalled,
    stop: jest.fn().mockResolvedValue(undefined),
  };

  const render = (): ComponentFixture<VendorSharingBannerContainer> => {
    TestBed.configureTestingModule({
      providers: [
        { provide: VendorSharingService, useValue: service },
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    });
    const fixture = TestBed.createComponent(VendorSharingBannerContainer);
    fixture.detectChanges();

    return fixture;
  };

  const query = (element: HTMLElement, testId: string): HTMLElement | null =>
    element.querySelector(`[data-testid="${testId}"]`);

  afterEach(() => {
    sharing.set(undefined);
    stalled.set(false);
    document.body.classList.remove(VENDOR_SHARING_BODY_CLASS);
  });

  it('should show nothing and make no room while nothing is shared', () => {
    const fixture = render();

    expect(
      query(fixture.nativeElement, 'vendor-sharing-banner-stop'),
    ).toBeNull();
    expect(document.body.classList).not.toContain(VENDOR_SHARING_BODY_CLASS);
  });

  it('should show the banner and make room for it while sharing', () => {
    sharing.set({ restaurantId: 'cart-1', name: 'Bánh Mì Cart' });
    const fixture = render();

    expect(
      query(fixture.nativeElement, 'vendor-sharing-banner-stop'),
    ).not.toBeNull();
    expect(document.body.classList).toContain(VENDOR_SHARING_BODY_CLASS);
  });

  it('should say the position is not reaching guests while stalled', () => {
    sharing.set({ restaurantId: 'cart-1', name: 'Bánh Mì Cart' });
    stalled.set(true);
    const fixture = render();

    expect(
      query(fixture.nativeElement, 'vendor-sharing-banner-text')?.textContent,
    ).toContain('vendor-sharing-banner-stalled');
    expect(fixture.nativeElement.classList).toContain(
      'bt-vendor-sharing-banner--stalled',
    );
  });

  it('should stop sharing from the banner', () => {
    sharing.set({ restaurantId: 'cart-1', name: 'Bánh Mì Cart' });
    const fixture = render();

    query(fixture.nativeElement, 'vendor-sharing-banner-stop')?.click();

    expect(service.stop).toHaveBeenCalled();
  });
});
