import type { AuthConfig } from "convex/server";
export default {
  providers: [{ domain: process.env.CLERK_ISSUER!, applicationID: "convex" }],
} satisfies AuthConfig;
