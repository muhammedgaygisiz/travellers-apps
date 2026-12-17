import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FollowSuggestionsService } from 'bite-tribe/follow-suggestions-data-access';
import { HomeDataAccessService } from 'bite-tribe/home-data-access';
import { TribeSlotService } from 'bite-tribe/store';
import { YearRecapDataAccessService } from 'bite-tribe/year-recap-data-access';
import type { Bite, TribeSlot, YearRecapCard } from 'model';
import {
  HOME_ARRIVAL_LIMIT_MS,
  HomeArrivalService,
} from '../home-arrival.service';

const LINE: TribeSlot = { state: 'nearby', count: 3, authors: [] };
const CARD: YearRecapCard = { year: 2026, hasBites: false, photoBites: [] };

describe(HomeArrivalService.name, () => {
  const userId = signal<string | undefined>('me');
  const bites = signal<Bite[]>([]);
  const bitesLoading = signal(true);
  const slot = signal<TribeSlot | undefined>(undefined);
  const card = signal<YearRecapCard | undefined>(undefined);
  const cardSettled = signal(false);
  const suggestionsLoading = signal(false);
  let service: HomeArrivalService;

  const pass = (ms: number): void => {
    TestBed.tick();
    vi.advanceTimersByTime(ms);
    TestBed.tick();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    userId.set('me');
    bites.set([]);
    bitesLoading.set(true);
    slot.set(undefined);
    card.set(undefined);
    cardSettled.set(false);
    suggestionsLoading.set(false);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HomeDataAccessService,
          useValue: {
            userId,
            sortedHomeBites: bites,
            isBitesLoading: bitesLoading,
          },
        },
        { provide: TribeSlotService, useValue: { slot } },
        {
          provide: YearRecapDataAccessService,
          useValue: { card, cardSettled },
        },
        {
          provide: FollowSuggestionsService,
          useValue: { isLoading: suggestionsLoading },
        },
      ],
    });
    service = TestBed.inject(HomeArrivalService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('waits for nothing before home has opened', () => {
    pass(HOME_ARRIVAL_LIMIT_MS);

    expect(service.waiting()).toBe(false);
  });

  it('shows the card and the slot together once both have their answer', () => {
    service.start();
    bites.set([{ id: 'a' } as Bite]);
    slot.set(LINE);
    pass(100);

    expect(service.waiting()).toBe(true);
    expect(service.tribeSlot()).toBeUndefined();
    expect(service.yearRecapCard()).toBeUndefined();

    card.set(CARD);
    cardSettled.set(true);
    pass(0);

    expect(service.waiting()).toBe(false);
    expect(service.tribeSlot()).toEqual(LINE);
    expect(service.yearRecapCard()).toEqual(CARD);
  });

  it('waits for the suggestions an empty slot shows', () => {
    service.start();
    cardSettled.set(true);
    slot.set({ state: 'empty' });
    suggestionsLoading.set(true);
    pass(0);
    expect(service.waiting()).toBe(true);

    suggestionsLoading.set(false);
    pass(0);
    expect(service.waiting()).toBe(false);
  });

  it('counts the limit from the moment the feed is ready', () => {
    service.start();
    pass(HOME_ARRIVAL_LIMIT_MS * 2);
    expect(service.waiting()).toBe(true);

    bitesLoading.set(false);
    pass(HOME_ARRIVAL_LIMIT_MS - 1);
    expect(service.waiting()).toBe(true);

    pass(1);
    expect(service.waiting()).toBe(false);
  });

  it('keeps what comes too late away until the next visit', () => {
    service.start();
    bites.set([{ id: 'a' } as Bite]);
    slot.set(LINE);
    pass(HOME_ARRIVAL_LIMIT_MS);
    expect(service.tribeSlot()).toEqual(LINE);

    card.set(CARD);
    cardSettled.set(true);
    pass(0);
    expect(service.yearRecapCard()).toBeUndefined();

    service.admitLate();
    expect(service.yearRecapCard()).toEqual(CARD);
    expect(service.tribeSlot()).toEqual(LINE);
  });

  it('does not cut the wait short on the first visit', () => {
    service.start();
    service.admitLate();

    expect(service.waiting()).toBe(true);
  });

  it('waits again for another account', () => {
    service.start();
    slot.set(LINE);
    cardSettled.set(true);
    pass(0);
    expect(service.waiting()).toBe(false);

    slot.set(undefined);
    userId.set('you');

    expect(service.waiting()).toBe(true);
  });
});
