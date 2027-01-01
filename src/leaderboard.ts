import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import "./account.css";

/**
 * The top 10. Joining is offered here, where the scores are, rather than buried in Account:
 * signed out it offers sign-in, signed in it adds the player in one press.
 * `callsign` is undefined without a cloud save, null when not listed.
 */
export async function showLeaderboard(options: {
  account: () => void;
  callsign?: string | null;
  join?: () => Promise<string | null>;
}) {
  let callsign = options.callsign;
  const panel = document.createElement("dialog");
  panel.className = "account rankings";
  panel.setAttribute("aria-labelledby", "ranking-title");
  panel.innerHTML = `<header><h2 id="ranking-title">Kill leaderboard</h2><button class="close" aria-label="Close">✕</button></header>
    <div class="body">
      <p class="lede">Top 10 by lifetime kills in cloud saves.</p>
      <section aria-live="polite">Loading scores…</section>
      <div class="cta"></div>
    </div>`;
  panel.onclose = () => panel.remove();
  panel.querySelector<HTMLButtonElement>(".close")!.onclick = () =>
    panel.close();
  const cta = panel.querySelector<HTMLElement>(".cta")!;
  const list = panel.querySelector("section")!;
  const button = (label: string, action: () => unknown, name = "") => {
    const b = document.createElement("button");
    b.textContent = label;
    b.className = ("btn " + name).trim();
    b.onclick = async () => {
      b.disabled = true;
      try {
        await action();
      } catch {
        note("Couldn't join. Check your connection and try again.");
      } finally {
        b.disabled = false;
      }
    };
    return b;
  };
  const note = (text: string) => {
    const p = document.createElement("small");
    p.textContent = text;
    cta.append(p);
  };
  function paintCta() {
    cta.replaceChildren();
    if (callsign === undefined) {
      cta.append(
        button(
          "Sign in to join",
          () => {
            panel.close();
            options.account();
          },
          "primary",
        ),
      );
      note(
        "Scores come from cloud saves. Only a generated callsign and your kill total are shown.",
      );
    } else if (callsign === null && options.join) {
      const join = options.join;
      cta.append(
        button(
          "Add me to the leaderboard",
          async () => {
            callsign = await join();
            paintCta();
            void load();
          },
          "primary",
        ),
      );
      note(
        "You'll appear under a generated callsign with your lifetime kills. Leave any time in Account.",
      );
    } else if (callsign) {
      const p = document.createElement("p");
      p.textContent = `You're listed as ${callsign}.`;
      cta.append(p);
      note("Leave the leaderboard under Account → Privacy.");
    }
  }
  paintCta();
  document.body.append(panel);
  panel.showModal();
  const url = import.meta.env.VITE_CONVEX_URL;
  if (!url) {
    list.textContent = "Cloud rankings are unavailable in this build.";
    cta.replaceChildren();
    return;
  }
  async function load() {
    try {
      const rows = await new ConvexHttpClient(url).query(
        api.game.leaderboard,
        {},
      );
      list.textContent = rows.length
        ? ""
        : callsign
          ? "No scores yet. Your first kill puts you on the board."
          : "No scores yet. Join and earn your first kill to appear here.";
      for (const [i, row] of rows.entries()) {
        const entry = document.createElement("div");
        const score = document.createElement("strong");
        score.textContent = row.kills.toLocaleString();
        entry.append(i + 1 + ".  " + row.callsign, score);
        if (row.callsign === callsign) entry.className = "mine";
        list.append(entry);
      }
    } catch {
      list.textContent =
        "Couldn’t load scores. Reopen the leaderboard to retry.";
    }
  }
  await load();
}
