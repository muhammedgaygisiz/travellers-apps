import { TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import {
  PlanDataAccessService,
  type PlanSpotItem,
} from 'bite-tribe/home-data-access';
import type { Spot } from 'model';
import { PATH, PlaceNavigationService } from 'utils';
import { PlanSpotSheetComponent } from '../plan-spot-sheet.component';

const spot = {
  placeId: 'jay-fai',
  name: 'Jay Fai',
  address: 'Bangkok',
  position: { latitude: 13.75, longitude: 100.5 },
} as Spot;
const item: PlanSpotItem = {
  kind: 'spot',
  key: 'spot:jay-fai',
  spot,
  tried: false,
};

type Sheet = {
  navigate: (item: PlanSpotItem) => void;
  createBite: (item: PlanSpotItem) => void;
  remove: (item: PlanSpotItem) => void;
};

describe(PlanSpotSheetComponent.name, () => {
  const plan = { prepareBiteAt: vi.fn(), removeSpot: vi.fn() };
  const placeNavigation = { open: vi.fn() };
  const navController = { navigateForward: vi.fn() };

  const create = (): { sheet: Sheet; closed: ReturnType<typeof vi.fn> } => {
    TestBed.overrideComponent(PlanSpotSheetComponent, {
      set: { template: '', imports: [] },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: PlanDataAccessService, useValue: plan },
        { provide: PlaceNavigationService, useValue: placeNavigation },
        { provide: NavController, useValue: navController },
      ],
    });
    const fixture = TestBed.createComponent(PlanSpotSheetComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    return { sheet: fixture.componentInstance as unknown as Sheet, closed };
  };

  afterEach(() => vi.clearAllMocks());

  it('navigates to the spot', () => {
    const { sheet, closed } = create();

    sheet.navigate(item);

    expect(placeNavigation.open).toHaveBeenCalledWith(spot);
    expect(closed).not.toHaveBeenCalled();
  });

  it('opens Create Bite on the spot and closes', () => {
    const { sheet, closed } = create();

    sheet.createBite(item);

    expect(plan.prepareBiteAt).toHaveBeenCalledWith(spot);
    expect(navController.navigateForward).toHaveBeenCalledWith([PATH.NEW_BITE]);
    expect(closed).toHaveBeenCalled();
  });

  it('removes the spot and closes', () => {
    const { sheet, closed } = create();

    sheet.remove(item);

    expect(plan.removeSpot).toHaveBeenCalledWith(spot);
    expect(closed).toHaveBeenCalled();
  });
});
