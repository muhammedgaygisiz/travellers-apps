import type { Bite, BiteTrail, BlogBlock, BlogPost } from 'model';

/** Served from the Storybook build, so Loki never reaches an external host. */
export const BITE_IMAGE = 'assets/demo/bite-demo.png';
export const AVATAR_IMAGE = 'assets/demo/avatar-demo.png';

/**
 * A video's thumbnail in a story: a local image, so Loki never reaches
 * YouTube. Passed through a story's `render` props, because Storybook drops a
 * function given as an arg.
 */
export const LOCAL_VIDEO_THUMBNAIL = (): string => BITE_IMAGE;

const day = (date: number, hour: number): number =>
  new Date(2026, 0, date, hour).getTime();

const bite = (
  id: string,
  name: string,
  place: string,
  createdAtTimestamp: number,
): Bite =>
  ({
    id,
    name,
    place,
    city: 'Hanoi',
    price: 3,
    currency: 'VND',
    image: '',
    imagePath: BITE_IMAGE,
    imageStatus: 'uploaded',
    position: { latitude: 21.03, longitude: 105.85 },
    rating: 5,
    userId: 'creator-uid',
    createdAtTimestamp,
  }) as Bite;

export const TRIP_BITES: Bite[] = [
  bite('bun-cha', 'Bún chả', 'Bún Chả Hương Liên', day(2, 12)),
  bite('pho-bo', 'Phở bò', 'Phở Gia Truyền', day(2, 19)),
  bite('egg-coffee', 'Egg coffee', 'Café Giảng', day(2, 21)),
  bite('banh-cuon', 'Bánh cuốn', 'Bánh Cuốn Bà Hoành', day(3, 9)),
  bite('cha-ca', 'Chả cá', 'Chả Cá Thăng Long', day(3, 13)),
];

export const STORY_BLOCKS: BlogBlock[] = [
  {
    id: 'intro',
    type: 'text',
    doc: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Three days, one rule: ' },
            {
              type: 'text',
              text: 'eat where the plastic stools are full.',
              marks: [{ type: 'bold' }],
            },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Bring cash' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', text: 'Follow the ' },
                    {
                      type: 'text',
                      text: 'Old Quarter map',
                      marks: [
                        {
                          type: 'link',
                          attrs: { href: 'https://bitetribe.app/eat/hanoi' },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  { id: 'day-1', type: 'heading', text: 'Day 1 – the Old Quarter' },
  { id: 'b1', type: 'bite', biteId: 'bun-cha' },
  { id: 'b2', type: 'bite', biteId: 'pho-bo' },
];

export const STORY_POST: BlogPost = {
  id: 'post-hanoi',
  ownerId: 'creator-uid',
  tripId: 'trip-sea',
  title: 'Hanoi street food',
  blocks: STORY_BLOCKS,
  updatedAtTimestamp: 1,
};

const trail = (id: string, name: string, biteIds: string[]): BiteTrail =>
  ({
    id,
    name,
    biteIds,
    ownerId: 'creator-uid',
    ownerName: 'Lena Travels',
    ownerImagePath: AVATAR_IMAGE,
    imagePath: BITE_IMAGE,
    price: 0,
    currency: 'EUR',
  }) as BiteTrail;

/** The creator's trails: one made from the story trip, one from elsewhere. */
export const STORY_TRAILS: BiteTrail[] = [
  trail('trail-naples', 'Naples in three bites', [
    'margherita',
    'sfogliatella',
  ]),
  trail('trail-hanoi', 'Hanoi in five bites', ['bun-cha', 'pho-bo', 'cha-ca']),
];
