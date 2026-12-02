import { inject, Injectable, signal } from '@angular/core';
import { ModalController } from '@ionic/angular/standalone';
import type {
  DietaryDisputeReason,
  DietaryLabel,
  DietaryLabelTallies,
  VoteDietaryLabelResult,
} from 'model';
import { ToastService } from 'toast';
import {
  DietaryDisputeSheetComponent,
  type DietaryDisputeSheetResult,
} from './dietary-dispute-sheet.component';

/** One dispute as the caller sends it: a label, why, and the note if any. */
export interface DietaryDispute {
  label: DietaryLabel;
  reason: DietaryDisputeReason;
  note?: string;
}

/** What the sheet is opened on: one Bite's or one dish's labels. */
export interface DietaryDisputeTarget {
  labels: readonly DietaryLabel[];
  /** The labels the diner disputed before. */
  ownDisputes?: readonly DietaryLabel[];
  /** How many diners disputed each label, for the summary. */
  tallies?: DietaryLabelTallies;
  /** The label the diner tapped, ticked from the start. */
  preselected?: DietaryLabel;
}

/**
 * The message a dispute's outcome is told with. An ineligible account is
 * told why (`UC - Find Dishes That Fit A Dietary Choice` `R-5`), and a refused
 * note is told apart from a failed call, which is worth trying again.
 */
export const dietaryVoteOutcomeKey = (
  result: VoteDietaryLabelResult | undefined,
): string => {
  switch (result?.status) {
    case 'saved':
      return 'dietary-dispute-saved';
    case 'ineligible':
      return `dietary-vote-ineligible-${result.reason}`;
    case 'refused':
      return 'dietary-vote-note-refused';
    default:
      return 'dietary-vote-failed';
  }
};

/**
 * Disputing a Bite's or a dish's dietary labels (GitHub issue #2414), the
 * same on the Bite details page and on the menu.
 *
 * It opens the sheet, sends one dispute per label the diner ticked through the
 * caller's `send`, and says what came of it. It holds no data and reaches no
 * backend. The first dispute that does not count stops the rest: the reason it
 * gives (an ineligible account, a refused note) holds for them too.
 */
@Injectable({ providedIn: 'root' })
export class DietaryDisputeService {
  private readonly modals = inject(ModalController);
  private readonly toast = inject(ToastService);

  /**
   * Asks, sends and tells. Answers each sent dispute's result, or nothing
   * when the diner cancelled.
   */
  async run(
    target: DietaryDisputeTarget,
    send: (dispute: DietaryDispute) => Promise<VoteDietaryLabelResult>,
  ): Promise<(VoteDietaryLabelResult | undefined)[] | undefined> {
    const answer = await this.ask(target);

    if (!answer?.choices.length) {
      return undefined;
    }

    const results: (VoteDietaryLabelResult | undefined)[] = [];

    for (const { label, reason } of answer.choices) {
      let result: VoteDietaryLabelResult | undefined;

      try {
        result = await send({
          label,
          reason,
          ...(answer.note ? { note: answer.note } : {}),
        });
      } catch (error) {
        console.error('Failed to dispute the dietary label:', error);
      }

      results.push(result);

      if (result?.status !== 'saved') {
        break;
      }
    }

    const last = results[results.length - 1];

    await this.toast.present({
      messageKey: dietaryVoteOutcomeKey(last),
      outcome: last?.status === 'saved' ? 'success' : 'failure',
    });

    return results;
  }

  /** The sheet alone: what the diner disputes and why, or nothing. */
  async ask({
    labels,
    ownDisputes = [],
    tallies = {},
    preselected,
  }: DietaryDisputeTarget): Promise<DietaryDisputeSheetResult | undefined> {
    const modal = await this.modals.create({
      component: DietaryDisputeSheetComponent,
      // Ionic assigns componentProps onto the instance, so the inputs are
      // handed over as signals, as the Bite page's other sheets do.
      componentProps: {
        labels: signal(labels),
        ownDisputes: signal(ownDisputes),
        tallies: signal(tallies),
        preselected: signal(preselected),
      },
      initialBreakpoint: 0.75,
      breakpoints: [0, 0.75, 1],
    });

    await modal.present();

    const { data, role } =
      await modal.onWillDismiss<DietaryDisputeSheetResult>();

    return role === 'confirm' ? data : undefined;
  }
}
