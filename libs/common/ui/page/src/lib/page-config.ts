/** Navigation targets emitted by the page's header menu. */
export type PageMenuTarget =
  | 'settings'
  | 'about'
  | 'profile'
  | 'my-bites'
  | 'my-bucketlists'
  | 'my-trips'
  | 'your-tribe'
  | 'market-place'
  | 'gallery'
  | 'leaderboard';

/**
 * Toggles for the items shown in the page's header menu popover.
 * Unspecified fields fall back to {@link DEFAULT_PAGE_MENU_CONFIG} (all off).
 */
export interface PageMenuConfig {
  settings?: boolean;
  about?: boolean;
  myBites?: boolean;
  myBucketlists?: boolean;
  myTrips?: boolean;
  /** The Bites of the people the member follows (GitHub issue #2387). */
  yourTribe?: boolean;
  myProfile?: boolean;
  marketPlace?: boolean;
  gallery?: boolean;
  leaderboard?: boolean;
  /** Hides the login/logout entry in the menu. */
  hideAuth?: boolean;
}

/**
 * Toggles for the page's own chrome (header, footer, content width).
 * Unspecified fields fall back to {@link DEFAULT_PAGE_CHROME_CONFIG}.
 */
export interface PageChromeConfig {
  enableBackButton?: boolean;
  showHeaderMenu?: boolean;
  showFooter?: boolean;
  showAddButton?: boolean;
  fullWidth?: boolean;
  /**
   * Opts the page into the desktop layout. At desktop widths the content column
   * widens past the phone column, the top menu entries and the add button move
   * into the header, and the fixed footer bar is released. Below the breakpoint
   * the page renders exactly as before. See GitHub issue #1250.
   */
  desktopLayout?: boolean;
}

export const DEFAULT_PAGE_MENU_CONFIG: Required<PageMenuConfig> = {
  settings: false,
  about: false,
  myBites: false,
  myBucketlists: false,
  myTrips: false,
  yourTribe: false,
  myProfile: false,
  marketPlace: false,
  gallery: false,
  leaderboard: false,
  hideAuth: false,
};

export const DEFAULT_PAGE_CHROME_CONFIG: Required<PageChromeConfig> = {
  enableBackButton: false,
  showHeaderMenu: true,
  showFooter: true,
  showAddButton: false,
  fullWidth: false,
  desktopLayout: false,
};
