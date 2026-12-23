import { beforeEach, describe, expect, it, vi } from "vitest";

const firebase = vi.hoisted(() => ({
  popup: vi.fn(),
  redirect: vi.fn(),
  result: vi.fn(),
}));
vi.mock("firebase/app", () => ({ initializeApp: () => ({}) }));
vi.mock("firebase/auth", () => ({
  getAuth: () => ({}),
  connectAuthEmulator: vi.fn(),
  GoogleAuthProvider: class {
    setCustomParameters() {}
  },
  signInWithPopup: firebase.popup,
  signInWithRedirect: firebase.redirect,
  getRedirectResult: firebase.result,
}));

import { finishRedirect, signInWithGoogle } from "@/lib/api/account";

const problem = (code: string) => Object.assign(new Error(code), { code });

describe("Google sign-in", () => {
  beforeEach(() => vi.resetAllMocks());

  it("uses a window", async () => {
    await signInWithGoogle();
    expect(firebase.popup).toHaveBeenCalledOnce();
    expect(firebase.redirect).not.toHaveBeenCalled();
  });
  it("leaves the page when the window is blocked", async () => {
    firebase.popup.mockRejectedValue(problem("auth/popup-blocked"));
    await signInWithGoogle();
    expect(firebase.redirect).toHaveBeenCalledOnce();
  });
  it("tells closing the window apart from a failure", async () => {
    firebase.popup.mockRejectedValue(problem("auth/popup-closed-by-user"));
    await expect(signInWithGoogle()).rejects.toMatchObject({ code: "cancelled" });
    firebase.popup.mockRejectedValue(problem("auth/unauthorized-domain"));
    await expect(signInWithGoogle()).rejects.toMatchObject({ code: "domain" });
    expect(firebase.redirect).not.toHaveBeenCalled();
  });
  it("knows when somebody came back", async () => {
    firebase.result.mockResolvedValueOnce(null).mockResolvedValueOnce({ user: {} });
    expect([await finishRedirect(), await finishRedirect()]).toEqual([false, true]);
  });
});
