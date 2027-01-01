// Vercel build entry point (see vercel.json).
//
// The Vercel Marketplace Clerk and Convex integrations provide:
//   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY  - named for Next.js; Vite only exposes VITE_* to the client, so it is mapped below.
//   CONVEX_DEPLOY_CONFIG + VERCEL_OIDC_TOKEN, or CONVEX_DEPLOY_KEY - lets `convex deploy` push the functions in convex/
//     to the production deployment (or a per-branch preview deployment) and run the Vite build with VITE_CONVEX_URL
//     pointing at it.
// Previews skip the Convex deploy and build guest-only unless CONVEX_PREVIEWS=1 (see below).
import { spawnSync } from "node:child_process";

const env = { ...process.env };
env.VITE_BUILD_ID ||= env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "";
env.VITE_CLERK_PUBLISHABLE_KEY ||= env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";

// The publishable key is public: it encodes the Clerk Frontend API host, which Convex's CLERK_ISSUER must match.
const clerk = env.VITE_CLERK_PUBLISHABLE_KEY.match(/^pk_(test|live)_(.+)$/);
const host = clerk && Buffer.from(clerk[2], "base64").toString().replace(/\$$/, "");
if (host && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host)) {
  console.log(`Clerk ${clerk[1] === "live" ? "production" : "development"} instance: https://${host}`);
} else {
  // An unfinished Clerk production instance hands out a placeholder key (e.g. one encoding ".clerk.accounts.dev").
  // Shipping it would break the account panel, so fall back to guest mode.
  if (env.VITE_CLERK_PUBLISHABLE_KEY)
    console.warn(`Ignoring invalid Clerk publishable key (Frontend API "${host}"). Finish the Clerk instance setup.`);
  console.warn("No usable Clerk publishable key; this build runs in guest mode.");
  env.VITE_CLERK_PUBLISHABLE_KEY = "";
}

const run = (command) => {
  const { status } = spawnSync(command, { stdio: "inherit", shell: true, env });
  process.exit(status ?? 1);
};

const production = env.VERCEL_ENV === "production";
if (production && !env.VITE_CLERK_PUBLISHABLE_KEY.startsWith("pk_live_")) {
  console.error("Production requires a live Clerk publishable key. Check the Vercel production environment.");
  process.exit(1);
}
if (production && env.CONVEX_DEPLOY_KEY) delete env.CONVEX_DEPLOY_CONFIG;
const credentials = env.CONVEX_DEPLOY_KEY || (env.CONVEX_DEPLOY_CONFIG && env.VERCEL_OIDC_TOKEN);
// Each preview build would create a fresh Convex preview deployment without the usage caps set on production, so
// previews stay guest-only (no backend) unless CONVEX_PREVIEWS=1 is set on the Vercel project.
const previews = env.CONVEX_PREVIEWS === "1";

if (credentials && (production || previews)) run("bunx convex deploy --cmd 'bun run build'");

if (!production) {
  console.warn(
    credentials && !previews
      ? "Preview build: skipping Convex deploy (set CONVEX_PREVIEWS=1 to enable); accounts run in guest mode."
      : "No Convex deploy credentials; building without deploying Convex functions.",
  );
  if (!previews) delete env.VITE_CONVEX_URL;
  run("bun run build");
}

console.error(
  "No Convex deploy credentials for this production build. Connect the Convex integration to the Vercel project " +
    "(or add CONVEX_DEPLOY_KEY), or the site would ship without its backend functions.",
);
process.exit(1);
