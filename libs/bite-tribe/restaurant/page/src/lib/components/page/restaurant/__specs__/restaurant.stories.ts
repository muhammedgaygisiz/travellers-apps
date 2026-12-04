import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';
import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { RestaurantComponent } from '../restaurant.component';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { Bite, Like, Restaurant } from 'model';
import { restaurantB64Image } from './restaurant-b64-image';

addNecessaryIcons();

export default {
  title: 'Pages/Restaurant/Verified Restaurant',
  component: RestaurantComponent,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'Bite Tribe' },
      ],
    }),
  ],
} as Meta<RestaurantComponent>;

type Story = StoryObj<RestaurantComponent>;

const verifiedBites: Bite[] = [
  {
    imagePath: 'assets/demo/bite-demo.png',
    name: 'Botanic Breeze',
    place: 'Einstein au Jardin',
    rating: 3,
    likes: [{ likeType: 'thumbup' } as Like],
    distance: '0.6',
    price: '9',
    currency: 'CHF',
  } as unknown as Bite,
  {
    imagePath: 'assets/demo/bite-demo.png',
    name: 'Aperol Spritz',
    place: 'Einstein au Jardin',
    distance: '0.6',
    price: '11',
    currency: 'CHF',
  } as unknown as Bite,
];

const verifiedRestaurant = {
  name: 'China Wok',
  position: {
    longitude: 7.004827,
    latitude: 50.9718051,
  },
  image: restaurantB64Image,
  menuId: '/menus/sDI5mifuubvsXenArKEu',
  id: '9cmTIf4jMX1NmG6FjsuW',
  distance: '449.28',
};

export const Registered: Story = {
  args: {
    bites: [...verifiedBites],
    restaurant: verifiedRestaurant,
  },
};

/**
 * The restaurant document has not arrived yet. The page holds a skeleton
 * instead of assembling itself around the Bites that are already in memory,
 * and offers no action — the menu button in particular used to be tappable
 * here, with no menu id behind it to navigate to. See GitHub issue #1381.
 */
export const Loading: Story = {
  args: {
    bites: [...verifiedBites],
    restaurant: undefined,
  },
};

/**
 * The restaurant has resolved but its Bites have not. The skeleton stays up,
 * because the rating, the Bite count and the tags come from the Bites and used
 * to pop in after it had gone. See GitHub issue #2124.
 */
export const LoadingBites: Story = {
  args: {
    bites: [],
    restaurant: verifiedRestaurant,
    bitesLoading: true,
  },
};

/**
 * The route's restaurant id resolved to nothing, or its read failed. The page
 * says so and offers a way back, instead of a skeleton that never ends. See
 * GitHub issue #2124.
 */
export const NotFound: Story = {
  args: {
    bites: [],
    restaurant: undefined,
    notFound: true,
  },
};

/**
 * A loaded restaurant that carries no menu. The menu button stays away rather
 * than routing by place name onto the empty-menu page. See GitHub issue #1381.
 */
export const RegisteredWithoutMenu: Story = {
  args: {
    bites: [...verifiedBites],
    restaurant: {
      ...verifiedRestaurant,
      menuId: undefined,
    },
  },
};

export const RegisteredWithSocialMediaLinks: Story = {
  args: {
    ...Registered.args,
    restaurant: {
      ...Registered.args?.restaurant,
      socialMediaLinks: [
        { network: 'facebook', url: 'https://www.facebook.com' },
        { network: 'google', url: 'https://www.google.com' },
      ],
    } as unknown as Restaurant,
    bites: [...(Registered.args?.bites || [])],
  },
};

export const FullMaintained: Story = {
  args: {
    bites: [
      {
        ...(Registered.args?.bites?.[0] || {}),
        tags: ['cocktail', 'refreshing', 'non-alcoholic'],
      },
      {
        ...(Registered.args?.bites?.[1] || {}),
        // The hashed and differently cased spellings collapse into the tags
        // of the first Bite, so this story renders five chips. See issue #1389.
        tags: ['#Cocktail', 'aperitif', 'summer', '#Refreshing'],
      },
    ] as Bite[],
    restaurant: {
      ...Registered.args?.restaurant,
      // Stated by the restaurant, under its name (issue #2131).
      categories: ['restaurant', 'street-food'],
      description:
        'China Wok is a cozy family-run restaurant serving authentic Cantonese and Sichuan dishes. From hand-pulled noodles to dim sum, every dish is prepared fresh daily with high-quality ingredients. Perfect for a relaxed lunch or a lively dinner with friends.',
      address: {
        street: 'Schildergasse 12',
        postcode: '50667',
        city: 'Cologne',
        country: 'Germany',
      },
      socialMediaLinks: [
        { network: 'facebook', url: 'https://www.facebook.com' },
        { network: 'instagram', url: 'https://www.instagram.com' },
        { network: 'google', url: 'https://www.google.com' },
        { network: 'apple', url: 'https://www.apple.com' },
      ],
      openingHours: [
        {
          day: 'monday',
          isOpen: true,
          timeRanges: [{ from: '11:30', to: '22:00' }],
        },
        {
          day: 'tuesday',
          isOpen: true,
          timeRanges: [{ from: '11:30', to: '22:00' }],
        },
        {
          day: 'wednesday',
          isOpen: true,
          timeRanges: [{ from: '11:30', to: '22:00' }],
        },
        {
          day: 'thursday',
          isOpen: true,
          timeRanges: [{ from: '11:30', to: '22:00' }],
        },
        {
          day: 'friday',
          isOpen: true,
          timeRanges: [
            { from: '11:30', to: '15:00' },
            { from: '17:00', to: '23:00' },
          ],
        },
        {
          day: 'saturday',
          isOpen: true,
          timeRanges: [{ from: '12:00', to: '23:00' }],
        },
        {
          day: 'sunday',
          isOpen: false,
          timeRanges: [],
        },
      ],
    } as unknown as Restaurant,
  },
};

/**
 * A restaurant that has said it has a gender-neutral restroom (issue #1830).
 * `Registered` is the third state: a restaurant that has not said shows no
 * line at all, rather than a "no" on its behalf.
 */
export const WithGenderNeutralRestroom: Story = {
  args: {
    ...Registered.args,
    restaurant: {
      ...verifiedRestaurant,
      facilities: { genderNeutralRestroom: true },
    } as Restaurant,
  },
};

/** A restaurant that has said it has none (issue #1830). */
export const WithoutGenderNeutralRestroom: Story = {
  args: {
    ...Registered.args,
    restaurant: {
      ...verifiedRestaurant,
      facilities: { genderNeutralRestroom: false },
    } as Restaurant,
  },
};

/**
 * A restaurant that states what its whole kitchen is (issue #2194), with a
 * cross-contamination note, both shown as declared by the restaurant.
 */
export const WithDietaryStatements: Story = {
  args: {
    ...Registered.args,
    restaurant: {
      ...verifiedRestaurant,
      dietaryStatements: ['fully-halal', 'dedicated-gluten-free-kitchen'],
      crossContaminationNote: 'Nuts are used in the kitchen.',
    } as Restaurant,
  },
};

/**
 * A member with dietary choices (GitHub issue #2200): how many dishes fit,
 * whose claim says so, and how many can be made to fit.
 */
export const WithDietarySummary: Story = {
  args: {
    ...Registered.args,
    dietaryLabels: ['vegan', 'gluten-free'],
    dietarySummary: { fits: 4, declared: 3, reported: 1, onRequest: 2 },
  },
};

/** The same member with the filter switched off: the chip says so. */
export const WithDietaryFilterOff: Story = {
  args: {
    ...Registered.args,
    dietaryLabels: ['vegan'],
    dietarySettings: { enabled: false, source: 'reported' },
  },
};

/** A guest who does not follow the restaurant yet (GitHub issue #2132). */
export const NotFollowed: Story = {
  args: {
    ...Registered.args,
    following: false,
  },
};

/** A guest who follows the restaurant (GitHub issue #2132). */
export const Followed: Story = {
  args: {
    ...Registered.args,
    following: true,
  },
};

// 11:20 UTC on 4 December 2026. Loki renders in UTC, so the time shown is fixed.
const VENDOR_SET_AT = Date.UTC(2026, 11, 4, 11, 20);

const mobileVendor = {
  ...verifiedRestaurant,
  name: 'Taco Rueda',
  mobile: true,
  categories: ['food-truck'],
  address: {
    street: 'Marktplatz 3',
    postcode: '50667',
    city: 'Köln',
    country: 'Germany',
  },
  distance: '0.4',
} as Restaurant;

/**
 * A mobile vendor whose current position is known (GitHub issue #2343): it
 * says it is here now and since when, measures its distance to where it
 * stands, pins that place on the map, and shows its fixed address apart.
 */
export const MobileVendorHereNow: Story = {
  args: {
    bites: [...verifiedBites],
    restaurant: mobileVendor,
    currentPosition: {
      latitude: 50.9385,
      longitude: 6.9599,
      mode: 'manual',
      setAtTimestamp: VENDOR_SET_AT,
      staleAtTimestamp: Date.UTC(2026, 11, 5),
    },
  },
};

/**
 * A mobile vendor whose position is unknown right now: no distance and no
 * pin, because its fixed address can be anywhere.
 */
export const MobileVendorLocationUnknown: Story = {
  args: {
    bites: [...verifiedBites],
    restaurant: { ...mobileVendor, distance: undefined },
    currentPosition: undefined,
  },
};
