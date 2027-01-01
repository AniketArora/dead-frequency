// Keeps Dead Frequency playable offline after one visit. scripts/vite-pwa.ts fills in BUILD for each build.
//
// - Pages: network first, so every online visit runs the newest deploy. Offline, or when the network stalls,
//   this build's own index.html, whose chunks were all stored alongside it at install.
// - /assets/*: cache first. Vite puts a content hash in these names, so a file never changes.
// - Game files (models, textures, portraits, music, title art, icons): cache first, stored under the content hash
//   this build expects. A file is only stored when its bytes hash to that value, and a new worker drops the ones
//   whose hash changed.
// - Anything else, anything cross-origin (Clerk, Convex), /_vercel/* and every non-GET request goes straight to
//   the network.
//
// Updates: a new worker waits while a page of the old build is open. A page of the new build asks it to take over,
// because their entry chunks match. Until then the old worker sees that the network serves another build's page,
// and stops trusting its stored game files.

const BUILD = /*DF_BUILD*/ { id: "dev", entry: "", assets: [], files: {} } /*DF_BUILD_END*/;

const SHELL = "df-shell-" + BUILD.id;
const FILES = "df-files";
const META = "df-meta";
/** Stored with the shell, so the title screen opens offline. Bigger files are kept once the game asks for them. */
const EARLY = ["/transmission.webp", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png", "/icons/apple-touch-icon.png"];
/** How long a page may take before the stored one is shown instead. */
const PATIENCE = 6000;
const loose = { ignoreVary: true };

const fileKey = (path, rev) => `${path}?rev=${rev}`;
const usable = (res) => res && res.status === 200 && res.type === "basic";

self.addEventListener("install", (event) => event.waitUntil(install()));
self.addEventListener("activate", (event) => event.waitUntil(activate()));
self.addEventListener("message", (event) => {
  if (event.data?.type === "activate-if" && BUILD.entry && event.data.entry === BUILD.entry) self.skipWaiting();
});

async function install() {
  const shell = await caches.open(SHELL);
  // Chunks a previous build shares with this one are copied, not downloaded again. Any failure fails the install,
  // and the browser tries again on a later visit.
  await Promise.all(BUILD.assets.map(async (url) => {
    if (await shell.match(url, loose)) return;
    const res = (await caches.match(url, loose)) ?? (await fetch(url));
    if (!usable(res)) throw new Error(`${url}: ${res.status}`);
    await shell.put(url, res);
  }));
  await Promise.all(EARLY.filter((path) => BUILD.files[path]).map(async (path) => {
    const res = await fetch(path, { cache: "no-cache" });
    if (!(await keep(path, res))) throw new Error(`${path} does not belong to build ${BUILD.id}`);
  }));
  // The page goes in last, so a shell with a page always holds every chunk it needs.
  const page = await fetch("/", { cache: "no-cache" });
  if (!usable(page) || !(await page.clone().text()).includes(BUILD.entry)) throw new Error(`/ does not belong to build ${BUILD.id}`);
  await shell.put("/", page);
}

async function activate() {
  const meta = await caches.open(META);
  const before = await (await meta.match("/active"))?.text();
  // The previous build's shell stays one more round, for pages of it that are still open and load chunks late.
  const keep = new Set([SHELL, "df-shell-" + before, FILES, META]);
  await Promise.all((await caches.keys()).filter((name) => name.startsWith("df-") && !keep.has(name)).map((name) => caches.delete(name)));
  const files = await caches.open(FILES);
  await Promise.all((await files.keys()).map((req) => {
    const url = new URL(req.url);
    return BUILD.files[url.pathname] === url.searchParams.get("rev") ? undefined : files.delete(req);
  }));
  await meta.put("/active", new Response(BUILD.id));
  await self.registration.navigationPreload?.enable();
  await self.clients.claim();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/_vercel/")) return;
  if (request.mode === "navigate") return event.respondWith(navigate(event, url));
  if (url.pathname.startsWith("/assets/")) return event.respondWith(hashed(event, request));
  const rev = BUILD.files[url.pathname];
  if (rev) return event.respondWith(file(event, request, url.pathname, rev));
});

async function navigate(event, url) {
  const home = url.pathname === "/" || url.pathname === "/index.html";
  const stored = async () => (home ? caches.match("/", { cacheName: SHELL, ...loose }) : undefined);
  const network = (async () => (await event.preloadResponse) || fetch(event.request))();
  network.catch(() => undefined);
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE, null));
  try {
    const res = await Promise.race([network, late]);
    if (res) {
      if (home && res.ok) event.waitUntil(watch(res.clone()));
      if (!home || res.status < 500) return res;
    }
    // The network is slow or failing. This build's page is better than nothing, and it matches its stored chunks.
    return (await stored()) ?? res ?? (await network);
  } catch {
    return (await stored()) ?? Response.error();
  }
}

/** Whether the network now serves a page this worker was not built for. Then its stored game files may be stale. */
let stale;
const isStale = () => (stale ??= caches.open(META).then((meta) => meta.match("/stale")).then(async (res) => (await res?.text()) === BUILD.id));
async function watch(page) {
  if (!BUILD.entry || !(page.headers.get("content-type") || "").includes("html")) return;
  const foreign = !(await page.text()).includes(BUILD.entry);
  stale = Promise.resolve(foreign);
  const meta = await caches.open(META);
  if (foreign) {
    await meta.put("/stale", new Response(BUILD.id));
    await self.registration.update().catch(() => undefined);
  } else await meta.delete("/stale");
}

async function hashed(event, request) {
  const hit = await caches.match(request, loose);
  if (hit) return hit;
  const res = await fetch(request);
  if (usable(res)) {
    const copy = res.clone();
    event.waitUntil(caches.open(SHELL).then((shell) => shell.put(request, copy)));
  }
  return res;
}

async function file(event, request, path, rev) {
  const range = request.headers.get("range");
  const stored = await caches.open(FILES).then((files) => files.match(fileKey(path, rev), loose));
  if (stored && !(await isStale())) return range ? slice(stored, range) : stored;
  let res;
  try {
    res = await fetch(request);
  } catch (error) {
    if (stored) return range ? slice(stored, range) : stored;
    throw error;
  }
  // Media elements ask for ranges. Those pass through, and the whole file is fetched once on the side.
  if (range) event.waitUntil(fill(path));
  else if (usable(res)) event.waitUntil(keep(path, res.clone()));
  return res;
}

/** One download of the whole file, however many ranges the media element asks for meanwhile. */
const filling = new Map();
function fill(path) {
  if (!filling.has(path)) filling.set(path, fetch(path).then((whole) => keep(path, whole)).catch(() => false).finally(() => filling.delete(path)));
  return filling.get(path);
}

/** Stores a game file only if its bytes are the ones this build shipped. Answers whether it did. */
async function keep(path, res) {
  if (!usable(res)) return false;
  const bytes = await res.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  const rev = BUILD.files[path];
  if (!rev || !hex.startsWith(rev)) return false;
  // Only the type is copied. The network's length and encoding describe the compressed transfer, not these bytes.
  const type = res.headers.get("content-type");
  await (await caches.open(FILES)).put(fileKey(path, rev), new Response(bytes, { headers: type ? { "content-type": type } : {} }));
  return true;
}

/** Answers a `Range` request from a whole stored file. */
async function slice(res, header) {
  const body = await res.blob();
  const size = body.size;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  // Several ranges, or a header we do not understand: the whole file is a valid answer.
  if (!match || (match[1] === "" && match[2] === "")) return new Response(body, { headers: res.headers });
  let start, end;
  if (match[1] === "") [start, end] = [Math.max(0, size - Number(match[2])), size - 1];
  else [start, end] = [Number(match[1]), match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1)];
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  const part = body.slice(start, end + 1);
  return new Response(part, {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "content-type": res.headers.get("content-type") || "application/octet-stream",
      "content-range": `bytes ${start}-${end}/${size}`,
      "content-length": String(part.size),
      "accept-ranges": "bytes",
    },
  });
}
