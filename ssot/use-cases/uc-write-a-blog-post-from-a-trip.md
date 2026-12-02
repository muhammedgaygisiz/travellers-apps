# UC - Write A Blog Post From A Trip

## Status

**Level:** L1

The writing side is built in the Bite Creator app (issue [#2394], epic [#2393]): the Blog section, the trip picker, the editor with heading, text, Bite, YouTube video ([#2395]) and BiteTrail ([#2396]) blocks, Preview, Save, Publish and Unpublish. The data and the publish callables are issue [#2400]. The public page at `/blog/<slug>` is built ([#2397]). An Operator unpublishes a post from the Admin App ([#2398]). Analytics is built ([#2399]): `blog_post_publish` and `blog_post_unpublish` from the creator app, and `blog_post_arrived` in the consumer app for a visit that came from a post.

## Goal

A creator tells the story of one of its trips around the Bites it posted on it, and publishes it as a public page.

This page owns writing a post: choosing the trip, the editor and its blocks, saving, publishing, unpublishing and deleting. What a post is and what it may hold is [Blog Post](../domain/blog-post.md).

## Actors

- **Creator** - acts: an account holding `creator` (`RD-UR-12`). It writes posts about its own trips, publishes, unpublishes and deletes them.
- **Operator** - grants `creator` in the Admin App, and may take any live post offline there ([#2398]).

## Guarantees

| #   | Guarantee                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------ |
| G1  | A post is about one of its owner's trips, and shows only its owner's Bites                                         |
| G2  | Nothing of a draft is public until Publish, and what goes public is a copy that the publish callable checked again |
| G3  | A text block holds only bold, italic, `https` links and lists, in the editor and in the copy                       |
| G4  | A published post keeps its address: republishing, after an edit or after Unpublish, gets the same `/blog/<slug>`   |
| G5  | Deleting a post deletes its public copy                                                                            |

## Flow

1. The creator opens **Blog**, beside **BiteTrails**, at `/blog`. Each post shows the first Bite's photo, the title, the trip and a label: Draft, Published, or Changes not live. Edit opens it, View opens a live post's page, and Delete asks first.
2. **New post** (`/blog/new`) asks "Which trip is it about?" and lists the creator's trips with their dates, number of Bites and number of posts. A trip without Bites is not offered. A creator without one is sent to the BiteTribe app, where trips are made.
3. Picking a trip starts a draft titled after the trip, with no blocks (decided 1 December 2026), and opens the editor at `/blog/<postId>`.
4. The editor shows the title, the trip and the address the first publish will fix, then the blocks as bordered rows, each moved up or down and removed on its row. The add bar offers Heading, Text, Bite, Video and Trail, and a new block goes at the end.
   - **Text** is a Tiptap editor with a toolbar for bold, italic, link and the two lists. A link must be `https`. Pasted text keeps only those formats.
   - **Video** opens a sheet where the creator pastes a YouTube link and sees the video's thumbnail before adding it. A link that names no YouTube video is refused with a message.
   - **Trail** opens a sheet of the creator's own BiteTrails. Those sharing a Bite with the post's trip come first, marked "From this trip"; a trail already in the post is marked "In the post". A trail can be made from the trip under BiteTrails ([UC - Create A BiteTrail](uc-create-a-bitetrail.md)).
   - **Bite** opens a sheet of the trip's Bites by day, oldest first, with a search by name or place. A Bite already in the post is greyed out and marked "In the post".
5. **Preview** shows the post laid out as the public page will be, without publishing.
6. **Save** drops empty headings and text blocks, checks the rest with the model's checks and writes the draft. **Publish** saves, then calls `publishBlogPost`. A post with no Bite with a photo is refused with a message, and so is one whose video thumbnail cannot be fetched from YouTube; publishing copies each thumbnail into BiteTribe's own Storage.
7. A published post is a public page at `bitetribe.app/blog/<slug>`, listed at `/blog` and in `/blog/sitemap.xml` ([Blog Post](../domain/blog-post.md)).
8. A live post shows **Unpublish**, which takes its page offline and keeps the draft and the address. Editing a live post marks it "Changes not live" until it is published again. A post an Operator took offline shows "Unpublished by BiteTribe" in red, in the list and the editor, and may be published again, which clears the mark ([#2398]).

## Authorization

**Enforced.** The Blog routes carry `authGuard` and `roleGuard('creator')`, like every creator route. `firestore.rules` lets only a creator start a draft, about a trip it owns, and keeps every draft private to its owner. `publishBlogPost` requires `creator`. See [Blog Post](../domain/blog-post.md).

**Deliberately not gated.** An owner whose `creator` was revoked keeps its posts and may still edit, unpublish and delete them through the API, as with a BiteTrail. It cannot reach them in the creator app.

## MVP Classification

**[Secondary]** - best guess, as for [UC - Create A BiteTrail](uc-create-a-bitetrail.md).

## App Store Review Area

Not relevant: the creator app is web-only, and the public page is a website, not part of a store-distributed app.

## Supported Evidence

- `libs/bite-tribe-creator/shell`, `routes.ts` - `blog`, `blog/new` and `blog/:postId`, each behind `authGuard` and `roleGuard('creator')`.
- `libs/bite-tribe-creator/blog/page` - the list, the trip picker, the editor, the Bite sheet, the Tiptap text editor and the preview, with `BlogService`.
- `libs/bite-tribe-creator/blog/data-access` - `BlogDataAccessService`: drafts in `/blogPosts`, trips through `TripApiService`, and the two callables.
- `libs/bite-tribe-creator/bite-trails/page` - the BiteTrails / Blog switch.
- `apps/bite-tribe-creator-e2e/src/tests/blog-post.spec.ts` - writes, publishes, unpublishes and deletes a post against the emulators.

## Related GitHub Scope

- Epic [#2393] - creator blog posts from trips.
- [#2394] - this use case's writing side.
- [#2395], [#2396], [#2397], [#2398], [#2399], [#2400] - the rest of the epic.

## Related Domains

- [Blog Post](../domain/blog-post.md)
- [Trip](../domain/trip.md)
- [Bite](../domain/bite.md)

## Related Pages

- [UC - Create A BiteTrail](uc-create-a-bitetrail.md)
- [UC - Plan A Trip And See Its Route](uc-plan-a-trip-and-see-its-route.md)

[#2393]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2393
[#2394]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2394
[#2395]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2395
[#2396]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2396
[#2397]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2397
[#2398]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2398
[#2399]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2399
[#2400]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2400
