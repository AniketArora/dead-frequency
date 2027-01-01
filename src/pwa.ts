// The deployed game installs an offline service worker (public/sw.js) and loads Vercel Web Analytics.
// Neither runs in development or on a local address: add `?sw=1` to test the worker on a local production build,
// or `?sw=0` to remove it anywhere.

declare global {
  interface Window {
    va?: (...args: unknown[]) => void;
    vaq?: unknown[][];
  }
}

const HOUR = 3_600_000;
const local = /^(localhost|127\.|0\.0\.0\.0$|\[::1?\]$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/.test(location.hostname);
const flag = new URLSearchParams(location.search).get("sw");

/** Registers the worker, and hands over to a waiting one built for this page. */
async function register(): Promise<void> {
  const reg = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => undefined);
  if (!reg) return;
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src^="/assets/"]');
  const entry = script && new URL(script.src).pathname;
  // A worker for this exact build may take over at once. One for another build waits for the old pages to close.
  const adopt = (worker: ServiceWorker | null) => worker && entry && worker.postMessage({ type: "activate-if", entry });
  const follow = (worker: ServiceWorker | null) =>
    worker?.addEventListener("statechange", () => worker.state === "installed" && adopt(worker));
  adopt(reg.waiting);
  follow(reg.installing);
  reg.addEventListener("updatefound", () => follow(reg.installing));
  // An installed game can stay open for days. Look for a new deploy when it comes back to the front.
  let checked = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Date.now() - checked < HOUR) return;
    checked = Date.now();
    reg.update().catch(() => undefined);
  });
}

/** Removes the worker and everything it stored. */
async function unregister(): Promise<void> {
  for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.unregister();
  for (const name of await caches.keys()) if (name.startsWith("df-")) await caches.delete(name);
}

/** Cookie-free, aggregate page views. The game's own telemetry stays opt-in and separate. */
function analytics(): void {
  if (!navigator.onLine) return;
  window.va ??= (...args: unknown[]) => void (window.vaq ??= []).push(args);
  const script = document.createElement("script");
  script.defer = true;
  script.src = "/_vercel/insights/script.js";
  document.head.append(script);
}

if (import.meta.env.PROD) {
  if ("serviceWorker" in navigator) {
    if (flag === "0") void unregister();
    else if (!local || flag === "1") {
      if (document.readyState === "complete") void register();
      else addEventListener("load", () => void register(), { once: true });
    }
  }
  if (!local) analytics();
}

export {};
