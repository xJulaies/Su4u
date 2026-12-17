import { createFileRoute } from "@tanstack/react-router";
import { AccountAvailability } from "../../features/auth/components/templates/accountAvailability.tpl";
import { ClerkSignUp } from "../../features/auth/components/templates/signUpLayout/signUp.layout.tpl";

export const Route = createFileRoute("/_sign-up/sign-up/$")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AccountAvailability>
      <ClerkSignUp />
    </AccountAvailability>
  );
}
