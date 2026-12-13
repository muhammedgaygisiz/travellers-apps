import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { TranslocoService } from '@jsverse/transloco';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { FloorPlanDataAccessService } from 'bite-tribe-business/floor-plan-data-access';
import { ConnectionStatus } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import { NetworkStatusService } from 'common/networkstatus';
import {
  TableAssistanceQueueService,
  TableAssistanceSnapshot,
  TableOrderQueueService,
  TableOrderQueueSnapshot,
  TableStateDataAccessService,
  TableStateSnapshot,
  TableTransitionQueueService,
} from 'bite-tribe-business/table-management-data-access';
import {
  RestaurantTable,
  Room,
  TableAssistanceRequest,
  TableOrder,
  TableState,
  TableStatus,
} from 'model';
import { BehaviorSubject, of } from 'rxjs';
import { AnalyticsService, AuthService } from 'ta-firestore';
import { ToastService } from 'toast';
import { v4 as uuid } from 'uuid';
import { STALE_AFTER_MS, TablePlanService } from '../table-plan.service';

// The real queue runs in these specs rather than a stand-in, because what the
// page does with a transition now depends on what the queue decided to do with
// it. Only the device storage under it is replaced (GitHub issue #1096).
jest.mock('@capacitor/preferences', () => ({
  Preferences: { get: jest.fn(), set: jest.fn(), remove: jest.fn() },
}));

// Keys minted in order and reset per test, so two transitions queued in one
// test are two entries rather than one overwriting the other.
jest.mock('uuid', () => ({ v4: jest.fn() }));

const preferences = Preferences as unknown as Record<string, jest.Mock>;
const mintKey = uuid as jest.Mock;

const NOW = 1_760_000_000_000;

const room = (id: string, name: string, order: number): Room => ({
  id,
  name,
  order,
  size: { width: 8000, height: 12_000 },
  objects: [],
  version: 1,
});

const table = (id: string, roomId: string): RestaurantTable => ({
  id,
  label: id.replace('table-', ''),
  roomId,
  position: { x: 1500, y: 3000 },
  rotation: 0,
  seats: 4,
  enabled: true,
  shape: 'round',
  diameter: 900,
});

const state = (
  tableId: string,
  status: TableStatus,
  over: Partial<TableState> = {},
): TableState => ({
  tableId,
  restaurantId: 'restaurant-1',
  status,
  since: NOW,
  updatedByUserId: 'host-1',
  ...over,
});

/**
 * The live view during service (GitHub issue #1093).
 *
 * Everything here is a read. The one thing the whole surface must never do is
 * write the floor plan, so the data access is a set of spies and the absence of
 * a call is asserted rather than assumed.
 */
describe(TablePlanService.name, () => {
  let service: TablePlanService;
  let feed: BehaviorSubject<TableStateSnapshot>;
  let orderFeed: BehaviorSubject<TableOrderQueueSnapshot>;
  let assistanceFeed: BehaviorSubject<TableAssistanceSnapshot>;
  let connection: WritableSignal<ConnectionStatus | undefined>;
  let floorPlan: Record<string, jest.Mock>;

  /**
   * One delivery of the listener, as the data access now shapes it.
   *
   * Kept behind the same `states.next([...])` the specs were written against:
   * what changed with issue #1096 is that a delivery carries when it arrived
   * and whether the listener is still alive, not what the room looks like.
   */
  const states = {
    next: (list: TableState[], over: Partial<TableStateSnapshot> = {}): void =>
      feed.next({ states: list, at: Date.now(), live: true, ...over }),
  };

  /** One delivery of the order listener, as the queue's data access shapes it. */
  const orders = {
    next: (list: Partial<TableOrder>[]): void =>
      orderFeed.next({
        orders: list as TableOrder[],
        at: Date.now(),
        live: true,
      }),
  };

  /** One delivery of the signals listener (GitHub issue #1106). */
  const assistance = {
    next: (list: Partial<TableAssistanceRequest>[]): void =>
      assistanceFeed.next({
        requests: list as TableAssistanceRequest[],
        at: Date.now(),
        live: true,
      }),
  };

  const goOffline = (): void => connection.set({ connected: false } as never);

  /**
   * The signal coming back, and the queue draining behind it.
   *
   * The replay is one round trip per entry, chained rather than fanned out, so
   * it needs more turns of the microtask queue than {@link settle} gives a
   * resource - and it is started by an effect rather than awaited by the
   * caller, so there is no promise to hold on to.
   */
  const reconnect = async (): Promise<void> => {
    connection.set({ connected: true } as never);

    for (let round = 0; round < 20; round += 1) {
      TestBed.tick();
      await Promise.resolve();
    }
  };

  let transition: jest.Mock;
  let present: jest.Mock;
  let logEvent: jest.Mock;
  let logout: jest.Mock;
  let getDocument: jest.SpyInstance;
  let currentRestaurantId: WritableSignal<string | undefined>;
  const restaurantId = new BehaviorSubject<string | undefined>('restaurant-1');

  /**
   * Lets the resources notice a changed parameter, run their loader and settle.
   *
   * Three rounds rather than one: a `resource` reloads from an effect, so the
   * parameter change, the loader's promise and the status it resolves to are
   * three separate turns of the microtask queue.
   */
  const settle = async (): Promise<void> => {
    for (let round = 0; round < 3; round += 1) {
      TestBed.tick();
      await Promise.resolve();
      await Promise.resolve();
    }

    TestBed.tick();
  };

  beforeEach(async () => {
    jest.useFakeTimers().setSystemTime(NOW);
    orderFeed = new BehaviorSubject<TableOrderQueueSnapshot>({
      orders: [],
      at: NOW,
      live: true,
    });
    assistanceFeed = new BehaviorSubject<TableAssistanceSnapshot>({
      requests: [],
      at: NOW,
      live: true,
    });
    feed = new BehaviorSubject<TableStateSnapshot>({
      states: [],
      at: NOW,
      live: true,
    });
    connection = signal<ConnectionStatus | undefined>({
      connected: true,
    } as never);
    let minted = 0;

    mintKey.mockImplementation(() => `request-${++minted}`);
    preferences['get'].mockResolvedValue({ value: null });
    preferences['set'].mockResolvedValue(undefined);
    preferences['remove'].mockResolvedValue(undefined);
    logout = jest.fn();
    present = jest.fn().mockResolvedValue(undefined);
    logEvent = jest.fn();
    transition = jest
      .fn()
      .mockImplementation(({ tableId, status, expectedStatus }) =>
        Promise.resolve({
          restaurantId: 'restaurant-1',
          tableId,
          from: expectedStatus,
          to: status,
          since: NOW + 500,
          transitionId: `transition-${tableId}`,
        }),
      );
    currentRestaurantId = signal<string | undefined>('restaurant-1');
    restaurantId.next('restaurant-1');

    // The restaurant is read for its name alone, and through Firestore rather
    // than the floor-plan data access, so it is stubbed apart from the plan.
    getDocument = jest
      .spyOn(FirebaseFirestore, 'getDocument')
      .mockResolvedValue({
        snapshot: { id: 'restaurant-1', data: { name: 'Trattoria Roma' } },
      } as unknown as Awaited<
        ReturnType<typeof FirebaseFirestore.getDocument>
      >);

    floorPlan = {
      loadRooms: jest
        .fn()
        .mockResolvedValue([
          room('room-1', 'Dining', 0),
          room('room-2', 'Terrace', 1),
        ]),
      loadTables: jest
        .fn()
        .mockResolvedValue([
          table('table-1', 'room-1'),
          table('table-2', 'room-1'),
          table('table-9', 'room-2'),
        ]),
      saveRoom: jest.fn(),
      saveTable: jest.fn(),
      saveDraft: jest.fn(),
    };

    await configure();
  });

  /**
   * The injector, built apart from the fixtures above so a spec can throw it
   * away and open the page again - which is what a tablet reloaded mid-service
   * does, and the only way to exercise a queue read back from device storage.
   */
  const configure = async (): Promise<void> => {
    TestBed.configureTestingModule({
      providers: [
        TablePlanService,
        { provide: FloorPlanDataAccessService, useValue: floorPlan },
        TableTransitionQueueService,
        {
          provide: TableStateDataAccessService,
          useValue: {
            tableStates$: jest.fn(() => feed.asObservable()),
            transition,
          },
        },
        // The plan reads the open orders through their own listener so it can
        // badge the tables the kitchen still owes (GitHub issue #1105).
        {
          provide: TableOrderQueueService,
          useValue: { openOrders$: jest.fn(() => orderFeed.asObservable()) },
        },
        // And the signals through theirs, so it can mark the tables that are
        // calling for somebody (GitHub issue #1106).
        {
          provide: TableAssistanceQueueService,
          useValue: {
            requests$: jest.fn(() => assistanceFeed.asObservable()),
          },
        },
        { provide: NetworkStatusService, useValue: { status: connection } },
        {
          provide: AuthService,
          useValue: { getUser: (): { uid: string } => ({ uid: 'host-1' }) },
        },
        { provide: ToastService, useValue: { present } },
        { provide: AnalyticsService, useValue: { logEvent } },
        {
          provide: BiteTribeStoreService,
          useValue: {
            restaurantIdFromUrl: currentRestaurantId,
            restaurantIdFromUrl$: restaurantId.asObservable(),
            isAuthenticated: signal(true),
            logout,
          },
        },
        {
          provide: TranslocoService,
          useValue: {
            langChanges$: of('en'),
            getActiveLang: (): string => 'en',
            translate: (
              key: string,
              params?: Record<string, number>,
            ): string =>
              params === undefined ? key : `${key}:${params['minutes']}`,
          },
        },
      ],
    });

    service = TestBed.inject(TablePlanService);
    await settle();
  };

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('opens on the first room without anybody choosing one', () => {
    expect(service.selectedRoom()?.id).toBe('room-1');
  });

  /**
   * A page headed "Tables" showing a room called "Terrace" does not say whose
   * terrace it is, and a staff account may work at a restaurant whose name is
   * the only thing distinguishing it from the last shift.
   */
  it('names the restaurant the room belongs to', () => {
    expect(getDocument).toHaveBeenCalledWith({
      reference: 'restaurants/restaurant-1',
    });
    expect(service.restaurantName()).toBe('Trattoria Roma');
    expect(service.isAuthenticated()).toBe(true);
  });

  it('names nothing when the restaurant document is gone', async () => {
    getDocument.mockResolvedValue({ snapshot: undefined } as unknown as Awaited<
      ReturnType<typeof FirebaseFirestore.getDocument>
    >);
    currentRestaurantId.set('restaurant-2');
    await settle();

    expect(service.restaurantName()).toBe('');
  });

  /**
   * The route parameter is absent for one frame on a cold start, and nothing
   * may be read against a restaurant nobody has named yet.
   */
  it('reads nothing before the route names a restaurant', async () => {
    getDocument.mockClear();
    currentRestaurantId.set(undefined);
    restaurantId.next(undefined);
    await settle();

    expect(service.roomsValue()).toEqual([]);
    expect(service.tablesValue()).toEqual([]);
    expect(service.restaurantName()).toBe('');
    expect(getDocument).not.toHaveBeenCalled();
  });

  it('draws only the tables of the open room', () => {
    expect(service.items().map((item) => item.id)).toEqual([
      'table-1',
      'table-2',
    ]);
  });

  /**
   * The room view stays the primary screen (GitHub issue #1105): which tables
   * the kitchen still owes is answered here, and what those orders are is one
   * press away in the queue.
   */
  describe('the open orders on the plan', () => {
    const queued = (id: string, tableId: string): Partial<TableOrder> => ({
      id,
      restaurantId: 'restaurant-1',
      visitId: 'visit-1',
      tableId,
      status: 'submitted',
      submittedAt: NOW,
    });

    it('badges a table with what the kitchen still owes it', () => {
      orders.next([
        queued('a', 'table-1'),
        queued('b', 'table-1'),
        queued('c', 'table-2'),
      ]);

      expect(service.items().map((item) => [item.id, item.openOrders])).toEqual(
        [
          ['table-1', 2],
          ['table-2', 1],
        ],
      );
    });

    /**
     * Absent rather than zero, so the canvas has one state for "no badge"
     * rather than two - and a plan opened before the order listener has
     * delivered draws no badges instead of a nought on every table.
     */
    it('leaves a table with nothing outstanding unbadged', () => {
      orders.next([queued('a', 'table-1')]);

      expect(
        service.items().find((item) => item.id === 'table-2')?.openOrders,
      ).toBeUndefined();
      expect(service.openOrderCount()).toBe(1);
    });

    it('counts the whole restaurant, not the open room', () => {
      orders.next([queued('a', 'table-1'), queued('b', 'table-9')]);

      expect(service.openOrderCount()).toBe(2);
    });
  });

  /**
   * A guest calling for somebody, marked on the plan (GitHub issue #1106).
   *
   * The sentence rather than the kinds, because the canvas is a `type:ui`
   * library and holds no vocabulary: what it draws is one mark, and what it
   * reads out is what the caller translated.
   */
  describe('the tables that are calling', () => {
    const calling = (
      tableId: string,
      kind: 'callStaff' | 'requestBill' = 'callStaff',
      status: 'open' | 'acknowledged' = 'open',
    ): Partial<TableAssistanceRequest> => ({
      id: `${tableId.length}_${tableId}_${kind}`,
      restaurantId: 'restaurant-1',
      tableId,
      kind,
      status,
      requestedAt: NOW,
      lastRequestedAt: NOW,
      requestedByUserIds: ['guest-1'],
    });

    it('marks the table with what it is asking for, translated', () => {
      assistance.next([calling('table-1')]);

      expect(
        service.items().find((item) => item.id === 'table-1')?.assistanceLabel,
      ).toBe('assistance-kind-callStaff');
    });

    it('names both where a table is asking for both', () => {
      assistance.next([calling('table-1'), calling('table-1', 'requestBill')]);

      expect(
        service.items().find((item) => item.id === 'table-1')?.assistanceLabel,
      ).toBe('assistance-kind-callStaff, assistance-kind-requestBill');
    });

    /**
     * Absent rather than empty, so the canvas has one state for "no marker" -
     * and a plan opened before the listener has delivered marks nothing rather
     * than marking every table.
     */
    it('leaves a table nobody is calling from unmarked', () => {
      assistance.next([calling('table-1')]);

      expect(
        service.items().find((item) => item.id === 'table-2')?.assistanceLabel,
      ).toBeUndefined();
    });

    it('clears the mark once somebody has answered', () => {
      assistance.next([calling('table-1', 'callStaff', 'acknowledged')]);

      expect(
        service.items().find((item) => item.id === 'table-1')?.assistanceLabel,
      ).toBeUndefined();
      expect(service.assistanceCount()).toBe(0);
    });

    /**
     * The restaurant and not the open room, like the order count beside it: the
     * queue the badge leads to is the restaurant's, and a host reading the
     * terrace still has the cellar to answer.
     */
    it('counts the whole restaurant for the header badge', () => {
      assistance.next([calling('table-1'), calling('table-9')]);

      expect(service.assistanceCount()).toBe(2);
    });

    /**
     * Signals rather than tables, so the number matches the list the badge
     * leads to: a table asking for both is two things somebody has to do.
     */
    it('counts a table asking for both twice', () => {
      assistance.next([calling('table-1'), calling('table-1', 'requestBill')]);

      expect(service.assistanceCount()).toBe(2);
    });
  });

  it('switches rooms without reading anything again', () => {
    service.selectRoom('room-2');

    expect(service.selectedRoom()?.id).toBe('room-2');
    expect(service.items().map((item) => item.id)).toEqual(['table-9']);
    expect(floorPlan['loadTables']).toHaveBeenCalledTimes(1);
  });

  /**
   * The acceptance criterion the whole view turns on: a change made on another
   * device is on this one without anything being asked for again.
   */
  it('redraws when a state arrives from another device', () => {
    expect(service.items()[0].status).toBe('available');

    states.next([state('table-1', 'occupied')]);

    expect(service.items()[0].status).toBe('occupied');
    expect(service.items()[0].statusLabel).toBe('table-status-occupied');
  });

  it('counts the open room for the summary bar', () => {
    states.next([state('table-1', 'occupied')]);

    expect(service.summary()).toEqual([
      { status: 'available', count: 1 },
      { status: 'occupied', count: 1 },
      { status: 'reserved', count: 0 },
      { status: 'cleaning', count: 0 },
    ]);
  });

  /**
   * Whether what is on screen is current (GitHub issues #1093, #1096).
   *
   * A plan drawn before the first snapshot is a plan of defaults, and a room
   * where everything looks free has to be distinguishable from a room nothing
   * has been heard about yet - and from a room whose last news is an hour old.
   */
  describe('saying whether the room is live', () => {
    it('is live once the listener has delivered and the device is connected', () => {
      expect(service.liveStatus()).toBe('live');
    });

    /** A listener the SDK detached is a plan that has silently stopped. */
    it('is not live when the listener has stopped delivering', () => {
      states.next([], { live: false });

      expect(service.liveStatus()).toBe('offline');
    });

    it('is not live when the device has lost its connection', () => {
      goOffline();

      expect(service.liveStatus()).toBe('offline');
    });

    /**
     * Age alone says nothing: a room nobody has touched for an hour delivers
     * nothing and is perfectly live. The threshold applies only once the
     * connection is known to be gone.
     */
    it('stays live through a quiet room', () => {
      jest.advanceTimersByTime(STALE_AFTER_MS * 4);

      expect(service.liveStatus()).toBe('live');
    });

    it('calls the room stale once the gap outlasts the threshold', () => {
      goOffline();
      jest.advanceTimersByTime(STALE_AFTER_MS * 2);

      expect(service.liveStatus()).toBe('stale');
      expect(service.lastUpdated()).toBeDefined();
    });
  });

  /**
   * A failed read resolves to an empty list through `resourceValue`, and a page
   * that took that at face value would tell staff their restaurant has no rooms
   * in the middle of a service. Either read failing is the terminal state.
   */
  it.each([['loadRooms'], ['loadTables']])(
    'reports a failed %s as a failure rather than as an empty room',
    async (reader) => {
      expect(service.loadFailed()).toBe(false);

      floorPlan[reader].mockRejectedValue(new Error('offline'));
      currentRestaurantId.set('restaurant-2');
      await settle();

      expect(service.loadFailed()).toBe(true);
    },
  );

  it('advances the time in state as the clock moves', () => {
    states.next([state('table-1', 'occupied', { since: NOW - 60_000 })]);

    expect(service.items()[0].statusDuration).toBe(
      'table-status-elapsed-minutes:1',
    );

    jest.setSystemTime(NOW + 4 * 60_000);
    jest.advanceTimersByTime(30_000);

    expect(service.items()[0].statusDuration).toBe(
      'table-status-elapsed-minutes:5',
    );
  });

  it('runs no clock on a free table', () => {
    expect(service.items()[0].statusDuration).toBeUndefined();
  });

  describe('selection', () => {
    it('describes the one table staff picked', () => {
      states.next([state('table-1', 'cleaning', { note: 'Wobbly leg' })]);
      service.select(['table-1']);

      expect(service.selectedTable()).toEqual(
        expect.objectContaining({
          status: 'cleaning',
          statusLabel: 'table-status-cleaning',
          note: 'Wobbly leg',
        }),
      );
    });

    /**
     * Selecting a wall in the editor is how it is moved; on this view it would
     * open a detail panel about a wall.
     */
    it('refuses to select anything that is not a table', () => {
      service.select(['wall-1']);

      expect(service.selectedIds()).toEqual([]);
      expect(service.selectedTable()).toBeUndefined();
    });

    it('describes nothing while several are selected', () => {
      service.select(['table-1', 'table-2']);

      expect(service.selectedTable()).toBeUndefined();
    });

    /** A held table is a picked table, which is what #1094 opens its sheet on. */
    it('picks the table a long press landed on', () => {
      service.activateTable('table-2');

      expect(service.selectedIds()).toEqual(['table-2']);
    });

    /**
     * The selection belongs to the room it was made in: keeping it would leave
     * the detail panel describing a table in a room that is no longer on
     * screen.
     */
    it('drops the selection when the room changes', () => {
      service.select(['table-1']);
      service.selectRoom('room-2');

      expect(service.selectedIds()).toEqual([]);
    });

    it('puts the detail away on request', () => {
      service.select(['table-1']);
      service.clearSelection();

      expect(service.selectedIds()).toEqual([]);
      expect(service.selectedTable()).toBeUndefined();
    });

    /** A table with no note and a stopped clock still describes itself. */
    it('describes a free table without a clock or a note', () => {
      service.select(['table-1']);

      expect(service.selectedTable()).toEqual(
        expect.objectContaining({ status: 'available' }),
      );
      expect(service.selectedTable()?.duration).toBeUndefined();
      expect(service.selectedTable()?.note).toBeUndefined();
    });
  });

  /**
   * The actions (GitHub issue #1094).
   *
   * The backend is the only writer, so everything here is about what the view
   * sends it, what the view shows meanwhile, and what it does when the answer
   * is no.
   */
  describe('acting on a table', () => {
    /**
     * A held table opens the sheet, which is the criterion about one
     * interaction: the table and its actions are one gesture apart.
     */
    it('opens the actions on the table a long press landed on', () => {
      service.activateTable('table-1');

      expect(service.actionTarget()?.table.id).toBe('table-1');
      expect(service.selectedIds()).toEqual(['table-1']);
    });

    /**
     * The criterion that matters most: a disallowed transition is not offered
     * rather than offered and then rejected.
     */
    it('offers only what the table can currently do', () => {
      states.next([state('table-1', 'cleaning')]);
      service.activateTable('table-1');

      expect(service.actions().map((action) => action.to)).toEqual([
        'available',
        'disabled',
      ]);
    });

    /** A table somebody else moves re-offers itself under the open sheet. */
    it('re-offers the table when it changes under the sheet', () => {
      service.activateTable('table-1');
      expect(service.actions().map((action) => action.to)).toContain(
        'occupied',
      );

      states.next([state('table-1', 'disabled')]);

      expect(service.actions().map((action) => action.to)).toEqual([
        'available',
      ]);
    });

    it('closes the sheet on request and on a cleared selection', () => {
      service.activateTable('table-1');
      service.closeActions();
      expect(service.actionTarget()).toBeUndefined();

      service.activateTable('table-1');
      service.clearSelection();
      expect(service.actionTarget()).toBeUndefined();
    });

    /**
     * The expected status is what turns a race into a sentence, and it is the
     * status the view was showing at the moment the button was pressed.
     */
    it('asks the backend to move the table from what it was showing', async () => {
      states.next([state('table-1', 'occupied')]);
      service.activateTable('table-1');
      await service.applyAction({ to: 'cleaning' });

      expect(transition).toHaveBeenCalledWith({
        restaurantId: 'restaurant-1',
        tableId: 'table-1',
        status: 'cleaning',
        expectedStatus: 'occupied',
        requestId: 'request-1',
      });
      expect(service.actionTarget()).toBeUndefined();
    });

    /**
     * The count has nowhere durable to live until the visit of issue #1095,
     * and the audit entry's reason is the field whose purpose is why a
     * transition happened.
     */
    it('records a party size on the audit entry', async () => {
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied', guests: 4 });

      expect(transition).toHaveBeenCalledWith(
        expect.objectContaining({ reason: 'Party of 4' }),
      );
    });

    it('sends no reason when no count was entered', async () => {
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(transition).toHaveBeenCalledWith(
        expect.not.objectContaining({ reason: expect.anything() }),
      );
    });

    /**
     * The table changes on the tap, because a plan that waits for the round
     * trip reads as a tap that missed - and is answered with a second tap the
     * backend then refuses.
     */
    it('shows the new status before the backend has answered', async () => {
      let settle: (value: unknown) => void = () => undefined;

      transition.mockReturnValue(
        new Promise((resolve) => {
          settle = resolve;
        }),
      );

      service.activateTable('table-1');
      const applied = service.applyAction({ to: 'occupied' });

      expect(service.items()[0].status).toBe('occupied');

      settle({ since: NOW + 500 });
      await applied;
    });

    /**
     * Not when the callable resolves - when the snapshot carrying it arrives.
     * Dropping the guess early is the flicker that makes staff doubt the
     * screen.
     */
    it('keeps it on screen until the listener delivers the same thing', async () => {
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(service.items()[0].status).toBe('occupied');

      states.next([state('table-1', 'occupied', { since: NOW + 500 })]);

      expect(service.items()[0].status).toBe('occupied');
      expect(service.items()[0].statusDuration).toBeDefined();
    });

    /**
     * The rollback is a deletion, because the true status was never
     * overwritten - it is still underneath.
     */
    it('rolls back and says who got there first on a conflict', async () => {
      states.next([state('table-1', 'available')]);
      transition.mockRejectedValue({
        code: 'functions/aborted',
        message: 'The table is occupied now, not available.',
      });

      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(service.items()[0].status).toBe('available');
      expect(present).toHaveBeenCalledWith({
        messageKey: 'table-action-conflict',
        outcome: 'failure',
      });
    });

    it.each([
      ['functions/failed-precondition', 'table-action-not-allowed'],
      ['functions/permission-denied', 'table-action-permission'],
      ['functions/internal', 'table-action-failed'],
    ])('explains %s in its own words', async (code, messageKey) => {
      transition.mockRejectedValue({ code, message: '' });

      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(service.items()[0].status).toBe('available');
      expect(present).toHaveBeenCalledWith({ messageKey, outcome: 'failure' });
    });

    it('asks for nothing when the sheet is not open', async () => {
      await service.applyAction({ to: 'occupied' });

      expect(transition).not.toHaveBeenCalled();
    });
  });

  /** The end-of-service reset (GitHub issue #1094). */
  describe('the batch', () => {
    it('starts empty and leaves empty', () => {
      service.select(['table-1']);
      service.toggleBulkMode();

      expect(service.bulkMode()).toBe(true);
      expect(service.selectedIds()).toEqual([]);

      service.select(['table-1']);
      service.toggleBulkMode();

      expect(service.bulkMode()).toBe(false);
      expect(service.selectedIds()).toEqual([]);
    });

    /**
     * The canvas reports every read-only tap as "this table alone", because a
     * shift-click is not a gesture a host holding a tablet has. The toggle is
     * the service's.
     */
    it('adds and removes a table per tap while assembling one', () => {
      service.toggleBulkMode();

      service.select(['table-1']);
      service.select(['table-2']);
      expect(service.selectedIds()).toEqual(['table-1', 'table-2']);

      service.select(['table-1']);
      expect(service.selectedIds()).toEqual(['table-2']);

      // Tapping the plan beside a table clears, in both modes.
      service.select([]);
      expect(service.selectedIds()).toEqual([]);
    });

    /** A held table is one more table in the batch, not one to act on alone. */
    it('opens no sheet while a batch is being assembled', () => {
      service.toggleBulkMode();
      service.activateTable('table-1');

      expect(service.actionTarget()).toBeUndefined();
      expect(service.selectedIds()).toEqual(['table-1']);
    });

    it('takes the whole open room in one press', () => {
      service.toggleBulkMode();
      service.selectAllInRoom();

      expect(service.selectedIds()).toEqual(['table-1', 'table-2']);
    });

    /**
     * A table already free has nothing to reset and a party still ordering is
     * not one anybody meant to clear, so neither is sent to the backend to be
     * refused.
     */
    it('counts only the tables the reset would actually free', () => {
      states.next([state('table-1', 'occupied'), state('table-2', 'ordering')]);
      service.toggleBulkMode();
      service.selectAllInRoom();

      expect(service.selectedCount()).toBe(2);
      expect(service.freeableCount()).toBe(1);
    });

    it('frees every table in the batch that can be freed', async () => {
      states.next([
        state('table-1', 'occupied'),
        state('table-2', 'awaitingPayment'),
      ]);
      service.toggleBulkMode();
      service.selectAllInRoom();
      await service.freeSelectedTables();

      expect(transition).toHaveBeenCalledTimes(2);
      expect(transition).toHaveBeenCalledWith(
        expect.objectContaining({
          tableId: 'table-2',
          status: 'available',
          expectedStatus: 'awaitingPayment',
        }),
      );
      expect(service.selectedIds()).toEqual([]);
      expect(present).toHaveBeenCalledWith({
        messageKey: 'table-bulk-freed',
        params: { count: 2 },
        outcome: 'success',
      });
    });

    /**
     * One toast for the batch rather than one per table, and a batch that half
     * worked has to say so - the tables it could not free are still on the
     * plan, showing what they are actually doing.
     */
    it('says how much of a half-finished reset worked', async () => {
      states.next([state('table-1', 'occupied'), state('table-2', 'occupied')]);
      transition.mockRejectedValueOnce({ code: 'functions/aborted' });

      service.toggleBulkMode();
      service.selectAllInRoom();
      await service.freeSelectedTables();

      expect(present).toHaveBeenLastCalledWith({
        messageKey: 'table-bulk-freed-partial',
        params: { count: 1, total: 2 },
        outcome: 'failure',
      });
    });

    it('does nothing when the batch has nothing to free', async () => {
      service.toggleBulkMode();
      service.selectAllInRoom();
      await service.freeSelectedTables();

      expect(transition).not.toHaveBeenCalled();
      expect(present).not.toHaveBeenCalled();
    });
  });

  /**
   * The staff view in a basement dining room (GitHub issue #1096).
   *
   * The queue underneath is tested on its own; what is asserted here is what
   * the *room* looks like while it is holding something - because the claim
   * the issue makes is that the view keeps working, not merely that the
   * transitions survive.
   */
  describe('working without a signal', () => {
    /**
     * The table changes on the tap whether or not there is a network, and it
     * stays changed: the guess moves from the in-flight layer to the queue,
     * which survives the tablet being reloaded.
     */
    it('keeps the table showing what the host asked for', async () => {
      goOffline();
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(transition).not.toHaveBeenCalled();
      expect(service.items()[0].status).toBe('occupied');
      expect(service.pendingCount()).toBe(1);
    });

    it('says the table has not been sent yet', async () => {
      goOffline();
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });
      service.select(['table-1']);

      expect(service.selectedTable()?.pending).toBe(true);
    });

    /**
     * The clock on a queued table runs from when the host acted. A party
     * seated before the signal went is not a party that has just sat down.
     */
    it("runs the table's clock from when the host acted", async () => {
      goOffline();
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      jest.advanceTimersByTime(4 * 60_000);

      expect(service.items()[0].statusDuration).toBe(
        'table-status-elapsed-minutes:4',
      );
    });

    /**
     * The acceptance criterion, from the view's side: two tables seated
     * offline are two transitions when the signal comes back.
     */
    it('sends what is waiting when the signal comes back', async () => {
      goOffline();
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });
      service.activateTable('table-2');
      await service.applyAction({ to: 'occupied' });

      await reconnect();

      expect(transition).toHaveBeenCalledTimes(2);
      expect(service.pendingCount()).toBe(0);
    });

    /**
     * A queued transition the table has moved past is shown rather than
     * forced: the overlay comes off, which puts the table back to what the
     * server says, and the host is told which table it happened to.
     */
    it('surfaces a queued change the table has moved past', async () => {
      states.next([state('table-1', 'available')]);
      goOffline();
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      transition.mockRejectedValue({ code: 'functions/aborted' });
      states.next([state('table-1', 'occupied', { since: NOW + 100 })]);
      await reconnect();

      expect(service.pendingCount()).toBe(0);
      expect(present).toHaveBeenCalledWith({
        messageKey: 'table-queue-unapplied-one',
        params: { label: '1' },
        outcome: 'failure',
      });
    });

    /**
     * A tablet reloaded in the basement has a queue and no connection, and the
     * room has to come back showing the tables the host seated rather than
     * showing them free.
     */
    it('comes back showing what was queued before the reload', async () => {
      preferences['get'].mockResolvedValue({
        value: JSON.stringify([
          {
            requestId: 'request-from-earlier',
            restaurantId: 'restaurant-1',
            tableId: 'table-1',
            status: 'occupied',
            expectedStatus: 'available',
            queuedAt: NOW - 60_000,
          },
        ]),
      });
      goOffline();

      TestBed.resetTestingModule();
      await configure();

      expect(service.pendingCount()).toBe(1);
      expect(service.items()[0].status).toBe('occupied');
    });

    /**
     * A reset made offline is not a failure and must not read as one. A host
     * told "we couldn't free 6 of 30" would go round the room tapping again.
     */
    it('says a reset made offline is saved rather than failed', async () => {
      states.next([
        state('table-1', 'occupied'),
        state('table-2', 'awaitingPayment'),
      ]);
      goOffline();

      service.toggleBulkMode();
      service.selectAllInRoom();
      await service.freeSelectedTables();

      expect(transition).not.toHaveBeenCalled();
      expect(present).toHaveBeenLastCalledWith({
        messageKey: 'table-bulk-queued',
        params: { count: 2, total: 2 },
        outcome: 'failure',
      });
    });
  });

  /**
   * What the room did, as the analytics taxonomy records it
   * (GitHub issue #1098).
   *
   * Every assertion here is about a transition the backend *confirmed*. The
   * epic's question is how restaurants actually use the live view, and an
   * answer that counted refusals, replays or taps the queue is still holding
   * would answer a different one.
   */
  describe('table operation analytics', () => {
    /** The three parameters every table event carries. */
    const where = {
      restaurant_id: 'restaurant-1',
      table_id: 'table-1',
      // The restaurant's tables across both rooms, not the open room's two:
      // a service uses the terrace as well as the dining room.
      table_count: 3,
    };

    const withVisit = (visitId: string, visitStatus: string): void => {
      transition.mockImplementation(({ tableId, status, expectedStatus }) =>
        Promise.resolve({
          restaurantId: 'restaurant-1',
          tableId,
          from: expectedStatus,
          to: status,
          since: NOW + 500,
          transitionId: `transition-${tableId}`,
          visitId,
          visitStatus,
        }),
      );
    };

    it('counts a seating with its party size', async () => {
      states.next([state('table-1', 'available')]);
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied', guests: 4 });

      expect(logEvent).toHaveBeenCalledWith('table_seated', {
        ...where,
        from_status: 'available',
        guests: 4,
      });
    });

    /** Absent rather than zero: nobody recorded a number, which is true. */
    it('leaves the party size out when none was entered', async () => {
      states.next([state('table-1', 'available')]);
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(logEvent).toHaveBeenCalledWith('table_seated', {
        ...where,
        from_status: 'available',
      });
    });

    /**
     * Freeing an occupied table and putting a blocked one back into service
     * are one event with two readings rather than two events, which is what
     * `from_status` is for.
     */
    it('names the status the table came from', async () => {
      states.next([state('table-1', 'disabled')]);
      service.activateTable('table-1');
      await service.applyAction({ to: 'available' });

      expect(logEvent).toHaveBeenCalledWith('table_freed', {
        ...where,
        from_status: 'disabled',
      });
    });

    it.each([
      ['reserved', 'table_reserved'],
      ['cleaning', 'table_cleaning_started'],
      ['disabled', 'table_disabled'],
    ] as const)('counts %s as %s', async (to, event) => {
      states.next([state('table-1', 'available')]);
      service.activateTable('table-1');
      await service.applyAction({ to });

      expect(logEvent).toHaveBeenCalledWith(event, {
        ...where,
        from_status: 'available',
      });
    });

    /**
     * `ordering` and `awaitingPayment` are in the matrix and the sheet offers
     * them, but the events that reach them are the QR ordering of issue #1072.
     * The transition still happens and is still in the audit trail.
     */
    it('measures nothing for the statuses stage three owns', async () => {
      states.next([state('table-1', 'occupied')]);
      service.activateTable('table-1');
      await service.applyAction({ to: 'awaitingPayment' });

      expect(logEvent).not.toHaveBeenCalled();
    });

    it('counts nothing when the backend refuses', async () => {
      states.next([state('table-1', 'available')]);
      transition.mockRejectedValue({ code: 'functions/aborted' });
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(logEvent).not.toHaveBeenCalled();
    });

    /**
     * A transition made offline is counted when it lands, not when it was
     * made: the total is the same and the timing is the device's.
     */
    it('counts a queued transition once it lands', async () => {
      states.next([state('table-1', 'available')]);
      goOffline();
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(logEvent).not.toHaveBeenCalled();

      await reconnect();

      expect(logEvent).toHaveBeenCalledWith('table_seated', {
        ...where,
        from_status: 'available',
      });
    });

    /**
     * A replayed answer is the backend saying it already applied this intent
     * (issue #1096). The transition happened once, so it is counted once.
     */
    it('counts a replayed transition no second time', async () => {
      states.next([state('table-1', 'available')]);
      goOffline();
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      transition.mockResolvedValue({
        restaurantId: 'restaurant-1',
        tableId: 'table-1',
        from: 'available',
        to: 'occupied',
        since: NOW + 500,
        transitionId: 'transition-table-1',
        replayed: true,
      });
      await reconnect();

      expect(logEvent).not.toHaveBeenCalled();
    });

    /**
     * Seating a table is opening a visit, and the two are counted apart
     * because they measure different objects - a place in the room, and a
     * party that will carry orders and a bill.
     */
    it('counts the visit a seating opened', async () => {
      states.next([state('table-1', 'available')]);
      withVisit('visit-1', 'open');
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(logEvent).toHaveBeenCalledWith('table_visit_opened', {
        ...where,
        visit_id: 'visit-1',
      });
    });

    /**
     * A visit carried between the party statuses keeps its id, so the same
     * party moving along is not a new one.
     */
    it('counts no visit for a party that was already there', async () => {
      states.next([state('table-1', 'ordering', { visitId: 'visit-1' })]);
      withVisit('visit-1', 'open');
      service.activateTable('table-1');
      await service.applyAction({ to: 'occupied' });

      expect(logEvent).toHaveBeenCalledWith(
        'table_seated',
        expect.objectContaining({ from_status: 'ordering' }),
      );
      expect(logEvent).not.toHaveBeenCalledWith(
        'table_visit_opened',
        expect.anything(),
      );
    });

    it('counts the visit a turnover ended, and how it ended', async () => {
      states.next([state('table-1', 'occupied', { visitId: 'visit-1' })]);
      withVisit('visit-1', 'closed');
      service.activateTable('table-1');
      await service.applyAction({ to: 'cleaning' });

      expect(logEvent).toHaveBeenCalledWith('table_cleaning_started', {
        ...where,
        from_status: 'occupied',
      });
      expect(logEvent).toHaveBeenCalledWith('table_visit_closed', {
        ...where,
        visit_id: 'visit-1',
        outcome: 'closed',
      });
    });

    /**
     * Most transitions name no visit at all - a table made ready at the end of
     * a service is not a party doing anything.
     */
    it('counts no visit where the transition named none', async () => {
      states.next([state('table-1', 'cleaning')]);
      service.activateTable('table-1');
      await service.applyAction({ to: 'available' });

      expect(logEvent).toHaveBeenCalledTimes(1);
      expect(logEvent).toHaveBeenCalledWith('table_freed', {
        ...where,
        from_status: 'cleaning',
      });
    });
  });

  it('signs the account out', () => {
    service.logout();

    expect(logout).toHaveBeenCalledTimes(1);
  });

  /**
   * The acceptance criterion that is easiest to lose and hardest to notice:
   * the view never writes the floor plan. Nothing in the surface calls a
   * writer, and the rules would refuse a state write anyway - this asserts the
   * first half.
   */
  it('never writes the plan', () => {
    states.next([state('table-1', 'occupied')]);
    service.selectRoom('room-2');
    service.select(['table-9']);
    service.activateTable('table-9');

    expect(floorPlan['saveRoom']).not.toHaveBeenCalled();
    expect(floorPlan['saveTable']).not.toHaveBeenCalled();
    expect(floorPlan['saveDraft']).not.toHaveBeenCalled();
  });
});
