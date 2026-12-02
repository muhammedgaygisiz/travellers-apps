import { TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular/standalone';
import type { VoteDietaryLabelResult } from 'model';
import { ToastService } from 'toast';
import {
  DietaryDisputeService,
  dietaryVoteOutcomeKey,
} from '../dietary-dispute.service';
import { DietaryDisputeSheetComponent } from '../dietary-dispute-sheet.component';

type Dismissal = { data?: unknown; role?: string };

const saved: VoteDietaryLabelResult = {
  status: 'saved',
  tally: { dispute: 1 },
};

/** See GitHub issue #2414. */
describe(DietaryDisputeService.name, () => {
  let dismissal: Dismissal;
  const created: Record<string, unknown>[] = [];
  const toast = { present: jest.fn(async () => undefined) };

  let service: DietaryDisputeService;

  beforeEach(() => {
    dismissal = { role: 'cancel' };
    created.length = 0;
    toast.present.mockClear();

    TestBed.configureTestingModule({
      providers: [
        {
          provide: ModalController,
          useValue: {
            create: jest.fn(async (options: Record<string, unknown>) => {
              created.push(options);

              return {
                present: async (): Promise<void> => undefined,
                onWillDismiss: async (): Promise<Dismissal> => dismissal,
              };
            }),
          },
        },
        { provide: ToastService, useValue: toast },
      ],
    });

    service = TestBed.inject(DietaryDisputeService);
  });

  it('opens the sheet with the labels, own disputes, counts and the tapped label', async () => {
    await service.run(
      {
        labels: ['vegan', 'halal'],
        ownDisputes: ['halal'],
        tallies: { halal: { dispute: 2 } },
        preselected: 'vegan',
      },
      jest.fn(),
    );

    const props = created[0]['componentProps'] as Record<string, () => unknown>;

    expect(created[0]['component']).toBe(DietaryDisputeSheetComponent);
    expect(props['labels']()).toEqual(['vegan', 'halal']);
    expect(props['ownDisputes']()).toEqual(['halal']);
    expect(props['tallies']()).toEqual({ halal: { dispute: 2 } });
    expect(props['preselected']()).toBe('vegan');
  });

  it('sends nothing and says nothing when the diner cancels', async () => {
    const send = jest.fn();

    expect(await service.run({ labels: ['vegan'] }, send)).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    expect(toast.present).not.toHaveBeenCalled();
  });

  it('sends one dispute per ticked label, each with the note', async () => {
    dismissal = {
      role: 'confirm',
      data: {
        choices: [
          { label: 'vegan', reason: 'animal-product' },
          { label: 'halal', reason: 'pork-or-alcohol-served' },
        ],
        note: 'Bacon on top',
      },
    };
    const send = jest.fn(async () => saved);

    const results = await service.run({ labels: ['vegan', 'halal'] }, send);

    expect(send.mock.calls).toEqual([
      [{ label: 'vegan', reason: 'animal-product', note: 'Bacon on top' }],
      [
        {
          label: 'halal',
          reason: 'pork-or-alcohol-served',
          note: 'Bacon on top',
        },
      ],
    ]);
    expect(results).toEqual([saved, saved]);
    expect(toast.present).toHaveBeenCalledWith({
      messageKey: 'dietary-dispute-saved',
      outcome: 'success',
    });
  });

  it('stops at the first dispute that does not count and says why', async () => {
    dismissal = {
      role: 'confirm',
      data: {
        choices: [
          { label: 'vegan', reason: 'other' },
          { label: 'halal', reason: 'other' },
        ],
      },
    };
    const send = jest.fn(async (): Promise<VoteDietaryLabelResult> => ({
      status: 'ineligible',
      reason: 'account-too-new',
    }));

    await service.run({ labels: ['vegan', 'halal'] }, send);

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ label: 'vegan', reason: 'other' });
    expect(toast.present).toHaveBeenCalledWith({
      messageKey: 'dietary-vote-ineligible-account-too-new',
      outcome: 'failure',
    });
  });

  it('tells a failed call apart from a refusal', async () => {
    dismissal = {
      role: 'confirm',
      data: { choices: [{ label: 'vegan', reason: 'other' }] },
    };
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const results = await service.run({ labels: ['vegan'] }, async () => {
      throw new Error('offline');
    });

    expect(results).toEqual([undefined]);
    expect(toast.present).toHaveBeenCalledWith({
      messageKey: 'dietary-vote-failed',
      outcome: 'failure',
    });
  });

  it('names the message for every outcome', () => {
    expect(dietaryVoteOutcomeKey(saved)).toBe('dietary-dispute-saved');
    expect(
      dietaryVoteOutcomeKey({ status: 'ineligible', reason: 'own-bite' }),
    ).toBe('dietary-vote-ineligible-own-bite');
    expect(dietaryVoteOutcomeKey({ status: 'refused', field: 'note' })).toBe(
      'dietary-vote-note-refused',
    );
    expect(dietaryVoteOutcomeKey(undefined)).toBe('dietary-vote-failed');
  });
});
