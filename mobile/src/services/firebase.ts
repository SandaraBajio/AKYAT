import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import {
  createUserWithEmailAndPassword,
  FacebookAuthProvider,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";

import { firebase, FREE_MODE } from "../lib/firebase";
import { getSocialToken } from "./socialAuth";
import type {
  Activity,
  Booking,
  CreateBookingCheckoutRequest,
  CreateBookingCheckoutResponse,
  Guide,
  GuideReview,
  Post,
  PostComment,
  Profile,
  Review,
  Story,
  Trail,
} from "../types";
import {
  ServiceError,
  type ActivitiesService,
  type AppUser,
  type AuthService,
  type BookingsService,
  type FeedService,
  type GuidesService,
  type NotificationsService,
  type ReviewsService,
  type SafetyService,
  type SocialService,
  type TrailsService,
} from "./contracts";

/** Turn Firebase's technical errors into messages that are safe to show on screen. */
function friendly(err: unknown): ServiceError {
  if (err instanceof ServiceError) return err;
  const code = String((err as { code?: string })?.code ?? "").replace(/^(auth|functions)\//, "");
  const message = (err as { message?: string })?.message ?? "";
  const known: Record<string, string> = {
    "invalid-credential": "Wrong email or password.",
    "account-exists-with-different-credential": "An account with that email already exists. Sign in with your email and password instead.",
    "invalid-email": "That email address doesn't look right.",
    "email-already-in-use": "An account with that email already exists.",
    "weak-password": "Password must be at least 6 characters.",
    "too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "network-request-failed": "No internet connection.",
    unauthenticated: "Please sign in first.",
    "resource-exhausted": message || "No guide is available for that date. Try another day.",
    "failed-precondition": message || "This trail is not open for booking.",
    "invalid-argument": message || "Please check your booking details.",
    "not-found": message || "We couldn't find that.",
    unavailable: "The server can't be reached right now. Try again shortly.",
    "storage/unauthorized": "You're not allowed to upload that photo (JPEG or PNG under 5 MB).",
    "storage/retry-limit-exceeded": "The photo upload timed out. Check your connection and try again.",
    "storage/canceled": "The upload was cancelled.",
  };
  return new ServiceError(known[code] ?? "Something went wrong. Please try again.", code || "unknown");
}

/** "Juan.Dela Cruz@mail.com" -> "juan.delacruz". Not unique-checked yet (TODO Data teammate). */
const handleFrom = (email: string | null) => (email ?? "hiker").split("@")[0].toLowerCase().replace(/[^a-z0-9_.]/g, "") || "hiker";

/** Firestore rejects `undefined` values, so drop them before every write. */
function clean<T extends Record<string, unknown>>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

async function toAppUser(user: User): Promise<AppUser> {
  const { db } = firebase();
  const snap = await getDoc(doc(db, "users", user.uid));
  const data = snap.data();
  return {
    uid: user.uid,
    email: user.email ?? "",
    displayName: data?.displayName ?? user.displayName ?? "Hiker",
    handle: handleFrom(user.email),
    role: data?.role ?? "hiker",
  };
}

/** Auth listeners, so signUp can re-announce the user once their profile (name) has been saved. */
const authListeners = new Set<(u: AppUser | null) => void>();

/** First sign-in: create the private users/{uid} and public profiles/{uid} documents (the rules only allow creating your own). */
async function createProfileDocs(uid: string, displayName: string, email: string | null) {
  const { db } = firebase();
  await setDoc(doc(db, "users", uid), {
    displayName,
    role: "hiker",
    fcmTokens: [],
    following: [],
    createdAt: serverTimestamp(),
  });
  // Stats start at zero and are only ever changed by the onActivityCreated function.
  await setDoc(doc(db, "profiles", uid), {
    displayName,
    handle: handleFrom(email),
    hikes: 0,
    totalKm: 0,
    totalElevationM: 0,
    weeklyKm: 0,
  });
}

export const firebaseAuth: AuthService = {
  onAuthChange(cb) {
    const { auth } = firebase();
    authListeners.add(cb);
    const stop = onAuthStateChanged(auth, async (user) => {
      if (!user) return cb(null);
      try {
        cb(await toAppUser(user));
      } catch {
        // Profile doc not readable yet (just signed up). Fall back to basics.
        cb({ uid: user.uid, email: user.email ?? "", displayName: user.displayName ?? "Hiker", handle: handleFrom(user.email), role: "hiker" });
      }
    });
    return () => {
      authListeners.delete(cb);
      stop();
    };
  },

  async signIn(email, password) {
    try {
      await signInWithEmailAndPassword(firebase().auth, email.trim(), password);
    } catch (e) {
      throw friendly(e);
    }
  },

  async signUp(email, password, displayName) {
    try {
      const { auth, db } = firebase();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName });
      await createProfileDocs(cred.user.uid, displayName, email);
      // Firebase announced the new user BEFORE the name was saved (it would show "Hiker").
      // Announce again now that the profile exists.
      const fresh = await toAppUser(cred.user);
      authListeners.forEach((l) => l(fresh));
    } catch (e) {
      throw friendly(e);
    }
  },

  async signInWithProvider(provider) {
    try {
      const { auth, db } = firebase();
      const { token } = await getSocialToken(provider);
      const credential = provider === "google" ? GoogleAuthProvider.credential(token) : FacebookAuthProvider.credential(token);
      const cred = await signInWithCredential(auth, credential);
      // A brand-new social account has no profile documents yet.
      const existing = await getDoc(doc(db, "users", cred.user.uid));
      if (!existing.exists()) {
        await createProfileDocs(cred.user.uid, cred.user.displayName ?? "Hiker", cred.user.email);
        const fresh = await toAppUser(cred.user);
        authListeners.forEach((l) => l(fresh));
      }
    } catch (e) {
      throw friendly(e);
    }
  },

  async signOut() {
    await fbSignOut(firebase().auth);
  },
};

export const firebaseTrails: TrailsService = {
  async listTrails() {
    try {
      const snap = await getDocs(query(collection(firebase().db, "trails"), where("active", "==", true)));
      return snap.docs.map((d) => ({ ...(d.data() as Trail), id: d.id }));
    } catch (e) {
      throw friendly(e);
    }
  },
  async getTrail(id) {
    try {
      const snap = await getDoc(doc(firebase().db, "trails", id));
      return snap.exists() ? { ...(snap.data() as Trail), id: snap.id } : null;
    } catch (e) {
      throw friendly(e);
    }
  },
};

/** FREE mode (Spark plan): no Cloud Functions, so the app confirms a demo booking itself. No real payment. */
async function createBookingFree(req: CreateBookingCheckoutRequest): Promise<CreateBookingCheckoutResponse> {
  try {
    const { db, auth } = firebase();
    const uid = auth.currentUser?.uid;
    if (!uid) throw new ServiceError("Please sign in to book a hike.", "unauthenticated");
    const trailSnap = await getDoc(doc(db, "trails", req.trailId));
    if (!trailSnap.exists()) throw new ServiceError("Trail not found.", "not-found");
    const trail = trailSnap.data() as Trail;
    const guideSnap = await getDocs(query(collection(db, "guides"), where("trailIds", "array-contains", req.trailId)));
    const guides = guideSnap.docs.filter((d) => (d.data() as Guide).active !== false);
    const guideId = guides.length ? guides[Math.floor(Math.random() * guides.length)].id : null;
    const now = Date.now();
    const ref = doc(collection(db, "bookings"));
    await setDoc(ref, {
      id: ref.id,
      hikerId: uid,
      trailId: req.trailId,
      guideId,
      dateKey: req.dateKey,
      partySize: req.partySize,
      amount: trail.pricePerPerson * req.partySize,
      status: guideId ? "confirmed" : "paid_unassigned",
      checkoutSessionId: null,
      checkoutUrl: null,
      paymentId: "demo-free",
      paymentMethod: req.method ?? "gcash",
      createdAt: now,
      paidAt: now,
    });
    return { bookingId: ref.id, checkoutUrl: "mock://free-demo" };
  } catch (e) {
    throw friendly(e);
  }
}

export const firebaseBookings: BookingsService = {
  async createBookingCheckout(req) {
    if (FREE_MODE) return createBookingFree(req);
    try {
      const call = httpsCallable<CreateBookingCheckoutRequest, CreateBookingCheckoutResponse>(
        firebase().functions,
        "createBookingCheckout"
      );
      return (await call(req)).data;
    } catch (e) {
      throw friendly(e);
    }
  },

  subscribeMyBookings(uid, cb) {
    // The rules only allow reading your own bookings, so the query must filter by hikerId.
    const q = query(collection(firebase().db, "bookings"), where("hikerId", "==", uid));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Booking), id: d.id }));
        cb(list.sort((a, b) => b.createdAt - a.createdAt)); // newest first (no composite index needed)
      },
      () => cb([])
    );
  },
};

export const firebaseNotifications: NotificationsService = {
  async registerDevice(uid) {
    // The backend sends through FCM, which needs the native device token. Android only for now;
    // iOS needs extra APNs/FCM setup. Also needs a development build, not Expo Go.
    if (Platform.OS !== "android" || !Device.isDevice) return;
    try {
      const perm = await Notifications.requestPermissionsAsync();
      if (!perm.granted) return;
      const token = await Notifications.getDevicePushTokenAsync();
      if (typeof token.data !== "string") return;
      await updateDoc(doc(firebase().db, "users", uid), { fcmTokens: arrayUnion(token.data) });
    } catch {
      /* Notifications are optional; never block login because of them. */
    }
  },
};

export const firebaseReviews: ReviewsService = {
  async listReviews(trailId) {
    try {
      const snap = await getDocs(query(collection(firebase().db, "reviews"), where("trailId", "==", trailId)));
      const list = snap.docs.map((d) => ({ ...(d.data() as Review), id: d.id }));
      return list.sort((a, b) => b.createdAt - a.createdAt);
    } catch (e) {
      throw friendly(e);
    }
  },
  async createTrailReview(user, input) {
    try {
      await addDoc(collection(firebase().db, "reviews"), {
        trailId: input.trailId,
        userId: user.uid,
        userName: user.displayName,
        rating: Math.round(input.rating),
        comment: input.comment,
        createdAt: Date.now(),
      });
    } catch (e) {
      throw friendly(e);
    }
  },
  async createGuideReview(user, input) {
    try {
      await addDoc(
        collection(firebase().db, "guideReviews"),
        clean({
          guideId: input.guideId,
          bookingId: input.bookingId,
          hikerId: user.uid,
          hikerName: user.displayName,
          rating: Math.round(input.rating),
          tags: input.tags,
          comment: input.comment,
          createdAt: Date.now(),
        })
      );
    } catch (e) {
      throw friendly(e);
    }
  },
};

export const firebaseGuides: GuidesService = {
  async listGuides() {
    try {
      const snap = await getDocs(query(collection(firebase().db, "guides"), where("active", "==", true)));
      return snap.docs.map((d) => ({ ...(d.data() as Guide), id: d.id }));
    } catch (e) {
      throw friendly(e);
    }
  },
  async getGuide(id) {
    try {
      const snap = await getDoc(doc(firebase().db, "guides", id));
      return snap.exists() ? { ...(snap.data() as Guide), id: snap.id } : null;
    } catch (e) {
      throw friendly(e);
    }
  },
  async listGuideReviews(guideId) {
    try {
      const snap = await getDocs(query(collection(firebase().db, "guideReviews"), where("guideId", "==", guideId)));
      return snap.docs.map((d) => ({ ...(d.data() as GuideReview), id: d.id })).sort((a, b) => b.createdAt - a.createdAt);
    } catch (e) {
      throw friendly(e);
    }
  },
};

export const firebaseActivities: ActivitiesService = {
  async saveActivity(input) {
    try {
      const createdAt = Date.now();
      const ref = await addDoc(collection(firebase().db, "activities"), clean({ ...input, createdAt }));
      if (FREE_MODE) {
        // No Cloud Function on the free plan, so the app updates the hiker's own totals.
        const km = Math.min(Math.max(input.distanceKm || 0, 0), 100);
        const up = Math.min(Math.max(input.elevationGainM || 0, 0), 5000);
        const week = await getDocs(query(collection(firebase().db, "activities"), where("hikerId", "==", input.hikerId)));
        const weeklyKm = week.docs
          .map((d) => d.data() as Activity)
          .filter((a) => a.startedAt >= createdAt - 7 * 86400000)
          .reduce((n, a) => n + (a.distanceKm || 0), 0);
        await updateDoc(doc(firebase().db, "profiles", input.hikerId), {
          hikes: increment(1),
          totalKm: increment(km),
          totalElevationM: increment(up),
          weeklyKm: Math.round(weeklyKm * 10) / 10,
        });
      }
      return { ...input, id: ref.id, createdAt };
    } catch (e) {
      throw friendly(e);
    }
  },
  async listMyActivities(uid) {
    try {
      const snap = await getDocs(query(collection(firebase().db, "activities"), where("hikerId", "==", uid)));
      return snap.docs.map((d) => ({ ...(d.data() as Activity), id: d.id })).sort((a, b) => b.startedAt - a.startedAt);
    } catch (e) {
      throw friendly(e);
    }
  },
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Upload a photo picked from the phone to Cloud Storage and return its public download URL. */
async function uploadPhoto(uid: string, uri: string): Promise<string> {
  if (FREE_MODE) {
    // Storage needs a paid plan, so shrink the photo and keep it inside the post document itself.
    const { ImageManipulator, SaveFormat } = require("expo-image-manipulator");
    const ctx = ImageManipulator.manipulate(uri);
    ctx.resize({ width: 900 });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.55, base64: true });
    return `data:image/jpeg;base64,${out.base64}`;
  }
  const blob = await (await fetch(uri)).blob();
  const type = blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";
  const ext = type === "image/png" ? "png" : "jpg";
  const r = storageRef(firebase().storage, `posts/${uid}/${Date.now()}.${ext}`);
  await uploadBytes(r, blob, { contentType: type });
  return getDownloadURL(r);
}

export const firebaseFeed: FeedService = {
  async listStories() {
    try {
      const q = query(collection(firebase().db, "stories"), where("createdAt", ">", Date.now() - DAY_MS));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...(d.data() as Story), id: d.id })).sort((a, b) => a.createdAt - b.createdAt);
    } catch (e) {
      throw friendly(e);
    }
  },
  async listPosts() {
    try {
      const snap = await getDocs(query(collection(firebase().db, "posts"), orderBy("createdAt", "desc"), limit(30)));
      return snap.docs.map((d) => ({ ...(d.data() as Post), id: d.id }));
    } catch (e) {
      throw friendly(e);
    }
  },
  async toggleLike(postId, uid) {
    try {
      const ref = doc(firebase().db, "posts", postId);
      const snap = await getDoc(ref);
      const liked = ((snap.data()?.likedBy as string[] | undefined) ?? []).includes(uid);
      await updateDoc(ref, { likedBy: liked ? arrayRemove(uid) : arrayUnion(uid) });
    } catch (e) {
      throw friendly(e);
    }
  },
  async listComments(postId) {
    try {
      const snap = await getDocs(query(collection(firebase().db, "posts", postId, "comments"), orderBy("createdAt", "asc")));
      return snap.docs.map((d) => ({ ...(d.data() as PostComment), id: d.id }));
    } catch (e) {
      throw friendly(e);
    }
  },
  async addComment(postId, author, text) {
    try {
      const { db } = firebase();
      const data = { postId, authorId: author.uid, authorName: author.displayName, text, createdAt: Date.now() };
      const ref = await addDoc(collection(db, "posts", postId, "comments"), data);
      await updateDoc(doc(db, "posts", postId), { commentCount: increment(1) });
      return { ...data, id: ref.id };
    } catch (e) {
      throw friendly(e);
    }
  },
  async createPost(author, input) {
    try {
      const { db } = firebase();
      // A picked photo is a local file: upload it first, then store its URL.
      const photo = input.photoUri && !/^https?:/.test(input.photoUri) ? await uploadPhoto(author.uid, input.photoUri) : input.photoUri;
      if (input.asStory) {
        await addDoc(
          collection(db, "stories"),
          clean({ authorId: author.uid, authorName: author.displayName, photoUrl: photo, caption: input.caption, trailName: input.trailName, createdAt: Date.now() })
        );
        return;
      }
      await addDoc(
        collection(db, "posts"),
        clean({
          authorId: author.uid,
          authorName: author.displayName,
          caption: input.caption,
          trailId: input.trailId,
          trailName: input.trailName,
          photoUrls: photo ? [photo] : [],
          likedBy: [],
          commentCount: 0,
          createdAt: Date.now(),
          activity: input.activity,
        })
      );
    } catch (e) {
      throw friendly(e);
    }
  },
};

export const firebaseSocial: SocialService = {
  async listProfiles(me) {
    try {
      const snap = await getDocs(query(collection(firebase().db, "profiles"), limit(50)));
      return snap.docs.filter((d) => d.id !== me).map((d) => ({ ...(d.data() as Profile), uid: d.id }));
    } catch (e) {
      throw friendly(e);
    }
  },
  async getFollowing(uid) {
    try {
      const snap = await getDoc(doc(firebase().db, "users", uid));
      return (snap.data()?.following as string[] | undefined) ?? [];
    } catch (e) {
      throw friendly(e);
    }
  },
  async setFollowing(uid, targetUid, follow) {
    try {
      await updateDoc(doc(firebase().db, "users", uid), { following: follow ? arrayUnion(targetUid) : arrayRemove(targetUid) });
    } catch (e) {
      throw friendly(e);
    }
  },
  async leaderboard() {
    try {
      const snap = await getDocs(query(collection(firebase().db, "profiles"), orderBy("weeklyKm", "desc"), limit(20)));
      return snap.docs.map((d) => ({ ...(d.data() as Profile), uid: d.id }));
    } catch (e) {
      throw friendly(e);
    }
  },
};

export const firebaseSafety: SafetyService = {
  async sendEmergencyAlert() {
    // TODO (Backend): callable `sendEmergencyAlert` that notifies the assigned guide + barangay responders.
    return { sent: false };
  },
};
