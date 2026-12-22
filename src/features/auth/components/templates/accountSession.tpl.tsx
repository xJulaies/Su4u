import { useAuth } from "@clerk/react";
import { Fragment } from "react";
import type { PropsWithChildren } from "react";

export function AccountSession({ children }: PropsWithChildren) {
  const { isLoaded, isSignedIn, userId, sessionId } = useAuth();
  if (!isLoaded || !isSignedIn || !userId || !sessionId) return null;

  return <Fragment key={`${userId}:${sessionId}`}>{children}</Fragment>;
}
