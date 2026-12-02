# bite-tribe/dietary-vote

Disputing a dietary label (GitHub issues #2197 and #2414), shared by the Bite
details page and the consumer menu. Nobody confirms a label (`RD-DC-9`). It
owns:

- `DietaryDisputeLinkComponent` (`bt-dietary-dispute-link`) - the
  `Disagree?` link below a Bite's or a dish's labels.
- `DietaryDisputeSheetComponent` (`bt-dietary-dispute-sheet`) - the sheet it
  opens, as does a tap on a label: how many diners disagree with each label,
  then tick each label that did not fit, pick a reason from those that fit
  that label, add an optional note.
- `DietaryDisputeService` - opens the sheet, sends one dispute per ticked
  label through the caller, and says what came of it, the reason an
  ineligible account was refused included.
- `DietaryDisputeBadgeComponent` (`bt-dietary-dispute-badge`) - inside a
  label's chip, a warning sign and how many diners disagree, for every reader.

It holds no data: the counts and the call come from the page's data access.

## Running unit tests

Run `nx test bite-tribe/dietary-vote` to execute the unit tests via Jest.
