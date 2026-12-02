# Blog Post

## Purpose

A Blog Post is a creator's story about one of their trips, published as a public page at `bitetribe.app/blog/<slug>`.

It mixes the trip's Bites with the creator's own words, YouTube videos and a link to a BiteTrail. See epic [#2393].

## Why It Exists

The goal of a Blog Post is to help a creator answer:

> How do I tell the story of a trip, around the food I posted on it?

A [Trip](trip.md) is private and a [BiteTrail](bite-trail.md) is a list of stops. A Blog Post is the narrative between them, and a public page that search engines can find.

## Business Rules

- A Blog Post belongs to one user, its owner, and is about one of the owner's Trips. A Trip may have several posts.
- Only an account holding the `creator` role starts or publishes a post. Like a BiteTrail, an owner keeps its posts, and may edit, unpublish and delete them, whatever role it holds later.
- **The draft is private to its owner**, like the Trip it is about.
- **Publishing writes a public copy.** The copy carries what the page shows: the title, the creator's name and photo, and each Bite's photo, name and place as they were at publish. Editing the draft changes nothing live until the owner publishes again. The Trip and its Bites never become public.
- A post is an ordered list of blocks, never free HTML. A block is a heading, a text, a Bite, a YouTube video or a BiteTrail link.
- **A YouTube video is stored as its id only.** The creator pastes any YouTube link (`watch?v=`, `youtu.be/`, `shorts/`, `embed/`, `live/`); anything else is refused. Publishing copies the video's thumbnail into BiteTribe's own Storage, so the page shows our copy and a reader's browser contacts YouTube only when the reader plays the video, through `youtube-nocookie.com` (decided 1 December 2026). Publishing asks YouTube first (oEmbed) whether the video may be embedded, on every publish: a video whose owner does not allow it (401 or 403), or one that does not exist or is private (400 or 404), refuses the publish, and so does one whose thumbnail cannot be fetched. When YouTube cannot be asked at all, publishing goes on. Each refusal carries a reason (`BlogPublishRefusalReason`) that the creator app turns into its own message.
- **A text block is rich text limited to bold, italic, `https` links, and bullet and numbered lists** (decided 1 December 2026). It is stored as Tiptap JSON. No colours, font sizes, underline, inline images or tables.
- A post shows its owner's own Bites and BiteTrails only. A Bite appears at most once in a post.
- A new post starts with its title only. Bites are added one by one from the Trip (decided 1 December 2026).
- **The slug is made from the title at first publish and never changes**, so a shared link keeps working. "Phở in Hà Nội" becomes `pho-in-ha-noi`. A slug another post holds gets a number, such as `pho-in-ha-noi-2`.
- **Unpublishing keeps the slug the post's own.** The public copy becomes a tombstone without content, so republishing gets the same address and no other post can take it in between.
- A post needs at least one Bite with a photo to be published. A Bite deleted since, or whose photo never arrived, is left out of the copy, as is a deleted BiteTrail.
- Deleting a post deletes its public copy, and frees its slug.
- Deleting an account deletes its posts and their public copies.

## Required Data

Draft, at `/blogPosts/{postId}`:

| Field  | Name in code | Description                                  |
| ------ | ------------ | -------------------------------------------- |
| Id     | `id`         | Unique post identifier.                      |
| Owner  | `ownerId`    | User who owns the post. Never changes.       |
| Trip   | `tripId`     | The owner's Trip the post is about. Fixed.   |
| Title  | `title`      | 1 to 120 characters.                         |
| Blocks | `blocks`     | The blocks in order, at most 100. See below. |

Blocks, each with an `id` of its own:

| Type        | Fields        | Rule                                                                                              |
| ----------- | ------------- | ------------------------------------------------------------------------------------------------- |
| `heading`   | `text`        | 1 to 120 characters.                                                                              |
| `text`      | `doc`         | Tiptap JSON, at most 5,000 characters of text. See above.                                         |
| `bite`      | `biteId`      | One of the owner's Bites, once per post.                                                          |
| `youtube`   | `videoId`     | An 11-character YouTube video id. The public copy adds `thumbnailUrl`, our copy of its thumbnail. |
| `biteTrail` | `biteTrailId` | One of the owner's BiteTrails.                                                                    |

## Optional Data

- `createdAt`, `createdAtTimestamp`, `updatedAt`, `updatedAtTimestamp`, written by the creator app.
- Written by the publish callables only:
  - `slug`, the `/blog/` address, kept after the first publish.
  - `publishedAtTimestamp`, present while the post is live.
  - `firstPublishedAtTimestamp`, the date the page shows.
  - `publishedVersionTimestamp`, the draft's `updatedAtTimestamp` that went live. A different `updatedAtTimestamp` means changes that are not live yet.
  - `unpublishedAtTimestamp`, when it was last taken offline.
  - `unpublishedByOperatorAtTimestamp`, set when an Operator took it offline, cleared by the next publish.

## Relationships

- **User** — the owner, and the author the page names.
- **Trip** — the trip the post is about. It offers the Bites the editor picks from.
- **Bites** — named by id in the draft, copied into the public copy at publish.
- **BiteTrail** — named by id, copied as a card with its name, photo, number of Bites and price.

## Lifecycle

- **Draft** — started by a creator from one of its Trips, then edited and saved.
- **Published** — the public copy is live at `/blog/<slug>`.
- **Changes not live** — published, and the draft edited since.
- **Unpublished** — taken offline by its owner. The draft and slug are kept, and it can be published again.
- **Unpublished by BiteTribe** — taken offline by an Operator, for a post that breaks the rules. As above, and the creator app marks it in red. The creator may publish it again.
- **Deleted** — the draft and the public copy are gone, and the slug is free.

`blogPostStatusOf` in the model tells draft, published, changed and taken down (`takenDown`) apart.

## Permissions

- Guest
  - Read a published post's page.
- Registered user
  - None, unless it owns posts from when it held the `creator` role. It may still edit, unpublish and delete those.
- Creator
  - Start posts about its own Trips, edit, publish, unpublish and delete them.
- Admin
  - Lists the live posts and takes any of them offline in the Admin App ([#2398]). No access to drafts.

## Use Cases

- [UC - Write A Blog Post From A Trip](../use-cases/uc-write-a-blog-post-from-a-trip.md)
- [UC - Operate BiteTribe In The Admin App](../use-cases/uc-operate-bitetribe-in-the-admin-app.md)

## Related Epics

- Epic [#2393] — creator blog posts from trips.
- Epic [#2351] — trips.

## Technical Implementation

The data layer (issue [#2400]), the editor in the Bite Creator app ([#2394]), the YouTube block in the editor and at publish ([#2395]), the BiteTrail block with a BiteTrail started from a trip ([#2396]), the page ([#2397]), the Operator's unpublish ([#2398]) and analytics ([#2399]) are built.

- **Model**: `BlogPost`, `BlogBlock`, `PublishedBlogPost` and the checks `parseBlogTitle`, `parseBlogBlocks`, `parseRichText` and `slugifyBlogTitle` in `libs/bite-tribe-common/model/src/lib/blog-post.ts`. The section between its `blog-post-shared` markers is copied verbatim to `apps/bite-tribe-firebase/functions/src/functions/shared/model/blog-post.ts`, because Functions cannot reach a library. `blog-post-parity.spec.ts` fails the build when the copies differ.
- **Rich text**: `parseRichText` accepts the nodes `doc`, `paragraph`, `text`, `hardBreak`, `bulletList`, `orderedList` and `listItem`, and the marks `bold`, `italic` and `link`, and rebuilds the document from those alone. A link keeps only its `href`, which must be `https`. Lists nest at most 3 deep.
- **Firestore, drafts**: `/blogPosts/{postId}`. A member reads, updates and deletes only its own. Creating one needs the `creator` role, the caller's own `ownerId`, and a `tripId` naming a trip the caller owns. The rules check the fields, the title's length and that `blocks` is a list of at most 100. The owner, the trip and the callables' fields cannot be written by a client.
- **Firestore, public copies**: `/publishedBlogPosts/{slug}`. Anyone reads a copy whose `status` is `published`. Nobody reads a tombstone, and no client writes either.
- **`publishBlogPost`**: a callable that requires the `creator` role. It reads the caller's draft, checks it again with the model's checks, copies the Bites and BiteTrails, and claims the slug and writes the copy in one transaction. It refuses another account's Bite or BiteTrail, and a draft with no Bite left to show.
- **`unpublishBlogPost`**: a callable for any member, on its own post. It replaces the copy with a tombstone and keeps the draft.
- **`unpublishBlogPostAsOperator`**: an admin-only callable in `functions/blog/blog-posts-as-operator.ts`, on any post. It does what `unpublishBlogPost` does, sets `unpublishedByOperatorAtTimestamp` on the draft and logs an operator action on the `blogPost` target. `publishBlogPost` clears the mark.
- **Admin App**: the Blog posts page in `libs/bite-tribe-admin/blog-posts` lists the live copies, newest first, and unpublishes one after a confirmation. See [UC - Operate BiteTribe In The Admin App](../use-cases/uc-operate-bitetribe-in-the-admin-app.md).
- **`deletePublishedBlogPostOnDraftDelete`**: deletes the copy of a deleted draft, after checking the copy belongs to that draft.
- **Editor**: the Blog section of the Bite Creator app, in `libs/bite-tribe-creator/blog`. Text blocks are edited with Tiptap, loaded with only the extensions the allowlist names. See [UC - Write A Blog Post From A Trip](../use-cases/uc-write-a-blog-post-from-a-trip.md).
- **YouTube**: `parseYouTubeVideoId` in the model reads the link. `copyYouTubeThumbnails` in `functions/blog/blog-posts.ts` fetches `i.ytimg.com/vi/<id>/hqdefault.jpg` once per video and post, and stores it at `blogPosts/<postId>/youtube-<id>.jpg`, outside `images/`, so none of the upload checks touch it. Deleting a draft deletes everything under `blogPosts/<postId>/`.
- **BiteTrail block**: the editor lists the creator's BiteTrails, those sharing a Bite with the post's trip first. A BiteTrail stores no trip, so the shared Bites are the only sign it was made from it. Publishing copies the trail's name, photo, number of Bites, price and currency, and leaves out a trail deleted since.
- **Page**: `renderBlogPage` in `functions/web/render-blog-page.ts`, behind the `/blog` and `/blog/**` rewrites, renders the public copy with `render-blog-post.ts`, in the city pages' layout and with their header, store links and cache rules (`renderCityPage`). `/blog/<slug>` answers 200 for a live post, 410 for a tombstone and 404 otherwise; `/blog` lists the live posts, newest first; `/blog/sitemap.xml` lists them with their Bite photos and is named in `robots.txt`. The head carries the title, a description from the first text, the canonical `bitetribe.app` address, Open Graph and Twitter tags with the first Bite's photo, and `BlogPosting` structured data. A text block is rendered node by node from the allowlist, with `rel="nofollow ugc noopener"` on links. Links into the app go to the share host, `bite-tribe.web.app/s/bite/<id>` for a Bite, and on QA to the QA app.
- **Video on the page**: our copy of the thumbnail, linking to the video on YouTube. A small inline script, the page's only one and present only on a post with a video, replaces the link with the `youtube-nocookie.com` player on click. Checked on the emulator on 1 December 2026: no request to YouTube before the click.
- **Account deletion**: `deleteOwnAccount` deletes the account's drafts and public copies (`deletedBlogPosts` on the deletion job).

## Current Limitations

- A video can pass YouTube's oEmbed check and still show YouTube's "Video unavailable" in the player when the page is served from `127.0.0.1`: `dQw4w9WgXcQ` did on the emulator on 1 December 2026. On QA, from `bite-tribe-qa.web.app`, the same video played through the same player on 2 December 2026, as did the demo post's `JVycg6vBM9w` ([#2397]). It is a local-address restriction of YouTube's, not a fault of the page; check videos on QA, not on the emulator.
- The page itself is not measured: like the city pages it carries no analytics, cookie or storage. Visits it sends into the app are `blog_post_arrived`, and publishing is `blog_post_publish` / `blog_post_unpublish` ([#2399], [Implementation - Analytics Events](../implementation/analytics-events.md)). Page reads are Search Console's; video plays are not counted.

## Sources Used

- Product discussion of 1 December 2026, recorded on epic [#2393].
- [Trip](trip.md)
- [BiteTrail](bite-trail.md)

[#2351]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2351
[#2393]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2393
[#2394]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2394
[#2395]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2395
[#2396]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2396
[#2397]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2397
[#2398]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2398
[#2399]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2399
[#2400]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2400
