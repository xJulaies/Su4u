import { ClerkFailed, ClerkLoaded, ClerkLoading } from "@clerk/react";
import { Link } from "@tanstack/react-router";
import type { PropsWithChildren } from "react";
import { CLERK_PUBLISHABLE_KEY } from "../../../../settings/clerk.settings";
import { PublicLayout } from "../../../../shared/templates/publicLayout/public.layout.tpl";

type TAccountStatusProps = {
  message: string;
};

function AccountStatus({ message }: TAccountStatusProps) {
  return (
    <PublicLayout>
      <section className="space-y-3 p-8">
        <p role="status">{message}</p>
        <Link to="/game" className="underline">
          Play Sudoku
        </Link>
      </section>
    </PublicLayout>
  );
}

export function AccountAvailability({ children }: PropsWithChildren) {
  const unavailable = (
    <AccountStatus message="Account features are unavailable right now." />
  );

  if (!CLERK_PUBLISHABLE_KEY) return unavailable;

  return (
    <>
      <ClerkLoading>
        <AccountStatus message="Loading account features…" />
      </ClerkLoading>
      <ClerkFailed>{unavailable}</ClerkFailed>
      <ClerkLoaded>{children}</ClerkLoaded>
    </>
  );
}
