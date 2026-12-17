export type * from './lib/bite';
export type * from './lib/bite-author-private';
export type * from './lib/review';
export type * from './lib/review-thread';
export * from './lib/restaurant';
/**
 * A value export: the dietary vocabulary and its read rules are applied by the
 * business editor, the consumer renderers and the callable alike (issue #2194).
 */
export * from './lib/dietary-label';
/** A value export, for the same reason: settings and the rules' parity spec read it (issue #2196). */
export * from './lib/dietary-choice';
/** A value export: the vote rules are read by the details page, the menu and the parity spec (issue #2197). */
export * from './lib/dietary-vote';
/** A value export: removal, the lock and the strikes are read by both apps and the parity spec (issue #2198). */
export * from './lib/dietary-removal';
/** A value export: the restoration request and the operator's answer (issue #2199). */
export * from './lib/dietary-restoration';
/** A value export: the filters' matching rules are read by the store and the feature pages (issue #2200). */
export * from './lib/dietary-filter';
/** A value export: the choice-to-ad-category mapping the ad request path applies (issue #2201). */
export * from './lib/dietary-ad-exclusion';
export * from './lib/restaurant-setup-checklist';
export * from './lib/restaurant-ownership';
export type * from './lib/restaurant-candidate';
export type * from './lib/user';
export type * from './lib/settings';
/**
 * A value export rather than `export type *`: menu-item identity and
 * availability are rules the editor, the renderers and the admin backfill all
 * run, not shapes they compile against (issue #1099).
 */
export * from './lib/menu';
/** A value export: the dish-name key a Bite is matched to a menu item by (#2216). */
export * from './lib/dish-name-key';
/** A value export: whether a Bite still waits for its owner's link (#2216). */
export * from './lib/link-bite-to-menu-item';
export * from './lib/link-bite-to-restaurant';
export type * from './lib/geopoint';
export type * from './lib/position-source';
export type * from './lib/link';
/** A value export: the networks a restaurant links to (#2224). */
export * from './lib/link-network';
export type * from './lib/save-to-bucket-list-params';
export type * from './lib/create-and-save-to-bucket-list-params';
export type * from './lib/create-bucket-list-from-bite-trail-params';
export type * from './lib/remove-bite-from-bucketlist-params';
export type * from './lib/bucketlist';
/** A value export: `spotOf` builds a spot from a picked place (#2500). */
export * from './lib/spot';
/** A value export: the trip's date rules are read by the API and the trip pages (#2352). */
export * from './lib/trip';
/** A value export: the blog post rules are read by the creator app and copied to Functions (#2400). */
export * from './lib/blog-post';
export type * from './lib/bite-trail';
export type * from './lib/folder-photo-verdict';
export type * from './lib/public-user';
export type * from './lib/follow-suggestion';
export type * from './lib/like';
export type * from './lib/like-click';
export type * from './lib/profile-meta-data';
export type * from './lib/create-and-upload-image-callback-params';
export type * from './lib/bite-trail-rating';
export type * from './lib/opening-hours';
/** A value export: when a day counts as open (#2227). */
export * from './lib/open-day';
export type * from './lib/address';
export type * from './lib/place-details';
export type * from './lib/search-result';
export type * from './lib/google-place';
export type * from './lib/nearby-restaurant';
export type * from './lib/weekly-bites';
export type * from './lib/floor-plan';
export type * from './lib/restaurant-table';
export type * from './lib/floor-plan-draft';
/**
 * A value export for the same reason: an order line's copy of a menu item is
 * taken in one place, so "the variant's price, the dish's name" is decided
 * once rather than at every call site.
 */
export * from './lib/order-line';
/**
 * A value export rather than `export type *`: the transition matrix and its
 * helpers are data the backend and the UI both run, not shapes they compile
 * against.
 */
export * from './lib/table-state';
/**
 * A value export for the same reason: the visit statuses, the end set and the
 * status a table lands on when a visit ends are data the backend applies and
 * the staff view predicts.
 */
export * from './lib/table-visit';
export * from './lib/table-visit-bill';
export * from './lib/visit-summary';
export * from './lib/menu-item-stats';
/**
 * A value export rather than `export type *`: the refusal reasons and the next
 * step each one calls for are data the backend applies and a scan screen
 * renders, not shapes they compile against (issue #1100).
 */
export * from './lib/table-ordering';
/**
 * A value export rather than `export type *`: the refusal reasons and the two
 * predicates over a menu's content are data the backend gates on and a public
 * menu screen renders (issue #1102).
 */
export * from './lib/public-menu';
/**
 * A value export for the same reason: the session statuses, the id derivation
 * and the expiry predicate are run by the backend, by the scan screen and by
 * the staff view that draws a pending list, and expiry in particular has to be
 * one function rather than one subtraction per reader (issue #1101).
 */
export * from './lib/table-session';
/**
 * A value export rather than `export type *`: the order statuses, the
 * transition matrix, the total and the refusal reasons are data the backend
 * applies, the staff queue predicts and the cart renders (issue #1103).
 */
export * from './lib/table-order';
/**
 * A value export for the same reason the order model is one: the kinds, the
 * derived document name, the cooldown and the grouping are run by the backend,
 * by the guest's phone and by the two staff screens that draw a signal
 * (issue #1106).
 */
export * from './lib/table-assistance';
/**
 * A value export for the same reason again: the kinds, the derived document
 * name, the quiet window, the session threshold and the distance rule are run
 * by the backend that raises a row and by the staff screen that draws one
 * (issue #1107).
 */
export * from './lib/scan-anomaly';
/**
 * A value export: who may be shown a Bite is decided by the callables, the
 * bucket-list read and the bucket-list save alike (issue #1717).
 */
export * from './lib/bite-listability';
/**
 * A value export: the report reasons are a list the consumer app offers and the
 * admin app counts, not only a shape (issue #1608).
 */
export * from './lib/bite-report';
export * from './lib/user-report';
export * from './lib/review-report';
/**
 * A value export: the collection name and the id builder are how the client
 * reads the state of its follow button (issue #2163).
 */
export * from './lib/follow-request';
export * from './lib/timeline';
export * from './lib/tribe-slot';
/** A value export: the recap's figures and dates are rules, not shapes (issue #2537). */
export * from './lib/year-recap';
/**
 * A value export: the length limit and the trim rule are applied by the edit
 * form and by the profile write alike (issue #1826).
 */
export * from './lib/pronouns';
