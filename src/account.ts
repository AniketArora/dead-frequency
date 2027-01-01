import type { FunctionReturnType } from "convex/server";
import { Clerk } from "@clerk/clerk-js";
import { ConvexHttpClient } from "convex/browser";
import { get, set, del, keys } from "idb-keyval";
import { api } from "../convex/_generated/api";
import { attach, snapshot } from "./profile-store";
import { defaultSave, type SaveData } from "./save";
import { choices, connect, reportError, reset, type Sample } from "./metrics";
import "./account.css";

const panel = document.createElement("dialog");
panel.className = "account";
document.body.append(panel);
const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
  url = import.meta.env.VITE_CONVEX_URL;
let clerk: Clerk, ready: Promise<void> | undefined;
let owner = "",
  active = false,
  revision = 0,
  conflict = false,
  sending = false;
let notice: (message: string) => void;
const session = crypto.randomUUID();
const build = import.meta.env.VITE_BUILD_ID || "development";
type Draft = { base: number; token: string; payload: string };
let pending: Draft | undefined;
const draftKey = () => "df:" + owner + ":" + session;
async function client() {
  const user = clerk.user;
  if (!user || user.id !== owner) throw Error("Account changed");
  const jwt = await clerk.session?.getToken({ template: "convex" });
  if (!jwt || clerk.user?.id !== owner) throw Error("Sign in again");
  const db = new ConvexHttpClient(url);
  db.setAuth(jwt);
  return db;
}
function persist(draft: Draft) {
  void set(draftKey(), draft).catch(() =>
    notice("Offline recovery unavailable. Keep this tab open until synced."),
  );
}
function queue(payload: string) {
  pending = { base: revision, token: crypto.randomUUID(), payload };
  persist(pending);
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
      notice("Cloud save changed. Open Account to resolve the conflict.");
    } else {
      revision = next;
      if (pending === draft) {
        pending = undefined;
        await del(draftKey());
      } else {
        pending.base = next;
        persist(pending);
      }
    }
  } catch {
    notice("Save pending. Check connection, account and storage.");
  } finally {
    sending = false;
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
function line(message: string) {
  const p = document.createElement("p");
  p.textContent = message;
  panel.append(p);
  return p;
}
function button(label: string, action: () => unknown) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = async () => {
    b.disabled = true;
    try {
      await action();
    } catch {
      line(
        "Could not complete this action. Check your connection and sign-in.",
      );
    } finally {
      b.disabled = false;
    }
  };
  panel.append(b);
  return b;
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
      { paginationOpts: { cursor, numItems: 100 } },
    );
    rows.push(...result.page);
    cursor = result.isDone ? null : result.continueCursor;
  } while (all && cursor);
  return rows;
}
export async function open(
  save: SaveData,
  refresh: () => void,
  show: (message: string) => void,
) {
  notice = show;
  panel.innerHTML = "<h2>Account & privacy</h2>";
  if (!panel.open) panel.showModal();
  button("Close", () => panel.close());
  if (!key || !url) {
    line("Guest mode · Cloud saves are unavailable in this build.");
    return;
  }
  const status = line("Connecting…");
  try {
    clerk ??= new Clerk(key);
    await (ready ??= clerk.load());
    if (!panel.open) return;
    if (!clerk.user && active) {
      line(
        "Signed out. Cloud uploads stopped. Reload to return to guest mode.",
      );
      return;
    }
    if (!clerk.user) {
      status.textContent =
        "Play as a guest or sign in to use cloud saves. Analytics are optional.";
      button("Sign in or create account", () =>
        clerk.redirectToSignIn({
          redirectUrl: location.origin + location.pathname + "?account=1",
        }),
      );
      return;
    }
    if (owner && owner !== clerk.user.id) {
      line("Account changed. Reload before switching profiles.");
      return;
    }
    owner = clerk.user.id;
    const db = await client();
    const state = await db.query(api.game.load, {});
    if (!panel.open || state.owner !== owner || clerk.user?.id !== owner)
      return;
    const preferences = { device: false, ...state.choices };
    if (active) Object.assign(choices, preferences);
    const remote = state.save;
    const base = remote?.revision ?? 0;
    if (active && base !== revision && !sending) conflict = true;
    status.textContent =
      (clerk.user.primaryEmailAddress?.emailAddress ?? "Signed in") +
      " · " +
      (active
        ? conflict
          ? "Conflict"
          : pending
            ? "Sync pending"
            : "Synced revision " + revision
        : "Playing as guest");
    function use(payload: string, write: boolean) {
      if (!panel.open || owner !== clerk.user?.id) return;
      if (sending) {
        line("Sync in progress. Try again when it finishes.");
        return;
      }
      if (
        active &&
        pending &&
        !confirm("Replace unsynced progress in this tab?")
      )
        return;
      attach(payload, queue);
      revision = base;
      active = true;
      reset();
      Object.assign(choices, preferences);
      connect(send);
      conflict = false;
      pending = undefined;
      void del(draftKey()).catch(() => {});
      if (write) queue(payload);
      try {
        localStorage.setItem("df-cloud-menu", "yes");
      } catch {}
      refresh();
      panel.close();
      notice(write ? "Saving to cloud…" : "Cloud profile loaded.");
    }
    if (remote && (!active || base !== revision || conflict)) {
      const data = JSON.parse(remote.payload).save;
      button(
        "Load cloud · " + data.runs + " runs · " + data.silver + " silver",
        () => use(remote.payload, false),
      );
    }
    if (!active && remote) {
      button("Replace cloud with guest · " + save.runs + " runs", () => {
        if (confirm("Replace current cloud progress with this guest save?"))
          use(JSON.stringify({ ...JSON.parse(snapshot()), save }), true);
      });
    }
    if (!active && !remote) {
      button("Start new cloud profile", () =>
        use(
          JSON.stringify({ version: 1, save: defaultSave(), run: null }),
          true,
        ),
      );
      button("Copy guest progress · " + save.runs + " runs", () =>
        use(JSON.stringify({ ...JSON.parse(snapshot()), save }), true),
      );
    }
    if (conflict && pending)
      button("Keep this tab instead", () => {
        if (confirm("Replace the latest cloud save with this tab?"))
          use(snapshot(), true);
      });
    if (pending) button("Retry sync", flush);
    for (const id of await keys().catch(() => [])) {
      if (
        typeof id !== "string" ||
        !id.startsWith("df:" + owner + ":") ||
        id === draftKey()
      )
        continue;
      const draft = await get<Draft>(id);
      if (!draft) continue;
      button("Recover offline save from revision " + draft.base, () => {
        if (confirm("Replace cloud progress with this offline copy?"))
          use(draft.payload, true);
      });
      button("Discard offline copy", async () => {
        if (confirm("Delete this offline copy?")) {
          await del(id);
          panel.close();
        }
      });
    }
    if (remote)
      button("Recovery snapshots", async () => {
        const rows = await (await client()).query(api.game.history, {});
        for (const row of rows.slice(1))
          button(
            "Restore " + new Date(row._creationTime).toLocaleString(),
            () => {
              if (confirm("Restore this revision?")) use(row.payload, true);
            },
          );
        if (rows.length < 2) line("No earlier revisions yet.");
      });
    let callsign = state.callsign;
    const ranking = line("");
    const updateRanking = () => {
      ranking.textContent = callsign
        ? callsign +
          " · Your cloud kill total is public. Replacing the save changes your score."
        : "Join the public leaderboard with a generated callsign and your lifetime cloud kills.";
    };
    updateRanking();
    const toggle = button(
      callsign ? "Leave leaderboard" : "Join leaderboard",
      async () => {
        callsign = await (
          await client()
        ).mutation(api.game.setRanking, {
          expected: owner,
          enabled: !callsign,
        });
        toggle.textContent = callsign
          ? "Leave leaderboard"
          : "Join leaderboard";
        updateRanking();
      },
    );
    if (!panel.dataset.listening) {
      panel.dataset.listening = "yes";
      window.addEventListener("error", () => reportError("exception"));
      window.addEventListener("unhandledrejection", () =>
        reportError("promise"),
      );
      document.addEventListener(
        "webglcontextlost",
        () => reportError("context"),
        true,
      );
    }
    line(
      "Optional diagnostics for cloud play are tied to this account. Device, performance and error reports expire after 30 days. Run summaries expire after 90 days. Switch off to stop future uploads.",
    );
    const labels = {
      device: "OS, browser, GPU family and renderer once per play session",
      performance:
        "Frame times, graphics settings, device families and scene load",
      gameplay: "Run history, equipment, damage, boss and portal activity",
      errors: "Error categories only, including graphics and asset failures",
    };
    for (const kind of Object.keys(labels) as (keyof typeof choices)[]) {
      const label = document.createElement("label"),
        box = document.createElement("input");
      box.type = "checkbox";
      box.checked = preferences[kind];
      label.append(box, labels[kind]);
      panel.append(label);
      box.onchange = async () => {
        const next = { ...preferences, [kind]: box.checked };
        if (!box.checked) choices[kind] = false;
        reset();
        const inputs = panel.querySelectorAll("input");
        inputs.forEach((i) => (i.disabled = true));
        try {
          await (
            await client()
          ).mutation(api.game.privacy, {
            expected: owner,
            choices: next,
          });
          Object.assign(preferences, next);
          if (active) Object.assign(choices, next);
        } catch {
          box.checked = preferences[kind];
          line("Preference not saved to account. Retry before leaving.");
        } finally {
          inputs.forEach((i) => (i.disabled = false));
        }
      };
    }
    button("Recent runs", async () => {
      const runs = (await records()).filter((r) => r.data.kind === "gameplay");
      if (!runs.length) line("No runs among the last 100 reports.");
      for (const { data: d } of runs)
        if (d.kind === "gameplay")
          line(
            [
              d.character,
              d.map,
              d.won ? "Won" : "Lost",
              d.kills + " kills",
              d.seconds + "s",
            ].join(" · "),
          );
    });
    button("Export cloud data", async () =>
      download({
        choices: preferences,
        callsign,
        saves: await (await client()).query(api.game.history, {}),
        reports: await records(true),
      }),
    );
    if (state.admin)
      button("Developer dashboard", async () => {
        const { dashboard } = await import("./dashboard");
        const jwt = await clerk.session?.getToken({ skipCache: true });
        if (!jwt || clerk.user?.id !== owner) return;
        const admin = new ConvexHttpClient(url);
        admin.setAuth(jwt);
        try {
          dashboard(panel, await admin.query(api.game.dashboard, {}));
        } catch {
          line(
            "Dashboard requires a recent two-factor sign-in and the Convex session audience.",
          );
        }
      });
    button("Manage Clerk account", () => clerk.redirectToUserProfile());
    button("Erase cloud saves and reports", async () => {
      if (
        sending ||
        !confirm(
          "Permanently erase all cloud saves, snapshots and reports? Guest progress stays on this device. Clerk login remains until you delete it in Manage Clerk account.",
        )
      )
        return;
      await (await client()).mutation(api.game.eraseMine, { expected: owner });
      pending = undefined;
      for (const id of await keys().catch(() => []))
        if (typeof id === "string" && id.startsWith("df:" + owner + ":"))
          await del(id);
      try {
        localStorage.removeItem("df-cloud-menu");
      } catch {}
      location.replace(location.pathname);
    });
    button("Sign out", async () => {
      if (
        pending &&
        !confirm("Unsynced progress may remain in this browser. Sign out?")
      )
        return;
      try {
        localStorage.removeItem("df-cloud-menu");
      } catch {}
      await clerk.signOut();
      location.replace(location.pathname);
    });
  } catch {
    ready = undefined;
    status.textContent =
      "Cloud unavailable. Guest saves remain on this device.";
  }
}
