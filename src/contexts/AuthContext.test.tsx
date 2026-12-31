import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const { suite, clear, signUp } = vi.hoisted(() => ({
  suite: { session: null as null | { user: { id: string; is_anonymous?: boolean } } },
  clear: vi.fn(async () => {}),
  signUp: vi.fn(async () => ({ error: null })),
}));
vi.mock("@unisim/sdk", () => ({
  useUniversal: () => ({ supabase: { auth: { signUp } }, session: suite.session, loading: false }),
  useLanguage: () => ({ language: "en-gb" }),
  clearUnfinishedWork: clear,
  newPasswordMessage: async (pw: string) => (pw === "password123" ? "Too common" : null),
}));
vi.mock("@/lib/supabase", () => ({ adoptLegacySession: async () => false }));

import { AuthProvider, useAuth } from "./AuthContext";

const as = (id: string | null, anonymous = false) => {
  suite.session = id ? { user: { id, is_anonymous: anonymous } } : null;
};

describe("the kept copy of unsaved work", () => {
  beforeEach(() => clear.mockClear());

  it("goes when someone signs out, on any page, or someone else signs in", () => {
    as("ann");
    const { rerender } = render(<AuthProvider>x</AuthProvider>);
    expect(clear).not.toHaveBeenCalled();
    as(null);
    rerender(<AuthProvider>x</AuthProvider>);
    expect(clear).toHaveBeenCalledExactlyOnceWith("exports");
    as("bob");
    rerender(<AuthProvider>x</AuthProvider>);
    expect(clear).toHaveBeenCalledTimes(1);
    as("cat");
    rerender(<AuthProvider>x</AuthProvider>);
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it("stays when work done signed out is followed by a sign-in", () => {
    as("anon", true);
    const { rerender } = render(<AuthProvider>x</AuthProvider>);
    as("ann");
    rerender(<AuthProvider>x</AuthProvider>);
    expect(clear).not.toHaveBeenCalled();
  });
});

function SignUp({ password }: { password: string }) {
  const { signUp: join } = useAuth();
  return <button onClick={async (e) => {
    const b = e.currentTarget;
    b.textContent = (await join("a@b.test", password)).error?.message ?? "Joined";
  }}>Go</button>;
}

describe("a new password", () => {
  beforeEach(() => signUp.mockClear());

  it("is refused before it is sent when it is a common one", async () => {
    render(<AuthProvider><SignUp password="password123" /></AuthProvider>);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByRole("button").textContent).toBe("Too common"));
    expect(signUp).not.toHaveBeenCalled();
  });

  it("is sent when it is not", async () => {
    render(<AuthProvider><SignUp password="zq7-kfwx" /></AuthProvider>);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(signUp).toHaveBeenCalledOnce());
  });
});
