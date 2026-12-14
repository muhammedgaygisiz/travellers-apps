import { Injectable } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
} from '@jsverse/transloco';
import type { PlanItem } from 'bite-tribe/home-data-access';
import type { Bucketlist, Spot } from 'model';
import { of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { BucketlistPickerComponent } from '../bucketlist-picker.component';
import { TripPlanComponent } from '../trip-plan.component';
import { TripTabsComponent } from '../trip-tabs.component';

addNecessaryIcons();

/** Echoes each key, so the assertions name the copy the template chose. */
@Injectable()
class EchoLoader implements TranslocoLoader {
  getTranslation(): ReturnType<TranslocoLoader['getTranslation']> {
    return of({} as Translation);
  }
}

const list = (id: string, extra: Partial<Bucketlist> = {}): Bucketlist =>
  ({
    id,
    userId: 'owner',
    name: `List ${id}`,
    biteIds: ['a', 'b', 'c'],
    ...extra,
  }) as Bucketlist;

const byTestId = (root: HTMLElement, id: string): HTMLElement | null =>
  root.querySelector(`[data-testid="${id}"]`);

describe('trip plan components (issue #2501)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        provideTransloco({
          config: {
            availableLangs: ['en'],
            defaultLang: 'en',
            missingHandler: { logMissingKey: false },
          },
          loader: EchoLoader,
        }),
      ],
    });
  });

  describe(TripPlanComponent.name, () => {
    const render = (
      plan: Bucketlist | null | undefined,
    ): ComponentFixture<TripPlanComponent> => {
      const fixture = TestBed.createComponent(TripPlanComponent);
      fixture.componentRef.setInput('plan', plan);
      fixture.detectChanges();
      return fixture;
    };

    it('shows a skeleton while the lists are read', () => {
      const root = render(undefined).nativeElement as HTMLElement;

      expect(byTestId(root, 'trip-plan-loading')).not.toBeNull();
      expect(byTestId(root, 'trip-plan-empty')).toBeNull();
    });

    it('offers both choices without a plan', () => {
      const fixture = render(null);
      const root = fixture.nativeElement as HTMLElement;
      const create = vi.fn();
      const choose = vi.fn();
      fixture.componentInstance.createPlan.subscribe(create);
      fixture.componentInstance.choosePlan.subscribe(choose);

      byTestId(root, 'trip-plan-create')?.click();
      byTestId(root, 'trip-plan-use-list')?.click();

      expect(create).toHaveBeenCalledTimes(1);
      expect(choose).toHaveBeenCalledTimes(1);
    });

    it('names a linked plan and counts its spots with its Bites', () => {
      const fixture = render(
        list('1', {
          triedOutBites: [{ biteId: 'a' }] as Bucketlist['triedOutBites'],
          spots: [{ placeId: 'p' }] as Bucketlist['spots'],
        }),
      );
      const root = fixture.nativeElement as HTMLElement;
      const component = fixture.componentInstance as unknown as {
        tried: () => number;
        total: () => number;
        progress: () => number;
      };

      expect(byTestId(root, 'trip-plan-name')?.textContent).toContain('List 1');
      expect(component.tried()).toBe(1);
      expect(component.total()).toBe(4);
      expect(component.progress()).toBe(1 / 4);
    });

    it('switches and unlinks a linked plan', () => {
      const fixture = render(list('1'));
      const root = fixture.nativeElement as HTMLElement;
      const choose = vi.fn();
      const unlink = vi.fn();
      fixture.componentInstance.choosePlan.subscribe(choose);
      fixture.componentInstance.unlinkPlan.subscribe(unlink);

      byTestId(root, 'trip-plan-switch')?.click();
      byTestId(root, 'trip-plan-unlink')?.click();

      expect(choose).toHaveBeenCalledTimes(1);
      expect(unlink).toHaveBeenCalledTimes(1);
    });

    it('asks for a new spot from a linked plan (issue #2502)', () => {
      const fixture = render(list('1'));
      const add = vi.fn();
      fixture.componentInstance.addSpot.subscribe(add);

      byTestId(fixture.nativeElement as HTMLElement, 'add-spot')?.click();

      expect(add).toHaveBeenCalledTimes(1);
    });

    it('counts the tried spots and opens an item of the list (issue #2503)', () => {
      const fixture = render(
        list('1', {
          triedOutBites: [{ biteId: 'a' }] as Bucketlist['triedOutBites'],
          spots: [{ placeId: 'p' }] as Bucketlist['spots'],
        }),
      );
      const item: PlanItem = {
        kind: 'spot',
        key: 'spot:p',
        spot: { placeId: 'p', name: 'Jay Fai', address: 'Bangkok' } as Spot,
        tried: false,
      };
      fixture.componentRef.setInput('items', [item]);
      fixture.componentRef.setInput('triedSpots', 1);
      fixture.detectChanges();
      const open = vi.fn();
      fixture.componentInstance.openItem.subscribe(open);
      const component = fixture.componentInstance as unknown as {
        tried: () => number;
        progress: () => number;
      };

      (
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="spot:p"] ion-card',
        ) as HTMLElement
      ).click();

      expect(component.tried()).toBe(2);
      expect(component.progress()).toBe(2 / 4);
      expect(open).toHaveBeenCalledWith(item);
    });

    it('counts nothing for a list without Bites', () => {
      const fixture = render({ id: 'x', name: 'Empty' } as Bucketlist);
      const component = fixture.componentInstance as unknown as {
        tried: () => number;
        total: () => number;
      };

      expect(component.tried()).toBe(0);
      expect(component.total()).toBe(0);
    });
  });

  describe(BucketlistPickerComponent.name, () => {
    const render = (
      lists: Bucketlist[],
      selectedId?: string,
    ): ComponentFixture<BucketlistPickerComponent> => {
      const fixture = TestBed.createComponent(BucketlistPickerComponent);
      fixture.componentRef.setInput('bucketlists', lists);
      fixture.componentRef.setInput('selectedId', selectedId);
      fixture.detectChanges();
      return fixture;
    };
    type Picker = {
      choice: () => string | undefined;
      onChange: (event: CustomEvent<{ value?: string }>) => void;
      link: () => void;
    };

    it('says so when there is no list to pick', () => {
      const root = render([]).nativeElement as HTMLElement;

      expect(byTestId(root, 'bucketlist-picker-empty')).not.toBeNull();
    });

    it('starts on the current plan and links the list picked', () => {
      const fixture = render(
        [list('1'), list('2', { biteIds: undefined })],
        '1',
      );
      const picker = fixture.componentInstance as unknown as Picker;
      const pick = vi.fn();
      fixture.componentInstance.pick.subscribe(pick);

      expect(picker.choice()).toBe('1');

      picker.onChange(new CustomEvent('ionChange', { detail: { value: '2' } }));
      picker.link();

      expect(pick).toHaveBeenCalledWith('2');
    });

    it('links nothing before a list is picked', () => {
      const fixture = render([list('1')]);
      const pick = vi.fn();
      fixture.componentInstance.pick.subscribe(pick);

      (fixture.componentInstance as unknown as Picker).link();

      expect(pick).not.toHaveBeenCalled();
    });
  });

  describe(TripTabsComponent.name, () => {
    it('shows the Eaten count once the Bites are read', () => {
      const fixture = TestBed.createComponent(TripTabsComponent);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(byTestId(root, 'trip-eaten-count')).toBeNull();

      fixture.componentRef.setInput('eatenCount', 4);
      fixture.detectChanges();
      expect(byTestId(root, 'trip-eaten-count')?.textContent).toContain('4');
    });
  });
});
