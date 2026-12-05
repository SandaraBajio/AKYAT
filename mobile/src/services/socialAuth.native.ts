import { ServiceError } from "./contracts";
import type { SocialProvider } from "./contracts";

/**
 * Gets a login token from the Google or Facebook app on the phone. Firebase turns it into a signed-in user
 * (see firebaseAuth.signInWithProvider). Both libraries are NATIVE: they only exist in a development
 * build, not in Expo Go, so they are loaded lazily and a friendly message is shown if they are missing.
 * Setup steps: SETUP-SOCIAL-LOGIN.md.
 */
const NEEDS_BUILD = new ServiceError("Google and Facebook sign-in need a development build (they don't run inside Expo Go). See SETUP-SOCIAL-LOGIN.md.", "needs-dev-build");

export async function getSocialToken(provider: SocialProvider): Promise<{ provider: SocialProvider; token: string }> {
  return provider === "google" ? google() : facebook();
}

async function google() {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) throw new ServiceError("Google sign-in isn't set up yet (missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID).", "not-configured");
  let mod: typeof import("@react-native-google-signin/google-signin");
  try {
    mod = require("@react-native-google-signin/google-signin");
    if (!mod.GoogleSignin) throw new Error("missing");
  } catch {
    throw NEEDS_BUILD;
  }
  const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } = mod;
  try {
    GoogleSignin.configure({ webClientId });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res) || !res.data.idToken) throw new ServiceError("Google sign-in was cancelled.", "cancelled");
    return { provider: "google" as const, token: res.data.idToken };
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) {
      throw new ServiceError("Google sign-in was cancelled.", "cancelled");
    }
    throw new ServiceError("Google sign-in failed. Check your internet and the Google setup, then try again.", "google-failed");
  }
}

async function facebook() {
  let mod: typeof import("react-native-fbsdk-next");
  try {
    mod = require("react-native-fbsdk-next");
    if (!mod.LoginManager) throw new Error("missing");
  } catch {
    throw NEEDS_BUILD;
  }
  try {
    const res = await mod.LoginManager.logInWithPermissions(["public_profile", "email"]);
    if (res.isCancelled) throw new ServiceError("Facebook sign-in was cancelled.", "cancelled");
    const data = await mod.AccessToken.getCurrentAccessToken();
    if (!data?.accessToken) throw new ServiceError("Facebook didn't return a login. Please try again.", "facebook-failed");
    return { provider: "facebook" as const, token: data.accessToken };
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    throw new ServiceError("Facebook sign-in failed. Check your internet and the Facebook setup, then try again.", "facebook-failed");
  }
}
