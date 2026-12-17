import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { ClerkProvider } from "@clerk/react";
import { CLERK_PUBLISHABLE_KEY } from "./settings/clerk.settings";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {CLERK_PUBLISHABLE_KEY ? (
      <ClerkProvider
        publishableKey={CLERK_PUBLISHABLE_KEY}
        signInUrl="/Su4u/sign-in"
        signUpUrl="/Su4u/sign-up"
        signInFallbackRedirectUrl="/Su4u/dashboard"
        signUpFallbackRedirectUrl="/Su4u/dashboard"
        signInForceRedirectUrl="/Su4u/dashboard"
        signUpForceRedirectUrl="/Su4u/dashboard"
        afterSignOutUrl="/Su4u"
      >
        <App />
      </ClerkProvider>
    ) : (
      <App />
    )}
  </StrictMode>,
);
