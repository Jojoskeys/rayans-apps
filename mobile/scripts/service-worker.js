// Rayan's Mobile : service worker (ouverture immédiate, hors ligne, notifications).
// VERSION et FICHIERS (chemin → empreinte SHA-256 du contenu) sont ajoutés en tête par scripts/build.mjs.
//
// Ouverture : pages et fichiers viennent du téléphone, sans attendre le réseau. Une nouvelle version s'installe en
// fond ; seuls les fichiers dont l'empreinte a changé sont téléchargés, les autres sont recopiés de l'ancien cache.
const PREFIXE = "rayans-mobile-";
const CACHE = PREFIXE + VERSION;
const CLE_EMPREINTES = "./__empreintes.json";
/** Pages, scripts et styles : une mise à jour qui ne les a pas tous est abandonnée (et retentée à l'ouverture suivante). */
const ESSENTIELS = Object.keys(FICHIERS).filter((f) => /(\/|\.html|\.js|\.css)$/.test(f));

async function empreinte(reponse) {
  const h = await crypto.subtle.digest("SHA-256", await reponse.arrayBuffer());
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** L'ancien cache et ses empreintes (aucune pour les versions d'avant ce système). */
async function ancienCache() {
  for (const nom of (await caches.keys()).filter((k) => k.startsWith(PREFIXE) && k !== CACHE).reverse()) {
    const cache = await caches.open(nom);
    const r = await cache.match(CLE_EMPREINTES);
    if (r) return { cache, empreintes: await r.json() };
  }
  return null;
}

async function installer() {
  const aDejaUneVersion = (await caches.keys()).some((k) => k.startsWith(PREFIXE) && k !== CACHE);
  const neuf = await caches.open(CACHE);
  const ancien = await ancienCache();
  const obtenir = async (f) => {
    if (ancien && ancien.empreintes[f] === FICHIERS[f]) {
      const r = await ancien.cache.match(f);
      if (r) return neuf.put(f, r);
    }
    const r = await fetch(new Request(f, { cache: "reload" }));
    // Pendant une publication, le serveur peut encore donner l'ancien fichier : on ne garde que le bon.
    if (!r.ok || (await empreinte(r.clone())) !== FICHIERS[f]) throw new Error("fichier pas à jour : " + f);
    await neuf.put(f, r);
  };
  const essentiels = await Promise.allSettled(ESSENTIELS.map(obtenir));
  if (aDejaUneVersion && essentiels.some((x) => x.status === "rejected")) {
    await caches.delete(CACHE);
    throw new Error("mise à jour incomplète, l'ancienne version reste en place");
  }
  // Le reste, fichier par fichier : un échec n'empêche pas l'installation (sinon iOS n'active jamais le service et les
  // notifications ne marchent pas) ; un fichier manquant est pris sur le réseau à la première utilisation.
  const reste = Object.keys(FICHIERS).filter((f) => !ESSENTIELS.includes(f));
  await Promise.allSettled(reste.map(obtenir));
  await neuf.put(CLE_EMPREINTES, new Response(JSON.stringify(FICHIERS), { headers: { "Content-Type": "application/json" } }));
  await self.skipWaiting();
}

self.addEventListener("install", (e) => e.waitUntil(installer()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIXE) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

async function repondre(requete, page) {
  const cache = await caches.open(CACHE);
  const garde = await cache.match(requete, { ignoreSearch: page });
  if (garde) return garde;
  const r = await fetch(requete);
  // Un fichier de l'app absent du cache (installation incomplète) : gardé pour la prochaine fois s'il est le bon.
  const cle = "./" + new URL(requete.url).pathname.slice(new URL("./", self.location.href).pathname.length);
  if (r.ok && !r.redirected && cle in FICHIERS) {
    const copie = r.clone();
    void empreinte(r.clone()).then((h) => (h === FICHIERS[cle] ? cache.put(cle, copie) : undefined)).catch(() => {});
  }
  return r;
}

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // GitHub, ADE… : jamais mis en cache
  e.respondWith(repondre(e.request, e.request.mode === "navigate"));
});

// Notifications envoyées par le veilleur (GitHub Actions) : affichage, et ouverture de l'app au toucher.
self.addEventListener("push", (e) => {
  let m = { title: "Rayan", body: "", url: "./", tag: undefined };
  try { m = { ...m, ...e.data.json() }; } catch { if (e.data) m.body = e.data.text(); }
  e.waitUntil(self.registration.showNotification(m.title, { body: m.body, tag: m.tag, data: { url: m.url }, icon: "icon.png", badge: "icon.png" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => { for (const c of cs) if ("focus" in c) { c.navigate(url); return c.focus(); } return self.clients.openWindow(url); }));
});
