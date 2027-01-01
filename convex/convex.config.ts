import { defineApp } from "convex/server";
import { v } from "convex/values";

/** Declared here so `convex deploy` fails early when a deployment is missing them. */
export default defineApp({
  env: {
    /** Clerk Frontend API origin, e.g. https://verb-noun-00.clerk.accounts.dev (no trailing slash). */
    CLERK_ISSUER: v.string(),
    /** Svix signing secret for the Clerk `user.deleted` webhook. Without it `/clerk` answers 503. */
    CLERK_WEBHOOK_SECRET: v.optional(v.string()),
    /** Comma-separated Clerk user IDs allowed to open the developer dashboard. */
    ADMIN_IDS: v.optional(v.string()),
  },
});
