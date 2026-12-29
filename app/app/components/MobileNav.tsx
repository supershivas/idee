'use client'
import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { Page, SaveState } from '../types'
import { SaveIndicator } from './SaveIndicator'
import { tiptapToText, getSnippet, matchesQuery, Highlighted } from '../search'
import { TagBadge } from './TagsView'
import { MobileFavoritesReorder } from './MobileFavoritesReorder'

const MOBILE_JOURNAL_PAGE = 30

// Swipe vers le bas pour fermer un écran mobile « du dessus » (modale bottom
// sheet, vue poussée, ou note/entrée de journal ouverte). `sheetRef` va sur
// tout le panneau (pas juste l'en-tête — sinon le geste ne « prend » que si
// on vise précisément cette petite zone). `contentRef` délimite la zone de
// contenu « défilable » : un toucher qui démarre EN DEHORS (en-tête, titre,
// barre du haut) arme le geste sans condition ; un toucher qui démarre
// DEDANS n'arme le geste que si on est déjà tout en haut (scrollTop <= 0,
// comme le tirer-pour-actualiser) pour ne jamais entrer en conflit avec le
// scroll normal. `scrollRef` précise où lire ce scrollTop quand ce n'est pas
// `contentRef` lui-même qui défile (ex. note : `contentRef` délimite juste
// le corps sous l'en-tête, mais c'est le panneau parent qui défile) —
// par défaut égal à `contentRef`.
// `style` va sur le conteneur qui doit visuellement suivre le doigt (le
// panneau/la vue elle-même, pas l'arrière-plan/backdrop).
//
// Écouteur natif non passif (plutôt que onTouchMove React, passif par
// défaut) : sans preventDefault sur le touchmove, iOS Safari fait rebondir
// la page entière derrière le panneau pendant le drag.
export function useSwipeDownToDismiss(
  onClose: () => void,
  contentRef?: React.RefObject<HTMLElement | null>,
  scrollRef?: React.RefObject<HTMLElement | null>
) {
  // Ref-callback (et non useRef) : l'élément est stocké dans un state, ce qui
  // ré-exécute l'effet d'attachement dès qu'il apparaît ou change. Avec une
  // ref classique, un panneau déjà présent dans l'arbre mais pas encore
  // attaché au DOM au moment où l'effet tourne (remontage StrictMode,
  // rendu client après hydratation) laissait `sheetRef.current` à null :
  // l'effet sortait sans rien écouter et, ses dépendances ne changeant
  // jamais, ne réessayait plus — le geste restait mort pour toute la session.
  // C'était le cas de la note ouverte, dont le panneau est monté avec l'app.
  const [sheetEl, setSheetEl] = useState<HTMLDivElement | null>(null)
  const sheetRef = useCallback((node: HTMLDivElement | null) => { setSheetEl(node) }, [])
  const startRef = useRef<{ x: number; y: number } | null>(null)
  const dirRef = useRef<'horizontal' | 'vertical' | null>(null)
  const armedRef = useRef(false)
  const dragYRef = useRef(0)
  // Deux derniers points (y, t) du drag, pour estimer la vitesse instantanée
  // au relâchement — un flick rapide et court doit fermer, pas seulement un
  // long drag lent (comme le geste de fermeture natif iOS).
  const prevPointRef = useRef<{ y: number; t: number } | null>(null)
  const lastPointRef = useRef<{ y: number; t: number } | null>(null)
  const [dragY, setDragY] = useState(0)
  const [dragging, setDragging] = useState(false)
  // Sortie animée : au relâchement, la feuille finit sa course vers le bas
  // depuis le point où le doigt l'a laissée, au lieu de disparaître d'un coup.
  const [closing, setClosing] = useState(false)
  const closingRef = useRef(false)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (closeTimerRef.current) clearTimeout(closeTimerRef.current) }, [])
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const THRESHOLD = 56
  const CLOSE_ANIM_MS = 220
  const FLICK_MIN_DISTANCE = 32
  const FLICK_VELOCITY = 0.15 // px/ms

  useEffect(() => {
    const el = sheetEl
    if (!el) return

    function onTouchStart(e: TouchEvent) {
      if (closingRef.current) return
      const t = e.touches[0]
      startRef.current = { x: t.clientX, y: t.clientY }
      dirRef.current = null
      prevPointRef.current = null
      lastPointRef.current = { y: t.clientY, t: e.timeStamp }
      const content = contentRef?.current
      const insideContent = !!content && content.contains(e.target as Node)
      const scrollEl = scrollRef?.current ?? content
      armedRef.current = !insideContent || (scrollEl?.scrollTop ?? 0) <= 0
    }
    function onTouchMove(e: TouchEvent) {
      if (!startRef.current) return
      const t = e.touches[0]
      const dx = t.clientX - startRef.current.x
      const dy = t.clientY - startRef.current.y
      // Verrouille la direction sur un échantillon plus large (24px, pas 10)
      // pour lisser le tout début du geste, et ne classe « horizontal » que
      // si ça domine clairement — un swipe du pouce vers le bas part presque
      // toujours un peu en diagonale (l'arc naturel du pouce), et une
      // classification prématurée/trop stricte le verrouillait à tort en
      // horizontal, empêchant la fermeture pour le reste du geste.
      if (dirRef.current === null && (Math.abs(dx) > 24 || Math.abs(dy) > 24)) {
        dirRef.current = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'horizontal' : 'vertical'
        if (dirRef.current === 'vertical' && armedRef.current) setDragging(true)
      }
      // preventDefault dès le tout premier touchmove du geste (pas seulement
      // une fois la direction verrouillée à 24px) : sur iOS Safari, si le
      // tout premier touchmove n'appelle pas preventDefault, le navigateur
      // prend la main sur le scroll/rebond natif pour tout le reste du
      // geste, et les preventDefault suivants sont alors ignorés — d'où
      // l'effet de rebond blanc qui « remonte » systématiquement au
      // relâchement, quels que soient la distance ou la vitesse du swipe.
      if (armedRef.current && dy > 0 && dirRef.current !== 'horizontal') {
        e.preventDefault()
      }
      if (dirRef.current === 'vertical' && armedRef.current && dy > 0) {
        const next = Math.min(dy, 220)
        dragYRef.current = next
        setDragY(next)
        prevPointRef.current = lastPointRef.current
        lastPointRef.current = { y: t.clientY, t: e.timeStamp }
      }
    }
    function onTouchEnd() {
      // Ferme soit sur la distance totale (long drag), soit sur un flick
      // court mais rapide (vitesse instantanée des deux derniers points) —
      // un vrai coup de pouce vers le bas est souvent court et rapide plutôt
      // qu'un long drag jusqu'au seuil de distance, comme le geste natif
      // iOS de fermeture d'une modale.
      let flicked = false
      if (prevPointRef.current && lastPointRef.current) {
        const dt = lastPointRef.current.t - prevPointRef.current.t
        const dyv = lastPointRef.current.y - prevPointRef.current.y
        if (dt > 0 && dyv / dt >= FLICK_VELOCITY) flicked = true
      }
      const shouldClose = dirRef.current === 'vertical' && armedRef.current &&
        (dragYRef.current >= THRESHOLD || (dragYRef.current >= FLICK_MIN_DISTANCE && flicked))
      startRef.current = null
      dirRef.current = null
      armedRef.current = false
      dragYRef.current = 0
      prevPointRef.current = null
      lastPointRef.current = null
      setDragging(false)
      if (!shouldClose) { setDragY(0); return }
      // La feuille poursuit jusqu'en bas de sa propre hauteur (donc hors de
      // l'écran, qu'elle soit ancrée en bas comme une modale ou décalée du
      // haut comme le drawer), puis on démonte.
      closingRef.current = true
      setClosing(true)
      setDragY((el as HTMLElement).getBoundingClientRect().height || window.innerHeight)
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null
        closingRef.current = false
        setClosing(false)
        setDragY(0)
        onCloseRef.current()
      }, CLOSE_ANIM_MS)
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
    }
  }, [sheetEl, contentRef, scrollRef])

  return {
    sheetRef,
    // Exposés pour les appelants qui déplacent un autre nœud que la feuille
    // (le drawer de note déplace tout son conteneur) ou qui suivent le geste
    // autrement (fondu du backdrop proportionnel à la distance).
    dragY,
    dragging,
    closing,
    // `transform: none` au repos (pas `translateY(0px)`) : un transform, même
    // nul, fait du panneau le bloc conteneur de TOUS ses descendants
    // `position: fixed` (modales lien/tableau/emoji/partage/historique, menus
    // du drag handle, contrôles de tableau) — leurs coordonnées calculées à
    // partir du viewport se retrouvent alors décalées, et un `inset-0` est
    // rogné aux dimensions du panneau au lieu de couvrir l'écran. Invisible
    // tant que le panneau occupait tout l'écran (décalage nul), mais cassant
    // dès qu'il est présenté en drawer (décalé vers le bas). Pendant le drag
    // le décalage revient, le temps du geste : aucune de ces surfaces n'est
    // ouverte à ce moment-là.
    // overscrollBehaviorY: 'contain' en filet de sécurité CSS — empêche le
    // rebond natif de remonter la chaîne de scroll même dans les cas où
    // preventDefault arriverait trop tard (ex. Safari, cf. commentaire dans
    // onTouchMove).
    style: {
      transform: dragY === 0 && !dragging ? 'none' : `translateY(${dragY}px)`,
      transition: dragging
        ? 'none'
        : closing
          ? `transform ${CLOSE_ANIM_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`
          : 'transform 200ms ease',
      overscrollBehaviorY: 'contain' as const,
    },
  }
}

// Isole l'arrière-plan pendant qu'une modale est ouverte : le document ne
// défile plus, et un glissement sur la zone sombre (hors de la feuille) ne
// fait plus bouger ce qu'il y a derrière — sans preventDefault non passif,
// le navigateur applique le geste au premier conteneur défilable qu'il
// trouve, c'est-à-dire à la vue restée sous la modale.
// Ref-callback, comme `sheetRef` : une ref classique peut encore être nulle
// quand l'effet tourne, et l'écouteur ne serait jamais posé.
export function useBackgroundScrollLock() {
  const [backdropEl, setBackdropEl] = useState<HTMLDivElement | null>(null)
  const backdropRef = useCallback((node: HTMLDivElement | null) => { setBackdropEl(node) }, [])

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  useEffect(() => {
    const el = backdropEl
    if (!el) return
    // On annule le défilement natif pour tout geste qui ne part pas d'une
    // zone réellement défilable de la modale : le fond sombre, mais aussi
    // l'en-tête, la poignée, les boutons. Sans ça, iOS applique le geste à ce
    // qu'il trouve derrière (ou fait rebondir la page entière). Un
    // preventDefault n'arrête pas la propagation : le geste de fermeture,
    // lui, continue de recevoir ses événements.
    function onTouchMove(e: TouchEvent) {
      let node = e.target as HTMLElement | null
      while (node && node !== el) {
        const style = getComputedStyle(node)
        const scrolls = /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight
        if (scrolls) return
        node = node.parentElement
      }
      e.preventDefault()
    }
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', onTouchMove)
  }, [backdropEl])

  return backdropRef
}

function MobileSearchOverlay({ pages, onSelect, onClose, onSelectTag }: {
  pages: Page[]
  onSelect: (p: Page) => void
  onClose: () => void
  onSelectTag: (tag: string) => void
}) {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const [tagsExpanded, setTagsExpanded] = useState(false)
  const tagWrapRef = useRef<HTMLDivElement>(null)
  const [hiddenTagCount, setHiddenTagCount] = useState(0)

  useEffect(() => {
    // Double tentative : immédiat + délai pour iOS qui ignore le premier focus
    inputRef.current?.focus()
    const t1 = setTimeout(() => inputRef.current?.focus(), 50)
    const t2 = setTimeout(() => inputRef.current?.focus(), 200)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [])

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  // Tous les tags, les plus employés d'abord. On les rend toujours tous : la
  // zone est simplement rognée à trois rangées tant qu'elle n'est pas dépliée,
  // ce qui permet de savoir s'il en reste à voir (voir plus bas).
  const allTags = useMemo(() => {
    const counts = new Map<string, number>()
    pages.forEach(p => (p.tags || []).forEach(t => counts.set(t, (counts.get(t) || 0) + 1)))
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
  }, [pages])

  // Combien de tags restent hors champ : le bouton ne s'affiche que s'il y en
  // a vraiment (avec trois pastilles, un bouton qui ne déplie rien serait un
  // faux bouton) et il annonce le nombre. On le mesure sur le rendu plutôt que
  // de le déduire d'un nombre de tags, la largeur d'une pastille dépendant du
  // mot. Nouvelle mesure une fois les polices chargées : les pastilles ne
  // s'enroulent pas pareil en police de repli.
  useEffect(() => {
    function measure() {
      const el = tagWrapRef.current
      if (!el) return
      const limit = el.getBoundingClientRect().top + el.clientHeight
      setHiddenTagCount([...el.children].filter(c => c.getBoundingClientRect().top >= limit - 1).length)
    }
    measure()
    const fonts = (document as any).fonts
    if (fonts?.ready) fonts.ready.then(measure).catch(() => {})
  }, [allTags, tagsExpanded])

  // Avant toute frappe, l'écran affichait une grosse loupe et une phrase
  // expliquant qu'on peut taper pour chercher — de la place occupée pour dire
  // ce que le champ, déjà focalisé, dit tout seul. Les dernières pages
  // modifiées y sont plus utiles : la page qu'on cherche est souvent celle
  // qu'on vient de quitter.
  const recent = useMemo(
    () => pages
      .filter(p => !p.deleted_at)
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 8),
    [pages]
  )

  const pageTexts = useMemo(
    () => pages.map(function(p) { return { page: p, text: tiptapToText(p.content) } }),
    [pages]
  )

  const results = useMemo(function() {
    if (query.length < 2) return []
    return pageTexts
      .filter(function({ page, text }) {
        return matchesQuery(page.title || '', text, query)
      })
      .map(function({ page, text }) {
        return { page: page, snippet: getSnippet(text, query, 35, 70) }
      })
      .slice(0, 20)
  }, [query, pageTexts])

  var noteResults = results.filter(function(r) { return r.page.type !== 'journal' })
  var journalResults = results.filter(function(r) { return r.page.type === 'journal' })

  return (
    <div className="fixed inset-0 z-50 flex flex-col" role="dialog" aria-modal="true" aria-label="Recherche" style={{ background: 'var(--app-bg)' }}>
      <style>{`.search-highlight{background:var(--search-highlight,#fde68a);color:inherit;border-radius:2px;padding:0 1px}`}</style>
      <div className="flex items-center gap-3 px-4 flex-shrink-0"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)', paddingBottom: '12px', borderBottom: '1px solid var(--border)' }}>
        <div className="flex-1 flex items-center gap-2 rounded-xl px-3 py-2.5" style={{ background: 'var(--selected-bg)' }}>
          <i className="ti ti-search" style={{ fontSize: '15px', color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={e => { setQuery(e.target.value); setTagsExpanded(false) }}
            placeholder="Rechercher dans toutes les pages…"
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Effacer la recherche" className="w-11 h-11 -my-3 -mr-2 flex-shrink-0 flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}><i className="ti ti-x" /></button>
          )}
        </div>
        <button onClick={onClose} className="flex-shrink-0 text-sm font-medium px-1" style={{ color: 'var(--text-secondary)' }}>
          Annuler
        </button>
      </div>

      {/* Tags, juste sous le champ : chercher par tag est une recherche comme
          une autre — elle vivait dans un bouton séparé de l'en-tête. Trois
          rangées au plus, dépliables sur place. */}
      {allTags.length > 0 && (
        <div className={`px-4 pt-3 pb-1 ${tagsExpanded ? 'flex-1 min-h-0 flex flex-col' : 'flex-shrink-0'}`}
          style={tagsExpanded ? { paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)' } : undefined}>
          {/* Replié, la hauteur vaut un nombre entier de rangées (une pastille
              fait 24px, l'écart 6px) : une hauteur approchée tranche une rangée
              en deux et laisse une bande de pastilles coupées. Déplié, la zone
              prend toute la hauteur restante jusqu'au bas de l'écran — c'est ce
              qu'on demande en la dépliant — et défile si les tags débordent
              encore. */}
          <div ref={tagWrapRef}
            className={`flex flex-wrap content-start gap-1.5 ${tagsExpanded ? 'flex-1 min-h-0 overflow-y-auto overscroll-contain' : 'overflow-hidden'}`}
            style={tagsExpanded ? undefined : { maxHeight: 'calc(3 * 24px + 2 * 6px)' }}>
            {allTags.map(tag => (
              <button key={tag} onClick={() => onSelectTag(tag)} className="flex-shrink-0">
                <TagBadge tag={tag} />
              </button>
            ))}
          </div>
          {/* En bout de liste et sur toute la largeur, pas coincé à droite de
              la zone : c'est la suite des pastilles, pas un réglage à côté.
              Hors de la zone rognée, sinon il serait coupé comme le reste. */}
          {(hiddenTagCount > 0 || tagsExpanded) && (
            <button onClick={() => setTagsExpanded(v => !v)}
              aria-expanded={tagsExpanded}
              className="w-full mt-1.5 flex-shrink-0 inline-flex items-center justify-center gap-1 rounded-full text-xs font-medium"
              style={{ height: 24, color: 'var(--text-muted)', border: '1px dashed var(--border)' }}>
              <i className={`ti ti-chevron-${tagsExpanded ? 'up' : 'down'}`} style={{ fontSize: '13px' }} />
              {tagsExpanded ? 'Réduire' : `${hiddenTagCount} tag${hiddenTagCount > 1 ? 's' : ''} de plus`}
            </button>
          )}
        </div>
      )}

      {/* Dépliés, les tags occupent tout le reste : la liste n'aurait de toute
          façon plus de place, et la masquer évite qu'elle se réduise à une
          bande de deux pixels. */}
      <div className={`flex-1 overflow-y-auto ${tagsExpanded ? 'hidden' : ''}`}>
        {query.length < 2 ? (
          recent.length > 0 && (
            <div className="px-3 py-2">
              <p className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Récemment modifiées
              </p>
              {recent.map(page => (
                <SearchResultRow key={page.id} page={page} snippet={null} query=""
                  onSelect={() => { onSelect(page); onClose() }} />
              ))}
            </div>
          )
        ) : results.length === 0 ? (
          <p className="text-sm text-center px-6 py-10" style={{ color: 'var(--text-muted)' }}>
            Aucun résultat pour « {query} »
          </p>
        ) : (
          <div className="px-3 py-2">
            {noteResults.length > 0 && (
              <>
                <p className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Pages · {noteResults.length}
                </p>
                {noteResults.map(function({ page, snippet }) {
                  return (
                    <SearchResultRow key={page.id} page={page} snippet={snippet} query={query}
                      onSelect={() => { onSelect(page); onClose() }} />
                  )
                })}
              </>
            )}
            {journalResults.length > 0 && (
              <>
                <p className="px-2 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Journal · {journalResults.length}
                </p>
                {journalResults.map(function({ page, snippet }) {
                  return (
                    <SearchResultRow key={page.id} page={page} snippet={snippet} query={query}
                      onSelect={() => { onSelect(page); onClose() }} />
                  )
                })}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function SearchResultRow({ page, snippet, query, onSelect }: {
  page: Page
  snippet: string | null
  query: string
  onSelect: () => void
}) {
  return (
    <div onClick={onSelect}
      className="flex items-start gap-3 px-3 py-3 rounded-xl cursor-pointer active:opacity-70"
      style={{ borderBottom: '1px solid var(--border-light)' }}>
      <span className="text-xl flex-shrink-0 mt-0.5">{page.icon || '📄'}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
          <Highlighted text={page.title || 'Sans titre'} query={query} />
        </p>
        {snippet && (
          <p className="text-xs mt-0.5 leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>
            <Highlighted text={snippet} query={query} />
          </p>
        )}
      </div>
    </div>
  )
}

// Ligne « swipeable » : swipe gauche = action destructive (rouge, ex.
// corbeille), swipe droite = action secondaire (accent, ex. favori). Le
// contenu réel de la ligne reste inchangé (children) ; ce wrapper ajoute
// juste le drag horizontal + les pastilles de fond révélées dessous.
function SwipeableRow({ children, onSwipeLeft, onSwipeRight, leftIcon = 'ti-trash', rightIcon = 'ti-star', onLongPress, selectMode }: {
  children: React.ReactNode
  onSwipeLeft?: () => void
  onSwipeRight?: () => void
  // Classes Tabler (icônes au trait).
  leftIcon?: string
  rightIcon?: string
  onLongPress?: () => void
  selectMode?: boolean
}) {
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const startRef = useRef<{ x: number; y: number } | null>(null)
  const dirRef = useRef<'horizontal' | 'vertical' | null>(null)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressFiredRef = useRef(false)
  const THRESHOLD = 72
  const MAX = 96
  const LONG_PRESS_MS = 500

  function clearLongPressTimer() {
    if (longPressTimerRef.current) { clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null }
  }

  function onTouchStart(e: React.TouchEvent) {
    const t = e.touches[0]
    startRef.current = { x: t.clientX, y: t.clientY }
    dirRef.current = null
    longPressFiredRef.current = false
    if (onLongPress && !selectMode) {
      longPressTimerRef.current = setTimeout(() => {
        longPressFiredRef.current = true
        longPressTimerRef.current = null
        onLongPress()
        if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(10)
      }, LONG_PRESS_MS)
    }
  }
  function onTouchMove(e: React.TouchEvent) {
    if (!startRef.current) return
    const t = e.touches[0]
    const dx = t.clientX - startRef.current.x
    const dy = t.clientY - startRef.current.y
    if (dirRef.current === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      dirRef.current = Math.abs(dx) > Math.abs(dy) * 1.5 ? 'horizontal' : 'vertical'
      if (dirRef.current === 'horizontal') setDragging(true)
      clearLongPressTimer()
    }
    if (dirRef.current === 'horizontal') {
      // Empêche le geste de remonter jusqu'au conteneur (qui gère le swipe
      // Pages ↔ Journal) une fois qu'on a engagé un drag horizontal ici.
      e.stopPropagation()
      let next = dx
      if (next < 0 && !onSwipeLeft) next = 0
      if (next > 0 && !onSwipeRight) next = 0
      setDragX(Math.max(-MAX, Math.min(MAX, next)))
    }
  }
  function onTouchEnd(e: React.TouchEvent) {
    clearLongPressTimer()
    if (dirRef.current === 'horizontal') {
      e.stopPropagation()
      if (dragX <= -THRESHOLD && onSwipeLeft) onSwipeLeft()
      else if (dragX >= THRESHOLD && onSwipeRight) onSwipeRight()
    }
    if (longPressFiredRef.current) {
      // Avale le clic fantôme qui suivrait l'appui long, pour ne pas
      // déclencher la sélection/navigation normale en plus.
      e.preventDefault()
      longPressFiredRef.current = false
    }
    startRef.current = null
    dirRef.current = null
    setDragging(false)
    setDragX(0)
  }

  if (selectMode) return <>{children}</>
  if (!onSwipeLeft && !onSwipeRight && !onLongPress) return <>{children}</>

  return (
    <div className="relative overflow-hidden rounded-xl">
      {onSwipeLeft && (
        <div className="absolute inset-y-0 right-0 flex items-center justify-end pr-4 rounded-xl"
          style={{ width: MAX + 24, background: '#ef4444', opacity: Math.min(1, Math.max(0, -dragX) / THRESHOLD) }}>
          <i className={`ti ${leftIcon} text-white`} style={{ fontSize: 18 }} />
        </div>
      )}
      {onSwipeRight && (
        <div className="absolute inset-y-0 left-0 flex items-center pl-4 rounded-xl"
          style={{ width: MAX + 24, background: 'var(--accent)', opacity: Math.min(1, Math.max(0, dragX) / THRESHOLD) }}>
          <i className={`ti ${rightIcon} text-white`} style={{ fontSize: 18 }} />
        </div>
      )}
      <div
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
        style={{
          transform: `translateX(${dragX}px)`,
          transition: dragging ? 'none' : 'transform 200ms ease',
          background: 'var(--app-bg)',
        }}
      >
        {children}
      </div>
    </div>
  )
}

function SelectCheckbox({ checked }: { checked?: boolean }) {
  return (
    <span className="flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors"
      style={{ borderColor: checked ? 'var(--accent)' : 'var(--text-faint)', background: checked ? 'var(--accent)' : 'transparent' }}>
      {checked && <i className="ti ti-check" style={{ color: '#fff', fontSize: 12, lineHeight: 1 }} />}
    </span>
  )
}

function JournalRow({ entry, selectedId, onSelect, onToggleFavorite, selectMode, checked }: {
  entry: Page, selectedId: string | null,
  onSelect: (p: Page) => void, onToggleFavorite: (id: string) => void,
  selectMode?: boolean, checked?: boolean,
}) {
  return (
    <div
      onClick={() => onSelect(entry)}
      className={`flex items-center gap-3 px-3 py-3 rounded-xl cursor-pointer transition-colors mobile-row-hover ${selectedId === entry.id ? 'mobile-row-selected' : ''}`}
    >
      {selectMode && <SelectCheckbox checked={checked} />}
      <span className="text-xl flex-shrink-0">{entry.icon || '📝'}</span>
      <div className="flex-1 min-w-0">
        <span className="block text-sm truncate" style={{ color: 'var(--text-primary)' }}>{entry.title || 'Sans titre'}</span>
        {(entry.tags || []).length > 0 && (
          <div className="flex items-center gap-0.5 mt-0.5 flex-wrap">
            {(entry.tags || []).slice(0, 2).map(function(tag) {
              return (
                <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: 'var(--hover-bg)', color: 'var(--text-muted)' }}>
                  {tag}
                </span>
              )
            })}
            {(entry.tags || []).length > 2 && (
              <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>+{(entry.tags || []).length - 2}</span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export function MobileHomeView({ pages, selectedId, onSelect, onAdd, onToggleFavorite, onShowJournal, journalTab, onTabChange, journalCount, onAddJournalEntry, onShowSettings, onGoHome, onSelectTag, onMoveTo, onDuplicate, onDeleteRequest, onRefresh, onDeleteMany, onReorderFavorites }: {
  pages: Page[]
  selectedId: string | null
  onSelect: (p: Page) => void
  onAdd: (parentId: string | null) => void
  onSelectTag: (tag: string) => void
  onToggleFavorite: (id: string) => void
  onShowJournal: () => void
  // L'onglet affiché appartient à l'appelant : fermer une entrée de journal
  // doit ramener sur l'onglet Journal, pas sur Pages.
  journalTab: boolean
  onTabChange: (tab: 'pages' | 'journal') => void
  journalCount: number
  onAddJournalEntry: () => void
  onShowSettings: () => void
  onGoHome: (e?: React.MouseEvent) => void
  onMoveTo: (id: string) => void
  onDuplicate: (id: string) => void
  onDeleteRequest: (id: string) => void
  onRefresh?: () => void | Promise<void>
  onDeleteMany?: (ids: string[]) => void
  onReorderFavorites: (orderedIds: string[]) => void
}) {
  const [showSearch, setShowSearch] = useState(false)
  const [tab, setTab] = useState<'pages' | 'journal'>(journalTab ? 'journal' : 'pages')
  // Direction de l'effet de transition du contenu au changement d'onglet.
  const [tabAnim, setTabAnim] = useState<'from-right' | 'from-left'>('from-right')
  function switchTab(next: 'pages' | 'journal') {
    if (next === tab) return
    setTabAnim(next === 'journal' ? 'from-right' : 'from-left')
    setTab(next)
    onTabChange(next)
  }
  // L'onglet peut aussi changer depuis l'extérieur : fermeture d'une entrée de
  // journal, ouverture d'une entrée depuis les tags ou la vue récente.
  useEffect(() => {
    const wanted = journalTab ? 'journal' : 'pages'
    setTab(prev => {
      if (prev === wanted) return prev
      setTabAnim(wanted === 'journal' ? 'from-right' : 'from-left')
      return wanted
    })
  }, [journalTab])
  const [journalLimit, setJournalLimit] = useState(MOBILE_JOURNAL_PAGE)
  const journalSentinelRef = useRef<HTMLDivElement>(null)
  // drill-down stack : chaque entrée = { id, title, icon } de la page parente
  const [drillStack, setDrillStack] = useState<{ id: string; title: string; icon: string }[]>([])
  const [actionSheetPage, setActionSheetPage] = useState<Page | null>(null)

  // Sélection multiple (appui long sur une ligne pour l'activer).
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  function enterSelectMode(id: string) {
    setReorderFavorites(false)
    setSelectMode(true)
    setSelectedIds(new Set([id]))
  }
  function toggleSelected(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function exitSelectMode() {
    setSelectMode(false)
    setSelectedIds(new Set())
  }
  const [reorderFavorites, setReorderFavorites] = useState(false)
  // Changer d'onglet (Pages/Journal) quitte la sélection en cours, pour ne
  // pas mélanger des ids des deux listes.
  useEffect(() => { exitSelectMode(); setReorderFavorites(false) }, [tab])

  // Tirer pour actualiser (contenu de la liste) : n'est armé que si le
  // geste démarre scrollTop === 0.
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const swipeDirRef = useRef<'horizontal' | 'vertical' | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const pullActiveRef = useRef(false)
  const [pullDistance, setPullDistance] = useState(0)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const PULL_THRESHOLD = 56
  function onContentTouchStart(e: React.TouchEvent) {
    const t = e.touches[0]
    touchStartRef.current = { x: t.clientX, y: t.clientY }
    swipeDirRef.current = null
    pullActiveRef.current = !isRefreshing && !selectMode && (scrollRef.current?.scrollTop ?? 0) <= 0
  }
  function onContentTouchMove(e: React.TouchEvent) {
    if (!touchStartRef.current) return
    const t = e.touches[0]
    const dx = t.clientX - touchStartRef.current.x
    const dy = t.clientY - touchStartRef.current.y
    if (swipeDirRef.current === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      swipeDirRef.current = Math.abs(dx) > Math.abs(dy) * 1.5 ? 'horizontal' : 'vertical'
    }
    if (pullActiveRef.current && swipeDirRef.current === 'vertical' && dy > 0 && drillStack.length === 0) {
      setPullDistance(Math.min(dy * 0.5, 72))
    } else if (pullDistance !== 0) {
      setPullDistance(0)
    }
  }
  function onContentTouchEnd() {
    const wasPulling = pullActiveRef.current
    touchStartRef.current = null
    swipeDirRef.current = null
    pullActiveRef.current = false
    if (wasPulling && pullDistance >= PULL_THRESHOLD && onRefresh) {
      setIsRefreshing(true)
      setPullDistance(PULL_THRESHOLD)
      Promise.resolve(onRefresh()).finally(() => { setIsRefreshing(false); setPullDistance(0) })
    } else {
      setPullDistance(0)
    }
  }

  // Swipe horizontal Pages ↔ Journal, ancré sur l'en-tête (icône + titre +
  // onglets) plutôt que sur le contenu : les lignes gèrent déjà leur propre
  // swipe (suppression/favori) et interceptent le geste avant qu'il
  // n'atteigne le conteneur, ce qui rendait le swipe de bascule peu fiable
  // dès que le doigt démarrait sur une ligne. Uniquement au premier niveau,
  // hors drill-down dans un dossier, pour ne pas interférer avec cette
  // navigation.
  const headerTouchStartRef = useRef<{ x: number; y: number } | null>(null)
  const headerDirRef = useRef<'horizontal' | 'vertical' | null>(null)
  function onHeaderTouchStart(e: React.TouchEvent) {
    const t = e.touches[0]
    headerTouchStartRef.current = { x: t.clientX, y: t.clientY }
    headerDirRef.current = null
  }
  function onHeaderTouchMove(e: React.TouchEvent) {
    if (!headerTouchStartRef.current) return
    const t = e.touches[0]
    const dx = t.clientX - headerTouchStartRef.current.x
    const dy = t.clientY - headerTouchStartRef.current.y
    if (headerDirRef.current === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      headerDirRef.current = Math.abs(dx) > Math.abs(dy) * 1.5 ? 'horizontal' : 'vertical'
    }
  }
  function onHeaderTouchEnd(e: React.TouchEvent) {
    const start = headerTouchStartRef.current
    const dir = headerDirRef.current
    headerTouchStartRef.current = null
    headerDirRef.current = null
    if (!start || dir !== 'horizontal' || drillStack.length > 0) return
    const dx = e.changedTouches[0].clientX - start.x
    if (Math.abs(dx) < 50) return
    if (dx < 0 && tab === 'pages') switchTab('journal')
    else if (dx > 0 && tab === 'journal') switchTab('pages')
  }

  const nonJournalPages = pages.filter(function(p) { return p.type !== 'journal' && !p.deleted_at })
  const journalEntries = pages.filter(function(p) { return p.type === 'journal' && !p.deleted_at })
  const favorites = nonJournalPages.filter(function(p) { return p.favorite }).sort(function(a, b) { return (a.favorite_position ?? 999) - (b.favorite_position ?? 999) })

  const canReorder = favorites.length > 1 && !selectMode
  const reordering = reorderFavorites && canReorder

  const recentPages = [...nonJournalPages]
    .sort(function(a, b) { return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime() })
    .slice(0, 6)
    .filter(function(p) { return !p.favorite })

  const currentParentId = drillStack.length > 0 ? drillStack[drillStack.length - 1].id : null
  const sortedPages = nonJournalPages
    .filter(function(p) { return p.parent_id === currentParentId })
    .sort(function(a, b) { return a.position - b.position })
  const sortedJournal = [...journalEntries].sort(function(a, b) {
    return new Date(b.created_at || '').getTime() - new Date(a.created_at || '').getTime()
  })
  const visibleJournal = sortedJournal.slice(0, journalLimit)
  const journalHasMore = sortedJournal.length > journalLimit

  useEffect(() => {
    if (!journalSentinelRef.current || !journalHasMore) return
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setJournalLimit(function(l) { return l + MOBILE_JOURNAL_PAGE })
    }, { threshold: 0.1 })
    obs.observe(journalSentinelRef.current)
    return () => obs.disconnect()
  }, [journalHasMore])

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--app-bg)' }}>
      <style>{`
        @keyframes _tabInRight { from { opacity: 0; transform: translateX(18px) } to { opacity: 1; transform: translateX(0) } }
        @keyframes _tabInLeft { from { opacity: 0; transform: translateX(-18px) } to { opacity: 1; transform: translateX(0) } }
      `}</style>
      {showSearch && (
        <MobileSearchOverlay
          pages={pages}
          onSelect={function(p) { onSelect(p) }}
          onClose={() => setShowSearch(false)}
          onSelectTag={tag => { setShowSearch(false); onSelectTag(tag) }}
        />
      )}

      <div className="flex items-center justify-between px-4 pb-2 flex-shrink-0"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 14px)' }}>
        <a href="/app" onClick={onGoHome} className="flex items-center gap-2 min-h-[44px]" title="Revenir à l'accueil">
          <img src="/apple-touch-icon.png" alt="" className="w-7 h-7 rounded-xl flex-shrink-0" />
          <span className="font-semibold text-lg" style={{ color: 'var(--text-primary)' }}>Idée</span>
        </a>
        {/* Une seule entrée : cinq boutons emoji en haut d'un écran de
            téléphone faisaient barre d'outils plus que repère. Tags, révision,
            vue récente et corbeille ont rejoint la recherche (tags) et les
            paramètres (le reste). Icône au trait, comme sur desktop. */}
        <button
          onClick={onShowSettings}
          className="w-11 h-11 -mr-1 flex items-center justify-center rounded-xl"
          style={{ color: 'var(--text-muted)' }}
          title="Réglages"
          aria-label="Réglages"
        >
          <i className="ti ti-settings" style={{ fontSize: '19px' }} />
        </button>
      </div>

      <div className="flex px-3 gap-1 pb-2 flex-shrink-0"
        onTouchStart={onHeaderTouchStart} onTouchMove={onHeaderTouchMove} onTouchEnd={onHeaderTouchEnd}>
        <button
          onClick={() => { switchTab('pages'); setDrillStack([]) }}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-medium transition-colors"
          style={{ background: tab === 'pages' ? 'var(--selected-bg)' : 'transparent', color: tab === 'pages' ? 'var(--text-primary)' : 'var(--text-muted)' }}
        >
          <i className="ti ti-file-text" /><span>Pages</span>
        </button>
        <button
          onClick={() => switchTab('journal')}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-medium transition-colors"
          style={{ background: tab === 'journal' ? 'var(--selected-bg)' : 'transparent', color: tab === 'journal' ? 'var(--text-primary)' : 'var(--text-muted)' }}
        >
          <i className="ti ti-notebook" /><span>Journal</span>
          {journalCount > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: 'var(--hover-bg)', color: 'var(--text-muted)' }}>
              {journalCount}
            </span>
          )}
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 pb-2" style={{ overscrollBehaviorY: 'contain' }}
        onTouchStart={onContentTouchStart} onTouchMove={onContentTouchMove} onTouchEnd={onContentTouchEnd}>
        {(pullDistance > 0 || isRefreshing) && (
          <div className="flex items-center justify-center overflow-hidden transition-[height] duration-150"
            style={{ height: isRefreshing ? PULL_THRESHOLD : pullDistance, color: 'var(--text-muted)', fontSize: 12 }}>
            <span style={{ transform: !isRefreshing && pullDistance >= PULL_THRESHOLD ? 'rotate(180deg)' : 'none', transition: 'transform 150ms', display: 'inline-block', marginRight: 6 }}>
              <i className={`ti ${isRefreshing ? 'ti-refresh animate-spin' : 'ti-arrow-down'}`} />
            </span>
            {isRefreshing ? 'Actualisation…' : pullDistance >= PULL_THRESHOLD ? 'Relâcher pour actualiser' : 'Tirer pour actualiser'}
          </div>
        )}
        <div key={tab} style={{ animation: `${tabAnim === 'from-right' ? '_tabInRight' : '_tabInLeft'} 220ms cubic-bezier(0.22,1,0.36,1) both` }}>
        {tab === 'pages' ? (
          <>
            {favorites.length > 0 && (
              <>
                <div className="flex items-center justify-between">
                  <p className="px-2 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Favoris</p>
                  {canReorder && (
                    <button onClick={() => setReorderFavorites(!reordering)}
                      className="relative z-10 h-11 -my-3 px-3 text-xs font-medium"
                      style={{ color: reordering ? 'var(--accent)' : 'var(--text-muted)' }}>
                      {reordering ? 'Terminé' : 'Réorganiser'}
                    </button>
                  )}
                </div>
                {reordering ? (
                  <MobileFavoritesReorder favorites={favorites} onReorder={onReorderFavorites} />
                ) : favorites.map(function(page) {
                  return (
                    <SwipeableRow key={page.id} onSwipeLeft={() => onDeleteRequest(page.id)} onSwipeRight={() => onToggleFavorite(page.id)}
                      onLongPress={onDeleteMany ? () => enterSelectMode(page.id) : undefined} selectMode={selectMode}>
                      <PageRow page={page} selectedId={selectedId}
                        onSelect={selectMode ? () => toggleSelected(page.id) : onSelect}
                        onToggleFavorite={onToggleFavorite}
                        onShowActions={selectMode ? undefined : setActionSheetPage}
                        selectMode={selectMode} checked={selectedIds.has(page.id)} />
                    </SwipeableRow>
                  )
                })}
                <div className="mx-2 my-2" style={{ borderTop: '1px solid var(--border-light)' }} />
              </>
            )}
            {recentPages.length > 0 && (
              <>
                <p className="px-2 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Récents</p>
                {recentPages.map(function(page) {
                  return (
                    <SwipeableRow key={page.id} onSwipeLeft={() => onDeleteRequest(page.id)} onSwipeRight={() => onToggleFavorite(page.id)}
                      onLongPress={onDeleteMany ? () => enterSelectMode(page.id) : undefined} selectMode={selectMode}>
                      <PageRow page={page} selectedId={selectedId}
                        onSelect={selectMode ? () => toggleSelected(page.id) : onSelect}
                        onToggleFavorite={onToggleFavorite}
                        onShowActions={selectMode ? undefined : setActionSheetPage}
                        selectMode={selectMode} checked={selectedIds.has(page.id)} />
                    </SwipeableRow>
                  )
                })}
                <div className="mx-2 my-2" style={{ borderTop: '1px solid var(--border-light)' }} />
              </>
            )}
            {/* Breadcrumb drill-down */}
            {drillStack.length > 0 ? (
              <div className="flex items-center gap-1 px-2 pt-1 pb-1 flex-wrap">
                <button
                  onClick={() => setDrillStack([])}
                  className="text-[11px] flex-shrink-0 py-0.5 px-1 rounded"
                  style={{ color: 'var(--accent)' }}
                >Pages</button>
                {drillStack.map(function(crumb, i) {
                  return (
                    <span key={crumb.id} className="flex items-center gap-1 flex-shrink-0">
                      <span style={{ color: 'var(--text-faint)', fontSize: 10 }}>/</span>
                      <button
                        onClick={() => setDrillStack(function(s) { return s.slice(0, i + 1) })}
                        className="text-[11px] py-0.5 px-1 rounded truncate max-w-[120px]"
                        style={{ color: i === drillStack.length - 1 ? 'var(--text-primary)' : 'var(--accent)' }}
                      >{crumb.icon} {crumb.title || 'Sans titre'}</button>
                    </span>
                  )
                })}
              </div>
            ) : (
              <p className="px-2 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Pages</p>
            )}
            {sortedPages.length === 0 && (
              <p className="text-sm px-2 py-4 text-center" style={{ color: 'var(--text-muted)' }}>Aucune page</p>
            )}
            {sortedPages.map(function(page) {
              const hasChildren = nonJournalPages.some(function(p) { return p.parent_id === page.id })
              return (
                <SwipeableRow key={page.id} onSwipeLeft={() => onDeleteRequest(page.id)} onSwipeRight={hasChildren ? undefined : () => onToggleFavorite(page.id)}
                  onLongPress={onDeleteMany ? () => enterSelectMode(page.id) : undefined} selectMode={selectMode}>
                  <PageRow page={page} selectedId={selectedId}
                    onSelect={selectMode ? () => toggleSelected(page.id) : onSelect}
                    onToggleFavorite={onToggleFavorite}
                    hasChildren={hasChildren}
                    onDrillDown={selectMode ? undefined : function(p) { setDrillStack(function(s) { return [...s, { id: p.id, title: p.title || 'Sans titre', icon: p.icon || '📄' }] }) }}
                    onShowActions={selectMode ? undefined : setActionSheetPage}
                    selectMode={selectMode} checked={selectedIds.has(page.id)}
                  />
                </SwipeableRow>
              )
            })}
          </>
        ) : (
          <>
            {sortedJournal.length === 0 && (
              <p className="text-sm px-2 py-4 text-center" style={{ color: 'var(--text-muted)' }}>Aucune entrée. Crée la première !</p>
            )}
            {sortedJournal.length > 0 && (
              <p className="px-2 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                {sortedJournal.length} entrée{sortedJournal.length > 1 ? 's' : ''}
              </p>
            )}
            {visibleJournal.map(function(entry) {
              return (
                <SwipeableRow key={entry.id} onSwipeLeft={() => onDeleteRequest(entry.id)}
                  onLongPress={onDeleteMany ? () => enterSelectMode(entry.id) : undefined} selectMode={selectMode}>
                  <JournalRow entry={entry} selectedId={selectedId}
                    onSelect={selectMode ? () => toggleSelected(entry.id) : onSelect}
                    onToggleFavorite={onToggleFavorite}
                    selectMode={selectMode} checked={selectedIds.has(entry.id)} />
                </SwipeableRow>
              )
            })}
            {journalHasMore && <div ref={journalSentinelRef} className="h-8" />}
          </>
        )}
        </div>
      </div>

      {/* Bottom nav — deux actions, remplacée par la barre de sélection multiple */}
      {selectMode ? (
        <div
          className="flex-shrink-0 flex items-stretch gap-2 px-3 pt-2"
          style={{
            paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)',
            borderTop: '1px solid var(--border)',
            background: 'var(--app-bg)',
          }}
        >
          <button
            onClick={exitSelectMode}
            className="flex items-center justify-center px-4 py-3 rounded-2xl text-sm font-medium transition-colors flex-shrink-0"
            style={{ background: 'var(--selected-bg)', color: 'var(--text-secondary)' }}
          >
            Annuler
          </button>
          <span className="flex-1 flex items-center justify-center text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            {selectedIds.size} sélectionnée{selectedIds.size > 1 ? 's' : ''}
          </span>
          <button
            onClick={() => { if (onDeleteMany && selectedIds.size > 0) onDeleteMany([...selectedIds]); exitSelectMode() }}
            disabled={selectedIds.size === 0}
            className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl text-sm font-medium transition-colors flex-shrink-0"
            style={{ background: selectedIds.size > 0 ? '#ef4444' : 'var(--selected-bg)', color: selectedIds.size > 0 ? '#fff' : 'var(--text-faint)' }}
          >
            <i className="ti ti-trash" />
            <span>Supprimer</span>
          </button>
        </div>
      ) : (
        // Marges latérales et basses élargies, coins nettement plus ronds :
        // collés aux bords avec un rayon de 16px, ces deux boutons juraient
        // avec l'arrondi de l'écran de l'iPhone qui les encadre.
        <div
          className="flex-shrink-0 flex items-stretch gap-2.5 px-4 pt-3"
          style={{
            paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
            borderTop: '1px solid var(--border)',
            background: 'var(--app-bg)',
          }}
        >
          <button
            onClick={() => tab === 'journal' ? onAddJournalEntry() : onAdd(currentParentId)}
            className="flex-1 flex items-center justify-center gap-2 text-sm font-medium transition-colors"
            style={{ background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)', height: 52, borderRadius: 26 }}
          >
            <i className={`ti ${tab === 'journal' ? 'ti-pencil' : 'ti-plus'}`} style={{ fontSize: '15px' }} />
            <span>{tab === 'journal' ? 'Nouvelle entrée' : drillStack.length > 0 ? 'Nouvelle sous-page' : 'Nouvelle page'}</span>
          </button>
          {/* Loupe seule, en rond : le libellé « Rechercher » prenait un tiers
              de la largeur pour une action qu'une icône suffit à désigner. */}
          <button
            onClick={() => setShowSearch(true)}
            aria-label="Rechercher"
            title="Rechercher"
            className="flex items-center justify-center transition-colors flex-shrink-0"
            style={{ background: 'var(--selected-bg)', color: 'var(--text-secondary)', width: 52, height: 52, borderRadius: '50%' }}
          >
            <i className="ti ti-search" style={{ fontSize: '18px' }} />
          </button>
        </div>
      )}

      {actionSheetPage && (
        <MobilePageActionSheet
          page={actionSheetPage}
          onClose={() => setActionSheetPage(null)}
          onAddSubpage={() => onAdd(actionSheetPage.id)}
          onMoveTo={() => onMoveTo(actionSheetPage.id)}
          onDuplicate={() => onDuplicate(actionSheetPage.id)}
          onDelete={() => onDeleteRequest(actionSheetPage.id)}
        />
      )}
    </div>
  )
}

function PageRow({ page, selectedId, onSelect, onToggleFavorite, onDrillDown, hasChildren, onShowActions, selectMode, checked }: {
  page: Page, selectedId: string | null,
  onSelect: (p: Page) => void,
  onToggleFavorite: (id: string) => void,
  hasChildren?: boolean,
  onDrillDown?: (p: Page) => void,
  onShowActions?: (p: Page) => void,
  selectMode?: boolean, checked?: boolean,
}) {
  return (
    <div
      onClick={() => hasChildren && onDrillDown ? onDrillDown(page) : onSelect(page)}
      className={`flex items-center gap-2 px-3 py-3 rounded-xl cursor-pointer transition-colors mobile-row-hover ${selectedId === page.id ? 'mobile-row-selected' : ''}`}
    >
      {selectMode && <SelectCheckbox checked={checked} />}
      <span className="text-xl flex-shrink-0">{page.icon || '📄'}</span>
      <span className="flex-1 min-w-0 text-sm truncate" style={{ color: 'var(--text-primary)' }}>{page.title || 'Sans titre'}</span>
      {!selectMode && !hasChildren && (
        <button
          onClick={e => { e.stopPropagation(); onToggleFavorite(page.id) }}
          aria-label={page.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          className="flex-shrink-0 w-11 h-11 -my-2 -mx-1 flex items-center justify-center rounded-lg text-sm transition-colors"
          style={{ color: page.favorite ? 'var(--accent)' : 'var(--text-faint)' }}
        >
          <i className="ti ti-star" />
        </button>
      )}
      {!selectMode && onShowActions && (
        <button
          onClick={e => { e.stopPropagation(); onShowActions(page) }}
          className="flex-shrink-0 w-11 h-11 -my-2 -mx-1 flex items-center justify-center rounded-lg text-base transition-colors"
          style={{ color: 'var(--text-faint)' }}
          aria-label="Plus d'actions"
        ><i className="ti ti-dots" /></button>
      )}
      {!selectMode && hasChildren && (
        <>
          <button
            onClick={e => { e.stopPropagation(); onSelect(page) }}
            className="flex-shrink-0 w-11 h-11 -my-2 -mx-1 flex items-center justify-center rounded-lg text-xs transition-colors"
            style={{ color: 'var(--text-faint)' }}
            aria-label="Ouvrir la page"
          ><i className="ti ti-arrow-up-right" /></button>
          <i className="ti ti-chevron-right flex-shrink-0 text-sm" style={{ color: 'var(--text-faint)' }} aria-hidden />
        </>
      )}
    </div>
  )
}

function MobilePageActionSheet({ page, onClose, onAddSubpage, onMoveTo, onDuplicate, onDelete }: {
  page: Page
  onClose: () => void
  onAddSubpage: () => void
  onMoveTo: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  function Item({ icon, label, onClick, danger }: { icon: string; label: string; onClick: () => void; danger?: boolean }) {
    return (
      <button onClick={() => { onClick(); onClose() }}
        className="w-full flex items-center gap-3 px-4 py-3.5 text-sm text-left active:opacity-60"
        style={{ color: danger ? '#ef4444' : 'var(--text-primary)' }}>
        <i className={`ti ti-${icon} flex-shrink-0`} style={{ fontSize: '17px', width: '20px', textAlign: 'center' }} />
        <span>{label}</span>
      </button>
    )
  }
  return (
    <div className="fixed inset-0 z-[400] flex items-end" role="dialog" aria-modal="true" aria-label={page.title || 'Sans titre'} style={{ background: 'rgba(0,0,0,0.4)' }} onClick={onClose}>
      <div className="w-full rounded-t-2xl overflow-hidden" style={{ background: 'var(--card-bg)' }} onClick={e => e.stopPropagation()}>
        <div className="w-10 h-1 rounded-full mx-auto mt-3 mb-1" style={{ background: 'var(--border)' }} />
        <div className="px-4 py-3 flex items-center gap-2 text-sm font-medium" style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-primary)' }}>
          <span className="flex-shrink-0">{page.icon || '📄'}</span>
          <span className="truncate">{page.title || 'Sans titre'}</span>
        </div>
        <div className="py-1">
          <Item icon="file-plus" label="Ajouter une sous-page" onClick={onAddSubpage} />
          <Item icon="folder-symlink" label="Déplacer vers…" onClick={onMoveTo} />
          <Item icon="copy" label="Dupliquer" onClick={onDuplicate} />
        </div>
        <div style={{ height: '1px', background: 'var(--border)' }} />
        <div className="py-1">
          <Item icon="trash" label="Mettre à la corbeille" onClick={onDelete} danger />
        </div>
        <div style={{ height: 'env(safe-area-inset-bottom, 0px)' }} />
      </div>
    </div>
  )
}

export function MobileTopBar({ onBack, backLabel = 'Pages', saveState, safeTop = true }: {
  onBack: () => void
  backLabel?: string
  saveState: SaveState
  // `false` quand la note est présentée en drawer : le haut du panneau n'est
  // plus le haut de l'écran, la marge d'encoche est déjà prise par le drawer.
  safeTop?: boolean
}) {
  return (
    <div className="md:hidden flex items-center gap-2 px-3 pb-1 flex-shrink-0"
      style={{ paddingTop: safeTop ? 'calc(env(safe-area-inset-top, 0px) + 10px)' : '4px' }}>
      <button
        onClick={onBack}
        className="flex items-center gap-1 py-2 px-2 rounded-xl active:opacity-60 transition-opacity"
        style={{ color: 'var(--accent)', minWidth: 44, minHeight: 44 }}
      >
        <svg width="9" height="15" viewBox="0 0 9 15" fill="none" style={{ flexShrink: 0 }}>
          <path d="M8 1L1.5 7.5L8 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <span className="text-sm font-medium ml-0.5">{backLabel}</span>
      </button>
      <div className="flex-1" />
      <SaveIndicator saveState={saveState} />
    </div>
  )
}

export function MobileBottomNav(_: any) { return null }
export function MobilePageDrawer(_: any) { return null }
