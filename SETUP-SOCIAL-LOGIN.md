# Google and Facebook sign-in

Status: the code is in and the buttons work in **mock mode** (they sign in as a demo "Google Hiker" or "Facebook Hiker", for demos only). The **real** sign-in has not been run on a phone yet. It needs the steps below, and it only works in a **development build**, never in Expo Go (Expo Go shows "need a development build").

Real sign-in needs the real Firebase project (Part B of `SETUP-BACKEND.md`), not the emulator.

---

## 1. Google

1. **Firebase console, Authentication, Sign-in method, Google, Enable.** Pick a support email and Save.
2. **Project settings, Your apps, Add app, Android.** Package name `com.akyat.app`. Add your **SHA-1** key (see "Getting the SHA-1" below). Download **google-services.json** and put it in `mobile/`.
3. **Web client ID:** Authentication, Sign-in method, Google, **Web SDK configuration**, copy the **Web client ID**. Put it in `mobile/.env`:
   ```
   EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=1234567890-abcdef.apps.googleusercontent.com
   ```
4. In `mobile/app.json`, add to `"android"`: `"googleServicesFile": "./google-services.json"`, and add `"@react-native-google-signin/google-signin"` to the `"plugins"` list.

## 2. Facebook

1. Go to developers.facebook.com, **My Apps, Create App** (use case "Authenticate and request data from users with Facebook Login"). Add the **Facebook Login** product.
2. **Settings, Basic:** copy the **App ID** and **App Secret**. **Settings, Advanced:** copy the **Client Token**.
3. **Firebase console, Authentication, Sign-in method, Facebook, Enable:** paste the App ID and App Secret. Copy the **OAuth redirect URI** Firebase shows, and paste it into the Facebook app under **Facebook Login, Settings, Valid OAuth Redirect URIs**.
4. In the Facebook app settings add an **Android** platform: package name `com.akyat.app`, class name `com.akyat.app.MainActivity`, and your **key hash** (see below).
5. Add this to the `"plugins"` list in `mobile/app.json` (use your own values):
   ```json
   ["react-native-fbsdk-next", { "appID": "YOUR_APP_ID", "clientToken": "YOUR_CLIENT_TOKEN", "displayName": "Akyat", "scheme": "fbYOUR_APP_ID" }]
   ```
6. **Important:** while your Facebook app is in Development mode, **only people with a role on the app can log in.** Add teammates under **App roles, Roles, Add People, Testers**, and have them accept the invite. Publishing the app needs Facebook's review (not needed for a class demo).

## 3. Build the development build (Android, free)

Expo Go can't run these, so build a version of the app that includes them.

**Easiest: Expo's cloud build (no Android Studio needed).** You already have an Expo account.
```
cd mobile
npx expo install expo-dev-client
npx eas-cli login
npx eas-cli build:configure
npx eas-cli build --profile development --platform android
```
When it finishes, it gives a link or QR code to download the APK. Install it on the phone (allow "install unknown apps"). Then start the project with:
```
npx expo start --dev-client
```
and open the installed Akyat app (not Expo Go).

**Alternative: Android Studio.** With the emulator or a USB phone: `npx expo run:android`.

iPhone builds of a development build need a paid Apple Developer account, so do Android for the demo.

## Getting the SHA-1 (and Facebook key hash)
- **EAS build:** run `npx eas-cli credentials`, choose Android, and read the SHA-1 of the keystore it created. Add it to Firebase (Project settings, your Android app, Add fingerprint).
- **Local build:** after `npx expo run:android`, run `cd android` then `./gradlew signingReport` (use `gradlew signingReport` on Windows) and copy the SHA-1 of the `debug` variant.
- Facebook's key hash is the SHA-1 converted to base64. Facebook's setup page can compute it from the SHA-1.

## If it fails
- **Google "DEVELOPER_ERROR" (code 10):** the SHA-1 or package name in Firebase doesn't match the build, or `google-services.json` is old. Re-add the SHA-1 and download the file again.
- **"Google sign-in isn't set up yet":** `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is missing. Restart with `npx expo start --dev-client -c`.
- **Facebook says "App not active" or "Can't log in":** you aren't a Tester or the app isn't in Development mode with your account added.
- **"need a development build":** you opened it in Expo Go.
- **"An account with that email already exists":** the same email was used with email and password. Sign in with that instead.
