import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';
import { ProfileComponent } from '../profile.component';
import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import { Bite, Like, ProfileMetaData, PublicUser } from 'model';

addNecessaryIcons();

export default {
  title: 'Pages/Profile',
  component: ProfileComponent,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'Bite Tribe' },
      ],
    }),
  ],
} as Meta<ProfileComponent>;

type Story = StoryObj<ProfileComponent>;

const currentUserId = 'current-user';

const profileMetadata: ProfileMetaData = {
  followers: 12,
  following: 7,
  isFollowedByMe: false,
  isRequestedByMe: false,
};

const noProfileMetadata: ProfileMetaData = {
  followers: 0,
  following: 0,
  isFollowedByMe: false,
  isRequestedByMe: false,
};

const baseUser: PublicUser = {
  userId: 'profile-owner',
  about: "It's me, Mario!",
  city: 'Berne',
  displayName: 'Mo',
  fullName: 'Muhammed Gaygisiz',
  email: 'mo@example.com',
  photoUrl: '',
  public: true,
  subscriptionTier: 1,
  countryCodes: ['CH', 'IT', 'DE', 'FR', 'JP'],
};

const bite: Bite = {
  id: 'bite1',
  name: 'Botanic Breeze',
  imagePath: 'assets/demo/bite-demo.png',
  place: 'Einstein au Jardin',
  distance: '0.6',
  rating: 3,
  likes: [{ likeType: 'thumbup' } as Like],
} as Bite;

export const Loading: Story = {
  args: {
    isLoading: true,
    user: undefined,
    userId: currentUserId,
  },
};

export const Default: Story = {
  args: {
    user: baseUser,
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

/**
 * A weekly top-3 finisher (issue #2031): one badge per list under the globe
 * button, gold and bronze, each opening the standings it was won in.
 */
/**
 * Another account the viewer follows: the filled "Following" button, shaped
 * like the restaurant page's (GitHub issue #2132).
 */
export const Following: Story = {
  args: {
    ...Default.args,
    profileMetadata: { ...profileMetadata, isFollowedByMe: true },
  },
};

export const WithWeeklyBadges: Story = {
  args: {
    user: {
      ...baseUser,
      countryCodes: ['CH', 'BA', 'TR'],
      weeklyBadges: [
        { board: 'thisWeek', place: 1, week: '2026-11-09' },
        { board: 'mostLiked', place: 3, week: '2026-11-09' },
      ],
    },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

/** Somebody else's public profile with pronouns after the name (#1826). */
export const WithPronouns: Story = {
  args: {
    user: { ...baseUser, pronouns: 'they/them' },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

/**
 * Pronouns close to the 40-character limit, beside a long display name: they wrap
 * under it rather than pushing the badge or the follow button off the row.
 */
export const WithLongPronouns: Story = {
  args: {
    user: {
      ...baseUser,
      displayName: 'Wanderlust Gourmet',
      pronouns: 'they/them, she/her, elle/iel, sie/ihr',
    },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

export const OwnProfile: Story = {
  args: {
    user: {
      ...baseUser,
      userId: currentUserId,
    },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

/**
 * The own profile of a user who has posted 6 weeks in a row (issue #2148): a
 * chip with a flame beside Show on globe. `lastPostingWeek` is a far-future Monday so
 * the story never ages into a broken streak and changes its Loki reference;
 * the page only hides a run older than last week.
 */
export const OwnProfileWithPostingStreak: Story = {
  args: {
    user: {
      ...baseUser,
      userId: currentUserId,
      biteCount: 23,
      postingStreak: { weeks: 6, lastPostingWeek: '2099-12-28' },
    },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

/**
 * A newly chosen photo still uploading: the previous one stays on show
 * (GitHub issue #1953). No start time, so the story never turns into the
 * failed state while it is being captured.
 */
export const OwnProfilePhotoUploading: Story = {
  args: {
    user: {
      ...baseUser,
      userId: currentUserId,
      photoStatus: 'pending',
    },
    pendingPhoto: 'assets/demo/bite-demo.png',
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

/** The new photo never arrived; the owner is offered a retry (#1953). */
export const OwnProfilePhotoFailed: Story = {
  args: {
    user: {
      ...baseUser,
      userId: currentUserId,
      photoStatus: 'failed',
    },
    pendingPhoto: 'assets/demo/bite-demo.png',
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

/**
 * After a reload on a device that no longer holds the new photo, the
 * previous one is blurred instead - here the placeholder (#1953).
 */
export const OwnProfilePhotoFailedWithoutLocalCopy: Story = {
  args: {
    user: {
      ...baseUser,
      userId: currentUserId,
      photoStatus: 'failed',
    },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

/**
 * The image check refused the new photo (GitHub issue #2140). It is never
 * shown: the avatar keeps the photo everybody else sees, unblurred, with a
 * mark that opens the photo picker.
 */
export const OwnProfilePhotoRefused: Story = {
  args: {
    user: {
      ...baseUser,
      userId: currentUserId,
      photoStatus: 'refused',
      photoRefusalCategory: 'violence',
    },
    pendingPhoto: 'assets/demo/bite-demo.png',
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

/** Somebody else's photo upload is nobody else's business (#1953). */
export const OtherProfilePhotoFailed: Story = {
  args: {
    user: { ...baseUser, photoStatus: 'failed' },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

export const OwnPrivateProfile: Story = {
  args: {
    user: {
      ...baseUser,
      userId: currentUserId,
      public: false,
    },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

// The own private profile with requests waiting: a Follow requests row with
// the pending count sits under the visibility status (issue #2165).
export const OwnPrivateProfileWithFollowRequests: Story = {
  args: {
    ...OwnPrivateProfile.args,
    followRequestCount: 3,
  },
};

// Another account's private profile. The rules refuse its document, so the
// page receives a stand-in holding the uid alone, while the Bites still arrive
// by the route and must not be shown (issue #1863).
export const OtherPrivateProfile: Story = {
  args: {
    user: {
      userId: 'profile-owner',
      public: false,
      displayName: '',
      email: '',
      photoUrl: '',
    },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

// The same private profile after the viewer asked to follow it: the button
// reads Requested, and tapping it withdraws the request (issue #2164).
export const OtherPrivateProfileRequested: Story = {
  args: {
    ...OtherPrivateProfile.args,
    profileMetadata: { ...profileMetadata, isRequestedByMe: true },
  },
};

export const WithoutBites: Story = {
  args: {
    user: baseUser,
    userId: currentUserId,
    profileMetadata,
    bites: [],
  },
};

export const NewUserEmptyProfile: Story = {
  args: {
    user: {
      ...baseUser,
      about: '',
      city: '',
      displayName: '',
      fullName: '',
      subscriptionTier: 1,
    },
    userId: currentUserId,
    profileMetadata: noProfileMetadata,
    bites: [],
  },
};

// An account created through onboarding before issue #1270: `fullName` holds a
// copy of the display name and no city was ever collected, which is what made
// the profile read its own name twice above "No location". The meta line is
// expected to be absent here, not to repeat the heading.
export const OnboardedAccountWithDuplicatedName: Story = {
  args: {
    user: {
      ...baseUser,
      about: '',
      city: '',
      displayName: 'run5mo',
      fullName: 'run5mo',
    },
    userId: currentUserId,
    profileMetadata: noProfileMetadata,
    bites: [],
  },
};

// This story covers how a long list of flags wraps, so the specific countries
// are arbitrary padding. Keep them to flat-colour, straight-edged flags: the
// emblem-bearing ones (Portugal's armillary sphere, Cambodia's Angkor Wat)
// rasterize fine white line-art into a ~25x19px box, where a sub-pixel
// difference between renderers swings a pixel clean across a colour boundary
// and exceeds any sane `chromeTolerance`. They were the sole cause of this
// story's visual-regression failures.
export const WithManyFlags: Story = {
  args: {
    user: {
      ...baseUser,
      countryCodes: [
        'DE',
        'CH',
        'TR',
        'ES',
        'NL',
        'PS',
        'TN',
        'TH',
        'JP',
        'VN',
        'AT',
        'IT',
        'HK',
        'FR',
        'IE',
        'PE',
        'MT',
        'SE',
        'CN',
        'MA',
        'BE',
        'EE',
        'FI',
        'DK',
        'KR',
        'NO',
        'SG',
        'MY',
        'US',
      ],
    },
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
};

export const NoFollowersOrFollowing: Story = {
  args: {
    user: baseUser,
    userId: currentUserId,
    profileMetadata: noProfileMetadata,
    bites: [bite],
  },
};

/** The profile of an account the signed-in user blocked (GitHub issue #1609). */
export const BlockedAccount: Story = {
  args: {
    user: baseUser,
    userId: currentUserId,
    profileMetadata: noProfileMetadata,
    bites: [bite],
    isBlocked: true,
  },
};

/**
 * Somebody else's profile with its header menu open, where Report and Block
 * live so that Follow stays the one prominent action (GitHub issues #1609 and
 * #1829).
 */
export const ActionsMenuOpen: Story = {
  args: {
    user: baseUser,
    userId: currentUserId,
    profileMetadata,
    bites: [bite],
  },
  play: async ({ canvasElement }) => {
    canvasElement
      .querySelector<HTMLElement>('[data-testid="profile-actions-menu"]')
      ?.click();
  },
};

/**
 * A blocked account's header menu: Block has gone with the block, and Report
 * stays, because blocking protects only the person who blocks (GitHub issue
 * #1829).
 */
export const BlockedAccountActionsMenuOpen: Story = {
  args: {
    user: baseUser,
    userId: currentUserId,
    profileMetadata: noProfileMetadata,
    bites: [bite],
    isBlocked: true,
  },
  play: async ({ canvasElement }) => {
    canvasElement
      .querySelector<HTMLElement>('[data-testid="profile-actions-menu"]')
      ?.click();
  },
};

const searchableBites: Bite[] = [
  bite,
  {
    ...bite,
    id: 'bite2',
    name: 'Pizza margherita',
    place: 'Da Michele',
  },
  { ...bite, id: 'bite3', name: 'Diavola', place: 'Pizzeria Bern' },
  { ...bite, id: 'bite4', name: 'Rösti', place: 'Café Fédéral' },
];

const POLL_MS = 50;
const WAIT_TIMEOUT_MS = 5000;

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Resolves once `find` returns something truthy, polling on the clock.
 *
 * Not on `requestAnimationFrame`: Loki replaces it with a `setTimeout(0)`
 * that stops firing after 1000 frames, so a frame-counted wait ends in a few
 * milliseconds under Loki, long before a smooth scroll does.
 */
const waitFor = async <T>(find: () => T | null | undefined): Promise<T> => {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const found = find();

    if (found) {
      return found;
    }

    await sleep(POLL_MS);
  }

  throw new Error('waitFor: nothing found');
};

type LokiWindow = Window & {
  loki?: { registerPendingPromise?: (promise: Promise<unknown>) => void };
};

/**
 * Makes Loki capture only once `play` has finished. Loki does not await a
 * story's play function; it waits for its pending promises, and the preview's
 * settle wait only watches DOM mutations, which a scroll does not make.
 */
const lokiAwaits = (play: Promise<void>): Promise<void> => {
  (window as LokiWindow).loki?.registerPendingPromise?.(
    play.catch(() => undefined),
  );

  return play;
};

/**
 * Opens the Bite search from the header menu the way a user does, then types
 * the term (issue #2424). The popover lives outside the canvas once presented.
 */
const searchFromMenu = async (
  canvasElement: HTMLElement,
  term: string,
): Promise<void> => {
  canvasElement
    .querySelector<HTMLElement>('[data-testid="profile-actions-menu"]')
    ?.click();

  (
    await waitFor(() =>
      document.querySelector<HTMLElement>(
        '[data-testid="profile-search-bites"]',
      ),
    )
  ).click();

  const searchbar = await waitFor(() =>
    canvasElement.querySelector<HTMLIonSearchbarElement>(
      '[data-testid="profile-search-input"]',
    ),
  );

  searchbar.value = term;
  searchbar.dispatchEvent(new CustomEvent('ionInput'));

  // The popover animates away; capture once Ionic has hidden it.
  await waitFor(
    () => !document.querySelector('ion-popover:not(.overlay-hidden)'),
  );

  // The Bites section scrolls up smoothly. Let that scroll come to rest, then
  // put the section at the top without animation, so the capture shows the
  // same place however far the smooth scroll got.
  const scroller = await waitFor(() =>
    canvasElement
      .querySelector<HTMLIonContentElement>('ion-content')
      ?.getScrollElement(),
  );
  let last = -1;
  let stillSince = Date.now();

  await waitFor(() => {
    if (scroller.scrollTop !== last) {
      last = scroller.scrollTop;
      stillSince = Date.now();
    }

    return Date.now() - stillSince >= 300;
  });

  (
    await waitFor(() =>
      canvasElement.querySelector<HTMLElement>('.bites-section'),
    )
  ).scrollIntoView({ behavior: 'instant', block: 'start' });

  await sleep(POLL_MS);
};

/**
 * Somebody else's Bites searched from the header menu (issue #2424): the
 * search takes the heading's place, with the count of what it found.
 */
export const BiteSearch: Story = {
  args: {
    user: baseUser,
    userId: currentUserId,
    profileMetadata,
    bites: searchableBites,
  },
  play: ({ canvasElement }) =>
    lokiAwaits(searchFromMenu(canvasElement, 'pizza')),
};

/** A search that finds nothing offers to clear it, as on My Bites. */
export const BiteSearchWithoutMatches: Story = {
  args: {
    ...BiteSearch.args,
    // With nothing found the page is too short to scroll, so unlike
    // `BiteSearch` the header stays in frame. The placeholder avatar is an SVG
    // ring that Chrome anti-aliases one of two ways run to run here, a
    // two-pixel diff that failed about one CI run in three; a photo is a
    // bitmap and draws the same every time.
    user: { ...baseUser, photoUrl: 'assets/demo/avatar-demo.png' },
  },
  play: ({ canvasElement }) =>
    lokiAwaits(searchFromMenu(canvasElement, 'ramen')),
};

/**
 * The own profile's header menu, holding Search alone: Edit profile stays the
 * visible action on the page (issue #2424).
 */
export const OwnProfileActionsMenuOpen: Story = {
  args: {
    ...OwnProfile.args,
  },
  play: async ({ canvasElement }) => {
    canvasElement
      .querySelector<HTMLElement>('[data-testid="profile-actions-menu"]')
      ?.click();
  },
};
