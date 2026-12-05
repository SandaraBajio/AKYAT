import { ServiceError } from "./contracts";
import type { SocialProvider } from "./contracts";

/** Web fallback: the native Google/Facebook SDKs only exist inside the phone app. */
export async function getSocialToken(_provider: SocialProvider): Promise<{ provider: SocialProvider; token: string }> {
  throw new ServiceError("Google and Facebook sign-in work in the phone app only. Use email and password here.", "unsupported");
}
