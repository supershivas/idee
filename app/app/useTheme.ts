'use client'
import { useEffect, useState } from 'react'

// Hors de SettingsPanel pour que le panneau puisse être chargé à la demande :
// App a besoin du thème dès le démarrage, pas du panneau.
export type Theme = 'light' | 'dark' | 'system'

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window === 'undefined') return 'system'
    return (localStorage.getItem('idee-theme') as Theme) || 'system'
  })

  useEffect(() => {
    const root = document.documentElement
    const mq = window.matchMedia('(prefers-color-scheme: dark)')

    function apply() {
      const isDark = theme === 'dark' || (theme === 'system' && mq.matches)
      root.classList.toggle('dark', isDark)
      // `theme-color` teinte l'interface du navigateur (barre d'adresse Safari,
      // barre d'état Android). Figée sur la couleur claire, elle restait claire
      // en thème sombre. On la relit depuis `--app-bg` plutôt que d'en
      // recopier la valeur ici : les couleurs restent dans globals.css.
      const bg = getComputedStyle(root).getPropertyValue('--app-bg').trim()
      const meta = document.querySelector('meta[name="theme-color"]')
      // Sauf pendant l'ouverture : elle garde l'accent (voir app/app/layout.tsx).
      if (meta && bg && !root.classList.contains('splash-up')) meta.setAttribute('content', bg)
    }

    apply()
    localStorage.setItem('idee-theme', theme)
    // En mode « système », suivre les bascules jour/nuit de l'iPhone tant que
    // l'app est ouverte — sans quoi elle restait claire jusqu'au rechargement.
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])

  return { theme, setTheme }
}
