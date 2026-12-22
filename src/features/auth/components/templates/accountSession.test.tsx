import { fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import type { PropsWithChildren, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { account, useAuthMock, unmounted } = vi.hoisted(() => {
  const account: {
    configuredKey: string;
    sdkStatus: "loaded" | "loading" | "failed";
    auth: { isLoaded: boolean; isSignedIn: boolean; userId: string | null; sessionId: string | null };
  } = {
    configuredKey: "test-key",
    sdkStatus: "loaded",
    auth: { isLoaded: true, isSignedIn: true, userId: "user-a", sessionId: "session-a" },
  };
  return { account, useAuthMock: vi.fn(() => account.auth), unmounted: vi.fn() };
});

vi.mock("../../../../settings/clerk.settings", () => ({
  get CLERK_PUBLISHABLE_KEY() { return account.configuredKey; },
}));

vi.mock("@clerk/react", () => ({
  useAuth: useAuthMock,
  Show: ({ children, fallback }: PropsWithChildren<{ fallback: ReactNode }>) =>
    account.auth.isSignedIn ? children : fallback,
  ClerkLoaded: ({ children }: PropsWithChildren) => account.sdkStatus === "loaded" ? children : null,
  ClerkLoading: ({ children }: PropsWithChildren) => account.sdkStatus === "loading" ? children : null,
  ClerkFailed: ({ children }: PropsWithChildren) => account.sdkStatus === "failed" ? children : null,
}));

vi.mock("../../../../shared/templates/publicLayout/public.layout.tpl", () => ({
  PublicLayout: ({ children }: PropsWithChildren) => <main>{children}</main>,
}));

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const original = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...original,
    Navigate: ({ to }: { to: string }) => <p>Redirect: {to}</p>,
    Outlet: () => <PrivatePanel />,
    Link: ({ children }: PropsWithChildren) => <a href="/game">{children}</a>,
  };
});

import { Route } from "../../../../routes/_authenticated";

function PrivatePanel() {
  const [owner] = useState(account.auth.userId);
  const [draft, setDraft] = useState("");
  useEffect(() => () => { unmounted(owner); }, [owner]);
  return (
    <label>
      Private draft for {owner}
      <input aria-label="Private draft" value={draft} onChange={(event) => setDraft(event.target.value)} />
    </label>
  );
}

const AuthenticatedLayout = Route.options.component;
if (!AuthenticatedLayout) throw new Error("Expected authenticated route component");

describe("authenticated route session isolation", () => {
  beforeEach(() => {
    account.configuredKey = "test-key";
    account.sdkStatus = "loaded";
    account.auth = { isLoaded: true, isSignedIn: true, userId: "user-a", sessionId: "session-a" };
    localStorage.clear();
    localStorage.setItem("su4u.active-game", "guest progress stays here");
  });

  it.each([
    { userId: "user-b", sessionId: "session-b" },
    { userId: "user-b", sessionId: "session-a" },
    { userId: "user-a", sessionId: "session-b" },
  ])("discards private component state when identity changes to %j", (identity) => {
    const view = render(<AuthenticatedLayout />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "private user-a draft" } });
    Object.assign(account.auth, identity);
    view.rerender(<AuthenticatedLayout />);
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.getByText(`Private draft for ${identity.userId}`)).toBeInTheDocument();
    expect(unmounted).toHaveBeenCalledWith("user-a");
    expect(localStorage.getItem("su4u.active-game")).toBe("guest progress stays here");
  });

  it("preserves private component state while the same session rerenders", () => {
    const view = render(<AuthenticatedLayout />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "current draft" } });
    view.rerender(<AuthenticatedLayout />);
    expect(screen.getByRole("textbox")).toHaveValue("current draft");
    expect(unmounted).not.toHaveBeenCalled();
  });

  it("unmounts private state on sign-out and preserves the guest save", () => {
    const view = render(<AuthenticatedLayout />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "private draft" } });
    account.auth = { isLoaded: true, isSignedIn: false, userId: null, sessionId: null };
    view.rerender(<AuthenticatedLayout />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText("Redirect: /sign-in/$")).toBeInTheDocument();
    expect(unmounted).toHaveBeenCalledWith("user-a");
    expect(localStorage.getItem("su4u.active-game")).toBe("guest progress stays here");
    account.auth = { isLoaded: true, isSignedIn: true, userId: "user-a", sessionId: "session-b" };
    view.rerender(<AuthenticatedLayout />);
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it.each([
    { isLoaded: false }, { userId: null }, { sessionId: null },
  ])("hides private state while authentication is incomplete: %j", (auth) => {
    const view = render(<AuthenticatedLayout />);
    Object.assign(account.auth, auth);
    view.rerender(<AuthenticatedLayout />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(unmounted).toHaveBeenCalledWith("user-a");
  });

  it.each(["loading", "failed"] as const)("keeps private content unavailable while Clerk is %s", (status) => {
    account.sdkStatus = status;
    render(<AuthenticatedLayout />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(status === "loading" ? "Loading account" : "unavailable");
    expect(useAuthMock).not.toHaveBeenCalled();
  });

  it("does not call Clerk hooks when account configuration is absent", () => {
    account.configuredKey = "";
    render(<AuthenticatedLayout />);
    expect(screen.getByRole("status")).toHaveTextContent("unavailable");
    expect(useAuthMock).not.toHaveBeenCalled();
  });
});
