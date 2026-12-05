# Connecting the real backend

Two ways. **Start with A.** It is free, needs no Firebase account and no credit card, and tests the same code as the real thing.

> Status: none of this has been run end to end yet (the build environment can't download the Firebase emulator). `firestore.rules` and the Firebase-mode services were reviewed line by line but never executed. Expect a few fixes. Copy any error message and send it over.

---

## A. Local emulator (free, no account)

### One-time installs (Windows)
1. **Node 24+** (you have it).
2. **Java JDK 21 or newer.** The Firestore emulator needs it. Download "Temurin 21" from adoptium.net, install with defaults, reopen the terminal, check `java -version`.
3. In the project, run `npm install` once inside `functions/` and once inside `mobile/`.

### Every time you want to test (3 terminals)

**Terminal 1: start the emulators**
```
cd functions
npm run serve
```
Wait for "All emulators ready". Allow Java and Node through Windows Firewall if asked (private networks). The dashboard is at http://localhost:4000 (see users, bookings, posts as they appear).

**Terminal 2: load sample trails, guides, demo hikers, posts and stories**
```
cd functions
npm run seed:emulator
```
Run it again whenever you restart the emulators (their data is wiped on stop).

**Terminal 3: the app**
1. Find your computer's Wi-Fi address: run `ipconfig` and copy the **IPv4 Address** (for example `192.168.1.23`).
2. In `mobile/`, copy `.env.example` to `.env` and set it to:
   ```
   EXPO_PUBLIC_FIREBASE_API_KEY=demo-key
   EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-akyat.firebaseapp.com
   EXPO_PUBLIC_FIREBASE_PROJECT_ID=demo-akyat
   EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=demo-akyat.appspot.com
   EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=000000000000
   EXPO_PUBLIC_FIREBASE_APP_ID=1:000000000000:web:demo
   EXPO_PUBLIC_USE_MOCK=false
   EXPO_PUBLIC_USE_EMULATOR=true
   EXPO_PUBLIC_EMULATOR_HOST=192.168.1.23
   ```
   Use your own IPv4 address on the last line. Use `localhost` if you only test in the browser (`npm run web`), or `10.0.2.2` for the Android Studio emulator.
3. Start Expo and clear its cache so it reads the new `.env`:
   ```
   cd mobile
   npx expo start -c
   ```
4. The phone and computer must be on the same Wi-Fi.

### Payments in the emulator
With no PayMongo key, the emulator **pretends the payment succeeded** (this fake path only runs inside the emulator, never in production). So booking works end to end: a guide is assigned and the booking turns "Confirmed" without any payment page. To test real PayMongo, create a free PayMongo test account and put the key in `functions/.secret.local`:
```
PAYMONGO_SECRET_KEY=sk_test_xxxxxxxx
PAYMONGO_WEBHOOK_SECRET=whsk_xxxxxxxx
```

### Walkthrough checklist
1. Sign up with a new email. The Profile tab should show **your name** (not "Hiker").
2. Home and Explore show the 3 seeded trails.
3. Book a trail: the success screen turns to "Booking confirmed". In the dashboard (Firestore tab) the booking has a `guideId`.
4. Record tab: demo hike, finish, **Save hike**. In the dashboard, your `profiles/<uid>` hikes and totalKm go up (the `onActivityCreated` function).
5. Community: the demo posts show. Like one, comment on one, and post a photo (check `posts/<uid>/` in the dashboard's Storage tab).
6. People: follow someone. Leaderboard shows the demo hikers.
7. Rate a trail and a guide; check `reviews` and `guideReviews` in the dashboard.

Photos: posts and stories with a photo now upload to the **Storage emulator** (port 9199). Allow it through the firewall too, like 8080, 9099 and 5001.

---

## B. Real Firebase project (later, for the final demo)

1. Go to console.firebase.google.com, **Add project**.
2. **Project settings, Your apps, Web app**: register it and copy the config values into `mobile/.env`. Remove `EXPO_PUBLIC_USE_EMULATOR=true`.
3. **Authentication, Sign-in method**: enable Email/Password.
4. **Storage, Get started** (same region as Firestore), then `npx firebase-tools deploy --only storage`.
4b. **Firestore Database, Create database**: production mode, region `asia-southeast1` (Singapore).
5. **Upgrade to the Blaze (pay-as-you-go) plan.** Cloud Functions cannot be deployed without it, and it needs a card. Usage for a class project normally stays inside the free quota. Set a budget alert (for example US$5).
6. Log in and link the project (in the repo root):
   ```
   npx firebase-tools login
   npx firebase-tools use --add
   ```
7. Deploy the security rules and indexes: `npx firebase-tools deploy --only firestore`
8. PayMongo: create a PayMongo account (test mode), then set the secrets:
   ```
   npx firebase-tools functions:secrets:set PAYMONGO_SECRET_KEY
   npx firebase-tools functions:secrets:set PAYMONGO_WEBHOOK_SECRET
   ```
9. Deploy the functions: `cd functions`, `npm run build`, then `npx firebase-tools deploy --only functions`.
10. In the PayMongo dashboard, add a webhook pointing at the deployed `paymongoWebhook` function URL, for the event `checkout_session.payment.paid`, and put its signing secret in step 8.
11. Seed the real database (needs credentials): download a service-account key (Project settings, Service accounts), then in PowerShell:
    ```
    cd functions
    $env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\to\key.json"
    $env:GCLOUD_PROJECT="your-project-id"
    npm run seed
    ```
    Never commit the key file.
12. Restart the app with `npx expo start -c`.

## If something fails
- **"Java not found" / emulator won't start:** install JDK 21 (see above) and reopen the terminal.
- **Phone can't reach the emulator:** check the IPv4 address in `.env`, the same Wi-Fi, and that Windows Firewall allows Java and Node on private networks.
- **App still shows fake data:** the `.env` wasn't picked up. Restart with `npx expo start -c`.
- **"Missing or insufficient permissions":** the Firestore rule rejected a request. Copy the full message and send it, with the screen you were on.
