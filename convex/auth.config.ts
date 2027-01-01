import type { AuthConfig } from "convex/server";
import { env } from "./_generated/server";
export default {
  providers: [{ domain: env.CLERK_ISSUER, applicationID: "convex" }],
} satisfies AuthConfig;
