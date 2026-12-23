/** The only place that talks to Firebase. */
import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from "firebase/auth";
import { ApiError } from "./types";

const EMULATOR = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR;
let auth: Auth | undefined;

/** Made on first use, because the site is also built on a server, where there is no browser. */
function firebase(): Auth {
  if (auth) return auth;
  const app = initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });
  auth = getAuth(app);
  if (EMULATOR) connectAuthEmulator(auth, EMULATOR, { disableWarnings: true });
  return auth;
}

const code = (error: unknown) => String((error as { code?: unknown } | null)?.code ?? "");

function explained(error: unknown): ApiError {
  switch (code(error)) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
    case "auth/user-cancelled":
      return new ApiError(0, "cancelled", "Sign-in was closed before it finished.");
    case "auth/network-request-failed":
      return new ApiError(0, "offline", "Google could not be reached. Check your connection.");
    case "auth/user-disabled":
      return new ApiError(403, "disabled", "This account has been turned off.");
    case "auth/unauthorized-domain":
      return new ApiError(403, "domain", "Sign-in is not set up for this web address yet.");
    default:
      return new ApiError(500, "sign_in_failed", "Google sign-in did not work. Try again.");
  }
}

export async function signInWithGoogle(): Promise<void> {
  try {
    if (EMULATOR) {
      // Google's window cannot use the emulator without internet, so make a pretend account.
      const email = localStorage.getItem("texume-emulator-email") ?? "asha@example.com";
      const claims = { sub: email, email, email_verified: true, name: "Asha Rao" };
      const google = GoogleAuthProvider.credential(JSON.stringify(claims));
      await signInWithCredential(firebase(), google);
      return;
    }
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await signInWithPopup(firebase(), provider);
    } catch (error) {
      if (
        !["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"].includes(
          code(error),
        )
      )
        throw error;
      await signInWithRedirect(firebase(), provider); // leaves this page
    }
  } catch (error) {
    throw explained(error);
  }
}

/** Finishes a sign-in that left the page. True when somebody just came back signed in. */
export async function finishRedirect(): Promise<boolean> {
  if (EMULATOR) return false;
  try {
    return (await getRedirectResult(firebase())) !== null;
  } catch (error) {
    throw explained(error);
  }
}

export const signOutOfGoogle = () => signOut(firebase());

/** Who is signed in, once Firebase has looked. */
export async function currentUser(): Promise<string | null> {
  await firebase().authStateReady();
  return firebase().currentUser?.uid ?? null;
}

/** Proof of who is asking. Lasts an hour; Firebase renews it. */
export async function idToken(renew = false): Promise<string | null> {
  await firebase().authStateReady();
  try {
    return (await firebase().currentUser?.getIdToken(renew)) ?? null;
  } catch (error) {
    if (code(error) === "auth/network-request-failed") throw explained(error);
    return null; // the account was removed, turned off or signed out everywhere
  }
}

export const watchUser = (changed: (uid: string | null) => void) =>
  onAuthStateChanged(firebase(), (user) => changed(user?.uid ?? null));
