import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BucketlistsContainerComponent } from '../bucketlists.container';
import { provideIonicAngular } from '@ionic/angular';
import { signal } from '@angular/core';
import { addNecessaryIcons } from 'utils';
import { BucketlistsService } from '../bucketlists.service';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { TranslocoService } from '@jsverse/transloco';
import { CoachMarkStateService } from 'bite-tribe/coach-mark';
import { of } from 'rxjs';
import type { MockInstance } from 'vitest';

vi.mock('heic2any', () => vi.fn());

addNecessaryIcons();

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: vi.fn(),
  },
  langChanges$: of(),
};

describe('BucketlistsContainerComponent', () => {
  let component: BucketlistsContainerComponent;
  let fixture: ComponentFixture<BucketlistsContainerComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(),
        {
          provide: BucketlistsService,
          useValue: {
            bucketlists: signal(undefined),
            triedSpots: signal({}),
            refreshTriedSpots: vi.fn(),
            gotoBucketlistDetails: vi.fn(),
            createAndSaveToBucketList: vi.fn(),
            gotoEditBucketlist: vi.fn(),
            deleteBucketlist: vi.fn(),
            gotoRateBucketlist: vi.fn(),
          },
        },
        { provide: TranslocoService, useValue: MockTranslocoService },
        {
          // The coach mark stays hidden here, keeping the container test focused.
          provide: CoachMarkStateService,
          useValue: {
            hasSeen: vi.fn().mockResolvedValue(true),
            markSeen: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(BucketlistsContainerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('ionViewDidEnter', () => {
    let setCurrentScreenSpy: MockInstance;

    beforeEach(() => {
      setCurrentScreenSpy = vi.spyOn(FirebaseAnalytics, 'setCurrentScreen');
    });

    it('should call FirebaseAnalytics.setCurrentScreen with correct screen name', () => {
      component.ionViewDidEnter();

      expect(setCurrentScreenSpy).toHaveBeenCalledWith({
        screenName: 'My Bucketlists',
      });
    });
  });
});
