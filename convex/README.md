# Dead Frequency accounts

## Local development

Run `bun install --frozen-lockfile`, then `bunx convex dev` and `bun run dev` in separate terminals. Without public keys the game runs in guest mode. Open the account icon beside the sound button to sign in, or use `?account=1`. The leaderboard loads the Convex client on demand. Only the account panel loads Clerk. Sign-in, sign-up and account management are Clerk's prebuilt components (`@clerk/ui`, bundled with React into the lazily loaded account chunk) mounted inside the game's own dialog, so the page never redirects. Google and other social providers open a popup. Clerk's bot protection blocks headless browsers during sign-up, so automated tests should create users through the Backend API and sign in with a `+clerk_test` address and code `424242`.

Use a separate Clerk application and Convex deployment for each environment. Keep real keys out of Git. The Vite client only needs the publishable key, public deployment URL, and a short build identifier such as a Git SHA. See the root environment example. Never use a VITE_ prefix on a secret.

1. In Clerk enable your chosen sign-in methods. The game embeds the sign-in form, so hosted Account Portal URLs are only a fallback: if a provider can't use a popup, Clerk redirects back to the game with `?account=1`, which reopens Account. Configure Google and Discord credentials separately for production.
2. Create a Clerk JWT template named `convex` with claims `{"aud":"convex"}` and a 60-second lifetime. Set the Convex environment variable `CLERK_ISSUER` to the HTTPS Clerk frontend API origin, without a trailing slash.
3. For account deletion, subscribe Clerk's `user.deleted` webhook to the deployment's **.convex.site** URL at `/clerk`. Save its signing secret as `CLERK_WEBHOOK_SECRET` on Convex. A missing secret returns 503. Confirm a signed test delivery and verify actual deletion with a disposable user. The in-game cloud erase control works independently. It leaves Clerk sign-in and local guest progress intact.
4. To enable the private dashboard, configure Clerk's **session token** with audience `convex` in addition to the template. Preserve Clerk's default signed `fva` claim. Require MFA for staff. Set Convex `ADMIN_IDS` to the comma-separated Clerk user IDs. Only allowlisted accounts with a second factor verified within 30 minutes can read the dashboard. Never hard-code a successful factor check into a template.
5. Run `bun run test`, `bun run test:cloud`, `bun run build` and `bunx convex dev --once`. Before deploying, verify login, offline recovery, two-device conflicts, export, erasure, MFA and webhook delivery in staging. Configure backups and practice a restore. Review disclosures, age requirements, retention, access and provider terms for your audience.

## Vercel

The live game at `deadfrequency.aniketarora.be` uses the production instance of the Dead Frequency Clerk application. Vercel's production-only `VITE_CLERK_PUBLISHABLE_KEY` takes precedence over the separate Marketplace Clerk development key. The game uses no Clerk secret key. Convex production is the Vercel Marketplace deployment `merry-gnat-944`. Use `--deployment merry-gnat-944` for production administration. The local checkout targets a different Convex project, so plain `--prod` targets the wrong database. Vercel's build runs `scripts/vercel-build.mjs` (see `vercel.json`), which:

- uses the Marketplace publishable key only as a fallback and rejects development keys in production;
- on production, runs `bunx convex deploy --cmd 'bun run build'`. An explicit `CONVEX_DEPLOY_KEY` takes precedence over the integration's OIDC configuration, so the functions are pushed and `VITE_CONVEX_URL` is set for the Vite build. A production build without Convex credentials fails instead of shipping a site with no backend;
- on previews, skips Convex and builds guest-only. This avoids creating uncapped preview deployments. Set `CONVEX_PREVIEWS=1` on Vercel to opt in.

`convex/convex.config.ts` declares `CLERK_ISSUER` as required, so a deploy to a deployment without it fails early. The issuer must be the Frontend API of the same Clerk instance as the publishable key. The build log prints that instance.

The Marketplace Convex team is on the Starter plan: $0/month, but usage above the free allowances is billed. Production has monthly disable caps just under those allowances (`bunx convex deployment usage-limits list --prod`). The free allowance is shared with dev deployments. To work on the Marketplace team from the CLI, log in through Vercel with `bunx convex login --vercel`.

## Save behavior

Signing in keeps the guest copy separate, and the game picks the save without a question whenever the answer is obvious:

- No cloud save yet: the guest save becomes the first revision.
- Nothing played on this device, or the same save on both: the cloud save loads.
- An empty cloud save: this device's progress replaces it. The empty revision stays under Earlier saves.
- Progress in both: "Two saves found" shows both with runs and silver, and the player picks one. The other isn't lost. A guest save stays on the device, and a replaced cloud revision stays in the history.

A device that linked a cloud save links again on the next visit at the menu, with no dialog. The Account button shows a cyan mark when synced, gold while saving and red when a decision is needed. An unsynced draft from an earlier visit is uploaded automatically when it continues from the current cloud revision. Otherwise Account asks which to keep. Graphics and input settings stay local.

The browser groups progression and the suspended run from one save operation into a single versioned snapshot. Pending changes are written to IndexedDB per tab and retried on reconnect. After a reload, review and recover outstanding drafts from the account menu. Drafts are local browser data and can remain on a shared device after sign-out. Clear site data before handing a device to someone else. If offline storage fails, keep the tab open until sync succeeds.

The server checks identity, revision and retry token. A conflict requires an explicit choice. Up to ten revisions are kept, with superseded revisions expiring after 30 days. The current save is retained until deletion. Snapshots over 850,000 bytes are rejected. No automatic merging of currency or inventory occurs. Data removal temporarily blocks writes while deletion jobs finish.

All progression is casual and client-authored. Schema checks and shop bounds do not prove that a purchase was earned. Do not use these balances for paid goods, trading or public competitive scores. Those features need a separate authoritative ledger and verified run outcomes.

## Kill leaderboard

The trophy on the home screen shows the ten highest positive lifetime kill totals from participating cloud saves. Join from the leaderboard itself, or switch it on or off under Account → Privacy. Only the generated callsign and kill total are public. An accepted save replaces the score, including after a guest import or rollback. Leaving or erasing removes the listing. Scores are self-reported and unsuitable for prizes or competitive play.

## Diagnostics

F3 toggles the local overlay. Open `?benchmark=1` for six synthetic scenes and a local JSON download. Add `&renderer=webgl` to force the fallback. Frame counts vary on slow devices. Compare the same hardware, resolution, settings and build conditions. GPU time can be zero if unavailable.

Diagnostics are off by default. Right after the first sign-in, the game asks once whether to send reports, with "Send reports" and "No thanks" as equal, one-press answers. The answer is stored as `choices.decided`, so the question never returns. Account → Privacy has two switches: **Crash reports** (error codes plus the device report) and **Performance & run stats** (performance plus gameplay). The server still stores and enforces the four categories separately. The leaderboard is offered where the scores are: the leaderboard dialog has a one-press join for signed-in players and a sign-in button for guests. Uploads require an active cloud profile and online connection. Telemetry uses an account ID and random session ID and is therefore identifiable. Reports contain no typed inputs, email, stack trace or raw user agent. Diagnostic reports expire after 30 days and gameplay after 90 days. Cleanup runs every five minutes in bounded batches. Withdrawal stops future submissions. Export or erase retained reports in Account.

Performance measurements are reduced locally before upload. Gameplay summaries are sent on completion. Damage and encounter timings cover the current play segment when resuming. Dashboard summaries use the most recent 2,000 reports. The warning compares the two most recently observed builds in a matched group when both have at least 20 samples. Treat it as a lead to investigate. The benchmark never uploads automatically.


The device option sends OS, browser and GPU families plus WebGL or WebGPU once per tab on the first visible online gameplay frame. Performance samples also include these families. The dashboard counts reported sessions, so two tabs on one computer can count twice. No stable machine identifier is created. Error reports include a category and build, with at most one per category per minute per tab. Graphics startup and asset loading failures are captured separately from uncaught exceptions, unhandled rejections and context loss.
