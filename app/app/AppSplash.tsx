'use client'
import { useEffect, useState } from 'react'

// Ouverture de l'app sur mobile : ondes pendant l'attente, iris à l'arrivée.
//
// Rendue par le layout du segment `/app`, donc présente dans le HTML initial :
// elle est peinte avant que le bundle ne s'exécute, ce qui est toute sa raison
// d'être. Et parce qu'elle vit dans le layout, elle ne se démonte pas quand le
// composant serveur de la page se résout — pas de couture entre l'écran
// d'attente et l'app.
//
// Le tout en CSS (voir `globals.css`, section « Ouverture de l'app ») : ce
// composant ne fait que basculer une classe.

// Durée minimale d'affichage. Sans elle, un démarrage à chaud fait clignoter
// l'écran rouge un dixième de seconde — pire que pas d'ouverture du tout.
const MIN_MS = 450
// Durée de l'iris, à garder synchronisée avec `--splash-out` dans globals.css.
const OUT_MS = 620
// Au-delà, le chargement est anormalement long (réseau coupé, erreur) :
// l'écran le dit et propose de recharger, au lieu de rester muet ou de
// découvrir une app qui n'est pas prête.
const SLOW_MS = 8000

export default function AppSplash() {
  const [phase, setPhase] = useState<'loading' | 'out' | 'done'>('loading')
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const shownAt = Date.now()
    let started = false
    let outTimer: ReturnType<typeof setTimeout>
    let waitTimer: ReturnType<typeof setTimeout>

    function finish() {
      if (started) return
      started = true
      waitTimer = setTimeout(() => {
        setPhase('out')
        // Le fond du document repasse au fond de l'app en fondu, sur la durée
        // de l'iris : basculer d'un coup faisait apparaître la bande du bas,
        // rouge ou claire selon le moment.
        document.documentElement.classList.add('splash-closing')
        // `theme-color` quitte l'accent avec lui (voir app/app/layout.tsx).
        const bg = getComputedStyle(document.documentElement).getPropertyValue('--app-bg').trim()
        if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
        outTimer = setTimeout(() => {
          setPhase('done')
          document.documentElement.classList.remove('splash-up', 'splash-closing')
        }, OUT_MS)
      }, Math.max(0, MIN_MS - (Date.now() - shownAt)))
    }

    // L'app peut avoir signalé sa disponibilité avant que cet effet ne tourne
    // (au montage initial l'ordre est garanti, mais pas après un remontage) :
    // on lit donc aussi le drapeau, pas seulement l'événement.
    if ((window as any).__ideeReady) finish()
    window.addEventListener('idee:ready', finish)
    const safety = setTimeout(() => { if (!started) setSlow(true) }, SLOW_MS)

    return () => {
      window.removeEventListener('idee:ready', finish)
      clearTimeout(safety); clearTimeout(waitTimer); clearTimeout(outTimer)
      document.documentElement.classList.remove('splash-up', 'splash-closing')
    }
  }, [])

  if (phase === 'done') return null

  return (
    <div className={`app-splash${phase === 'out' ? ' is-out' : ''}`} role="status" aria-label="Chargement d'Idée">
      {phase === 'loading' && (
        <>
          <span className="app-splash-ring" />
          <span className="app-splash-ring r2" />
          <span className="app-splash-ring r3" />
        </>
      )}
      <span className="app-splash-mark" />
      {phase === 'loading' && (slow ? (
        <div className="app-splash-slow">
          <p>Le chargement prend plus de temps que prévu. Vérifie ta connexion.</p>
          <button type="button" onClick={() => window.location.reload()}>Recharger</button>
        </div>
      ) : (
        <span className="app-splash-bar" aria-hidden />
      ))}
    </div>
  )
}
