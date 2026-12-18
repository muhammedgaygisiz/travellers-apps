import {
  DIETARY_LABELS,
  dietaryLabelsOf,
  impliedDietaryLabelsOf,
  menuItemDietaryOf,
  restaurantDietaryStatementsOf,
  type DietaryLabel,
  type RestaurantDietaryStatement,
} from './dietary-label';
import type { DietaryChoice } from './dietary-choice';
import { findMenuItemById, type Menu, type MenuItem } from './menu';
import { undisputedCreatorDietaryLabelsOf } from './dietary-vote';

/**
 * The feed, search, map, restaurant and menu filters a member's dietary
 * choices drive (GitHub issue #2200, epic #2193).
 *
 * A filter wants every label among the member's choices: a vegan who eats
 * gluten-free needs a dish that is both. The two avoidances of issue #2196 are
 * not labels a dish carries, so they keep conflicting ads away (#2201) and
 * filter nothing. A member without a label among their choices has no filter
 * at all (`UC - Find Dishes That Fit A Dietary Choice` `G3`).
 *
 * A label matches from one of two sources, and the member picks how far the
 * filter reaches:
 *
 * - `declared` - only what the restaurant declares: the dish's labels, and
 *   what the restaurant's statements say about every dish it serves.
 * - `reported` - those, and what a Bite's creator says, shown to the member
 *   as `Including what creators say` (#2414); the stored value keeps its old
 *   name so a device's choice survives. A label only the creator claims
 *   matches here and nowhere else, and one diners disputed not at all.
 *
 * A label removed after diner reports (#2198) matches neither, whoever else
 * claims it for the dish (`R-12`).
 *
 * A label also matches what it includes (#2557): a dish labelled `vegan` fits
 * a vegetarian and a pescatarian filter, from the same source. A removed label
 * takes every label that includes it down with it, so a dish whose
 * `vegetarian` was removed fits no vegan filter through its `vegan` label.
 */

export const DIETARY_FILTER_SOURCES = ['declared', 'reported'] as const;

export type DietaryFilterSource = (typeof DIETARY_FILTER_SOURCES)[number];

/** The member's switch and reach, kept on the device beside the other filters. */
export interface DietaryFilterSettings {
  enabled: boolean;
  source: DietaryFilterSource;
}

/**
 * On, and reaching diner reports: the filter is the member's choices by
 * default, and limiting it to declarations would leave most feeds nearly
 * empty, since few Bites are linked to a dish yet.
 */
export const DEFAULT_DIETARY_FILTER_SETTINGS: DietaryFilterSettings = {
  enabled: true,
  source: 'reported',
};

/** Stored settings as readers see them, the default for anything unknown. */
export const dietaryFilterSettingsOf = (
  value: unknown,
): DietaryFilterSettings => {
  const stored = (value ?? {}) as Partial<Record<string, unknown>>;

  return {
    enabled:
      typeof stored['enabled'] === 'boolean'
        ? stored['enabled']
        : DEFAULT_DIETARY_FILTER_SETTINGS.enabled,
    source: (DIETARY_FILTER_SOURCES as readonly unknown[]).includes(
      stored['source'],
    )
      ? (stored['source'] as DietaryFilterSource)
      : DEFAULT_DIETARY_FILTER_SETTINGS.source,
  };
};

/** The labels among a member's choices: what a filter can ask a dish for. */
export const dietaryFilterLabelsOf = (
  choices: readonly DietaryChoice[],
): DietaryLabel[] => DIETARY_LABELS.filter((label) => choices.includes(label));

/** A filter in force: the labels a dish must fit, and where they may come from. */
export interface ActiveDietaryFilter {
  labels: DietaryLabel[];
  source: DietaryFilterSource;
}

/**
 * The filter in force, or nothing: a member without a label among their
 * choices, or one who switched the filter off, sees everything.
 */
export const activeDietaryFilterOf = (
  choices: readonly DietaryChoice[],
  settings: DietaryFilterSettings,
): ActiveDietaryFilter | undefined => {
  const labels = dietaryFilterLabelsOf(choices);

  return labels.length && settings.enabled
    ? { labels, source: settings.source }
    : undefined;
};

/**
 * What a restaurant's statements about its whole kitchen declare about every
 * dish. Only what a statement says outright: a plant-based kitchen serves
 * vegan and vegetarian dishes. What a label includes (#2557) is read in when
 * matching, so a vegetarian kitchen fits a pescatarian filter too.
 */
export const DIETARY_STATEMENT_LABELS: Readonly<
  Record<RestaurantDietaryStatement, readonly DietaryLabel[]>
> = {
  'fully-plant-based': ['vegan', 'vegetarian'],
  'fully-vegetarian': ['vegetarian'],
  'fully-halal': ['halal'],
  'fully-kosher': ['kosher'],
  'dedicated-gluten-free-kitchen': ['gluten-free'],
};

/** The labels a restaurant's stored statements declare for every dish. */
export const statementDietaryLabelsOf = (
  statements: unknown,
): DietaryLabel[] => {
  const declared = restaurantDietaryStatementsOf(statements).flatMap(
    (statement) => DIETARY_STATEMENT_LABELS[statement],
  );

  return DIETARY_LABELS.filter((label) => declared.includes(label));
};

/** Who claims which labels for one dish, or for the dish one Bite shows. */
export interface DietaryEvidence {
  /** What the restaurant declares: the dish's labels and its statements. */
  declared: readonly DietaryLabel[];
  /** What Bites claim: their creators' labels that diners did not dispute. */
  reported: readonly DietaryLabel[];
  /** Labels removed after diner reports, which match nothing. */
  removed: readonly DietaryLabel[];
}

/** The source a filter was satisfied from: the restaurant's alone, or with Bites. */
export type DietaryFitSource = 'declared' | 'reported';

/**
 * Whether the evidence fits the filter, and from which source: `declared`
 * when the restaurant declares every label, `reported` when Bites supply the
 * rest and the filter reaches them, nothing otherwise.
 */
export const dietaryFitOf = (
  filter: ActiveDietaryFilter,
  evidence: DietaryEvidence,
): DietaryFitSource | undefined => {
  if (filter.labels.some((label) => evidence.removed.includes(label))) {
    return undefined;
  }

  const declared = impliedDietaryLabelsOf(evidence.declared, evidence.removed);
  const reported = impliedDietaryLabelsOf(evidence.reported, evidence.removed);

  if (filter.labels.every((label) => declared.includes(label))) {
    return 'declared';
  }

  if (
    filter.source === 'reported' &&
    filter.labels.every(
      (label) => declared.includes(label) || reported.includes(label),
    )
  ) {
    return 'reported';
  }

  return undefined;
};

/**
 * What a restaurant declares, as the filters read it: the labels its
 * statements give every dish, and its current menu, already read through
 * `withMenuDietary` so a removed label is not among the dishes' labels.
 */
export interface RestaurantDietaryEvidence {
  statementLabels: DietaryLabel[];
  menu?: Menu;
}

/** The fields of a Bite, or a search result, the filter reads. */
export interface DietaryFilterable {
  restaurantId?: string;
  menuItemId?: string;
  variantId?: string;
  dietaryLabels?: unknown;
  disputedDietaryLabels?: unknown;
}

const removedOf = (item: MenuItem | undefined): DietaryLabel[] =>
  dietaryLabelsOf(item?.removedDietaryLabels);

/**
 * Who claims what for the dish a Bite shows: the restaurant through the dish
 * the Bite is linked to and its variant, and through its statements; the
 * Bite through its creator's labels. A Bite at no known restaurant has only
 * its own labels.
 */
export const biteDietaryEvidenceOf = (
  bite: DietaryFilterable,
  restaurant: RestaurantDietaryEvidence | undefined,
): DietaryEvidence => {
  const dish =
    bite.menuItemId && restaurant?.menu
      ? findMenuItemById(restaurant.menu, bite.menuItemId)
      : undefined;
  const variant = bite.variantId
    ? dish?.variants?.find((candidate) => candidate.id === bite.variantId)
    : undefined;
  const dishLabels = [
    ...menuItemDietaryOf(dish).labels,
    ...menuItemDietaryOf(variant).labels,
  ];
  const declared = [...dishLabels, ...(restaurant?.statementLabels ?? [])];

  return {
    declared: DIETARY_LABELS.filter((label) => declared.includes(label)),
    // A creator's label diners disputed matches nothing (`R-15`, #2414).
    reported: undisputedCreatorDietaryLabelsOf(bite),
    removed: dietaryLabelsOf([...removedOf(dish), ...removedOf(variant)]),
  };
};

/** Every restaurant a list of Bites needs declarations from, once each. */
export const dietaryRestaurantIdsOf = (
  bites: readonly DietaryFilterable[],
): string[] => [
  ...new Set(
    bites.map((bite) => bite.restaurantId).filter((id): id is string => !!id),
  ),
];

/**
 * The Bites that fit the filter. A Bite whose restaurant has not been read
 * yet is judged on its own labels until it has.
 */
export const filterByDiet = <T extends DietaryFilterable>(
  bites: readonly T[],
  filter: ActiveDietaryFilter | undefined,
  restaurants: Readonly<Record<string, RestaurantDietaryEvidence>>,
): T[] =>
  filter
    ? bites.filter(
        (bite) =>
          !!dietaryFitOf(
            filter,
            biteDietaryEvidenceOf(
              bite,
              bite.restaurantId ? restaurants[bite.restaurantId] : undefined,
            ),
          ),
      )
    : [...bites];

/**
 * What the Bites of each dish claim, by menu item id: every label any Bite
 * linked to it carries.
 */
export const dishDietaryReportsOf = (
  bites: readonly DietaryFilterable[],
): Record<string, DietaryLabel[]> => {
  const reports: Record<string, DietaryLabel[]> = {};

  bites.forEach((bite) => {
    if (!bite.menuItemId) {
      return;
    }

    const labels = [
      ...(reports[bite.menuItemId] ?? []),
      ...undisputedCreatorDietaryLabelsOf(bite),
    ];

    reports[bite.menuItemId] = DIETARY_LABELS.filter((label) =>
      labels.includes(label),
    );
  });

  return reports;
};

/**
 * How a dish fits: as served, or only once the kitchen makes it so - "a
 * vegan option is available" (#2194). Only the restaurant offers an option.
 */
export interface MenuItemDietaryFit {
  served: boolean;
  source: DietaryFitSource;
}

/**
 * Whether one dish fits the filter, judged on the dish and on each of its
 * variants: a dish fits when any version of it does. A fit as served beats a
 * fit on request, and a declared fit beats a reported one.
 */
export const menuItemDietaryFitOf = (
  filter: ActiveDietaryFilter,
  item: MenuItem,
  statementLabels: readonly DietaryLabel[],
  reports: Readonly<Record<string, readonly DietaryLabel[]>>,
): MenuItemDietaryFit | undefined => {
  const versions = [undefined, ...(item.variants ?? [])];
  const fits = versions.map((variant): MenuItemDietaryFit | undefined => {
    const dish = menuItemDietaryOf(item);
    const own = menuItemDietaryOf(variant);
    const removed = [...removedOf(item), ...removedOf(variant)];
    const reported = [
      ...(reports[item.id] ?? []),
      ...(variant ? (reports[variant.id] ?? []) : []),
    ];
    const declared = [...dish.labels, ...own.labels, ...statementLabels];
    const served = dietaryFitOf(filter, { declared, reported, removed });

    if (served) {
      return { served: true, source: served };
    }

    const onRequest = dietaryFitOf(filter, {
      declared: [...declared, ...dish.options, ...own.options],
      reported,
      removed,
    });

    return onRequest ? { served: false, source: onRequest } : undefined;
  });

  const rank = (fit: MenuItemDietaryFit | undefined): number =>
    !fit ? 0 : (fit.served ? 2 : 0) + (fit.source === 'declared' ? 1 : 0) + 1;

  return fits.reduce<MenuItemDietaryFit | undefined>(
    (best, fit) => (rank(fit) > rank(best) ? fit : best),
    undefined,
  );
};

/** A menu split by the filter: dishes that fit as served, and on request. */
export interface MenuDietarySplit {
  served: Menu;
  onRequest: Menu;
}

const keepItems = (menu: Menu, keep: (item: MenuItem) => boolean): Menu => ({
  ...menu,
  categories: (menu.categories ?? []).map((category) => ({
    ...category,
    items: (category.items ?? []).filter(keep),
  })),
});

/**
 * The menu as a filtered member reads it: what fits as served in its own
 * categories, and apart from it what can be made to fit.
 */
export const splitMenuByDiet = (
  menu: Menu,
  filter: ActiveDietaryFilter,
  statementLabels: readonly DietaryLabel[],
  reports: Readonly<Record<string, readonly DietaryLabel[]>>,
): MenuDietarySplit => {
  const fitOf = (item: MenuItem): MenuItemDietaryFit | undefined =>
    menuItemDietaryFitOf(filter, item, statementLabels, reports);

  return {
    served: keepItems(menu, (item) => !!fitOf(item)?.served),
    onRequest: keepItems(menu, (item) => fitOf(item)?.served === false),
  };
};

/** The restaurant page's count of the dishes that fit, and by whose claim. */
export interface MenuDietarySummary {
  /** Dishes that fit as served. */
  fits: number;
  /** Of those, the dishes the restaurant declares. */
  declared: number;
  /** Of those, the dishes only Bites report. */
  reported: number;
  /** Dishes that only fit on request. */
  onRequest: number;
}

/** Counts the dishes of a menu that fit the filter. */
export const menuDietarySummaryOf = (
  menu: Menu | undefined,
  filter: ActiveDietaryFilter,
  statementLabels: readonly DietaryLabel[],
  reports: Readonly<Record<string, readonly DietaryLabel[]>>,
): MenuDietarySummary => {
  const summary: MenuDietarySummary = {
    fits: 0,
    declared: 0,
    reported: 0,
    onRequest: 0,
  };

  (menu?.categories ?? []).forEach((category) =>
    (category.items ?? []).forEach((item) => {
      const fit = menuItemDietaryFitOf(filter, item, statementLabels, reports);

      if (!fit) {
        return;
      }

      if (!fit.served) {
        summary.onRequest += 1;
        return;
      }

      summary.fits += 1;
      summary[fit.source] += 1;
    }),
  );

  return summary;
};
