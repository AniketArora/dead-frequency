# Dead Frequency accounts

## Local development

Run `npm ci`, then `npx convex dev` and `npm run dev` in separate terminals. Without public keys the game runs in guest mode. Open the account icon beside the sound button to sign in, or use `?account=1`. The client loads the Clerk and Convex bundles only on opening the account panel.

Use a separate Clerk application and Convex deployment for each environment. Keep real keys out of Git. The Vite client only needs the publishable key, public deployment URL, and a short build identifier such as a Git SHA. See the root environment example. Never use a VITE_ prefix on a secret.

1. In Clerk enable your chosen sign-in methods. Set the hosted sign-in and return URLs for the game origin. Configure Google and Discord credentials separately for production.
2. Create a Clerk JWT template named `convex` with claims `{"aud":"convex"}` and a 60-second lifetime. Set the Convex environment variable `CLERK_ISSUER` to the HTTPS Clerk frontend API origin, without a trailing slash.
3. For account deletion, subscribe Clerk's `user.deleted` webhook to the deployment's **.convex.site** URL at `/clerk`. Save its signing secret as `CLERK_WEBHOOK_SECRET` on Convex. A missing secret returns 503. Confirm a signed test delivery and verify actual deletion with a disposable user. The in-game cloud erase control works independently. It leaves Clerk sign-in and local guest progress intact.
4. To enable the private dashboard, configure Clerk's **session token** with audience `convex` in addition to the template. Preserve Clerk's default signed `fva` claim. Require MFA for staff. Set Convex `ADMIN_IDS` to the comma-separated Clerk user IDs. Only allowlisted accounts with a second factor verified within 30 minutes can read the dashboard. Never hard-code a successful factor check into a template.
5. Run `npm test`, `npm run test:cloud`, `npm run build` and `npx convex dev --once`. Before deploying, verify login, offline recovery, two-device conflicts, export, erasure, MFA and webhook delivery in staging. Configure backups and practice a restore. Review disclosures, age requirements, retention, access and provider terms for your audience.

## Save behavior

Signing in keeps the guest copy separate. Choose a new profile, import the guest save or load an existing cloud revision. A reload starts with the guest profile and offers the account picker on devices that previously used cloud saves. Graphics and input settings stay local.

The browser groups progression and the suspended run from one save operation into a single versioned snapshot. Pending changes are written to IndexedDB per tab and retried on reconnect. After a reload, review and recover outstanding drafts from the account menu. Drafts are local browser data and can remain on a shared device after sign-out. Clear site data before handing a device to someone else. If offline storage fails, keep the tab open until sync succeeds.

The server checks identity, revision and retry token. A conflict requires an explicit choice. Up to ten revisions are kept, with superseded revisions expiring after 30 days. The current save is retained until deletion. Snapshots over 850,000 bytes are rejected. No automatic merging of currency or inventory occurs. Data removal temporarily blocks writes while deletion jobs finish.

All progression is casual and client-authored. Schema checks and shop bounds do not prove that a purchase was earned. Do not use these balances for paid goods, trading or public competitive scores. Those features need a separate authoritative ledger and verified run outcomes.

## Diagnostics

F3 toggles the local overlay. Open `?benchmark=1` for six synthetic scenes and a local JSON download. Add `&renderer=webgl` to force the fallback. Frame counts vary on slow devices. Compare the same hardware, resolution, settings and build conditions. GPU time can be zero if unavailable.

The account panel has independent, initially disabled controls for performance, gameplay and error codes. Uploads require an active cloud profile and online connection. Telemetry uses an account ID and random session ID and is therefore identifiable. Reports contain no typed inputs, email, stack trace or raw user agent. Diagnostic reports expire after 30 days and gameplay after 90 days. Cleanup runs every five minutes in bounded batches. Withdrawal stops future submissions. Export or erase retained reports in Account.

Performance measurements are reduced locally before upload. Gameplay summaries are sent on completion. Damage and encounter timings cover the current play segment when resuming. Dashboard summaries use the most recent 2,000 reports. The warning compares the two most recently observed builds in a matched group when both have at least 20 samples. Treat it as a lead to investigate. The benchmark never uploads automatically.
