import AppSplash from './AppSplash'

// Pendant l'ouverture, `theme-color` vaut l'accent : iOS peint de cette
// couleur la bande sous la vue web (plus courte que l'écran au lancement), et
// en clair elle passait une image en `#f0f0ec` en bas de l'écran rouge.
// `AppSplash` la rend au fond de l'app à la sortie de l'iris.
export const viewport = { themeColor: '#C0392B' }

// Layout du segment `/app`, dont la seule raison d'être est de porter
// l'ouverture : placée ici, elle survit à la résolution du composant serveur
// de la page — sinon l'écran d'attente et l'app se remplaceraient l'un l'autre,
// avec une couture au milieu de l'animation.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppSplash />
      {children}
    </>
  )
}
