import './globals.css'
// Sous-ensemble des icônes Tabler (scripts/subset-icons.py) : 19 Ko au lieu
// des ~865 Ko de la police complète servie par jsDelivr.
import './tabler-icons.css'
import './fonts.css'

// Images de démarrage iOS (scripts/make-splash.py) : sans elles, la PWA
// affiche un écran blanc entre le toucher sur l'icône et l'arrivée de la page.
// Elles reproduisent l'écran d'ouverture (fond rouge, disque blanc centré).
const SPLASH_SCREENS = [
  { w: 320, h: 568, dpr: 2, src: '/splash/iphone-640x1136.png' },
  { w: 375, h: 667, dpr: 2, src: '/splash/iphone-750x1334.png' },
  { w: 414, h: 736, dpr: 3, src: '/splash/iphone-1242x2208.png' },
  { w: 375, h: 812, dpr: 3, src: '/splash/iphone-1125x2436.png' },
  { w: 414, h: 896, dpr: 2, src: '/splash/iphone-828x1792.png' },
  { w: 414, h: 896, dpr: 3, src: '/splash/iphone-1242x2688.png' },
  { w: 390, h: 844, dpr: 3, src: '/splash/iphone-1170x2532.png' },
  { w: 428, h: 926, dpr: 3, src: '/splash/iphone-1284x2778.png' },
  { w: 393, h: 852, dpr: 3, src: '/splash/iphone-1179x2556.png' },
  { w: 430, h: 932, dpr: 3, src: '/splash/iphone-1290x2796.png' },
  { w: 402, h: 874, dpr: 3, src: '/splash/iphone-1206x2622.png' },
  { w: 440, h: 956, dpr: 3, src: '/splash/iphone-1320x2868.png' },
  { w: 420, h: 912, dpr: 3, src: '/splash/iphone-1260x2736.png' },
]
// Voir le commentaire « DIAGNOSTIC TEMPORAIRE » plus bas.
const DIAG_SCRIPT = `try{if(location.pathname.indexOf('/app')===0&&navigator.standalone){(function(){
var d=document.documentElement,box=document.createElement('div'),probe=document.createElement('div');
box.style.cssText='position:fixed;left:8px;right:8px;top:62%;z-index:100000;font:600 13px/1.35 ui-monospace,Menlo,monospace;color:#fff;white-space:pre;pointer-events:none;text-shadow:0 0 2px #000';
probe.style.cssText='position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
d.appendChild(box);d.appendChild(probe);
var log=[],last='',t0=performance.now(),muts=0,stopAt=0;
new MutationObserver(function(l){l.forEach(function(m){var n=m.target&&m.target.nodeName;if(n==='HEAD'||n==='META'){muts++;log.push(Math.round(performance.now()-t0)+' MUT '+m.type+' '+(m.attributeName||'')+' '+(n==='META'?(m.target.getAttribute('name')||''):''))}})}).observe(document.head||d,{subtree:true,childList:true,attributes:true});
function f(){var vv=window.visualViewport,cs=getComputedStyle(probe),ae=document.activeElement;
var cur='ih'+innerHeight+' ch'+d.clientHeight+' vv'+(vv?Math.round(vv.height)+'/'+Math.round(vv.offsetTop):'-')+' sy'+Math.round(scrollY)+' sa'+parseInt(cs.paddingTop)+'/'+parseInt(cs.paddingBottom)+' bo'+(document.body?document.body.style.overflow||'-':'?')+' ae'+(ae?ae.nodeName:'-')+(d.classList.contains('splash-closing')?' CLOSE':'')+(d.classList.contains('splash-up')?'':' DONE');
if(cur!==last){log.push(Math.round(performance.now()-t0)+' '+cur);last=cur}
if(log.length>14)log=log.slice(-14);box.textContent=Math.round(performance.now()-t0)+' ms\\n'+log.join('\\n');
if(!d.classList.contains('splash-up')&&!stopAt)stopAt=performance.now()+1500;
if(stopAt&&performance.now()>stopAt){box.remove();probe.remove();return}
requestAnimationFrame(f)}
f()})()}}catch(e){}`

import PwaUpdater from './PwaUpdater'
import ServiceWorkerRegister from './ServiceWorkerRegister'
import { getBuildId } from '@/lib/buildId'

export const metadata = {
  title: 'Idée',
  description: 'Home-made note app',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
  },
}

// Déclaré via l'API Next et non à la main dans le <head> : Next émet de
// toute façon sa propre balise viewport, et la nôtre se retrouvait doublée
// — donc `viewport-fit=cover` ignoré, `env(safe-area-inset-*)` à zéro, et
// la bande de la barre d'état peinte par iOS au lieu de l'être par l'app.
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover' as const,
  themeColor: '#f0f0ec',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="fr">
      <head>
        {/* Applique le thème avant le premier rendu. Le thème est posé par une
            classe sur <html> depuis un effet React : au démarrage à froid, la
            page était donc peinte en clair le temps que le JS s'exécute — un
            éclair blanc à chaque ouverture en mode sombre. Ce script bloque le
            rendu (il est dans le <head>), donc la classe est là avant la
            première peinture. Il ne connaît aucune couleur : elles restent
            dans globals.css, il ne fait que basculer la classe.

            Il pose au passage `splash-up` sur `/app` : le fond du document
            reste visible sous la vue web dans la zone de l'indicateur
            d'accueil, et c'est la seule surface qui puisse y répondre.
            `AppSplash` l'accorde ensuite à l'app.

            Dans l'app installée, il note aussi la hauteur de l'écran
            (`--splash-h`) : la vue web d'iOS démarre plus courte que l'écran
            (~47 pt de moins en bas) puis s'agrandit quelques instants plus
            tard ; centré sur elle, le disque sautait de 24 pt. Centré sur
            l'écran, il ne bouge plus. */}
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('idee-theme')||'system';if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark');if(location.pathname.indexOf('/app')===0){var d=document.documentElement;d.classList.add('splash-up');if(navigator.standalone){var a=screen.width,b=screen.height;d.style.setProperty('--splash-h',(matchMedia('(orientation: landscape)').matches?Math.min(a,b):Math.max(a,b))+'px');d.classList.add('splash-screen')}}}catch(e){}" }} />

        {/* DIAGNOSTIC TEMPORAIRE (v1.40.6) — à retirer. Affiche, pendant
            l'ouverture de l'app installée, les mesures de la fenêtre à chaque
            image, pour trouver sur vidéo ce qui fait apparaître une bande
            claire en bas de l'écran. Ajouté à <html> et non à <body> : React
            ne le voit pas, pas de conflit d'hydratation. */}
        <script dangerouslySetInnerHTML={{ __html: DIAG_SCRIPT }} />

        {/* Favicon standard */}
        <link rel="icon" href="/favicon-32x32.png" />

        {/* PWA manifest */}
        <link rel="manifest" href="/manifest.json" />


        {/* iOS / iPadOS home screen icon */}
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />

        {/* iOS PWA */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Idée" />
        {/* `black-translucent` : la page s'étend sous la barre d'état, qu'elle
            peint donc elle-même — avec `default`, iOS peignait cette bande de
            sa propre couleur, d'où la démarcation en haut de l'écran. Les
            en-têtes réservent déjà `env(safe-area-inset-top)`. */}
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="mobile-web-app-capable" content="yes" />

        {SPLASH_SCREENS.map(s => (
          <link key={s.src} rel="apple-touch-startup-image" href={s.src}
            media={`(device-width: ${s.w}px) and (device-height: ${s.h}px) and (-webkit-device-pixel-ratio: ${s.dpr}) and (orientation: portrait)`} />
        ))}

        {/* Polices Playfair Display / Inter, servies par l'app (fonts.css) */}
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/playfair-display-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />

      </head>

      <body>
        <PwaUpdater currentBuildId={getBuildId()} />
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  )
}
