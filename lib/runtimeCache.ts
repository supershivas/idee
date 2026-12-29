// Le cache d'exécution du service worker contient le HTML des visites
// précédentes. Après un déploiement, ce HTML référence les chunks d'un build
// révolu : le servir ramènerait l'app dans la version qu'on cherche justement
// à quitter. Les assets hashés (`/_next/static/`), eux, restent valides et
// gardent leur cache.
export async function clearRuntimeCache() {
  try {
    if (!('caches' in window)) return
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k.includes('runtime')).map(k => caches.delete(k)))
  } catch {}
}
