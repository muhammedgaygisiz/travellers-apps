import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { YourTribeService } from 'bite-tribe/store';
import type { Bite } from 'model';
import { MapService } from '../map.service';
import { YourTribeMapContainerComponent } from '../your-tribe-map.container.component';

jest.mock('@capacitor-firebase/analytics');

/** Stands in for the map, which needs a real canvas, to read what it is given. */
@Component({ selector: 'map-page', template: '' })
class MapPageStub {
  bites = input<Bite[]>([]);
  isAuthenticated = input(false);
  userId = input<string>();
  logoutClick = output();
  likeButtonClick = output();
  biteClick = output<Bite>();
}

describe(YourTribeMapContainerComponent.name, () => {
  it("puts the page's Bites on the map and no others", () => {
    const tribeBites = [{ id: 'b1' } as Bite];
    const biteClicked = jest.fn();

    TestBed.configureTestingModule({
      providers: [
        {
          provide: MapService,
          useValue: {
            bites: signal([{ id: 'everyone' } as Bite]),
            isAuthenticated: signal(true),
            userId: signal('me'),
            biteClicked,
          },
        },
        { provide: YourTribeService, useValue: { bites: signal(tribeBites) } },
      ],
    });
    TestBed.overrideComponent(YourTribeMapContainerComponent, {
      set: { imports: [MapPageStub] },
    });

    const fixture = TestBed.createComponent(YourTribeMapContainerComponent);
    fixture.detectChanges();

    const map = fixture.debugElement.query(By.directive(MapPageStub))
      .componentInstance as MapPageStub;

    expect(map.bites()).toBe(tribeBites);

    map.biteClick.emit(tribeBites[0]);
    expect(biteClicked).toHaveBeenCalledWith(tribeBites[0]);

    fixture.componentInstance.ionViewDidEnter();
    expect(FirebaseAnalytics.setCurrentScreen).toHaveBeenCalledWith({
      screenName: 'Your Tribe Map',
    });
  });
});
