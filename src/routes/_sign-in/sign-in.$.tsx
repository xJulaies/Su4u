import { createFileRoute } from "@tanstack/react-router";
import { AccountAvailability } from "../../features/auth/components/templates/accountAvailability.tpl";
import { ClerkSignIn } from "../../features/auth/components/templates/signInLayout/signIn.layout.tpl";

export const Route = createFileRoute("/_sign-in/sign-in/$")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AccountAvailability>
      <ClerkSignIn />
    </AccountAvailability>
  );
}
