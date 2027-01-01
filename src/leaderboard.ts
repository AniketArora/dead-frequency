import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import "./account.css";

export async function showLeaderboard(account: () => void) {
  const panel = document.createElement("dialog");
  panel.className = "account rankings";
  panel.setAttribute("aria-label", "Kill leaderboard");
  panel.innerHTML = `<h2>Kill leaderboard</h2>
    <p>Top 10 · Lifetime kills in player-reported cloud saves</p>
    <section aria-live="polite">Loading scores…</section>
    <button id="ranking-account">Join or leave in Account & privacy</button>
    <button id="ranking-close">Close</button>`;
  panel.onclose = () => panel.remove();
  panel.querySelector<HTMLButtonElement>("#ranking-close")!.onclick = () =>
    panel.close();
  panel.querySelector<HTMLButtonElement>("#ranking-account")!.onclick = () => {
    panel.close();
    account();
  };
  document.body.append(panel);
  panel.showModal();
  const list = panel.querySelector("section")!;
  const url = import.meta.env.VITE_CONVEX_URL;
  if (!url) {
    list.textContent = "Cloud rankings are unavailable in this build.";
    return;
  }
  try {
    const rows = await new ConvexHttpClient(url).query(
      api.game.leaderboard,
      {},
    );
    list.textContent = rows.length
      ? ""
      : "No scores yet. Join and earn your first kill to appear here.";
    for (const [i, row] of rows.entries()) {
      const entry = document.createElement("div");
      const score = document.createElement("strong");
      score.textContent = row.kills.toLocaleString();
      entry.append(i + 1 + ".  " + row.callsign, score);
      list.append(entry);
    }
  } catch {
    list.textContent = "Couldn’t load scores. Reopen the leaderboard to retry.";
  }
}
