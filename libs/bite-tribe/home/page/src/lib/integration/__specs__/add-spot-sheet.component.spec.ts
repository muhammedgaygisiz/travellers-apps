import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AddSpotDataAccessService } from 'bite-tribe/home-data-access';
import type { GooglePlace } from 'model';
import { AddSpotSheetComponent } from '../add-spot-sheet.component';

const place = { placeId: 'g-1' } as GooglePlace;

describe(AddSpotSheetComponent.name, () => {
  const data = {
    googlePlaces: signal([]),
    googlePlacesLoading: signal(false),
    knownRestaurants: signal([]),
    position: signal(undefined),
    search: vi.fn(),
    addPlace: vi.fn().mockResolvedValue(undefined),
    addRestaurant: vi.fn(),
  };

  type Sheet = {
    onDismiss: () => void;
    addPlace: (place: GooglePlace) => void;
    addRestaurant: (id: string) => void;
  };

  const create = (
    bucketlistId?: string,
  ): { sheet: Sheet; closed: ReturnType<typeof vi.fn> } => {
    TestBed.overrideComponent(AddSpotSheetComponent, {
      set: { template: '', imports: [] },
    });
    TestBed.configureTestingModule({
      providers: [{ provide: AddSpotDataAccessService, useValue: data }],
    });
    const fixture = TestBed.createComponent(AddSpotSheetComponent);
    fixture.componentRef.setInput('bucketlistId', bucketlistId);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    return {
      sheet: fixture.componentInstance as unknown as Sheet,
      closed,
    };
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('adds to the list and closes, for a place and a known restaurant', () => {
    const { sheet, closed } = create('list-1');

    sheet.addPlace(place);
    sheet.addRestaurant('r-1');

    expect(data.addPlace).toHaveBeenCalledWith('list-1', place);
    expect(data.addRestaurant).toHaveBeenCalledWith('list-1', 'r-1');
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('adds nothing without a list', () => {
    const { sheet, closed } = create(undefined);

    sheet.addPlace(place);
    sheet.addRestaurant('r-1');

    expect(data.addPlace).not.toHaveBeenCalled();
    expect(data.addRestaurant).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });

  it('starts the next opening with a new search', () => {
    const { sheet, closed } = create('list-1');

    sheet.onDismiss();

    expect(data.search).toHaveBeenCalledWith('');
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
