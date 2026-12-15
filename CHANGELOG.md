# Changelog

## build-105 (2026-12-15)

Tag: `build-1.5.0-105`

<!-- changelog-start-rev: 859aacd5 -->
<!-- changelog-end-rev: 304f209d -->

### Reverts

- hold background vendor sharing back from 1.5.0 (#2347) (c2ddc28f), on the release branch only

## build-104 (2026-12-15)

Tag: `build-1.5.0-104`

<!-- changelog-start-rev: a0884864 -->
<!-- changelog-end-rev: 859aacd5 -->

### Features

- **bite-tribe**: a mobile vendor keeps sharing its position in the background (#2347) (#2487) (bc06074f)
- **bite-tribe/home**: plan a trip from a Bucket List (#2506) (#2522) (0bfed899)
- **bite-tribe/map**: show a trip plan's open spots on the trip map (#2504) (#2520) (136b755f)
- **bite-tribe/home**: a spot opens Navigate and Create Bite here, and a Bite there marks it tried (#2503) (#2519) (1b561981)
- **bite-tribe/home**: add a spot by search, as a list or on a map (#2502) (#2518) (ccd286a0)
- **bite-tribe/home**: a trip's Plan tab starts a plan from a new or an existing Bucket List (#2501) (#2517) (cf36f3b3)
- **bite-tribe/store**: a trip links to a Bucket List, which holds spots that know when they are tried (#2500) (#2515) (0c639589)
- **bite-tribe/onboarding**: ask a member with no Bite for a first one on the finish step (#2496) (#2497) (71f997a0)
- **bite-tribe-firebase**: a food truck in the QA seed, and seeding the emulators (#2349) (#2480) (9d4df63a)
- **bite-tribe**: find people to follow widens its radius and offers a search when nobody qualifies (#2473) (#2476) (87a287e4)
- **bite-tribe**: the home tribe rail shows the tribe's Bites of the last 24 hours until they are opened (#2470) (#2471) (401829f8)
- **bite-tribe-business**: the owner links earlier Bites to a mobile vendor (#2346) (#2463) (578499af)
- **bite-tribe**: the owner shares a mobile vendor's position from the phone app while it is open (#2345) (#2462) (c7e61f2d)
- **bite-tribe**: Create Bite offers a mobile vendor, and its Bites match by link only (#2344) (#2430) (fa4b6cf1)

### Bug Fixes

- **bite-tribe**: Select Restaurant keeps the Google search and both branches of a chain (#2498) (#2514) (5b9212a4)
- **bite-tribe**: vendor sharing warns at the first stall check when the phone hands back its last known position (#2485) (#2486) (6767813e)
- **bite-tribe**: vendor sharing keeps reporting after a location error and warns when no position reaches guests (#2483) (#2484) (c33b1567)
- **bite-tribe-business**: the owner of a mobile vendor without a menu reaches the Bites that name it (#2479) (#2482) (aea0c8c6)
- **bite-tribe**: Create Bite offers a mobile vendor where it stands now, not where it stood at the first read (#2478) (#2481) (de59ca04)
- **bite-tribe**: the home tribe rail shows the Bites' photos instead of a placeholder (#2468) (#2469) (9f3889b5)

### Refactoring

- **bite-tribe/store**: read the store through selectSignal instead of toSignal (#2454) (#2488) (6a2128a0)
- replace the deprecated ion-img with a lazy img (#2450) (#2467) (c3d8c11c)

### Documentation

- record the Berlin and Ayutthaya city posts (#2510) (ed9cdaf4)
- record the Android and iOS device runs for the dependency upgrades epic (#2437) (#2492) (98f8f034)

### Build System

- turn on Angular's strictUnknownElements template check (#2449) (#2466) (efcf13c6)

### Tests

- **storybook-host**: ignore a curve's anti-aliasing flip in Loki (#2525) (#2526) (32999e2d)
- **bite-tribe-e2e**: the plan journey runs end to end (#2505) (#2521) (97fe5214)
- **bite-tribe/profile**: capture the Bite Search stories once the scroll has settled (#2436) (aaa4178f)

### Chores

- sync the 1.5.0 marketing version into the native projects (859aacd5)
- bump marketing version to 1.5.0 (#2527) (c8308a40)
- type the onboarding Worker test stub and normalise five snapshot endings (#2512) (#2513) (38bda280)
- move the unit tests from Jest to Vitest (#2507) (#2511) (7b80e104)
- remove the dependencies the winter upgrades left unused (#2453) (#2477) (2ba29576)
- **bite-tribe-android**: pin the splash fade before Capacitor 9 changes its default (#2452) (#2475) (147b876a)
- **storybook-host**: move Storybook to the Vite-based Angular builder (#2451) (#2472) (be73ae4c)
- **bite-tribe-ios**: move the native dependencies from CocoaPods to Swift Package Manager (#2445) (#2465) (7f722019)
- upgrade the independent majors (#2444) (#2464) (25c33920)
- move to Nx 24 and replace @nxext/capacitor (#2443) (#2461) (3b35880a)
- upgrade Storybook to 11 and jest-preset-angular to 17 (#2442) (#2460) (503ed908)
- upgrade Ionic to 9 (#2441) (#2459) (4796fb21)
- move to ESLint 10 (#2440) (#2457) (5b3e3132)
- update every dependency within its current major (#2438) (#2455) (b5e77c23)

## build-103 (2026-12-06)

Tag: `build-1.4.0-103`

<!-- changelog-start-rev: 67b5f392 -->
<!-- changelog-end-rev: a0884864 -->

### Features

- **bite-tribe**: guests see a mobile vendor where it is now (#2343) (#2420) (f1116ef9)
- **bite-tribe**: search a profile's Bites, and keep its place after opening one (#2424) (#2425) (7891c2fe)
- **bite-tribe-business**: the owner sets a mobile vendor's current position by hand (#2342) (#2419) (f20b4c60)
- **bite-tribe**: diners only dispute a dietary label, from one sheet (#2414) (#2418) (4a36c2e5)
- **bite-tribe-firebase**: Istanbul and Köln blog demos in the QA seed (#2397) (#2417) (83a257ac)
- **bite-tribe-firebase**: a qa-creator account and the blog demo in the QA seed (#2397) (#2416) (a2ed48fe)
- **ta-firestore**: blog post analytics, without tracking on the page (#2399) (#2409) (a114f80a)
- **bite-tribe-admin**: an Operator unpublishes a blog post (#2398) (#2408) (265e180c)
- **functions**: server-rendered blog pages under /blog/ (#2397) (#2406) (544feef3)
- **bite-tribe-creator**: a BiteTrail from a trip, linked at the end of a blog post (#2396) (#2405) (b2abe3c0)
- **bite-tribe-business**: a restaurant can be a mobile vendor with a current position (#2341) (#2412) (f82ad21e)
- **bite-tribe**: a tribe slot on home shows what the people you follow ate nearby (#2388) (#2410) (ea040bb4)
- **bite-tribe-creator**: a YouTube video in a blog post (#2395) (#2404) (6fdcc53e)
- **bite-tribe**: a Your tribe page lists the Bites of the people you follow (#2387) (#2407) (024353c2)
- **bite-tribe-creator**: write a blog post from a trip (#2394) (#2403) (ab5d976e)
- **backend**: blog post drafts and published copies (#2400) (#2401) (925934ee)
- **bite-tribe-admin**: back-fill the timelines of follows made before the timeline existed (#2386) (#2402) (adb9e1ed)
- **functions**: keep a timeline of the Bites posted by the people a member follows (#2385) (#2392) (a96b175d)
- **analytics**: measure activation per account and keep in-app events out of session attribution (#2381, #2382) (#2389) (a2fb3071)
- **bite-tribe-creator**: make the Bite Creator app soft-launch ready (#2330) (#2378) (a08bc048)
- **bite-tribe-creator**: a creator role gates BiteTrail creation (#2328) (#2377) (c71e1ab5)
- **bite-tribe-creator**: a creator edits a published BiteTrail (#2372) (#2376) (2ce9f40c)
- **bite-tribe-creator**: delete a BiteTrail (#2373) (#2374) (e9c9a9be)
- **model**: each dietary choice maps to the ad categories it excludes (#2201) (#2375) (2a7d2444)
- **bite-tribe**: the feed, search, map and menus filter by dietary choice (#2200) (#2371) (4042a879)

### Bug Fixes

- **bite-tribe**: the Bite page's loading skeleton takes the desktop shape on desktop (#2421) (#2422) (aa6d4021)
- **bite-tribe**: keep the home feed receiving new bites after the latest-bites listener errors (#2076) (#2391) (ae941f86)
- **bite-tribe**: keep a Bite's labels together above the map on a phone (#2413) (2b789655)
- **bite-tribe**: close the gaps epic #2384's criteria left (#2411) (c1370a01)
- **bite-tribe-creator**: list no Bite before a search, and at most 20 (#2330) (#2380) (484985a8)
- **backend**: let app 1.2.0 save a profile again (#2369) (#2370) (899618bc)

### Refactoring

- remove the cv site from the workspace (#2087) (#2429) (fe5c2193)
- **bite-tribe/store**: register consumer effects only in the consumer app (#2427) (#2428) (d0599c17)

### Documentation

- record the Montevideo to Giresun city Top 5 posts (#2426) (37889758)
- **ssot**: diners only dispute a dietary label, and nobody but the restaurant confirms one (#2414) (#2415) (c3bef3e7)
- the use cases name the tribe epic (#2384) (#2390) (d3a3b94a)
- the dietary ad exclusion belongs to the ad epic (#2201) (#2379) (c2b24aab)
- record that releases publish to the stores from CI (#2367) (211930cc)

### Chores

- sync the 1.4.0 marketing version into the native projects (a0884864)
- bump marketing version to 1.4.0 (#2432) (617e9827)

## build-102 (2026-11-29)

Tag: `build-1.3.0-102`

<!-- changelog-start-rev: fe8b6209 -->
<!-- changelog-end-rev: 67b5f392 -->

### Features

- **bite-tribe-admin**: an operator restores or confirms a removed dietary label (#2199) (#2339) (119614bf)
- **bite-tribe**: a trip's map shows its Bites as a numbered route (#2355) (#2363) (bb0ab6bf)
- **bite-tribe**: a trip's page lists the Bites created during it, newest first (#2354) (#2362) (1c3c88f4)
- **bite-tribe**: create, edit and delete trips from My Trips in the home menu (#2353) (#2361) (db9fb531)
- **backend**: a trip is stored, private to its owner, and finds its Bites by date (#2352) (#2360) (e707542f)
- **bite-tribe**: diners' disputes remove and lock a restaurant's dietary label (#2198) (#2338) (57325e27)
- **bite-tribe**: diners confirm or dispute a dietary label (#2197) (#2337) (966a7b2a)
- **bite-tribe**: a member sets their dietary choices once, with consent (#2196) (#2334) (245e1e2a)
- **bite-tribe**: a bite creator marks a bite with dietary labels (#2195) (#2333) (ba943d64)
- **bite-tribe-business**: print a BiteTribe door sticker and table tent for the menu code (#2273) (#2332) (2360d81e)
- **functions**: list city page photos in the sitemap and describe them in their alt text (#2326) (#2327) (084f8fd5)
- **bite-tribe-creator**: a web-only Bite Creator app takes over BiteTrail creation (#2130) (#2329) (7ffb9c5b)
- **bite-tribe-business**: an owner sees how the restaurant is doing (#2133) (#2323) (f3c6c072)
- a restaurant's owners hear when somebody starts following it (#2318) (#2322) (ce743721)
- **bite-tribe**: open a restaurant's page without a Bite (#2320) (#2321) (fe1bb2a8)
- a guest can follow a restaurant (#2132) (#2319) (5789856c)
- **bite**: offer stored restaurants near the guest in Create Bite (#2308) (#2316) (d895647d)
- **restaurant-selector**: make adding an unlisted place by name stand out (#2296) (#2298) (f71399d5)
- **qa**: seed QA test accounts and a restaurant (#2294) (#2297) (63648a5d)
- **bite-tribe-business**: move variants and extras up and down (#2256) (#2271) (67d96797)
- **bite-tribe-business**: restaurants declare dietary labels on their dishes and for the whole restaurant (#2194) (#2220) (8a1daeb0)
- **bite-tribe**: guests choose a dish's options when they order (#2254, 2 of 2) (#2267) (f7f12252)
- **bite-tribe-business**: options on a dish that don't change its price (#2254) (#2265) (d370d8c1)
- **bite-tribe-admin**: attach a photo to a restaurant that has none (#1510) (#2252) (bbb80146)
- link guests' Bites to the menu items they are about (#2216) (#2219) (c2daa937)
- **bite-tribe-business**: an owner confirms a menu built from Bites as their own (#2214) (#2217) (a6843d8c)
- **bite-tribe-business**: delete a dish or a category from the menu (#2181) (#2215) (d23b08af)
- mark a menu derived from Bites and state its currency (#1511) (#2213) (d8f38bb3)
- check the photos stored before the image check (#2143) (#2209) (0cdcf079)
- check again an image whose check could not run (#2142) (#2208) (4660e1f8)
- publish restaurant and bite trail photos only after the image check (#2141) (#2207) (4a1d8205)
- **bite-tribe**: keep a refused profile photo from replacing the current one (#2140) (#2206) (076b709c)
- **bite-tribe**: keep a refused photo off its bite and let the creator replace it (#2139) (#2192) (4b0b377f)
- **functions**: judge an uploaded image before it is published (#2138) (#2191) (bc527da4)
- add a release-story skill for the "New in vX.Y.Z" Instagram Story (#2190) (ca52b386)
- **functions**: keep followers when a profile turns private and accept requests when it turns public (#2168) (#2189) (adcfc2e0)
- **functions**: send a private author's new-Bite push to their accepted followers (#2167) (#2188) (48d40555)
- **functions**: push a follow request to its owner and its acceptance to the requester (#2166) (#2187) (a8cd85f4)
- **bite-tribe**: let a private profile's owner accept or decline follow requests (#2165) (#2178) (7856ce8d)
- **bite-tribe-business**: the menu editor as a list with one editor per dish (#2182) (#2186) (85bb01a7)
- **bite-tribe-business**: the restaurant page as an overview with one view per section (#2183) (#2185) (80abffc5)
- **bite-tribe-business**: a restaurant states its category (#2131) (#2180) (4bd35710)
- **bite-tribe**: ask to follow a private profile instead of following it (#2164) (#2175) (99167313)
- **functions**: store a follow request and write the follow only when its owner accepts (#2163) (#2173) (720534b5)
- **analytics**: report posting streaks in the daily digest (#2150) (#2162) (65ebaefa)
- **bite-tribe**: celebrate 4, 12, 26 and 52 weeks in a row (#2149) (#2161) (85fe4c01)
- **bite-tribe-business**: an owner with no restaurant yet sees what happens next (#2127) (#2156) (83662607)
- **bite-tribe-business**: a new owner is guided through completing the restaurant (#2126) (#2155) (56920f69)
- **bite-tribe**: show the weekly posting streak on the user's own profile (#2148) (#2153) (3fc23f6f)
- **backend**: compute and persist the weekly posting streak (#2146) (#2147) (d2b6a4e1)
- **bite-tribe**: let an operator hide a reported review or reply (#2118) (#2121) (fea348c4)
- **bite-tribe**: announce a new web version in the menu instead of two modals (#2135) (#2136) (6927d92c)
- **bite-tribe**: let a user report a review or reply on a Bite (#2117) (#2120) (1fbe3023)
- **bite-tribe**: let a reviewer delete their own review or reply on a Bite (#2116) (#2119) (62c0328e)
- **bite-tribe/details**: desktop layout for the Bite page (#2113) (#2114) (c7610216)
- **bite-tribe**: check published text before another account can read it (#1610) (#2115) (9e1f94f2)
- **bite-tribe**: let a reviewer edit their own review or reply on a Bite (#721) (#2110) (401463c1)
- **bite-tribe/details**: explain a Bite's dish with AI in the viewer's language (#2106) (#2109) (dab4b763)
- **bite-tribe**: start in the device language and offer the account's language on sign-in (#2104) (#2105) (b2b7e5d5)
- **functions**: open a city page Bite in the app when it is installed (#2101) (#2102) (32b3aaf5)
- **functions**: list every city page at /eat and link each to its social posts (#2091) (#2092) (d5ec158a)
- **bite-tribe**: celebrate passing another user in the weekly top ten (#2016) (#2058) (8ed6410f)

### Bug Fixes

- **ta-firestore**: count a Google or Apple sign-up as a sign-up (#2324) (#2325) (684a0b3a)
- **qa**: stamp the seeded restaurant so re-seeding fires the geohash trigger (#2294) (#2317) (2d6115f2)
- restore the agents' skill discovery and fail ci when it breaks (#2288) (#2292) (f6c073e1)
- **business**: show ordering at the table as "Coming soon" until guests can order (#2307) (#2314) (3a01cb6e)
- **qa**: links handed out on QA open QA, production unchanged (#2304) (#2315) (2fa8087b)
- **business,admin**: send a signed-in account from the start page to the dashboard (#2305) (#2313) (a7b69714)
- **business**: say when the staff list could not be read (#2306) (#2312) (ddc5cfbf)
- **business**: name the menu the restaurant has, and tick it on confirmation (#2302) (#2311) (8db5bb96)
- **menu**: load the dish ratings once the restaurant is known (#2309) (#2310) (b036a237)
- **qa**: seed profiles, a second guest with photo Bites, and a complete room (#2294) (#2303) (18e392b0)
- **bite-tribe-business**: the seven run 3 findings of the launch test (#2275–#2281) (#2282) (6a0eef71)
- **bite-tribe-business**: keep an open editor's unsaved changes when the menu is read back (#2259) (#2274) (0e1fc58d)
- **bite-tribe-business**: save a category's extras with the category (#2258) (#2272) (9fd7fec5)
- **bite-tribe-business**: restaurant save messages, Guest Bites refusals, empty category delete (#2263, #2262, #2260) (#2270) (3079a5fd)
- extras in the staff order queue, and menu prices written as money (#2266, #2261) (#2269) (3f0b257e)
- **bite-tribe-business**: suggest the restaurant's own currency, and make the list searchable (#2255) (#2268) (ae4ccd7d)
- tell the user when browser storage is stuck instead of signing in forever (#2253) (#2264) (a1306823)
- **bite-tribe-business**: send refused staff to their tables; fit the header and opening hours on a phone (#2232, #2233, #2234) (#2251) (daffdf4c)
- **bite-tribe-business**: print the menu code again, and guard both printouts (#2230) (#2249) (986ac4db)
- **bite-tribe-business**: keep the restaurant's name on the menu pages opened by URL (#2231) (#2250) (fbfa5734)
- **bite-tribe-business**: offer the restaurant's own time zone, searchably; show "Menu code" once (#2228, #2229) (#2248) (9104253e)
- an open day needs its times, in the editor, the overview and the consumer page (#2227) (#2247) (7231777d)
- **bite-tribe-business**: open the position map on the restaurant, and say how to move the pin (#2226) (#2246) (ef796d4e)
- **bite-tribe-business**: show that a restaurant section is saving (#2225) (#2245) (668bae2d)
- **bite-tribe-business**: remove restaurant links, and save past a blank row (#2224) (#2244) (6230e72c)
- **bite-tribe-business**: stack the restaurant section labels above their fields (#2223) (#2243) (20a95a5e)
- **bite-tribe-business**: save a restaurant section only when it changed (#2222) (#2238) (e6cc6085)
- **bite-tribe-business**: make the overview's ticks agree with the setup progress (#2221) (#2235) (f65d152b)
- let the store app create a Bite with an empty imagePath (#2236) (#2237) (c80d8e6e)
- let the stored photo check finish and get a verdict (#2143) (#2211) (e9a7d470)
- **bite-tribe-business**: readable setup progress on the restaurant overview in dark mode (#2183) (#2202) (24bd7256)
- **functions**: release a restaurant when its owner deletes their account (#1568) (#2179) (de695d02)
- **functions**: refuse to revoke business while the account owns restaurants (#1539) (#2177) (96cb9e52)
- **bite-tribe-admin**: show the restaurant save in progress and stop a stalled photo upload (#2172) (#2174) (bc1cdf0f)
- **bite-tribe-admin**: upload the restaurant image before candidate verification (#1504) (#2171) (68055afd)
- **bite-tribe-admin**: creating a restaurant without a candidate saves it on web (#1952) (#2169) (745e32d2)
- keep the admin and business tab titles from staying "Login" after sign-in (#1977) (#2160) (4727db8d)
- **bite-tribe**: a Bite created from a menu item carries the menu's currency (#2129) (#2158) (aa77fdf9)
- **bite-tribe**: the unverified place page loads in one step and says what it is (#2125) (#2152) (a2f1445c)
- **bite-tribe**: the restaurant page loads in one step and ends in a state (#2124) (#2151) (4b3046ba)
- **functions**: require every field of the explainBite answer (#2106) (#2112) (ffc4cce5)
- **functions**: read a Bite's photo from its download URL in explainBite (#2106) (#2111) (187f8761)
- self-host the outfit typeface instead of loading it from google fonts (#2085) (0d8eb02d)
- **bite-tribe/leaderboard**: one "This week" on the leaderboard, and "1 Bite" instead of "1 Bites" (#2094) (#2095) (3a3387cd)
- **bite-tribe/leaderboard**: keep the ranking on screen while it refreshes (#2081) (#2083) (774a6c77)
- **bite-tribe/search**: open a search map marker in the same preview as the home map (#2078) (#2082) (e4cc4943)
- **functions**: exempt the public test account from email verification (#2079) (#2080) (66cf9cf9)
- **bite-tribe**: show the loading state on My Bites instead of its empty state (#2073) (#2075) (aa8c5088)
- **bite-tribe**: give the About page a loading state and refresh its counts on every entry (#2072) (#2074) (644eb6f6)
- **bite-tribe-ios**: declare the Always location purpose string Apple's scan requires (#2070) (#2071) (6717cae6)

### Documentation

- specify trips and their route (#2351) (#2359) (d15ddd4b)
- specify mobile venues such as food trucks (#2134) (#2348) (0cf2e4b0)
- record the Kastamonu, Málaga and Pai city posts (#2335) (#2336) (1800874f)
- record the Sydney city Top 5 post (#2301) (5a70c269)
- record the Lucerne and Sousse city Top 5 posts (#2300) (c35bec42)
- record the Hamburg city Top 5 post (#2299) (996cea58)
- record the Bangkok city Top 5 post (#2184) (80de2321)
- record the Diyarbakır city Top 5 post (#2122) (8834165d)
- record the first production run of the stored photo check (#2143) (#2212) (d30f4f0a)
- **bite-tribe**: name the automatic content check in the privacy policy (#2137) (#2210) (4044cb93)
- specify finding dishes that fit a dietary choice (#2193) (#2205) (82f80806)
- register bitetribe.app with Apple's private email relay (#1516) (#2203) (64e05488)
- operator playbook for onboarding a restaurant owner (#2128) (#2176) (f76547fa)
- record the follow request decisions for epic #2144 (#2170) (8f9d06ef)
- **ssot**: record the weekly posting streak decisions (#2034) (#2145) (e56f7c59)
- specify the AI dish explanation on the Bite details page (#2106) (#2107) (0c567807)
- name the bite-tribe.web.app link host in the context view (#2108) (c62c99c3)
- fail check-ssot when the code uses an external system the context view does not name (#2066) (#2096) (7dd85a4d)
- record the Amman city Top 5 post (#2103) (4a25eda3)
- draw the deployment view and state the solution strategy (#2065) (#2089) (fcb7452d)
- map arc42 onto the ssot and draw the context and building block… (#2084) (afab2d57)
- record the Facebook cover, the Bern group post and the city pages' post links (#2091) (#2093) (8e190c66)
- record the celebrations simulator run and let the grand burst's emoji tumble (#2017) (#2088) (2ad139da)
- record the press and release epic's simulator acceptance run (#1767) (#1770) (4389f433)
- record the Porto city Top 5 post (#2077) (91f35ba2)
- record the Phuket city Top 5 post (#2061) (75a53f9b)
- record the open questions that gate the quality goals (#2067) (#2068) (1110a175)
- define a format for epics in github issue format (#2004) (#2062) (ef806ad6)

### Continuous Integration

- deploy the consumer, business and admin web apps to QA (#2293) (#2295) (253fd683)

### Tests

- **bite-tribe-e2e**: the trip journey runs end to end (#2350) (#2364) (30eef098)

### Chores

- sync the 1.3.0 marketing version into the native projects (67b5f392)
- bump marketing version to 1.3.0 (#2365) (8c8ce223)

## build-101 (2026-11-15)

Tag: `build-1.2.0-101`

<!-- changelog-start-rev: 2613c4e8 -->
<!-- changelog-end-rev: fe8b6209 -->

### Features

- **bite-tribe**: celebrate entering the weekly leaderboard top ten (#2015) (#2054) (8b0d4847)
- publish an imprint on bitetribe.app and link it from the city pages (#1979) (#2055) (1f6850e3)
- **bite-tribe**: celebrate every bite milestone from five to every hundredth (#2014) (#2053) (f905df8e)
- **celebration**: play one celebration per bite and a grand burst for every thousandth (#2013) (#2042) (3cc2cb32)
- **bite-tribe/bite**: generate a Bite description with Gemini (#2030) (#2050) (e1b31b2b)
- **bite-tribe/leaderboard**: rank countries by the Bites posted in them (#2043) (#2049) (3240da48)
- **bite-tribe/leaderboard**: show the top 3 on a podium (#2032) (#2048) (a712d23d)
- **bite-tribe/leaderboard**: give the weekly top 3 a badge for a week (#2031) (#2045) (884e9a29)
- **bite-tribe/leaderboard**: rank the week's most-liked Bites on a Most liked tab (#2028) (#2040) (b395ed38)
- **bite-tribe/leaderboard**: rank this week's Bites and reset every Monday (#2027) (#2037) (c605cc39)
- **celebration**: play the celebration sound with every celebration (#1846) (#2033) (b58e0969)
- **bite-tribe/search**: one Bites search over name, restaurant, city, tags and description (#2026) (#2029) (0bb136bc)
- **bite-tribe-common/map**: draw the maps dark in dark mode and keep every place to eat on them (#2022) (#2024) (707a480b)
- **bite-tribe**: play a soft sound when a bite is posted (#1845) (#2023) (81acf5ae)
- **bite-tribe**: copy another user's Bite and tick it off on post (#2018) (#2020) (bbe3bbab)
- **bite-tribe**: let users switch sounds off on their device (#1844) (#2021) (c3698ce1)
- **sounds**: play interface sounds through one service that follows the phone's silent mode (#1843) (#2019) (5fbd1a71)
- **bite-tribe**: bundle two quiet cc0 interface sounds in the native wrappers (#1842) (#2011) (448b9254)
- **bite-tribe-start**: link the web start page to the BiteTribe Instagram account (#2006) (#2008) (2ee793f2)
- offer the photo's position again when a Bite is edited (#1290) (#1989) (960cb79c)
- **functions**: link the city landing pages to the BiteTribe Instagram account (#1978) (#1985) (c756cca4)
- **functions**: let a city page answer under alias names with a redirect (#1974) (#1975) (debc3795)
- link a city landing page into the app with an attributable call to action (#1492) (#1972) (5c08a8ce)
- **functions**: add structured data and a published-set sitemap for city landing pages (#1491) (#1971) (16e44970)
- **bite-tribe-admin**: curate and publish a city landing page (#1490) (#1970) (43960ba0)
- **functions**: serve a city landing page from an /eat rewrite (#1489) (#1969) (7ef81599)
- a themed Leela on the city Top 5 slides, and record the Cologne post (#1964) (#1965) (61a6b503)
- dish descriptions on the city Top 5 slides, and record the Kayseri post (#1959) (#1960) (bbcea89d)
- **bite-tribe-firebase**: App Check enforcement is rehearsed on QA (#1221) (#1938) (1d5c2802)
- **bite-tribe-firebase**: App Check enforcement can be rehearsed on a QA project (#1221) (#1936) (e323301d)
- **bite-tribe/details**: a tagged user removes themselves from a Bite (#1920) (#1931) (5a87a6c5)
- **functions**: a user is notified when they are tagged in a Bite (#1919) (#1930) (3e246bd3)
- **bite-tribe/details**: the Bite details show who the creator ate with (#1918) (#1929) (d6a33a51)
- **bite-tribe/bite**: tag followed users from the Bite form (#1917) (#1928) (238c1fe3)
- **functions**: a Bite stores the users its creator tagged, and only valid tags survive (#1916) (#1927) (b87356b0)

### Bug Fixes

- **celebration**: clear the confetti canvas when a burst never finishes (#2039) (#2041) (0c01746e)
- **bite-tribe/bite**: show the currency code in the price field and open the picker on the selected currency (#2035) (#2036) (cb0ef8da)
- **bite-tribe-admin**: mark the selected row in admin lists so dark mode can read it (#1976) (#2009) (8577ad91)
- **ta-firestore**: recover App Check readiness behind a loading screen (#1465) (#1986) (d12d0eba)
- **functions**: let the city page sitemap expire within minutes, not a day (#1980) (#1981) (99fe2406)
- **bite-tribe**: a tap on a bite presses while the finger is still down (#1935) (#1937) (565150ee)
- **backend**: delete a table's live state with the table (#1590) (#1961) (ffe2b072)
- **bite-tribe**: upload a new profile photo in the background, with status and retry (#1953) (#1955) (4ef92c32)
- **bite-tribe**: keep each menu label on one line (#1948) (#1949) (65a519b7)
- **bite-tribe**: the menu's About is about the app, and the menu fits its labels (#1944) (#1945) (6b2d2989)
- **bite-tribe**: the theme picker offers only light and dark (#1942) (#1943) (ae1a860c)
- **bite-tribe**: monitoring findings and web console noise (#1623, #1624, #1905) (#1939) (14dde8f6)
- record the built commit in provenance and sync the version into the tagged tree (#1926) (8ca50034)

### Documentation

- record that the two interface sounds are kept equally loud (#1847) (#2044) (1b294635)
- record the sounds acceptance run on the two phones (#1847) (#2056) (f256e12b)
- **bite-tribe/bite**: record the AI production setup (#2030) (#2051) (62ffc055)
- record the Cusco Top 5 post and scheduling from Instagram web (#2046) (#2047) (384e631c)
- record the sounds acceptance run on the simulators (#1847) (#2038) (ae9e2627)
- record pronouns in the Play Data safety form (#1864) (#2025) (4ddda10e)
- post the city Top 5 carousels to the BiteTribe Facebook Page (#2007) (#2010) (8e30923a)
- separate history and marketing from the specification in ssot (… (#2003) (12dc0331)
- make check-ssot catch stale, unverified and dangling SSOT content (#1994) (#1998) (1b3e93a1)
- make check-ssot catch stale, unverified and dangling SSOT conte… (#1997) (c44b2223)
- record the Adelaide Top 5 post with the other city posts (#1990) (#1991) (0afcb1b8)
- **skills**: publish the city landing page as the last step of the Top 5 skill (#1983) (#1984) (b1796248)
- record the city landing page contract in the web metadata page (#1493) (#1973) (782e1420)
- record how bitetribe.app mail is authenticated (#1516) (#1962) (6e18de88)
- record the Korean, Japanese and Chinese languages post (#1950) (#1951) (b5b1bb8d)
- record the Chiang Mai Top 5 post with the other city posts (#1940) (#1941) (8ebf06f5)
- record the London Top 5 post with the other city posts (#1924) (#1925) (17ac5cf7)

### Continuous Integration

- queue develop runs instead of cancelling a deploy in flight (#2030) (#2052) (86d607cb)

### Tests

- **functions**: give the emulator suite 30 s per test (#1946) (#1947) (44e246f7)
- **bite-tribe-e2e**: the tag-the-people-you-ate-with journey runs end to end (#1932) (#1933) (8cf064b6)

### Chores

- sync the 1.2.0 marketing version into the native projects (fe8b6209)
- bump marketing version to 1.2.0 (#2059) (4ce7e6b0)
- set up Search Console for bitetribe.app and stop the business app being indexed (#1982) (#1987) (1a2cbc64)
- **android**: enable R8 on the release build and ship its mapping (#1449) (#1967) (056901b1)
- remove the dependencies the version upgrades left unused (#1380) (#1966) (07cd3384)
- retire the TypeScript 6 deprecation debt before TypeScript 7 (#1378) (#1963) (6c77e24f)
- adopt the public Signal Forms API and fix the menu editor's save flow (#1377) (#1958) (841d6b7d)
- adopt Angular 22 safe navigation and drop the migration shims (#1374) (#1956) (bd38f3f6)
- prepare build 1.1.2-100 release (#1923) (fe881d99)

## build-100 (2026-11-08)

<!-- changelog-start-rev: 1c7b9a0b -->
<!-- changelog-end-rev: 2613c4e8 -->

### Features

- **bite-tribe-admin**: an operator assigns and revokes more than one owner per restaurant (#1753) (#1912) (d546b9e8)
- **bite-tribe**: show the countries with Bites on a globe on the About page (#1893) (#1896) (baa86c2a)
- **functions**: send new users who aren't active a day-30 email (#1894) (#1895) (6545c36d)
- a skill that builds and publishes the city Top 5 dishes Instagram carousel (#1886) (#1887) (a0bc1a08)
- **bite-tribe**: offer the app in simplified chinese (#1880) (#1890) (4e858411)
- **bite-tribe**: offer the app in japanese (#1882) (#1888) (0d05ea1b)
- **bite-tribe**: offer the app in korean (#1881) (#1885) (d8b88aea)
- **analytics**: attribute arrivals to their source and count web store hand-offs (#1759) (#1884) (d2eba637)
- **functions**: send new users who haven't come back a day-7 email (#1874) (#1875) (55988a63)
- **bite-tribe**: report a profile for harassment or hate (#1829) (#1867) (95676d50)
- **bite-tribe-business**: restaurants state whether they have a gender-neutral restroom (#1830) (#1866) (6762b3c3)
- **bite-tribe**: optional pronouns on a profile (#1826) (#1865) (be798e12)

### Bug Fixes

- **bite-tribe**: a hidden tab applies a ready app update instead of waiting behind the dialog (#1904) (#1908) (13171d6f)
- **bite-tribe**: a failed onboarding read must not send an onboarded account to onboarding (#1903) (#1907) (8c70f078)
- **ta-firestore**: let every web tab send its own Firestore reads (#1902) (#1906) (d10a9623)
- **bite-tribe**: keep the focused onboarding field clear of the keyboard (#1883) (#1901) (dc15fd89)
- **bite-tribe**: hide email updates until there is a newsletter (#1879) (#1900) (01a0a1c0)
- **bite-tribe**: hide the free and pro tier until subscriptions exist (#1878) (#1897) (94b864eb)
- **bite-tribe**: the followers list loads faster and stays visible while it reloads (#1876) (#1877) (0c740ead)
- **bite-tribe**: scrolling a page no longer presses what the thumb landed on (#1872) (#1873) (55f876ba)
- **bite-tribe-firebase**: refuse a private profile to every other account (#1863) (#1871) (d3e11ec3)
- **bite-tribe-firebase**: a changed display name leaves no trace of the old one (#1827) (#1856) (34333948)

### Refactoring

- **functions**: remove the single-owner field (#1754) (#1913) (4cdee1cd)
- **functions**: write restaurant ownership as a set and migrate existing restaurants (#1752) (#1911) (9714d230)
- **bite-tribe-business**: read restaurant ownership as a set in the business and admin apps (#1751) (#1910) (68c1d7c6)
- **functions**: read restaurant ownership as a set on the server (#1750) (#1909) (79a66050)

### Documentation

- record the Granada Top 5 post with the other city posts (#1898) (#1899) (2db6a502)
- record the Mostar Top 5 post with the other city posts (#1891) (#1892) (46394a53)

### Continuous Integration

- e2e, loki and the builds no longer wait for the unit tests (#1812) (#1870) (117e06b3)
- unit tests run across parallel runners with jest workers sized to the runner (#1813) (#1862) (7677e6a9)
- the consumer e2e suite runs as parallel shards (#1817) (#1861) (0d65ca5d)
- the app and functions builds run as one affected build job (#1819) (#1858) (2c12a73b)

### Chores

- sync the 1.1.2 marketing version into the native projects (#1922) (2613c4e8)
- bump marketing version to 1.1.2 (#1921) (6edb5122)
- prepare build 1.1.1-99 release (#1860) (0d732a96)

## build-99 (2026-10-30)

<!-- changelog-start-rev: e8b915de -->
<!-- changelog-end-rev: 1c7b9a0b -->

### Features

- **bite-tribe/coach-mark**: remember dismissed coach marks on the account, not the device (#1851) (#1853) (696d0cb2)
- **bite-tribe**: say on a shared image that the Bite was a celebrated first (#1837) (#1839) (e959e18b)
- **bite-tribe**: celebrate completing a bitetrail on a bucket list (#1800) (#1831) (4d1c1c1d)
- **bite-tribe**: celebrate the first user someone follows (#1799) (#1822) (45ca5b7d)
- **bite-tribe**: celebrate finishing onboarding (#1798) (#1821) (853bf726)
- **bite-tribe**: celebrate the first bite in a new country (#1797) (#1820) (be5e0d62)
- **bite-tribe**: celebrate the first bite a user posts (#1796) (#1809) (31eade6a)
- **bite-tribe/details**: open instagram and facebook directly with the share image (#1730) (#1794) (c8cc7a21)
- **celebration**: play a short confetti burst through one celebration service (#1795) (#1803) (9914b9d5)
- **bite-tribe/search**: show Bite results as cards on desktop (#1791) (#1792) (f0ff4a62)
- **bite-tribe**: show the countries a user has Bites in on a globe (#1787) (#1788) (20493122)
- **bite-tribe**: show the total number of Bites in the My Bites title (#1783) (#1784) (5c60ddb3)
- **bite-tribe/details**: analytics for the share-as-image funnel (#1733) (#1782) (4fcc92d5)
- **bite-tribe/details**: save the share image and support the composer on web (#1732) (#1781) (a85c4734)
- **bite-tribe/details**: layout and colour choice in the share image composer (#1731) (#1779) (bded8b66)
- **bite-tribe/details**: field switches in the share image composer (#1728) (#1778) (03874ad5)
- **bite-tribe/details**: instagram post format for the share image composer (#1727) (#1776) (5e6cd1ee)
- **bite-tribe/details**: share menu and composer with the first template in story format (#1726) (#1774) (62451ca4)
- **bite-tribe-shell**: give alert buttons a visible pressed state (#1766) (#1769) (8de84790)
- **bite-tribe-common/bite**: make the whole Bite and BiteTrail card one pressable surface (#1765) (#1768) (d3619f31)
- **bite-tribe-common/bite**: make the Bite reaction feel and look like one event (#1749) (#1764) (119ef9ab)
- **common/ui/star-rating**: tick through star ratings (#1748) (#1763) (0500d986)
- **bite-tribe**: play one haptic per tap on destructive alerts and reactions (#1747) (#1762) (23d46135)
- **bite-tribe**: let users switch haptic feedback off on their device (#1746) (#1761) (3f633436)
- **bite-tribe-shell**: give every pressable surface a visible pressed state (#1745) (#1760) (ef1a8318)
- **bite-tribe-shell**: drive the pressed state and press/release haptics from one place (#1744) (#1757) (55289a0f)
- **haptics**: play haptics through platform primitives with a pre-warmed native engine (#1743) (#1756) (57bbc73b)
- **bite-tribe-admin**: make every pending candidate reachable (#1507) (#1755) (e0dc8439)
- **bite-tribe**: suggest people to follow to new users (#1708) (#1739) (b2a5e767)
- **bite-tribe**: let a user block another user (#1609) (#1736) (cc7ac940)
- **bite-tribe**: let a user report a Bite (#1608) (#1738) (225c9e28)
- **bite-tribe**: four untranslated consumer components follow the account language (#1613) (#1737) (159c20b6)
- **bite-tribe-admin**: order the candidate list and show when more are pending (#1506) (#1735) (50e244db)
- **bite-tribe**: only list bites with a verified image (#1717) (#1720) (5eca18a0)
- **bite-tribe-start**: continue with Google or Apple from the start page (#1714) (#1715) (59382c03)
- **functions**: send new users a follow-up email with hand-picked Bites and people the day after sign-up (#1707) (#1713) (15ae6902)
- **bite-tribe-start**: pitch the app and lead with sign-up on the web start page (#1706) (#1711) (2707999a)
- **bite-tribe-admin**: link nearby Bites when an Operator creates a Restaurant from a bare place (#1631) (#1705) (cac6a399)
- measure activation and retention from the BigQuery export (#987) (#1689) (a0e7bcf4)
- **bite-tribe**: measure whether a table order becomes a Bite (#1114) (#1688) (2798468f)
- **bite-tribe**: link a Bite to the dish it was ordered as (#1113) (#1687) (a800b1d5)
- **bite-tribe**: turn a dish somebody ordered into a Bite (#1112) (#1686) (17bacc0d)
- **bite-tribe**: give the guest the meal after the table is cleared (#1111) (#1684) (390db331)
- **bite-tribe**: show the table what it owes, and let staff record that it was paid (#1110) (#1682) (5acae161)

### Bug Fixes

- **ta-firestore**: land on Home after a Google or Apple sign-in from the start page (#1850) (#1852) (2aeda0be)
- **bite-tribe**: celebrate a first country in the session the user signed up in (#1835) (#1838) (03fdcb81)
- **bite-tribe**: rewrite gendered copy across locales, notifications and store listings (#1825) (#1834) (19f951b0)
- **bite-tribe/share-image-ui**: draw the share image logo from a bitmap so android keeps its feathers (#1805) (#1808) (936a5b5f)
- patch capacitor android and ios to 8.4.3 for GHSA-rvm3-566m-v7fv (#1806) (#1807) (b55b170b)
- **bite-tribe/map**: keep pinch-to-zoom on the map from swiping back (#1802) (#1804) (c792cc37)
- **bite-tribe/map**: show the selected Bite in a side panel on desktop (#1789) (#1790) (c12b096b)
- **bite-tribe/details**: keep the share icon full size beside a long bite name (#1785) (#1786) (d9c16922)
- **bite-tribe/details**: send the bite url once in the android link share (#1775) (#1777) (26205469)
- **bite-tribe-firebase**: let a Bite photo be drawn into a canvas and exported (#1725) (#1773) (e66a0b65)
- 746 check and correct italian (#1734) (63060aea)
- **functions**: stop caching email addresses in the leaderboard snapshots (#1611) (#1722) (81230bc8)
- **functions**: verification returns the restaurant a candidate already names (#1521) (#1721) (742d0d26)
- **functions**: re-derive a Bite's address and geohash when an edit moves it (#1716) (f520cab8)
- leave Meta link-preview crawlers out of the web funnel and App Check tile (#1709) (#1710) (4e981ad1)
- **bite-tribe**: show a restaurant when the device reports no GPS position (#1653) (#1704) (e350571d)
- **bite-tribe**: read a scanned menu without finishing onboarding first (#1654) (#1702) (f1f937a5)
- **support**: Adadpted build pipeline to fail if ssot check fails (#1693) (39ef844c)
- **functions**: verification keeps a Bite's chosen restaurant (#1498) (#1701) (08350f03)
- **bite-tribe-ios**: declare only the purpose strings the app requests (#1607) (#1699) (5db66d87)
- **functions**: never write pending onto a non-pending restaurant candidate (#1497) (#1698) (4a83c0ad)
- **bite-tribe/restaurant**: show the menu label in light mode and link the Bites from the rating count (#1696) (#1697) (bc8487ef)
- **ta-firestore**: say when a provider sign-in fails (#1622) (#1695) (7f57ba0a)
- **ta-firestore**: recover App Check readiness after startup (#1621) (#1690) (f84f8185)
- **bite-tribe**: stop dev native builds writing to production, and make App Check attestation observable (#1221) (#1672) (0dd901f2)

### Documentation

- record the celebration call sites and pre-pass findings in the celebration rule (#1801) (#1836) (2cc064c1)
- address users without grammatical gender in every locale (#1824) (#1833) (da2a115c)
- record the BiteTribe Meta app and its owning portfolio (#1729) (#1793) (1836f280)
- write UC - Share A Bite To Social Media (#1724) (#1771) (534feb0a)
- schedule the Vienna comic Instagram post and introduce Chiyoko (#913) (#1758) (39c07f11)
- add the Istanbul comic post, where Leela passes her Bites to a friend (#1712) (e947a3a0)
- extract Leela from the street food comic as BiteTribe's main character (#1703) (894e46a0)
- publish the street food comic Instagram post (#913) (#1700) (6f30be4a)
- prepare the bucket list Instagram post (#913) (#1694) (f6aabab9)
- record the table settlement decision as ADR-0004 (#1109) (#1680) (475679cb)
- publish the newest-first Instagram post (#913) (#1679) (329fe7e3)
- publish the Instagram profile post (#913) (#1665) (030a19ed)

### Continuous Integration

- install dependencies when the node_modules cache cannot be restored (#1859) (318aae5a)
- e2e jobs no longer install playwright system packages on every run (#1818) (#1854) (dc3d8014)
- loki captures its laptop and iphone configurations on separate runners (#1816) (#1849) (6c307ccc)
- loki reuses the cached storybook build and is skipped when no story is affected (#1815) (#1848) (0f75be7f)
- skip npm ci in the setup job when node_modules was restored from cache (#1811) (#1841) (4ab91f05)
- run the Firebase Functions emulator suite on every pull request (#1681) (#1683) (bee49448)

### Tests

- stop ionic icons flooding unit test output with invalid base url errors (#1814) (#1832) (8515f287)

### Chores

- sync the 1.1.1 marketing version into the native projects (#1857) (1c7b9a0b)
- bump marketing version to 1.1.1 (#1855) (e0b4f863)
- bump marketing version to 1.1.0 (#1840) (b76aa97a)
- prepare build 1.0.2-98 release (#1678) (52a1c5d9)

## build-98 (2026-09-20)

<!-- changelog-start-rev: e0d546a9 -->
<!-- changelog-end-rev: e8b915de -->

### Bug Fixes

- **bite-tribe-firebase**: declare the table-session sweep index as a field override (#1673) (4baac6cb)

### Chores

- sync the 1.0.2 marketing version into the native projects (#1677) (e8b915de)
- move the marketing version to 1.0.2 (#1675) (54cf85e9)
- prepare build 1.0.1-97 release (#1674) (5212b9cb)

## build-97 (2026-09-20)

<!-- changelog-start-rev: dcd8d395 -->
<!-- changelog-end-rev: e0d546a9 -->

### Features

- **bite-tribe**: settle the last questions of QR ordering and name the table guest (#1629) (#1669) (80b4a4b4)
- **bite-tribe-firebase**: move a table visit to the account a guest signs into (#1658) (#1668) (ee7595b1)
- **bite-tribe**: upgrade a table guest's anonymous account in place (#1657) (#1667) (0a2a8e37)
- **bite-tribe**: orderable menu extras (#1598) (#1662) (33f2e041)
- **bite-tribe**: publish a restaurant's menu behind a QR code (#370) (#1652) (38148f36)
- **functions**: add a bitetribe.app/download link that opens the right store (#1628) (#1648) (4480cd29)
- **bite-tribe**: offer the store listings as QR codes and badges on web (#1453) (#1647) (39cf3b7b)
- **bite-tribe**: trigger haptic feedback on reacting to a Bite (#1637) (#1643) (8807015c)
- **bite-tribe**: trigger haptic feedback on destructive confirmation alerts (#1636) (#1642) (c0696b56)
- **toast**: trigger haptic feedback from ToastService outcomes (#1635) (#1640) (03cd75e7)
- **haptics**: add a shared haptics service wrapping @capacitor/haptics (#1634) (#1638) (eb335047)
- offline-tolerant and idempotent order submission (#1108) (#1616) (72c91441)
- request staff assistance and request the bill (#1106) (#1602) (b731ab57)
- incoming order queue for staff (#1105) (#1601) (3abb3c23)
- guest order status and follow-up ordering (#1104) (#1600) (35294b31)
- table cart and order submission (#1103) (#1599) (bc0c9dc0)
- guest table session start and join (#1101) (#1595) (789d002b)
- **functions**: resolve and validate a table QR token (#1100) (#1594) (1576098f)
- **bite-tribe-business**: table operation analytics events (#1098) (#1583) (ceba0ceb)
- **bite-tribe-business**: staff accounts and shift-scoped permissions (#1097) (#1582) (665473a4)
- **bite-tribe-business**: realtime sync and offline resilience for the staff view (#1096) (#1581) (86836ca8)
- **model**: table visits (#1095) (#1580) (815b6259)
- **bite-tribe-business**: staff table actions (#1094) (#1579) (3d3c0529)
- **bite-tribe-business**: live floor plan view with table status (#1093) (#1578) (17440a3f)
- **functions**: table state transitions and audit trail (#1092) (#1577) (e0b89757)
- **model**: live table state separated from the floor plan (#1091) (#1576) (756c78c7)
- **bite-tribe-business**: accessible floor plan rendering (#1089) (#1574) (f2c4cd22)
- **bite-tribe-business**: two-column restaurant page (#1572) (#1573) (09252deb)
- **bite-tribe-business**: floor plan validation, draft and publish (#1088) (#1571) (71676e65)
- **bite-tribe-business**: printable table QR sheets (#1087) (#1566) (c7ac39c5)
- **functions**: opaque table QR tokens (#1086) (#1562) (4aecdbde)
- **bite-tribe-business**: multiple rooms, floors and cross-room table moves (#1085) (#1561) (af399c2f)
- **bite-tribe-business**: table properties, numbering and capacity (#1084) (#1560) (19c61e5a)
- **bite-tribe-business**: place, move, resize and rotate floor plan objects (#1083) (#1556) (64b56167)
- **bite-tribe-business**: floor plan editor canvas with rooms and grid (#1082) (#1554) (1aa12582)
- floor plan persistence, rules and concurrency (#1081) (#1553) (ef7bfc3f)
- **model**: add the floor plan data model and coordinate system (#1080) (#1552) (461e61fe)
- **bite-tribe-business**: a business account manages the staff on its restaurant (#1537) (#1551) (f859eb32)
- **bite-tribe-business**: scope the app to owned restaurants (#1079) (#1550) (1000d820)
- replace open Firestore rules with ownership-scoped rules (#1078) (#1164) (#1545) (b0b99b9d)
- assign and revoke restaurant ownership (#1077) (#1540) (d3d47fa2)
- add the staff role and admit it to the business app (#1538) (ac2332fd)
- **bite-tribe-admin**: delete an improper Bite (#1536) (99172b8d)
- **bite-tribe-admin**: block and unblock an account (#1535) (33a18e49)
- **bite-tribe-admin**: find accounts and Bites by reusing the existing search (#1518) (1c1b6439)
- **bite-tribe-admin**: see and change an account's subscription tier (#1486) (8c6f1b92)
- version the BiteTribe character set and showcase it in Storybook (#1484) (14b126c5)
- **bite-tribe-admin**: split the operator surfaces out of the business app (#1479) (c4993020)
- introduce the bite-tribe-admin app and gate both privileged apps on roles (#1470) (01e587b2)
- stop grandfathered pro grant for users (beta-phase is over) (#1463) (ee15cbe3)
- add the GA4 BigQuery export and agent-runnable SQL over it (#1456) (a889f0a2)
- add search and social metadata to the web app (#1457) (d53a8f07)
- fold crash and error signal into the daily analytics digest (#1448) (d47cbed1)
- loading skeleton for restaurant page (#1446) (33000e8c)

### Bug Fixes

- **bite-tribe**: serve the association file where Apple looks for it (#1671) (e0d546a9)
- **bite-tribe-ios**: record the pinned file picker version in the iOS locks (#1670) (b8645b2d)
- **functions**: a menu-only scan must not dead-end when nothing is orderable (#1597) (#1656) (bf54ed7c)
- **bite-tribe**: open a scanned table QR code in the app (#345) (#1650) (fd8de931)
- **opening-hours**: widen the time boxes for a 12-hour locale (#1549) (#1646) (8e051164)
- **bite-tribe**: render stray template literals through Transloco (#1612) (#1644) (5e665241)
- **functions**: a failed anomaly count must not fail a guest's session (#1604) (#1605) (20db24bf)
- **bite-tribe-business**: pass the measurement id to the hosting deploy (#1588) (#1589) (78e82ac3)
- exclude the business surface instead of requiring the consumer one (#1586) (#1587) (bafd9779)
- scope the launch user-count tiles to the consumer app (#1584) (#1585) (54444e49)
- **functions**: escape every HTML metacharacter on the Bite share page (#1515) (56d26b97)
- **functions**: require the admin role on every operator callable (#1483) (67448c73)
- **bite-tribe-admin**: render the map instead of scattered tiles (#1481) (740375b8)
- fix ungrouped notifications and content not clearing it's notification (#1447) (728ee57c)
- make the build tag point at the released source, and cut releases from it (#1443) (f301593f)

### Refactoring

- add props for claiming a restaurant (#1445) (c13b5565)

### Documentation

- a change that makes an SSOT fact untrue owes the caveat sweep (#1664) (84ecad55)
- Loki references in the delivery workflow, and the rules-deploy sweep (#1663) (b13ae58c)
- record the published menu and its printed code (#370) (#1655) (7918a0bb)
- require native sub-issue links for epic children (#1639) (26781833)
- plan and publish the Instagram launch post (#913) (#1626) (6d37ccc1)
- record the soft launch on both stores (#912) (#1625) (b03b00be)
- record the table analytics verification and the epic success criteria (#1591) (#1592) (8c467760)
- specify restaurant candidate detection and verification (#1513) (d35af6e2)
- scope the city landing pages epic and record the share-page XSS (#1494) (d015d6fa)
- rescope epic 1471 to basic operations and record its decisions (#1478) (6daa62d9)
- Adapting ssot to include issue format for ai (#1468) (761d9fca)
- condense the SSOT and correct stale status (#1461) (f8713e96)
- setup social media channels (#1460) (ee543b9f)
- add iOS simulator testing, and record the App Store submission (#1452) (ae2186ae)
- record the Play production promotion for the soft launch (#1450) (3c8101c8)
- record the release candidate and the resolved deep-link gap (#1442) (85a4dcb3)
- update docs (#1440) (1dc6fd52)

### Continuous Integration

- deploy the security rules and Firestore indexes from develop (#1567) (#1641) (1fd831a5)
- bump the github-actions group across 1 directory with 2 updates (#1544) (303c1a20)
- bump GitHub Actions to their Node 24 major versions (#1437) (#1543) (816bc1e1)
- deploy Firebase Functions from the pipeline (#1464) (#1542) (bf27fd1d)

### Tests

- **bite-tribe**: visual coverage for the guest half of the table journey (#1660) (#1661) (58a69391)
- **bite-tribe-business**: floor plan editor unit, Storybook and E2E coverage (#1090) (#1575) (a4ade19f)
- give the admin and business apps a desktop visual baseline (#1547) (#1548) (7b3a6890)

### Chores

- **functions**: give every operator action one log shape (#1517) (99387a0a)
- prepare build 1.0.1-96 release (#1439) (79811067)

## build-96 (2026-08-30)

<!-- changelog-start-rev: 39ca8201 -->
<!-- changelog-end-rev: dcd8d395 -->

### Features

- add a public support page and confirm the support mailbox (#1432) (4d2906cc)
- onboarding step for photo location (#1410) (78889774)
- deduplicate across hashtag prefix and case (#1404) (09dd9fc9)
- readonly-mode likes for own bites (#1403) (6df38567)

### Bug Fixes

- 1416 & 1417 (#1425) (68f8626e)
- use endonyms for languages (#1424) (7e08a3fa)
- reading gps from gallery (#1423) (f6804a4d)
- live location permission state (#1421) (60330d8c)
- rearrange cancel button for photo source (#1408) (a0d8b439)
- safe-space under drawer content (#1407) (b31bcd50)
- retry never times out and retry is offered while offline (#1406) (36f35957)
- commit tags also on blur, enter and submit (#1405) (01a9c3ff)
- sync doc language with users selected language (#1400) (9ddf0ecb)
- native analytics collection stays disabled on devices that ran a dev build (#1399) (17ffb768)
- android app not reflecting os permission for notifications (#1398) (a1ef4333)
- delete account on android (#1397) (1a33f88d)
- menu loading and error state (#1384) (32810c07)
- fix title for edit bite (#1370) (96272303)
- keep local image copies in app-private storage (#1229) (#1367) (171b2e6e)

### Documentation

- record the store-asset work and correct four claims it disproved (#1434) (297f8be4)
- record runs 10 and 11 and close out the platform test pass (#1431) (42e64d62)
- test run 10 android (#1430) (9f59b8c3)
- document and skip any adjustments (#1422) (14022581)
- test run 10 android (#1419) (d926f3d5)
- test run 9 android (#1396) (a11827c4)

### Continuous Integration

- fix native release artifact naming (#1438) (dcd8d395)
- signed android ios build jobs and firebase functions (#1436) (963e2473)

### Styles

- spacing on gate page (#1420) (91b3530b)

### Chores

- convert jest and lint to infered (#1383) (13d35d4d)
- upgrade Angular and NgRx to 22 with TypeScript 6 (#1373) (d7e45edd)
- remove Organisation properties from the user model (#1371) (#1372) (e6134dc2)
- prepare build 1.0.1-95 release (#1364) (af94b5e5)

## build-95 (2026-08-23)

<!-- changelog-start-rev: 4fdf021d -->
<!-- changelog-end-rev: 39ca8201 -->

### Features

- remove sorting control from my bucket lists page (#1340) (0afaa508)

### Bug Fixes

- localize hard coded text and conditional rendering of alert (#1346) (39e55fb8)
- separate accounts galleries (#1339) (9d164f94)
- advance with pre-selected profile visibility in onboarding (#1338) (b9d974c6)
- marker color according selection (#1337) (2746bdeb)
- show restaurants nearby by bite position instead of device position (#1336) (d350a17b)
- fix alert per line and guard to make sure it effects the right item (#1335) (f69a612c)
- fix wording for filter with no hits in bucket list (#1333) (d8627d72)

### Performance Improvements

- slow reactions and scrolling on android (#1358) (c187b984)

### Documentation

- point the release path at cap:sync:ios and the enforced build flag (39ca8201)
- prepare app store and google play assets (#1356) (9f23439d)
- record the Send mail as configuration behind the verification mail sender (#1348) (a264317d)
- test run #8 web-only (#1345) (5d1248f8)

### Tests

- e2e coverage for manual position pick and pos from photo (#1349) (2592d412)

### Styles

- position search bar in my bites on desktop to center (#1347) (e4018595)
- max-width search field on my bites (#1341) (a20f485a)

### Chores

- decide and record the remaining release-candidate blockers (#1351) (2fee779a)
- test run 7 (#1332) (353ea1d3)
- prepare build 1.0.1-94 release (#1324) (aa8cdc6d)

## build-94 (2026-08-15)

<!-- changelog-start-rev: a2753b18 -->
<!-- changelog-end-rev: 4fdf021d -->

### Bug Fixes

- profile bite count is state after creating a bite until app restarts (#1322) (4fdf021d)
- reply field has almost no room to type (#1321) (49c6049e)
- position source modal never shows the position being selected (#1320) (82160afa)
- not closing alert after back click (#1315) (eeb0c3d8)
- fix reading version from package.json (#1314) (23989baa)
- use bitetribes display name instead of auth users (#1312) (8f5419ea)

### Refactoring

- toasts disagree on position and never signal failure (#1316) (fd545fa9)
- split restaurant data-access by app (#1317) (#1319) (720f80f7)

### Chores

- test run 6 (#1311) (a76a78dc)
- prepare build 1.0.1-93 release (#1301) (1358c5cf)

## build-93 (2026-08-10)

<!-- changelog-start-rev: ac217b99 -->
<!-- changelog-end-rev: a2753b18 -->

### Features

- in case show distance from bite and distance from your location (#1299) (cdc8bed3)
- answer to reviews (#1298) (9bd32056)
- search by country (#1296) (d1396ff3)
- show identity in app menu (#1293) (20799e8c)
- loading state on create bite click (#1292) (654af3d1)
- add home base to onboarding assistent (#1291) (fb67d0a4)
- adjust location selection (#1288) (b4c0471d)
- localize verification email (#1279) (8cf50263)

### Bug Fixes

- typo (#1300) (a2753b18)
- fix sender email address in verification email (#1295) (25942af6)
- stop the profile repeating the display name as a real name (#1282) (aa623f19)
- localize relative timestamps and stop inventing ages (#1281) (32f67bd5)
- add pending state to login (#1280) (f89e98da)
- get os version from capacitor device plugin (#1278) (76434534)
- use timezone to determine preferred currency on onboarding (#1277) (4dd9fbe5)
- show loading state between photo placeholder and photo preview (#1276) (b0b08db5)
- **1232**: proper handling failed bite load (#1275) (41c299c3)

### Performance Improvements

- page the search result list and ease image decoding (#1297) (d994059b)

### Documentation

- specify threaded review replies and review moderation epic (#1285) (21a2c706)
- test run #5 (#1274) (39c87bcc)

### Styles

- overlapping header fix (#1286) (e82dd209)

### Chores

- automate and document the native release process (#1259) (738901be)
- prepare build 1.0.1-92 release (#1258) (47faadba)

## build-92 (2026-08-07)

<!-- changelog-start-rev: b3aef3ab -->
<!-- changelog-end-rev: ac217b99 -->

### Features

- desktop layout for the Bites feed (#1253) (9925fdca)

### Bug Fixes

- stop re-syncing email verification for users who are already verified (#1255) (cb8b444d)
- remove disabling photo on offline causing not writing image status to document (#1252) (041e6bd1)
- cold start does not open the bite on deep-link click on web (#1249) (6eb7c48a)
- push notification lands on home instead of defined target (#1248) (0638bf04)

### Documentation

- check and document google places verification rate (#1257) (ac217b99)
- test run #4 (#1247) (7ca4da1c)

### Chores

- bump build 1.0.1-91 release (#1242) (b092d1c2)

## build-91 (2026-08-06)

<!-- changelog-start-rev: ecf83228 -->
<!-- changelog-end-rev: b3aef3ab -->

### Features

- zoom, swipe and jump to bite from gallery (#1241) (b3aef3ab)
- identify the account in deletion process (#1240) (c16b0af0)

### Bug Fixes

- fix resetting pre-seeded bite from menu item (#1239) (36717482)
- persist the first bucket list created from a bite (#1231) (#1238) (671bf0b6)
- bound home feed resynchronization after reconnect (#1230) (#1237) (cccd1596)
- fix no failed state or retry state for photo upload (#1236) (4a8f435a)
- setup necessary indexed for deleteOwnAccount function (#1228) (fbf79511)

### Documentation

- test run 3 and findings (only ios) (#1235) (dc5bd601)

### Chores

- prepare build 1.0.1-90 release (#1226) (2540079f)

## build-90 (2026-08-03)

<!-- changelog-start-rev: ad5d1c0c -->
<!-- changelog-end-rev: ecf83228 -->

### Features

- notify users and followers on a new country badge (#1212) (#1213) (fad19a12)
- **bite-tribe-firebase**: seed initial menu from bites when verifying a candidate (#1210) (3941b643)
- notify users when a new app version is available (#1194) (#1209) (41955d5b)

### Bug Fixes

- **1217**: fix misleading design and restructure settings page (#1225) (ecf83228)
- **1183**: recover from denied ios location permission (#1224) (af3d30d0)
- **privacy-policy**: show the policy in the selected app language (#1218) (#1223) (97bf8e82)
- registration hangs endlessly with no new auth user (#1222) (e6accb81)

### Refactoring

- **bite-tribe-firebase**: remove temporary leaderboard biteCount backfill (#905) (#1211) (a1560624)

### Documentation

- release test run #2 (#1220) (34b64bfb)
- **ssot**: scope sharing to Bites and drop the profile deep-link gap (#1190) (#1216) (fdc64e93)

### Tests

- **bite-tribe-business-e2e**: add business app e2e setup and first journey (#1214) (#1215) (0a40c1be)

### Chores

- prepare build 1.0.1-89 release (#1208) (ac2eba40)

## build-89 (2026-07-31)

<!-- changelog-start-rev: 2bf12a87 -->
<!-- changelog-end-rev: ad5d1c0c -->

### Features

- localize notification texts according users language (#1205) (b91b0231)
- surface profile visibility on own profile page (#1202) (45ba1527)
- **1184**: push notification handling in settings (#1199) (b6e65e25)
- **#1182**: in-app privacy and account deletion flow (#1195) (59cc880d)
- feedback and blocking state after registration (#1193) (b90126de)

### Bug Fixes

- make preferred currency and favorite currencies selection clear (#1207) (ad5d1c0c)
- confirm verification email resend in the app (#1204) (5dd643de)
- avoid raw translation keys after language switch while onboarding (#1201) (28f1756f)

### Documentation

- respecify notification and location permission handling (#1198) (383e798a)

### Styles

- adjust splash screen and assets to new design (#1206) (8c26bca4)

### Chores

- prepare build 1.0.1-88 release (#1192) (50f08726)

## build-88 (2026-07-28)

<!-- changelog-start-rev: 66b87bef -->
<!-- changelog-end-rev: 2bf12a87 -->

### Features

- loading spinner in the header (#1173) (691fab5e)
- loading skeleton for profile page (#1169) (c728afec)
- add more bites at same place (#1163) (2fa6c06f)
- **bite-tribe/bucketlist**: swipe a Bite in a bucket list to tick it off (#812) (#1162) (de738fde)

### Bug Fixes

- fix alignment and spacing for resto name and city in bite card (#1174) (45c6c269)
- fix my position marker on every click (#1171) (ae884398)
- use higher counter with garanty that own reaction counts (#1167) (2b891f18)

### Documentation

- outcome from test run 1 (#1191) (2bf12a87)
- correct the build and Crashlytics premises in the test charter (08a3268d)
- add the release candidate test charter (#1180) (e6836ca1)

### Tests

- extend e2e test suite (#1175) (bc121668)

### Chores

- bump version 87 (#1161) (2c8234d4)

## build-87 (2026-07-26)

<!-- changelog-start-rev: 8b6028b1 -->
<!-- changelog-end-rev: 66b87bef -->

### Features

- **bite-tribe/home**: land weekly bite notification on a dedicated page (#1120) (b5f315ef)
- **#933**: switch App Check startup failure to blocking behavior (#1066) (cf8cb97c)
- **1055**: my position button in bitemap (#1063) (4b50d59e)

### Bug Fixes

- **bite-tribe/profile**: sort profile bites from newest to oldest (#1160) (2d76db0c)
- **bite-tribe/store**: keep restaurant candidate bite evidence in the create flow (#1119) (feb86110)
- **bite-tribe-shell**: disable the pwa service worker on native platforms (#1116) (5c3a0378)
- **bite-tribe**: keep list pages clear of system navigation bar (#1065) (d087907f)
- **#1061**: fix connection to google workspace and email verifiction functions (#1062) (38087410)
- fix clipped reaction popover content (#1060) (ef1a915a)
- fixs for build 85 (#1057) (ab61ed2a)

### Refactoring

- **806**: check sensitive vars and tidy up env binding (#1068) (b10b2c84)
- **1059**: introduce aggregates for followers and following (#1064) (65ed5561)

### Documentation

- specify the three BiteTribe monetization channels (#1121) (#1159) (8baf38b9)
- specify resto claim table and order system (#1115) (a14f731b)

### Tests

- add e2e tests for use cases (#1058) (c60165b9)

## build-86 (2026-07-21)

<!-- changelog-start-rev: 6edf96f6 -->
<!-- changelog-end-rev: 8b6028b1 -->

### Bug Fixes

- recover push notification after reinstall (b02e82ec)
- recover location permission after deinstall (21de00a8)
- failing cap sync (742df939)
- **1053**: fix bugs from build 85 (#1056) (a4dd1f88)

### Documentation

- update loki references (cbb61b47)

### Tests

- fix e2e to loading behavior (8b6028b1)
- increase test coverage (a2e83048)
- increase test coverage (a43da21d)

### Chores

- sync android (5ea1d205)
- **1039**: upgrade independent lint and localization tooling (#1052) (4efd32b0)
- **1034**: upgrade Firebase client and backend tooling (incl. Admin 14 modular migration) (#1051) (1e0123ad)
- align the Capacitor 8 native stack (#1038) (#1050) (834221e5)
- update Storybook, Jest, and Playwright within current majors (#1049) (c96ae3c8)
- **1031**: update angular ngrx ionic (#1048) (cf53e82d)
- **1033**: upgrade Nx and Capacitor plugin to 23 (#1046) (6e53e734)
- bump version 85 (#1047) (501d4fa0)

## build-85 (2026-07-19)

<!-- changelog-start-rev: d4809c5b -->
<!-- changelog-end-rev: 6edf96f6 -->

### Features

- onboarding funnel analytics (#1027) (845c9bf2)
- **1016**: onboarding complete and coach marks (#1026) (dfcd2982)
- **1023**: onboarding location step (#1025) (0ecbc474)
- **1015**: onboarding currency language and notification steps (#1024) (17008434)
- **1014**: identity and visibility steps (#1022) (fbccbf6b)
- **1013**: onboarding assistant shell and step navigation (#1021) (a761c33f)
- **1012**: enforce case insensitive unique display name (#1020) (9a08f08e)
- **1011**: blocking entry gate for onboarding (#1019) (0bfc54b7)
- **1008**: email for email verification (#1009) (9f9fc587)
- **945**: harden restaurant candidate handling (#1005) (b2130e8e)
- **1002**: fill restaurant data from google places (#1004) (78c2e620)
- create resto candidate from create bite trigger (#1001) (a75abd44)
- **927**: various points to reduce risk of failing photo upload (#1000) (8c78effc)

### Bug Fixes

- place page bugs and cold start loading stuck (#998) (99762ccb)

### Refactoring

- fix lint warnings (#1028) (c507976c)

### Documentation

- refine dependency upgrade epic (#1041) (9830ab54)
- specify onboarding assistant epic 850 (#1018) (9450e997)
- update ssot (#999) (900bf5e6)

### Chores

- **1035**: migrate nx to 22.7.7 (#1045) (9bccbe92)
- pin Node.js 24 and audit migration constraints (#1044) (5c26812f)
- replace nx-loki with direct oblador/loki (#1043) (0c19eeb3)
- remove Cypress and consolidate E2E on Playwright (#1042) (b6e50afd)
- bump version (#997) (93a4d6e8)

## build-84 (2026-07-12)

<!-- changelog-start-rev: e22b9720 -->
<!-- changelog-end-rev: d4809c5b -->

### Features

- list/map view on search (#995) (35313356)
- progress bar for bucket list (#994) (65b7845b)
- **910**: analytics events and dashboard (#990) (f6e56f84)
- **943**: switch from free input to restaurant select (#981) (34665389)
- verify restaurant from business app (#977) (4de3753a)
- **975**: add badges to profile (#976) (f8cd9982)
- search city (#974) (3544e0b2)

### Bug Fixes

- GA4 custom dimension display name cannot contain hyphen (#993) (2f91e51f)
- jumping camera in map on new bite coming in (#982) (da520de9)

### Documentation

- update todos (#985) (032740f5)
- model agnostic ssot (#984) (59be516f)

### Tests

- setup playwright and initiate e2e test login and create bite (#983) (1601ff84)

### Styles

- minor style and ux adjustments (#979) (883d9374)

### Chores

- bump version (#996) (dff9eca4)

## build-82 (2026-07-09)

<!-- changelog-start-rev: 565cacd7 -->
<!-- changelog-end-rev: e22b9720 -->

### Features

- notifications for change in ranking (#971) (b8e7ebdf)
- **968**: persist leader board (#970) (64812068)
- **966**: weekly resync for bite count (#969) (bdb263e4)
- client side price validation (#967) (b3646bc5)
- **909**: auto select currency by position (#965) (ec730941)
- **800**: user wants to use google maps (#964) (dd66c733)
- **961**: make like count faster (#963) (fb4c064b)

### Chores

- bump version (#962) (e56a3cde)

## build-81 (2026-07-05)

<!-- changelog-start-rev: 91988ac8 -->
<!-- changelog-end-rev: 565cacd7 -->

### Features

- show city and country (#958) (97487bdd)
- **894**: enrich bites with city and country (#955) (587c1ed7)
- **941**: show resto cancidates in dashboard (#951) (33029c83)
- cluster places from business tool (#949) (147847e6)
- **939**: list restaurant cluster candidates from eligible bites (#948) (7374bd71)
- **938**: preps for restaurant candidates (#947) (1b3242cc)

### Refactoring

- enable app check on firebase functions (#953) (71da0bd2)

### Documentation

- **778**: refinement (#946) (d9ca3ddd)

### Continuous Integration

- fix business app check (#956) (36bbfbb3)
- merge workflow (#950) (d2318bae)

### Chores

- minor adjustments (#957) (e0aa806b)
- build 80 (#937) (fd6f568e)

## build-80 (2026-07-02)

<!-- changelog-start-rev: 8e54d501 -->
<!-- changelog-end-rev: 91988ac8 -->

### Features

- impl missing decrement function on delete bite (#936) (8c3ff700)

### Bug Fixes

- **929**: fix styling of bite skeleton (#930) (642e9701)

### Refactoring

- **932**: gate firebase startup on app check initialization (#935) (075740be)

### Chores

- update ssot (#931) (5e33dc58)
- bump version (#928) (7aba60ac)

## build-79 (2026-06-30)

<!-- changelog-start-rev: 665e1022 -->
<!-- changelog-end-rev: 8e54d501 -->

### Features

- **592**: switch spinner to loading skeleton (#926) (6be3781e)
- unavailable menu items (#923) (8b65cba5)
- track build and version per user (#921) (d11454e6)
- **883**: leaderboard (#904) (00e5a5f7)
- **892**: setup conventional changelog (#893) (40c073b2)

### Bug Fixes

- **898**: fix localization of currencies (#900) (e84ca315)
- fix review not showing loading when bite is not received yet (#899) (1209674c)

### Refactoring

- cleanup (#922) (e5aeee5d)
- **916**: introduce aggregate for like type count (#919) (8541364f)

### Documentation

- doc #927 (8e54d501)

### Tests

- adjust test (24f540e6)

### Chores

- update sspot (#924) (70009772)
- increment build number (#920) (48945085)
- fix folder structure (0b3230dd)

## build-78 (2026-06-20)

<!-- changelog-start-rev: 69ada466 -->
<!-- changelog-end-rev: 665e1022 -->

### Features

- **888**: move mirroring new user to firestore to backend (#891) (69ada466)
- **879**: app check for android (#885) (c2c829e4)
- **878**: app check ios integration (#882) (0cdce120)
- **877**: implement app check for web (#880) (06ad3d9c)
- **875**: implement bite and restaurant search (#876) (29990c86)
- show full name in search; search respect display name, full name and email (#874) (f693d8d6)

### Documentation

- adjust changelog (665e1022)

### Chores

- increment build number and generate changelog (b975daae)
- setup conventional changelog and generate release notes (2da86e43)
