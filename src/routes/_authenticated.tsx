import { Show } from "@clerk/react";
import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import { AccountAvailability } from "../features/auth/components/templates/accountAvailability.tpl";
import { AccountSession } from "../features/auth/components/templates/accountSession.tpl";

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  return (
    <AccountAvailability>
      <Show when="signed-in" fallback={<Navigate to="/sign-in/$" />}>
        <AccountSession>
          <Outlet />
        </AccountSession>
      </Show>
    </AccountAvailability>
  );
}
