/**
 * The dietary label vocabulary (GitHub issue #2194, epic #2193).
 *
 * One fixed list, used by every story of the epic: the restaurant's labels on
 * a dish, the creator's on a Bite, the votes, the member's choices and the
 * filters. A label is a structured value, never a free-text tag - `#vegan` on a
 * Bite stays a tag as typed.
 *
 * Each label has a class, and the class decides how strictly it is shown and
 * how fast a disputed one is removed (`UC - Find Dishes That Fit A Dietary
 * Choice` `R-1`). `high-risk` is a medical or religious property, where a
 * wrong label is a health or a faith risk rather than a bad recommendation.
 *
 * The order here is the order the business app offers them in and the order a
 * dish shows them in.
 */
export const DIETARY_LABEL_CLASSES = {
  vegan: 'lifestyle',
  vegetarian: 'lifestyle',
  pescatarian: 'lifestyle',
  'alcohol-free': 'lifestyle',
  'gluten-free': 'high-risk',
  'lactose-free': 'high-risk',
  'nut-free': 'high-risk',
  halal: 'high-risk',
  kosher: 'high-risk',
} as const;

export type DietaryLabel = keyof typeof DIETARY_LABEL_CLASSES;

export type DietaryLabelClass = (typeof DIETARY_LABEL_CLASSES)[DietaryLabel];

export const DIETARY_LABELS = Object.keys(
  DIETARY_LABEL_CLASSES,
) as readonly DietaryLabel[];

export const isDietaryLabel = (value: unknown): value is DietaryLabel =>
  typeof value === 'string' &&
  Object.prototype.hasOwnProperty.call(DIETARY_LABEL_CLASSES, value);

export const dietaryLabelClass = (label: DietaryLabel): DietaryLabelClass =>
  DIETARY_LABEL_CLASSES[label];

/**
 * Stored labels as every reader should see them: known values only, no
 * repeats, in vocabulary order. A value the list does not know - a label a
 * later version removed, or one written by hand - is dropped rather than shown
 * (`R-1`), as for `Restaurant.categories`.
 */
export const dietaryLabelsOf = (values: unknown): DietaryLabel[] => {
  if (!Array.isArray(values)) {
    return [];
  }

  return DIETARY_LABELS.filter((label) => values.includes(label));
};

/**
 * What a lifestyle label already says about the others (GitHub issue #2557):
 * a vegan dish is vegetarian, and a vegetarian dish is something a
 * pescatarian eats. Only these two steps. No label implies a high-risk one -
 * a vegan dish is no promise about lactose traces (`RD-DC-5`) - and no
 * high-risk label implies anything.
 */
export const DIETARY_LABEL_INCLUDES: Readonly<
  Partial<Record<DietaryLabel, readonly DietaryLabel[]>>
> = {
  vegan: ['vegetarian'],
  vegetarian: ['pescatarian'],
};

/** Every label one label includes, through the chain, in vocabulary order. */
export const includedDietaryLabelsOf = (
  label: DietaryLabel,
): DietaryLabel[] => {
  const included = new Set<DietaryLabel>();
  // A chain, never a cycle, so each label is visited once; the set only
  // keeps the result free of repeats.
  const visit = (current: DietaryLabel): void =>
    (DIETARY_LABEL_INCLUDES[current] ?? []).forEach((next) => {
      included.add(next);
      visit(next);
    });

  visit(label);

  return DIETARY_LABELS.filter((candidate) => included.has(candidate));
};

/**
 * Whether a label says something a blocked label denies: it is blocked, or it
 * includes one that is. A dish whose `vegetarian` diners took away is not
 * vegan either, whatever its `vegan` label says (#2557).
 */
export const dietaryLabelContradicts = (
  label: DietaryLabel,
  blocked: readonly DietaryLabel[],
): boolean =>
  [label, ...includedDietaryLabelsOf(label)].some((candidate) =>
    blocked.includes(candidate),
  );

/**
 * The labels a dish fits once what each label includes is read in, in
 * vocabulary order, leaving out a label that contradicts a blocked one: what a
 * dietary filter matches (#2557).
 */
export const impliedDietaryLabelsOf = (
  labels: readonly DietaryLabel[],
  blocked: readonly DietaryLabel[] = [],
): DietaryLabel[] => {
  const implied = labels
    .filter((label) => !dietaryLabelContradicts(label, blocked))
    .flatMap((label) => [label, ...includedDietaryLabelsOf(label)]);

  return DIETARY_LABELS.filter((label) => implied.includes(label));
};

/**
 * The stronger label of every pair one includes the other of, which is all a
 * reader and a picker need to see: `vegan`, never `vegan` and `vegetarian`
 * (#2557). A label in `keep` stays even when included, so a disputed or
 * removed one is still shown as such.
 */
export const strongestDietaryLabelsOf = (
  labels: readonly DietaryLabel[],
  keep: readonly DietaryLabel[] = [],
): DietaryLabel[] =>
  labels.filter(
    (label) =>
      keep.includes(label) ||
      !labels.some(
        (other) =>
          other !== label && includedDietaryLabelsOf(other).includes(label),
      ),
  );

/** The first of the labels that includes the given one, if any. */
export const dietaryLabelIncludedBy = (
  label: DietaryLabel,
  labels: readonly DietaryLabel[],
): DietaryLabel | undefined =>
  labels.find(
    (other) =>
      other !== label && includedDietaryLabelsOf(other).includes(label),
  );

/**
 * Whether labels whose only source is a diner or the Bite's creator need the
 * fixed notice to confirm with the restaurant (`R-4`, `RD-DC-5`): any one of
 * them is high-risk. The restaurant's own declaration never needs it.
 */
export const needsConfirmWithRestaurantNotice = (
  labels: readonly DietaryLabel[],
): boolean => labels.some((label) => dietaryLabelClass(label) === 'high-risk');

/**
 * What a restaurant says about its whole kitchen (GitHub issue #2194): a fixed
 * list, as the restaurant states it. A statement covers every dish, which a
 * label on each dish cannot say - "fully halal" is about the kitchen, not about
 * the dishes that happen to be on today's menu.
 */
export const RESTAURANT_DIETARY_STATEMENTS = [
  'fully-plant-based',
  'fully-vegetarian',
  'fully-halal',
  'fully-kosher',
  'dedicated-gluten-free-kitchen',
] as const;

export type RestaurantDietaryStatement =
  (typeof RESTAURANT_DIETARY_STATEMENTS)[number];

export const isRestaurantDietaryStatement = (
  value: unknown,
): value is RestaurantDietaryStatement =>
  (RESTAURANT_DIETARY_STATEMENTS as readonly unknown[]).includes(value);

/** Stored statements as readers see them: known only, no repeats, list order. */
export const restaurantDietaryStatementsOf = (
  values: unknown,
): RestaurantDietaryStatement[] => {
  if (!Array.isArray(values)) {
    return [];
  }

  return RESTAURANT_DIETARY_STATEMENTS.filter((statement) =>
    values.includes(statement),
  );
};

/**
 * The longest cross-contamination note a restaurant may publish. A note says
 * how the kitchen handles shared fryers and surfaces; it is not a menu.
 */
export const MAX_CROSS_CONTAMINATION_NOTE_LENGTH = 500;

/**
 * A dish's declared labels and options, as readers see them (issue #2194).
 * A label the dish fits as served is not also offered as an option: "vegan"
 * beside "a vegan option is available" would contradict itself.
 */
export const menuItemDietaryOf = (
  item: { dietaryLabels?: unknown; dietaryOptions?: unknown } | undefined,
): { labels: DietaryLabel[]; options: DietaryLabel[] } => {
  const labels = dietaryLabelsOf(item?.dietaryLabels);
  // Nor is a label it already fits through a stronger one: a vegan dish has
  // no "vegetarian option" (#2557).
  const fits = impliedDietaryLabelsOf(labels);
  const options = dietaryLabelsOf(item?.dietaryOptions).filter(
    (label) => !fits.includes(label),
  );

  return { labels, options };
};
