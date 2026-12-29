// Service worker minimal pour un mode hors-ligne en lecture seule.
//
// Portée volontairement restreinte : on ne fait QUE mettre en cache les
// réponses déjà vues en ligne pour pouvoir les rejouer hors-ligne. Aucune
// écriture différée, aucune synchronisation — l'édition hors-ligne n'est
// pas gérée (prévue dans une itération future).
//
// Bumper les suffixes de version ci-dessous invalide proprement les anciens
// caches (voir le handler 'activate').
const STATIC_CACHE = 'idee-static-v1'
const RUNTIME_CACHE = 'idee-runtime-v1'
// Dernier accueil reçu (`/app`). Le nom contient « runtime » : `PwaUpdater`
// vide ces caches-là avant de recharger dans une nouvelle version.
const SHELL_CACHE = 'idee-runtime-shell-v1'
const CURRENT_CACHES = [STATIC_CACHE, RUNTIME_CACHE, SHELL_CACHE]

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !CURRENT_CACHES.includes(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

function isApiRoute(url) {
  return url.origin === self.location.origin && url.pathname.startsWith('/api/')
}

function isStaticAsset(url) {
  // /fonts/ : URL versionnée par empreinte (?v=…), donc immuable elle aussi.
  return url.origin === self.location.origin && (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/fonts/'))
}

function isSupabaseRequest(url) {
  return /\.supabase\.co$/.test(url.hostname)
}

function isFontOrIconCdn(url) {
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'cdn.jsdelivr.net'
}

// Immuable (assets hashés, fonts/icônes CDN versionnées) : on sert direct
// depuis le cache si présent, sinon on va chercher et on met en réserve.
//
// `response.ok` seul ne suffit pas : une feuille de style ou une police
// chargée depuis un autre domaine via <link> part en mode `no-cors`, et sa
// réponse est donc *opaque* — status 0, `ok` à false — même quand le serveur
// répond parfaitement. Les CSS des icônes Tabler et de Google Fonts
// n'entraient donc JAMAIS en cache. Hors-ligne, ces deux <link> bloquants
// pendaient ~12 s avant d'échouer : c'était là, et pas dans les données, que
// se jouait la lenteur du démarrage hors-ligne.
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone())
  return response
}

// Délai au-delà duquel on préfère servir la version en cache plutôt que
// continuer d'attendre le réseau. `navigator.onLine` ment régulièrement (wifi
// capté mais sans accès, portail captif, réseau mobile qui ne répond pas) :
// sans ce garde-fou, chaque requête attend son propre échec, et l'app entière
// se traîne alors qu'elle a tout ce qu'il lui faut en cache.
const NETWORK_TIMEOUT_MS = 2500

// Contenu vivant (pages, données Supabase) : toujours essayer le réseau
// d'abord pour rester à jour ; ne retomber sur le cache qu'hors-ligne ou
// quand le réseau tarde trop.
async function networkFirst(request, cacheName, timeoutMs = NETWORK_TIMEOUT_MS) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)

  // Hors-ligne déclaré : inutile d'attendre l'échec, on sert le cache tout de
  // suite. C'est ce qui rendait le démarrage hors-ligne interminable.
  if (cached && self.navigator && self.navigator.onLine === false) return cached

  const network = fetch(request).then(response => {
    if (response && response.ok) cache.put(request, response.clone())
    return response
  })

  // Rien en cache : on n'a pas le choix, on attend vraiment le réseau.
  if (!cached) return network

  // Sinon on rend la main au cache si le réseau échoue ou traîne — la requête
  // continue en arrière-plan et rafraîchit le cache pour la fois suivante.
  const fallback = network.catch(() => cached)
  if (!timeoutMs) return fallback
  return Promise.race([
    fallback,
    new Promise(resolve => setTimeout(() => resolve(cached), timeoutMs)),
  ])
}

// Accueil (`/app`) : on affiche tout de suite le dernier reçu et on le
// renouvelle en arrière-plan pour la fois suivante. Il ne contient que les
// métadonnées des pages, jamais leur texte, et l'app les resynchronise dès
// son montage (`syncFromServer` dans App.tsx).
function serveShell(event) {
  const { request } = event
  const network = fetch(request)
  event.waitUntil(network.then(response => storeShell(request, response.clone(), response)).catch(() => {}))
  event.respondWith((async () => {
    const cached = await (await caches.open(SHELL_CACHE)).match(request)
    return cached || network
  })())
}

async function storeShell(request, copy, response) {
  const cache = await caches.open(SHELL_CACHE)
  // Session expirée : le serveur renvoie vers /login.
  if (response.type === 'opaqueredirect' || response.redirected) { await cache.delete(request); return }
  if (!response.ok) return
  // La page est envoyée en flux : une erreur côté serveur arrive avec un
  // statut 200. On ne garde qu'un accueil complet, liste des pages comprise.
  const html = await copy.text()
  if (!html.includes('initialPages') || !html.includes('</html>')) return
  await cache.put(request, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return

  let url
  try { url = new URL(request.url) } catch { return }
  if (!url.protocol.startsWith('http')) return

  // Jamais intercepté : routes API internes (dont /api/build-id, qui doit
  // toujours refléter le déploiement réellement en ligne pour PwaUpdater).
  if (isApiRoute(url)) return

  if (isStaticAsset(url) || isFontOrIconCdn(url)) {
    event.respondWith(cacheFirst(request, STATIC_CACHE))
    return
  }

  if (request.mode === 'navigate' && url.origin === self.location.origin && url.pathname === '/app' && !url.search) {
    serveShell(event)
    return
  }

  // Données : le cache ne sert que si le réseau échoue, jamais parce qu'il
  // tarde. Une note périmée ouverte à l'édition écraserait la version à jour.
  if (isSupabaseRequest(url)) {
    event.respondWith(networkFirst(request, RUNTIME_CACHE, 0))
    return
  }

  if (request.mode === 'navigate' || url.origin === self.location.origin) {
    event.respondWith(networkFirst(request, RUNTIME_CACHE))
    return
  }

  // Tout le reste (Unsplash à la demande, etc.) : comportement par défaut.
})
