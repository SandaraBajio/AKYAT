# Real trail data and photos

## 1. Real trail routes from GPX files

A **GPX file** is a recording of a walk (GPS points with elevation). The importer turns one into the trail's real distance, total climb, route line on the map and elevation chart.

### Get a GPX for each trail (best first)
1. **Walk it yourself** with a recording app (Strava, AllTrails, Garmin Connect, Gaia GPS or any "GPX" tracker) and export the activity as GPX. Real and accurate, and it is your own data.
2. **Ask your guide or a hiking club** for their recorded track.
3. **OpenStreetMap routes:** hiking.waymarkedtrails.org lets you search a route and download it as GPX (credit "© OpenStreetMap contributors" in your app or report). Not every Batangas mountain has one.

Do not copy tracks from paid apps or other people's accounts without permission.

### Import it (Windows PowerShell)
Put the files somewhere simple, for example `C:\gpx\`, then:
```
cd functions
node scripts/gpx-to-trail.js C:\gpx\maculot.gpx mt-maculot --hours 4 --difficulty moderate
node scripts/gpx-to-trail.js C:\gpx\batulao.gpx mt-batulao --hours 5 --difficulty hard
node scripts/gpx-to-trail.js C:\gpx\taal.gpx taal-view --hours 3 --difficulty easy
```
The trail id must be one of `mt-maculot`, `mt-batulao`, `taal-view`. Each run prints the result, for example `mt-maculot: 6.4 km, climb 540 m, high point 706 m`. Check these against what you know of the mountain. If they look wrong, the GPX is probably bad (or has no elevation).

This creates `trail-data/<id>.json` and updates `mobile/src/data/realTrails.ts`. **Commit both.**

### See it
- Mock mode: restart with `npx expo start -c`. The trail page shows the real route and elevation chart.
- Firebase: run `npm run seed:emulator` again (or `npm run seed` for the real project).

### What is still sample data (edit by hand)
In `mobile/src/data/sampleTrails.ts` **and** `functions/scripts/seed.js`: trail descriptions, prices, group sizes, duration, difficulty, **ratings and review counts** (4.8 and 126 reviews are invented: set them to 0 or label them demo before presenting), guide names and bios, and the mock reviews.

---

## 2. Photos you need

### Must have
| What | How many | Size and format | Where it goes |
|---|---|---|---|
| **Trail cover photo** (landscape, the view or the trail) | 3, one per trail | JPG, 1600 px wide, under 500 KB | `mobile/assets/trails/mt-maculot.jpg` etc. |
| **Trail gallery photos** (summit, trail section, rocky part, sunrise or clouds, group) | 3 to 5 per trail | same | `mt-maculot-2.jpg`, `mt-maculot-3.jpg`... |
| **App icon** | 1 | PNG 1024 x 1024, no transparency, square corners (the phone rounds them) | replace `mobile/assets/icon.png` |
| **Android icon foreground** | 1 | PNG 1024 x 1024, transparent background, logo in the middle 60% | replace `assets/android-icon-foreground.png` |
| **Splash logo** | 1 | PNG, about 1024 wide, transparent | replace `assets/splash-icon.png` |

Register the trail photos in `mobile/src/data/trailImages.ts` (the commented examples there show the format). The first photo is the cover.

### Nice to have
- **3 guide portraits** (square, face clearly visible, with each guide's permission). Guides show initials until you add the photo link to the guide's `photoUrl` field (upload in the Firebase console under Storage, then paste the link).
- **4 to 6 community photos** so the feed looks alive. Easiest: sign in as a demo user and post your real hike photos through the app itself.
- **A mountain photo for the welcome screen** (portrait). Currently drawn artwork, which is fine.
- **Screenshots** for the report and demo: take them from the phone.

### Where photos may come from
- **Best: your own photos** from the team's hikes (always allowed).
- **With permission:** guides, hiking groups, local tourism office.
- **Free licenses:** Wikimedia Commons, Unsplash or Pexels. Check each photo's license, search the real place name ("Mt. Maculot", "Mt. Batulao", "Taal Lake"), and credit the photographer when the license asks for it.
- **Not allowed:** photos copied from AllTrails, Google Images, Facebook or blogs. Do not use photos of recognizable people without their permission.

---

## 3. Photo upload in the app (posts and stories)
Done: pick a photo, post it, and it uploads to Firebase Cloud Storage (folder `posts/<your uid>/`, images under 5 MB, only your own folder). The Storage emulator runs with `npm run serve` (port 9199). For a real Firebase project, open **Storage, Get started** in the console, choose the same region as Firestore, then run `npx firebase-tools deploy --only storage`.

Untested: it was written against the Firebase docs but has not been run on a phone. If a post fails, send me the message shown.
