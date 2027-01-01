/**
 * Cloud saves, sign-in and the privacy choices that come with an account.
 *
 * The flow, in the order a player meets it:
 * - Signed out: the Account dialog embeds Clerk's sign-in form. Social providers open a popup, so the game
 *   never leaves the page and the run in memory survives.
 * - Just signed in: the guest save and the cloud save are reconciled without a question whenever the answer is
 *   obvious (no cloud save yet, or nothing played here yet). Only two saves with real progress ask "which one".
 *   Then, once per account, a single yes/no for diagnostics, with "No" as easy as "Yes".
 * - Later visits: a device that used cloud saves before links itself silently at the menu. No dialog.
 * - The Account dialog is settings, not a gate: sync state, earlier saves, two privacy switches, data export,
 *   account management (embedded Clerk profile), sign out and erase.
 */
import type { FunctionReturnType } from "convex/server";
import type { SignInProps, UserProfileProps } from "@clerk/shared/types";
import { Clerk } from "@clerk/clerk-js";
import { ui } from "@clerk/ui";
import { dark } from "@clerk/ui/themes";
import { ConvexHttpClient } from "convex/browser";
import { get, set, del, keys } from "idb-keyval";
import { api } from "../convex/_generated/api";
import { attach, snapshot } from "./profile-store";
import type { SaveData } from "./save";
import { choices, connect, reportError, reset, type Sample } from "./metrics";
import { writeStored, dropStored } from "./storage";
import "./account.css";

/** What the game lends this module. `idle` is true on the title screen, the only place a save may be swapped. */
export type Hooks = {
  save: () => SaveData;
  refresh: () => void;
  notice: (message: string) => void;
  idle: () => boolean;
  status: (status: Status) => void;
};
export type Status = "off" | "on" | "pending" | "conflict";
type Choices = typeof choices;
type State = FunctionReturnType<typeof api.game.load>;
type Remote = NonNullable<State["save"]>;
type Draft = { base: number; token: string; payload: string };

const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
  url = import.meta.env.VITE_CONVEX_URL;
const build = import.meta.env.VITE_BUILD_ID || "development";
/** Set on a device that linked a cloud save, so the next visit links again without asking. */
const linkedKey = "df-cloud-menu";
const session = crypto.randomUUID();

let hooks: Hooks;
let clerk: Clerk | undefined, ready: Promise<Clerk> | undefined;
let owner = "",
  active = false,
  revision = 0,
  conflict = false,
  sending = false,
  admin = false,
  decided = false,
  callsign: string | null = null;
let pending: Draft | undefined;
let preferences: Choices = {
  device: false,
  performance: false,
  gameplay: false,
  errors: false,
};

// ---------------------------------------------------------------- sync engine

const draftKey = () => "df:" + owner + ":" + session;
async function client() {
  if (!clerk?.user || clerk.user.id !== owner) throw Error("Account changed");
  const jwt = await clerk.session?.getToken({ template: "convex" });
  if (!jwt || clerk.user?.id !== owner) throw Error("Sign in again");
  const db = new ConvexHttpClient(url);
  db.setAuth(jwt);
  return db;
}
function report() {
  hooks?.status(
    !active
      ? "off"
      : conflict
        ? "conflict"
        : pending || sending
          ? "pending"
          : "on",
  );
}
function persist(draft: Draft) {
  void set(draftKey(), draft).catch(() =>
    hooks.notice(
      "Offline recovery unavailable. Keep this tab open until your save syncs.",
    ),
  );
}
function queue(payload: string) {
  pending = { base: revision, token: crypto.randomUUID(), payload };
  persist(pending);
  report();
  setTimeout(flush, 1500);
}
async function flush() {
  if (!pending || sending || conflict || !navigator.onLine) return;
  sending = true;
  const draft = pending;
  try {
    const next = await (
      await client()
    ).mutation(api.game.commit, { expected: owner, ...draft });
    if (next === null) {
      conflict = true;
      hooks.notice(
        "Another device changed your cloud save. Open Account to choose which one to keep.",
      );
    } else {
      revision = next;
      syncedAt = Date.now();
      if (pending === draft) {
        pending = undefined;
        await del(draftKey());
      } else {
        pending.base = next;
        persist(pending);
      }
    }
  } catch {
    hooks.notice("Cloud save pending. It retries when you're back online.");
  } finally {
    sending = false;
    report();
    paintStatus();
  }
}
window.addEventListener("online", flush);
setInterval(flush, 30000);
window.addEventListener("pagehide", flush);

function send(data: Sample) {
  if (!active || !choices[data.kind] || !navigator.onLine) return;
  void client()
    .then(
      (db) =>
        choices[data.kind] &&
        db.mutation(api.game.report, { data, expected: owner, session, build }),
    )
    .catch(() => {});
}
let listening = false;
function listenForErrors() {
  if (listening) return;
  listening = true;
  window.addEventListener("error", () => reportError("exception"));
  window.addEventListener("unhandledrejection", () => reportError("promise"));
  document.addEventListener(
    "webglcontextlost",
    () => reportError("context"),
    true,
  );
}

/** Switches the game over to `payload` as the cloud profile. `write` uploads it as the next revision. */
function use(payload: string, write: boolean, base: number) {
  if (!hooks.idle()) {
    hooks.notice("Return to the menu to switch saves.");
    return false;
  }
  if (sending) {
    hooks.notice("Sync in progress. Try again in a moment.");
    return false;
  }
  attach(payload, queue);
  revision = base;
  active = true;
  conflict = false;
  pending = undefined;
  reset();
  Object.assign(choices, preferences);
  connect(send);
  listenForErrors();
  void del(draftKey()).catch(() => {});
  if (write) queue(payload);
  writeStored(linkedKey, "yes");
  hooks.refresh();
  report();
  return true;
}
/** The guest profile on this device, with the save the game holds in memory. */
function guest() {
  return JSON.stringify({ ...JSON.parse(snapshot()), save: hooks.save() });
}
function summary(payload: string) {
  try {
    const { save, run } = JSON.parse(payload) as {
      save: SaveData;
      run: unknown;
    };
    return {
      runs: save.runs,
      silver: Math.floor(save.silver),
      kills: save.kills ?? 0,
      run: !!run,
    };
  } catch {
    return { runs: 0, silver: 0, kills: 0, run: false };
  }
}
const played = (payload: string) => {
  const s = summary(payload);
  return s.runs > 0 || s.run;
};
async function otherDrafts() {
  const found: { id: string; draft: Draft }[] = [];
  for (const id of await keys().catch(() => [])) {
    if (
      typeof id !== "string" ||
      !id.startsWith("df:" + owner + ":") ||
      id === draftKey()
    )
      continue;
    const draft = await get<Draft>(id).catch(() => undefined);
    if (draft) found.push({ id, draft });
  }
  return found;
}
async function loadState() {
  const state = await (await client()).query(api.game.load, {});
  if (state.owner !== owner || clerk?.user?.id !== owner)
    throw Error("Account changed");
  const { decided: answered, ...rest } = state.choices;
  preferences = { device: false, ...rest };
  decided = !!answered;
  callsign = state.callsign;
  admin = state.admin;
  if (active) Object.assign(choices, preferences);
  return state;
}

// ---------------------------------------------------------------- Clerk

/** Clerk's components in the game's own colours: flat, square, Barlow Condensed, cyan for the one action. */
const appearance = {
  theme: dark,
  variables: {
    colorPrimary: "#80e9db",
    colorPrimaryForeground: "#071010",
    colorBackground: "#0b1c20",
    colorForeground: "#f3efdf",
    colorMutedForeground: "#b3c1bb",
    colorNeutral: "#f3efdf",
    colorInput: "#071314",
    colorInputForeground: "#f3efdf",
    colorDanger: "#ff7a57",
    colorRing: "#80e9db",
    borderRadius: "0px",
    fontFamily: '"Barlow Condensed", sans-serif',
    fontSize: "17px",
  },
  elements: {
    rootBox: { width: "100%" },
    cardBox: {
      width: "100%",
      maxWidth: "100%",
      boxShadow: "none",
      border: "none",
      borderRadius: 0,
    },
    card: {
      background: "transparent",
      boxShadow: "none",
      border: "none",
      padding: "4px 0 12px",
    },
    footer: {
      background: "transparent",
      "& + div": { background: "transparent" },
    },
    // The game's global h1 rule tilts the logo. Clerk's heading is an h1 too.
    headerTitle: {
      fontFamily: "Anton, Impact, sans-serif",
      fontWeight: 400,
      letterSpacing: ".01em",
      textTransform: "uppercase",
      transform: "none",
      margin: 0,
    },
    socialButtonsBlockButton: {
      border: "1px solid #3b5050",
      background: "#162d31",
    },
    formButtonPrimary: {
      textTransform: "uppercase",
      letterSpacing: ".06em",
      fontWeight: 700,
    },
  },
};
const localization = {
  signIn: {
    start: {
      titleCombined: "Sign in or create an account",
      subtitleCombined: "New here? The same form makes your account.",
      title: "Sign in",
      subtitle: "Pick up your cloud save on this device.",
    },
  },
  signUp: {
    start: {
      title: "Create your account",
      subtitle: "Your guest progress comes with you.",
    },
  },
};
/** After sign-in Clerk "navigates" to the return URL. On this page that must not reload the game. */
function stay(to: string) {
  const next = new URL(to, location.href);
  if (next.origin !== location.origin) return location.assign(next);
  next.searchParams.delete("account");
  history.replaceState(
    history.state,
    "",
    next.pathname + next.search + next.hash,
  );
}
function start() {
  return (ready ??= (async () => {
    const c = new Clerk(key);
    await c.load({
      ui,
      appearance,
      localization,
      routerPush: stay,
      routerReplace: stay,
    });
    c.addListener(({ user }) => {
      if (user && view === "signin" && panel.open)
        void signedIn().catch(unreachable);
      // Signed out from the embedded profile, another tab or an expired session: fall back to the guest save.
      if (user === null && owner && active) {
        dropStored(linkedKey);
        location.replace(location.pathname);
      }
    });
    clerk = c;
    return c;
  })().catch((error) => {
    ready = undefined;
    throw error;
  }));
}
const here = () => {
  const u = new URL(location.href);
  u.searchParams.delete("account");
  u.hash = "";
  return u.pathname + u.search;
};
/** Where Clerk returns if a provider falls back to a full-page redirect: this page, with Account reopened. */
const back = () => {
  const u = new URL(here(), location.href);
  u.searchParams.set("account", "1");
  return u.pathname + u.search;
};

// ---------------------------------------------------------------- dialog

const panel = document.createElement("dialog");
panel.className = "account";
panel.setAttribute("aria-labelledby", "account-title");
panel.innerHTML = `<header><h2 id="account-title"></h2><button class="close" aria-label="Close">✕</button></header><div class="body"></div>`;
document.body.append(panel);
const heading = panel.querySelector("h2")!,
  body = panel.querySelector<HTMLElement>(".body")!;
panel.querySelector<HTMLButtonElement>(".close")!.onclick = () => panel.close();
let view = "";
let mounted:
  { node: HTMLDivElement; kind: "signIn" | "userProfile" } | undefined;
function unmount() {
  if (!mounted || !clerk) return;
  if (mounted.kind === "signIn") clerk.unmountSignIn(mounted.node);
  else clerk.unmountUserProfile(mounted.node);
  mounted = undefined;
  if (location.hash.startsWith("#/"))
    history.replaceState(history.state, "", here());
}
panel.addEventListener("close", () => {
  unmount();
  view = "";
  delete panel.dataset.view;
});

type Child = Node | string | false | null | undefined;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {},
  ...children: Child[]
) {
  const node = document.createElement(tag);
  const { class: name, ...rest } = props;
  if (name) node.className = name;
  Object.assign(node, rest);
  for (const child of children) if (child) node.append(child);
  return node;
}
/** A button that shows "working" while its action runs and says so when it fails. */
function act(label: string, action: () => unknown, name = "") {
  const b = h("button", { class: ("btn " + name).trim(), textContent: label });
  b.onclick = async () => {
    b.disabled = true;
    b.setAttribute("aria-busy", "true");
    try {
      await action();
    } catch {
      problem("That didn't go through. Check your connection and try again.");
    } finally {
      b.disabled = false;
      b.removeAttribute("aria-busy");
    }
  };
  return b;
}
/** A destructive button that needs a second press within four seconds. No browser confirm() popups. */
function armed(
  label: string,
  confirm: string,
  action: () => unknown,
  name = "",
) {
  let until = 0;
  const b = act(
    label,
    async () => {
      if (Date.now() > until) {
        until = Date.now() + 4000;
        b.textContent = confirm;
        b.classList.add("armed");
        setTimeout(() => {
          if (Date.now() >= until) {
            b.textContent = label;
            b.classList.remove("armed");
          }
        }, 4100);
        return;
      }
      until = 0;
      await action();
    },
    name,
  );
  return b;
}
function problem(message: string) {
  body.querySelector(".problem")?.remove();
  body.prepend(
    h("p", { class: "problem", role: "alert", textContent: message }),
  );
}
function render(title: string, name: string, ...children: Child[]) {
  unmount();
  view = name;
  panel.dataset.view = name;
  heading.textContent = title;
  body.replaceChildren(...children.filter((c): c is Node | string => !!c));
  if (!panel.open) panel.showModal();
}
/** A switch row in the same look as the game's settings. */
function toggle(
  label: string,
  detail: () => string,
  on: () => boolean,
  change: (next: boolean) => Promise<unknown>,
) {
  const b = h("button", { class: "switch" });
  b.setAttribute("role", "switch");
  const text = h("small");
  const paint = () => {
    b.setAttribute("aria-checked", String(on()));
    text.textContent = detail();
  };
  b.append(h("span", {}, label, text), h("b", { ariaHidden: "true" }));
  b.onclick = async () => {
    b.disabled = true;
    try {
      await change(!on());
    } catch {
      problem("Setting not saved. Check your connection and try again.");
    } finally {
      b.disabled = false;
      paint();
    }
  };
  paint();
  return b;
}
const stamp = (time: number) =>
  new Date(time).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const describe = (payload: string) => {
  const s = summary(payload);
  return `${s.runs.toLocaleString()} ${s.runs === 1 ? "run" : "runs"}, ${s.silver.toLocaleString()} silver${s.run ? ", run in progress" : ""}`;
};
const who = () => {
  const u = clerk?.user;
  return (
    u?.primaryEmailAddress?.emailAddress ??
    u?.username ??
    u?.fullName ??
    "your account"
  );
};

// ---------------------------------------------------------------- views

function showSignIn() {
  const slot = h("div", { class: "clerk" });
  render(
    "Keep your progress",
    "signin",
    h("p", {
      class: "lede",
      textContent:
        "Sign in to save to the cloud and carry on from any device. Anything you've played as a guest comes with you.",
    }),
    slot,
    h(
      "div",
      { class: "footnote" },
      act("Keep playing as a guest", () => panel.close(), "quiet"),
      h("small", { textContent: "Guest progress stays in this browser." }),
    ),
  );
  mounted = { node: slot, kind: "signIn" };
  clerk!.mountSignIn(slot, {
    routing: "hash",
    withSignUp: true,
    oauthFlow: "popup",
    forceRedirectUrl: back(),
    signUpForceRedirectUrl: back(),
    getContainer: () => panel,
  } as SignInProps);
}

/** Right after sign-in, or on the first Account visit in this tab. Picks the save, asking only when it has to. */
async function signedIn() {
  const user = clerk?.user;
  if (!user) return;
  if (owner && owner !== user.id) {
    render(
      "Different account",
      "message",
      h("p", {
        textContent:
          "You signed in as someone else. Reload the page to switch accounts.",
      }),
      act("Reload", () => location.reload(), "primary"),
    );
    return;
  }
  owner = user.id;
  render(
    "Signing in",
    "loading",
    h("p", { class: "lede", textContent: "Checking your cloud save…" }),
  );
  const state = await loadState();
  const remote = state.save;
  const drafts = await otherDrafts();
  if (active) return showAccount();
  if (drafts.length) return showRecover(remote, drafts);
  const local = guest();
  if (!remote) {
    if (use(local, true, 0))
      showWelcome(
        played(local)
          ? "Your progress from this device is now saved to the cloud."
          : "New cloud save created. Everything you play from now on syncs.",
      );
  } else if (remote.payload === local || !played(local)) {
    if (use(remote.payload, false, remote.revision))
      showWelcome(`Loaded your cloud save: ${describe(remote.payload)}.`);
  } else if (!played(remote.payload)) {
    // An empty cloud save loses nothing: keep what was played here. The empty one stays under Earlier saves.
    if (use(local, true, remote.revision))
      showWelcome("Your progress from this device is now saved to the cloud.");
  } else showChoice(remote, local);
}

function choiceCard(
  title: string,
  meta: string,
  detail: string,
  pick: () => unknown,
) {
  const b = act("", pick, "choice");
  b.append(
    h("strong", { textContent: title }),
    h("span", { textContent: detail }),
    h("small", { textContent: meta }),
  );
  return b;
}
function showChoice(remote: Remote, local: string) {
  render(
    "Two saves found",
    "choice",
    h("p", {
      class: "lede",
      textContent:
        "This device and your account both have progress. Choose the one to keep playing. The other isn't lost.",
    }),
    h(
      "div",
      { class: "choices" },
      choiceCard(
        "Cloud save",
        "Saved " + stamp(remote._creationTime),
        describe(remote.payload),
        () => {
          if (use(remote.payload, false, remote.revision))
            showWelcome(
              "Loaded your cloud save. Your guest progress stays on this device if you sign out.",
            );
        },
      ),
      choiceCard("This device", "Guest progress", describe(local), () => {
        if (use(local, true, remote.revision))
          showWelcome(
            "Saved this device's progress to the cloud. The previous cloud save is kept under Earlier saves.",
          );
      }),
    ),
    act("Decide later and play as a guest", () => panel.close(), "quiet"),
  );
}

function showRecover(
  remote: Remote | null,
  drafts: { id: string; draft: Draft }[],
) {
  const base = remote?.revision ?? 0;
  render(
    "Unsynced progress",
    "recover",
    h("p", {
      class: "lede",
      textContent:
        "An earlier visit didn't finish uploading. Keep that progress or use what's in the cloud.",
    }),
    h(
      "div",
      { class: "choices" },
      ...drafts.map(({ id, draft }) =>
        choiceCard(
          "Unsynced copy",
          draft.base === base
            ? "Newer than your cloud save"
            : "From before another device saved",
          describe(draft.payload),
          async () => {
            if (use(draft.payload, true, base)) {
              await del(id).catch(() => {});
              showWelcome(
                "Recovered. Your unsynced progress is uploading now.",
              );
            }
          },
        ),
      ),
      remote
        ? choiceCard(
            "Cloud save",
            "Saved " + stamp(remote._creationTime),
            describe(remote.payload),
            async () => {
              if (use(remote.payload, false, base)) {
                for (const { id } of drafts) await del(id).catch(() => {});
                showWelcome("Loaded your cloud save.");
              }
            },
          )
        : null,
    ),
  );
}

/** Confirmation, and the one-time diagnostics question. Both answers are one press and look the same. */
function showWelcome(message: string) {
  if (decided) {
    panel.close();
    hooks.notice(message);
    return;
  }
  const answer = (share: boolean) => async () => {
    await savePrivacy({
      device: share,
      performance: share,
      gameplay: share,
      errors: share,
    });
    panel.close();
    hooks.notice(
      share
        ? "Thanks. Reports help us fix crashes and slowdowns."
        : "No reports will be sent. You can change this in Account.",
    );
  };
  render(
    "Cloud save on",
    "welcome",
    h("p", { class: "lede", textContent: message }),
    h(
      "section",
      { class: "ask" },
      h("h3", { textContent: "Help tune the game?" }),
      h("p", {
        textContent:
          "Send crash reports, frame rates and run results from your cloud games. They're linked to your account, never include what you type, and are deleted after 30 days (run results after 90).",
      }),
      h(
        "div",
        { class: "pair" },
        act("Send reports", answer(true)),
        act("No thanks", answer(false)),
      ),
      h("small", {
        textContent: "Change this any time under Account → Privacy.",
      }),
    ),
  );
}

async function savePrivacy(next: Choices) {
  for (const k of Object.keys(next) as (keyof Choices)[])
    if (!next[k]) choices[k] = false;
  reset();
  await (
    await client()
  ).mutation(api.game.privacy, {
    expected: owner,
    choices: { ...next, decided: true },
  });
  preferences = next;
  decided = true;
  if (active) Object.assign(choices, next);
}

async function showAccount() {
  const state = await loadState();
  const remote = state.save;
  if (active && remote && remote.revision !== revision && !sending && !pending)
    conflict = true;
  report();
  const drafts = active ? await otherDrafts() : [];
  if (!panel.open) return;
  syncedAt = remote?._creationTime;
  const cloud = h(
    "section",
    {},
    h("h3", { textContent: "Cloud save" }),
    active && h("p", { class: "save", textContent: describe(snapshot()) }),
    statusLine,
  );
  paintStatus();
  if (!active && remote)
    cloud.append(
      act(
        "Use cloud save · " + describe(remote.payload),
        () => signedIn(),
        "primary",
      ),
    );
  if (!active && !remote)
    cloud.append(
      act(
        "Save this device's progress to the cloud",
        () => signedIn(),
        "primary",
      ),
    );
  if (active && conflict && remote)
    cloud.append(
      h(
        "div",
        { class: "choices" },
        choiceCard(
          "Other device",
          "Saved " + stamp(remote._creationTime),
          describe(remote.payload),
          () => use(remote.payload, false, remote.revision) && showAccount(),
        ),
        choiceCard(
          "This tab",
          "Not uploaded yet",
          describe(snapshot()),
          () => use(snapshot(), true, remote.revision) && showAccount(),
        ),
      ),
    );
  if (pending && !conflict) cloud.append(act("Retry now", flush));
  for (const { id, draft } of drafts)
    cloud.append(
      h(
        "div",
        { class: "row" },
        h("span", {
          textContent:
            "Unsynced copy from another visit · " + describe(draft.payload),
        }),
        armed("Restore", "Replace current?", async () => {
          if (use(draft.payload, true, revision)) await del(id);
          await showAccount();
        }),
        armed("Discard", "Delete it?", async () => {
          await del(id);
          await showAccount();
        }),
      ),
    );
  if (remote) {
    const list = h("div", { class: "rows" });
    const earlier = h(
      "details",
      {},
      h("summary", { textContent: "Earlier saves" }),
      list,
    );
    earlier.ontoggle = async () => {
      if (!earlier.open || list.childElementCount) return;
      list.textContent = "Loading…";
      const rows = await (
        await client()
      )
        .query(api.game.history, {})
        .catch(() => null);
      list.textContent = "";
      if (!rows)
        return list.append(
          h("p", { textContent: "Couldn't load earlier saves." }),
        );
      for (const row of rows.slice(1))
        list.append(
          h(
            "div",
            { class: "row" },
            h(
              "span",
              {},
              stamp(row._creationTime),
              h("small", { textContent: describe(row.payload) }),
            ),
            armed(
              "Restore",
              "Restore this?",
              () => use(row.payload, true, rows[0].revision) && panel.close(),
            ),
          ),
        );
      if (rows.length < 2)
        list.append(
          h("p", { textContent: "No earlier saves yet. Up to ten are kept." }),
        );
    };
    cloud.append(earlier);
  }

  const crash = () => preferences.errors || !!preferences.device;
  const stats = () => preferences.performance || preferences.gameplay;
  const privacy = h(
    "section",
    {},
    h("h3", { textContent: "Privacy" }),
    !decided &&
      h("p", {
        class: "hint",
        textContent:
          "Diagnostics are off until you switch them on. They only cover games played with your cloud save.",
      }),
    toggle(
      "Kill leaderboard",
      () =>
        callsign
          ? `Listed as ${callsign}. Your lifetime kills are public.`
          : "Show a generated callsign and your lifetime kills in the public top 10.",
      () => !!callsign,
      async (next) => {
        callsign = await (
          await client()
        ).mutation(api.game.setRanking, { expected: owner, enabled: next });
      },
    ),
    toggle(
      "Crash reports",
      () =>
        "Error type, plus OS, browser and GPU family. Deleted after 30 days.",
      crash,
      (next) => savePrivacy({ ...preferences, errors: next, device: next }),
    ),
    toggle(
      "Performance & run stats",
      () =>
        "Frame times, graphics settings and run results. Deleted after 30 and 90 days.",
      stats,
      (next) =>
        savePrivacy({ ...preferences, performance: next, gameplay: next }),
    ),
  );

  const runs = h("div", { class: "rows" });
  const recent = h(
    "details",
    {},
    h("summary", { textContent: "Recent runs" }),
    runs,
  );
  recent.ontoggle = async () => {
    if (!recent.open || runs.childElementCount) return;
    runs.textContent = "Loading…";
    const rows = await records().catch(() => null);
    runs.textContent = "";
    const played = (rows ?? []).flatMap((r) =>
      r.data.kind === "gameplay" ? [r.data] : [],
    );
    if (!played.length)
      runs.append(
        h("p", {
          textContent: rows
            ? stats()
              ? "No runs reported yet."
              : "Run stats are off, so no runs are recorded."
            : "Couldn't load runs.",
        }),
      );
    for (const d of played)
      runs.append(
        h(
          "div",
          { class: "row" },
          h(
            "span",
            {},
            `${d.won ? "Won" : "Lost"} · ${d.map}`,
            h("small", {
              textContent: `${d.character} · ${d.kills} kills · ${Math.round(d.seconds / 60)} min`,
            }),
          ),
        ),
      );
  };
  const data = h(
    "section",
    {},
    h("h3", { textContent: "Your data" }),
    recent,
    h(
      "div",
      { class: "pair" },
      act("Download my data", async () =>
        download({
          choices: preferences,
          callsign,
          saves: await (await client()).query(api.game.history, {}),
          reports: await records(true),
        }),
      ),
      admin && act("Developer dashboard", openDashboard),
    ),
  );

  const account = h(
    "section",
    {},
    h("h3", { textContent: "Account" }),
    h(
      "div",
      { class: "pair" },
      act("Manage account", showProfile),
      act("Sign out", async () => {
        dropStored(linkedKey);
        await clerk!.signOut();
        location.replace(location.pathname);
      }),
    ),
    pending &&
      h("small", {
        textContent:
          "Signing out now leaves unsynced progress in this browser until your next sign-in.",
      }),
    armed(
      "Erase cloud data",
      "Press again to erase everything",
      async () => {
        if (sending) throw Error("busy");
        await (
          await client()
        ).mutation(api.game.eraseMine, { expected: owner });
        pending = undefined;
        for (const id of await keys().catch(() => []))
          if (typeof id === "string" && id.startsWith("df:" + owner + ":"))
            await del(id);
        dropStored(linkedKey);
        location.replace(location.pathname);
      },
      "danger",
    ),
    h("small", {
      textContent:
        "Erasing removes cloud saves, reports and your leaderboard entry. Your sign-in and this device's guest save stay.",
    }),
  );

  const u = clerk!.user!;
  const avatar = h("img", { src: u.imageUrl, alt: "", width: 40, height: 40 });
  render(
    "Account",
    "account",
    h(
      "div",
      { class: "who" },
      avatar,
      h(
        "span",
        {},
        u.fullName || u.username || who(),
        h("small", { textContent: who() }),
      ),
    ),
    cloud,
    privacy,
    data,
    account,
  );
}

const statusLine = h("p", { role: "status" });
let syncedAt: number | undefined;
/** Repainted in place when a save uploads, so an open list or switch isn't thrown away. */
function paintStatus() {
  const [tone, text] = !active
    ? ["idle", "Not syncing. You're playing the guest save on this device."]
    : conflict
      ? ["warn", "Another device saved newer progress. Choose one below."]
      : pending || sending
        ? [
            "busy",
            navigator.onLine
              ? "Saving…"
              : "Offline. Saves upload when you reconnect.",
          ]
        : [
            "ok",
            syncedAt ? "Synced · last saved " + stamp(syncedAt) : "Synced",
          ];
  statusLine.className = "status " + tone;
  statusLine.textContent = text;
}

function showProfile() {
  const slot = h("div", { class: "clerk" });
  render(
    "Manage account",
    "profile",
    act("← Back to Account", showAccount, "quiet back"),
    slot,
  );
  mounted = { node: slot, kind: "userProfile" };
  clerk!.mountUserProfile(slot, {
    routing: "hash",
    getContainer: () => panel,
  } as UserProfileProps);
}

async function openDashboard() {
  const { dashboard } = await import("./dashboard");
  const jwt = await clerk!.session?.getToken({ skipCache: true });
  if (!jwt || clerk!.user?.id !== owner) return;
  const db = new ConvexHttpClient(url);
  db.setAuth(jwt);
  const rows = await db.query(api.game.dashboard, {}).catch(() => null);
  const out = h("div", { class: "dashboard" });
  render(
    "Developer dashboard",
    "dashboard",
    act("← Back to Account", showAccount, "quiet back"),
    out,
  );
  if (rows) dashboard(out, rows);
  else
    out.append(
      h("p", {
        textContent:
          "The dashboard needs a two-factor sign-in from the last 30 minutes.",
      }),
    );
}

function download(data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  a.download = "dead-frequency.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function records(all = false) {
  const db = await client();
  const rows = [];
  let cursor: string | null = null;
  do {
    const result: FunctionReturnType<typeof api.game.records> = await db.query(
      api.game.records,
      {
        paginationOpts: { cursor, numItems: 100 },
      },
    );
    rows.push(...result.page);
    cursor = result.isDone ? null : result.continueCursor;
  } while (all && cursor);
  return rows;
}

// ---------------------------------------------------------------- entry points

/** The Account button. Sign-in when signed out, settings when signed in. */
export async function open(game: Hooks) {
  hooks = game;
  if (!key || !url) {
    render(
      "Account",
      "message",
      h("p", {
        class: "lede",
        textContent:
          "Cloud saves aren't available in this build. Your progress is saved in this browser.",
      }),
    );
    return;
  }
  render(
    "Account",
    "loading",
    h("p", { class: "lede", textContent: "Connecting…" }),
  );
  try {
    const c = await start();
    if (!panel.open) return;
    if (!c.user) return showSignIn();
    if (!active) return await signedIn();
    view = "account";
    await showAccount();
  } catch {
    unreachable();
  }
}
function unreachable() {
  if (panel.open)
    render(
      "Account",
      "message",
      h("p", {
        class: "lede",
        textContent:
          "Couldn't reach the cloud. Your guest save is safe on this device.",
      }),
      act("Try again", () => open(hooks), "primary"),
    );
}

/**
 * On a device that linked a cloud save before: link again at the menu without a dialog. Whatever it can't
 * settle on its own (unsynced copies from another visit) waits, with a notice, for the player to open Account.
 */
export async function resume(game: Hooks) {
  hooks = game;
  if (active || !key || !url) return;
  const c = await start();
  if (!c.user) {
    dropStored(linkedKey);
    hooks.notice(
      "You're signed out, so this is your guest save. Open Account to sign back in.",
    );
    return;
  }
  if (active || panel.open || !hooks.idle()) return;
  owner ||= c.user.id;
  if (owner !== c.user.id) return;
  const state = await loadState();
  const remote = state.save;
  const drafts = await otherDrafts();
  if (active || panel.open) return;
  const base = remote?.revision ?? 0;
  if (drafts.length === 1 && drafts[0].draft.base === base) {
    if (use(drafts[0].draft.payload, true, base)) {
      await del(drafts[0].id).catch(() => {});
      hooks.notice("Recovered progress that hadn't uploaded last time.");
    }
  } else if (drafts.length) {
    hooks.status("conflict");
    hooks.notice("Found progress that didn't upload. Open Account to keep it.");
  } else if (remote) use(remote.payload, false, base);
  else use(guest(), true, 0);
}

export const leaderboard = {
  callsign: () => (active ? callsign : undefined),
  join: async () => {
    callsign = await (
      await client()
    ).mutation(api.game.setRanking, { expected: owner, enabled: true });
    return callsign;
  },
};
