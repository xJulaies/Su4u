const configuredKey: unknown = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

export const CLERK_PUBLISHABLE_KEY =
  typeof configuredKey === "string" ? configuredKey.trim() : "";
