'use client'
import { useState, useRef, useCallback, useEffect, startTransition } from 'react'
import { createClient } from '@/lib/supabase/client'
import Editor from './Editor'
import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors, type CollisionDetection, type DragStartEvent, type DragEndEvent, type DragOverEvent } from '@dnd-kit/core'

// Collision detection vertical uniquement (ignore le décalage horizontal des items indentés)
const closestVertical: CollisionDetection = ({ collisionRect, droppableRects, droppableContainers }) => {
  let bestId = null as null | string | number
  let bestDist = Infinity
  for (const container of droppableContainers) {
    const rect = droppableRects.get(container.id)
    if (!rect) continue
    const dist = Math.abs((rect.top + rect.bottom) / 2 - (collisionRect.top + collisionRect.bottom) / 2)
    if (dist < bestDist) { bestDist = dist; bestId = container.id }
  }
  return bestId != null ? [{ id: bestId }] : []
}
import { Page } from './types'
import { PAGE_META_COLUMNS } from '@/lib/pageColumns'
import { clearRuntimeCache } from '@/lib/runtimeCache'
import { planTagRename } from '@/lib/tagOps'
import { getAncestorIds, getDescendantIds, slugify, extractStoragePaths, canonicalTags, mergeTagVariants } from './utils'
import { useIsMobile, useToggleFavorite, usePageSaver, useRealtimePages } from './hooks'
import { PagePickerModal } from './components/PagePickerModal'
import { MoveToModal } from './components/MoveToModal'
import { SidebarContextMenu } from './components/SidebarContextMenu'
import { SearchBar } from './components/SearchBar'
import { PageTree, FavoritesSection } from './components/PageTree'
import { SubpagesList } from './components/SubpagesList'
import { MobileHomeView, MobileTopBar, useSwipeDownToDismiss } from './components/MobileNav'
import { ConfirmTrashModal } from './components/ActionsMenu'
import { JournalList } from './components/JournalView'
import { useTheme } from './useTheme'
import { TagsView } from './components/TagsView'
import { PageHeader } from './components/PageHeader'
import { toast, Toaster } from './components/Toast'
import VersionToast from './components/VersionToast'
import type { Template } from './components/TemplateModal'
import QuickCapture from './components/QuickCapture'
import PortalView from './components/portal/PortalView'
import {
  createTodoPage, createPortalPage, convertPageToPortal, convertPortalToPage, savePortalConfig,
  normalizePortalConfig, type PortalTodoEntry, type NormalizedPortalConfig,
} from '@/lib/portal'
import dynamic from 'next/dynamic'

// Panneaux ouverts à la demande : hors du bundle initial, chargés au premier
// affichage (le téléchargement prend moins qu'une animation d'ouverture).
const SettingsPanel = dynamic(() => import('./components/SettingsPanel').then(m => m.SettingsPanel), { ssr: false })
const HistoryModal = dynamic(() => import('./components/HistoryModal').then(m => m.HistoryModal), { ssr: false })
const TrashPanel = dynamic(() => import('./components/TrashPanel').then(m => m.TrashPanel), { ssr: false })
const TemplateModal = dynamic(() => import('./components/TemplateModal'), { ssr: false })
const RecentView = dynamic(() => import('./components/RecentView'), { ssr: false })
const ReviewMode = dynamic(() => import('./components/ReviewMode'), { ssr: false })
const PortalConfigModal = dynamic(() => import('./components/portal/PortalConfigModal'), { ssr: false })
const TagsManager = dynamic(() => import('./components/TagsManager'), { ssr: false })

export type { Page }

// Placeholder affiché le temps que le corps d'une note se charge (fenêtre
// très courte : hydratation de fond ou fetch à la demande).
function ContentLoading({ isMobile }: { isMobile: boolean }) {
  return (
    <div className="py-6" style={{ paddingLeft: isMobile ? 16 : 52, paddingRight: isMobile ? 16 : 52 }}>
      <div className="animate-pulse flex flex-col gap-3" style={{ maxWidth: 720 }}>
        <div style={{ height: 14, width: '85%', borderRadius: 6, background: 'var(--hover-bg)' }} />
        <div style={{ height: 14, width: '70%', borderRadius: 6, background: 'var(--hover-bg)' }} />
        <div style={{ height: 14, width: '78%', borderRadius: 6, background: 'var(--hover-bg)' }} />
      </div>
    </div>
  )
}

// ── Test : note en drawer sur mobile ────────────────────────────────────────
// Quand ce drapeau est actif, ouvrir une note sur mobile ne remplace plus la
// liste : la note glisse par-dessus dans une feuille arrondie ancrée en bas
// (la liste reste visible derrière, assombrie). Le geste de fermeture par
// swipe down existant devient le geste natif du drawer ; le backdrop ferme
// aussi. Mettre à `false` pour revenir à la vue plein écran.
const NOTE_DRAWER_MOBILE = true

export default function App({ initialPages, userId, userEmail, initialPageId }: { initialPages: Page[], userId: string, userEmail?: string, initialPageId?: string }) {
  const [pages, setPages] = useState<Page[]>(initialPages)
  const [showTrash, setShowTrash] = useState(false)
  const [showJournal, setShowJournal] = useState(false)
  const [showTags, setShowTags] = useState(false)
  const [tagsInitialTag, setTagsInitialTag] = useState<string | undefined>(undefined)
  const [showSettings, setShowSettings] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [justCreatedId, setJustCreatedId] = useState<string | null>(null)
  const [showMore, setShowMore] = useState(false)
  const [showTemplateModal, setShowTemplateModal] = useState(false)
  // Portail dont la modale de configuration est ouverte (id), sinon null.
  const [portalConfigId, setPortalConfigId] = useState<string | null>(null)
  const [showTagsManager, setShowTagsManager] = useState(false)
  const [showQuickCapture, setShowQuickCapture] = useState(false)
  const [showRecent, setShowRecent] = useState(false)
  const [showReview, setShowReview] = useState(false)
  const { theme, setTheme } = useTheme()
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; pageId: string } | null>(null)
  const [moveToPageId, setMoveToPageId] = useState<string | null>(null)
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({})
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const [overPosition, setOverPosition] = useState<'before' | 'after' | 'inside' | null>(null)
  const [splitMode, setSplitMode] = useState(false)
  const [selectedRight, setSelectedRight] = useState<Page | null>(null)
  const [scrolledPastRight, setScrolledPastRight] = useState(false)
  const [pagePicker, setPagePicker] = useState<'left' | 'right' | null>(null)
  const [showCmdPalette, setShowCmdPalette] = useState(false)
  const addingPageRef = useRef(false)
  // Swipe-back depuis le bord gauche (mobile)
  const swipeTouchStartX = useRef(0)
  const swipeTouchStartY = useRef(0)
  function onSwipeTouchStart(e: React.TouchEvent) {
    swipeTouchStartX.current = e.touches[0].clientX
    swipeTouchStartY.current = e.touches[0].clientY
  }
  function onSwipeTouchEnd(e: React.TouchEvent) {
    if (!isMobile || !selected) return
    const dx = e.changedTouches[0].clientX - swipeTouchStartX.current
    const dy = Math.abs(e.changedTouches[0].clientY - swipeTouchStartY.current)
    if (swipeTouchStartX.current < 40 && dx > 72 && dy < 80) {
      if (selected.type === 'journal') setShowJournal(true)
      setSelected(null)
    }
  }
  const pointerYRef = useRef(0)
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hoverOverIdRef = useRef<string | null>(null)
  const searchBarRef = useRef<{ focus: () => void }>(null)
  const mainScrollRef = useRef<HTMLDivElement>(null)
  const mainScrollRefRight = useRef<HTMLDivElement>(null)
  // Swipe vers le bas pour fermer une note/entrée de journal ouverte —
  // vient s'ajouter au swipe-retour horizontal existant. Le transform/geste
  // (sheetRef) vit sur une enveloppe non scrollable distincte du panneau qui
  // scrolle réellement (mainScrollRef, passé ici comme scrollRef pour lire
  // le vrai scrollTop) — même séparation que les modales Paramètres/Tags.
  // `noteBodyRef` couvre tout le contenu défilable — en-tête de la note
  // (titre, tags, couverture) et en-tête compact collé en haut compris, pas
  // seulement le corps du texte. Le geste n'y est donc armé que depuis le
  // haut du scroll. Armer sans condition tout ce qui n'est pas le corps du
  // texte volait le scroll là où le pouce se pose justement : sur une note à
  // grand en-tête, celui-ci occupe l'essentiel de l'écran, et tirer vers le
  // bas fermait la note (ou bloquait le défilement via preventDefault) au
  // lieu de la faire défiler. Seule la poignée du drawer, qui ne défile pas,
  // reste armée sans condition.
  const noteBodyRef = useRef<HTMLDivElement>(null)
  const swipeCloseNote = useSwipeDownToDismiss(() => {
    if (!isMobile || !selected) return
    if (selected.type === 'journal') { setSelected(null); setShowJournal(true) }
    else setSelected(null)
  }, noteBodyRef, mainScrollRef)
  const [scrolledPast, setScrolledPast] = useState(false)
  // Le drawer garde une seule position. Il montait en plein écran dès 8px de
  // défilement et redescendait en haut : redimensionner la zone qui défile
  // pendant l'inertie d'iOS faisait sauter la lecture, et le rebond en haut
  // le faisait osciller entre les deux positions.
  // Sortie animée du drawer mobile : la note reste montée le temps que la
  // feuille redescende.
  const [drawerClosing, setDrawerClosing] = useState(false)
  const drawerCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (drawerCloseTimerRef.current) clearTimeout(drawerCloseTimerRef.current) }, [])
  const isMobile = useIsMobile()

  // Signale à l'ouverture (`AppSplash`) que l'app est là. Le drapeau double
  // l'événement : un composant monté après ce point ne verrait jamais passer
  // l'événement, mais lit le drapeau.
  useEffect(() => {
    ;(window as any).__ideeReady = true
    window.dispatchEvent(new Event('idee:ready'))
  }, [])

  const toggleFavorite = useToggleFavorite(pages, setPages)
  const { saveState, queueSave } = usePageSaver(userId, pages)

  // ── Hydratation du contenu ──────────────────────────────────────────────
  // Le serveur ne renvoie pas `content` (sauf pour la page ouverte via l'URL).
  // On garde la trace des pages dont le corps est chargé : au montage, une
  // seule requête récupère tous les contenus en arrière-plan ; une page
  // sélectionnée avant la fin de l'hydratation est chargée à la demande.
  const [hydratedIds, setHydratedIds] = useState<Set<string>>(
    () => new Set(initialPages.filter(p => p.content != null).map(p => p.id))
  )
  const hydratedRef = useRef(hydratedIds)
  useEffect(() => { hydratedRef.current = hydratedIds }, [hydratedIds])

  // Marque une page comme ayant son contenu chargé (nouvelle page, doublon…).
  const markHydrated = useCallback((id: string) => {
    hydratedRef.current = new Set(hydratedRef.current).add(id)
    setHydratedIds(hydratedRef.current)
  }, [])

  // Contenus produits/chargés localement par page : sert à reconnaître l'écho
  // de nos propres sauvegardes Realtime et à ne pas le confondre avec une
  // édition venue d'un autre appareil. Borné aux ~12 dernières valeurs.
  const localContentsRef = useRef<Map<string, string[]>>(new Map())
  const recordLocalContent = useCallback((pageId: string, content: string) => {
    const list = localContentsRef.current.get(pageId) || []
    list.push(content)
    if (list.length > 12) list.shift()
    localContentsRef.current.set(pageId, list)
  }, [])

  // ── Resynchronisation au montage ────────────────────────────────────────
  // Le service worker affiche d'abord le dernier accueil reçu (public/sw.js) :
  // `initialPages` peut donc dater de l'ouverture précédente. On relit les
  // métadonnées une fois, en gardant tout champ déjà modifié ici entre-temps.
  // Tant que ce n'est pas fait (`synced`), aucune écriture automatique ne doit
  // partir de ces données.
  const [synced, setSynced] = useState(false)
  const syncRef = useRef<Promise<void> | null>(null)
  const syncFromServer = useCallback(async () => {
    if (!navigator.onLine) return
    const client = createClient()
    const { data: { session }, error: authError } = await client.auth.getSession()
    if (authError) return
    if (!session || session.user.id !== userId) {
      // Accueil d'une session terminée ou d'un autre compte.
      await clearRuntimeCache()
      window.location.replace(session ? '/app' : '/login')
      return
    }
    const { data, error } = await client.from('pages').select(PAGE_META_COLUMNS).order('position', { ascending: true })
    if (error || !data) return
    const rows = new Map((data as unknown as Page[]).map(r => [r.id, r]))
    const initial = new Map(initialPages.map(p => [p.id, p]))
    const merge = (p: Page): Page => {
      const row = rows.get(p.id) as any, before = initial.get(p.id) as any
      if (!row || !before) return p
      const next: any = { ...p }
      for (const k of Object.keys(row)) if ((p as any)[k] === before[k]) next[k] = row[k]
      return next
    }
    // Absente du serveur : supprimée ailleurs, sauf si elle vient d'être créée ici.
    const gone = (id: string) => initial.has(id) && !rows.has(id)
    const known = new Set(pagesRef.current.map(p => p.id))
    // Une page découverte ici n'a pas encore son texte.
    hydratedRef.current = new Set([...hydratedRef.current].filter(id => known.has(id) || !rows.has(id)))
    setHydratedIds(hydratedRef.current)
    setPages(prev => {
      const have = new Set(prev.map(p => p.id))
      return [
        ...prev.filter(p => !gone(p.id)).map(merge),
        ...[...rows.values()].filter(r => !have.has(r.id) && !initial.has(r.id)),
      ]
    })
    const mergeOpen = (p: Page | null) => {
      if (!p || gone(p.id)) return null
      const next = merge(p)
      return next.deleted_at ? null : next
    }
    setSelected(mergeOpen)
    setSelectedRight(mergeOpen)
    setSynced(true)
    // Note ouverte par son adresse, servie depuis le cache et modifiée depuis.
    const open = initialPageId ? initial.get(initialPageId) : undefined
    const row = open && rows.get(open.id)
    if (open && row && row.updated_at !== open.updated_at
      && pagesRef.current.find(p => p.id === open.id)?.content === open.content) void reloadPageContent(open.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (synced) return
    const run = () => { syncRef.current = syncFromServer().catch(() => {}) }
    run()
    window.addEventListener('online', run)
    return () => window.removeEventListener('online', run)
  }, [synced, syncFromServer])

  // Lancée une fois l'app affichée et le fil principal au repos : sur mobile,
  // ce téléchargement (le corps de toutes les pages) concurrençait le premier
  // rendu et la page qu'on vient d'ouvrir.
  useEffect(() => {
    let cancelled = false
    const w = window as any
    const run = async () => {
      // Après la resynchronisation, pour remplir aussi les pages qu'elle ajoute.
      await syncRef.current
      if (cancelled) return
      const { data, error } = await createClient().from('pages').select('id, content')
      if (cancelled || error || !data) return
      const byId = new Map(data.map(r => [r.id as string, (r.content ?? '') as string]))
      // On ne remplit que les pages non encore hydratées : ne jamais écraser
      // le contenu d'une page déjà chargée (potentiellement en cours d'édition).
      setPages(prev => prev.map(p =>
        hydratedRef.current.has(p.id) ? p : { ...p, content: byId.get(p.id) ?? '' }
      ))
      // Union (pas remplacement) : ne pas « déshydrater » une page créée
      // pendant la fenêtre de chargement.
      setHydratedIds(new Set([...hydratedRef.current, ...data.map(r => r.id as string)]))
    }
    const handle = w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 2500 }) : setTimeout(run, 1200)
    return () => {
      cancelled = true
      if (w.cancelIdleCallback) w.cancelIdleCallback(handle); else clearTimeout(handle)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Charge à la demande le contenu d'une page pas encore hydratée (cas d'une
  // sélection avant la fin de l'hydratation de fond).
  const ensureContent = useCallback(async (pageId: string) => {
    if (hydratedRef.current.has(pageId)) return
    const { data, error } = await createClient().from('pages').select('content').eq('id', pageId).single()
    if (error) return
    const content = data?.content ?? ''
    recordLocalContent(pageId, content)
    hydratedRef.current = new Set(hydratedRef.current).add(pageId)
    setHydratedIds(hydratedRef.current)
    setPages(prev => prev.map(p => p.id === pageId ? { ...p, content } : p))
    setSelected(prev => prev?.id === pageId ? { ...prev, content } : prev)
    setSelectedRight(prev => prev?.id === pageId ? { ...prev, content } : prev)
  }, [recordLocalContent])

  // Tirer pour actualiser (mobile) : re-synchronise les métadonnées depuis le
  // serveur — utile après une reprise de connexion ou un événement Realtime
  // manqué. Le contenu déjà hydraté localement est préservé.
  const refreshPages = useCallback(async () => {
    const { data, error } = await createClient().from('pages').select(PAGE_META_COLUMNS)
    if (error || !data) return
    setPages(prev => {
      const byId = new Map(prev.map(p => [p.id, p]))
      return (data as Page[]).map(row => ({ ...byId.get(row.id), ...row } as Page))
    })
  }, [])

  // Offline / online detection
  useEffect(() => {
    function onOffline() { toast('Connexion perdue — les modifications ne sont pas sauvegardées.', 'error') }
    function onOnline()  { toast('Connexion rétablie.', 'success') }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online',  onOnline)
    return () => { window.removeEventListener('offline', onOffline); window.removeEventListener('online', onOnline) }
  }, [])

  // Track pointer Y globally — throttled via rAF to avoid layout thrashing
  // Souris seulement : il ne sert qu'au glisser-déposer de la sidebar bureau.
  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return
    let frameId: number
    function onPointerMove(e: PointerEvent) {
      cancelAnimationFrame(frameId)
      frameId = requestAnimationFrame(() => { pointerYRef.current = e.clientY })
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    return () => { window.removeEventListener('pointermove', onPointerMove); cancelAnimationFrame(frameId) }
  }, [])
  const SIDEBAR_MIN = 200
  const SIDEBAR_MAX = 420
  const SIDEBAR_DEFAULT = 264
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT)
  const [sidebarHidden, setSidebarHidden] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    try {
      const parsed = parseInt(localStorage.getItem('sidebar_width') || '', 10)
      // Valeur corrompue ou absente → largeur par défaut (sinon width: NaNpx)
      if (Number.isFinite(parsed)) setSidebarWidth(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, parsed)))
    } catch {}
    setMounted(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const isResizing = useRef(false)

  function startResize(e: React.MouseEvent) {
    e.preventDefault()
    isResizing.current = true
    const startX = e.clientX
    const startW = sidebarWidth
    function onMove(ev: MouseEvent) {
      if (!isResizing.current) return
      const newW = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, startW + ev.clientX - startX))
      setSidebarWidth(newW)
    }
    function onUp() {
      isResizing.current = false
      setSidebarWidth(w => { localStorage.setItem('sidebar_width', String(w)); return w })
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const activePages = pages.filter(p => !p.deleted_at && p.type !== 'journal')
  const journalEntries = pages.filter(p => !p.deleted_at && p.type === 'journal')
  const trashedPages = pages.filter(p => !!p.deleted_at)

  const [selected, setSelected] = useState<Page | null>(() => {
    if (initialPageId) {
      const fromUrl = initialPages.find(p => p.id === initialPageId && !p.deleted_at)
      if (fromUrl) return fromUrl
    }
    return null
  })

  // ── Synchronisation temps réel (multi-onglets / multi-appareils) ──────────
  // Refs pour lire l'état courant sans réabonner le canal Realtime.
  const pagesRef = useRef(pages)
  useEffect(() => { pagesRef.current = pages }, [pages])
  const selectedRef = useRef(selected)
  useEffect(() => { selectedRef.current = selected })
  const selectedRightRef = useRef(selectedRight)
  useEffect(() => { selectedRightRef.current = selectedRight })
  // Throttle des notifications « modifiée ailleurs » (une par page / 20 s).
  const externalEditAtRef = useRef<Map<string, number>>(new Map())
  // Pages supprimées localement (corbeille ou définitivement). Un écho Realtime
  // périmé de nos propres écritures (une sauvegarde encore « en vol » au moment
  // de la suppression) porte l'ancien état (deleted_at à null) et ferait
  // « ressusciter » la note. On ignore donc tout événement Realtime pour ces
  // pages, jusqu'à une éventuelle restauration.
  const deletedTombstoneRef = useRef<Set<string>>(new Set())
  // Nonce pour forcer le remount de l'éditeur lors d'un rechargement manuel.
  const [editorNonce, setEditorNonce] = useState(0)

  const reloadPageContent = useCallback(async (pageId: string) => {
    const { data, error } = await createClient().from('pages').select('content').eq('id', pageId).single()
    if (error) return
    const content = data?.content ?? ''
    recordLocalContent(pageId, content)
    setPages(prev => prev.map(p => p.id === pageId ? { ...p, content } : p))
    setSelected(prev => prev?.id === pageId ? { ...prev, content } : prev)
    setSelectedRight(prev => prev?.id === pageId ? { ...prev, content } : prev)
    setEditorNonce(n => n + 1)
  }, [recordLocalContent])

  const applyRemoteUpsert = useCallback((row: Page) => {
    // Ne jamais ressusciter une page supprimée localement via un écho périmé.
    if (deletedTombstoneRef.current.has(row.id)) return
    const existing = pagesRef.current.find(p => p.id === row.id)
    const { content: incoming, ...restMeta } = row as Page & { content?: string }

    if (!existing) {
      // Page créée sur un autre appareil.
      if (incoming !== undefined) markHydrated(row.id)
      setPages(prev => prev.find(p => p.id === row.id) ? prev : [...prev, row])
      return
    }

    const openHere = selectedRef.current?.id === row.id || selectedRightRef.current?.id === row.id
    const contentDiffers = incoming !== undefined && incoming !== existing.content
    const isOwnEcho = incoming !== undefined && (localContentsRef.current.get(row.id) || []).includes(incoming)
    // Le titre est débounce/sérialisé (usePageSaver) mais reste sujet au même
    // risque d'écho périmé que le contenu : un flush portant une ancienne
    // valeur peut revenir après que l'utilisateur a déjà retapé plus loin.
    // Comme pour le contenu, on ne touche jamais au titre d'une page ouverte
    // ici — sinon la frappe en cours se fait écraser/tronquer par l'écho.
    const meta = openHere ? { ...restMeta, title: existing.title } : restMeta

    if (openHere && contentDiffers && !isOwnEcho) {
      // Édition distante d'une note ouverte ici : on ne clobbe jamais
      // l'éditeur. Métadonnées appliquées, contenu conservé, l'utilisateur
      // peut recharger pour voir la dernière version.
      const now = Date.now()
      if (now - (externalEditAtRef.current.get(row.id) || 0) > 20000) {
        externalEditAtRef.current.set(row.id, now)
        toast(`« ${row.title || 'Sans titre'} » a été modifiée sur un autre appareil.`, 'info',
          { label: 'Recharger', onAction: () => void reloadPageContent(row.id) })
      }
      setPages(prev => prev.map(p => p.id === row.id ? { ...p, ...meta } : p))
      setSelected(prev => prev?.id === row.id ? { ...prev, ...meta } : prev)
      setSelectedRight(prev => prev?.id === row.id ? { ...prev, ...meta } : prev)
      return
    }

    // Page non ouverte (ou écho / contenu identique) : on applique tout.
    // Pour une page ouverte dont le contenu ne diffère pas, inutile de
    // toucher au contenu (évite un remount inutile de l'éditeur).
    const applyContent = incoming !== undefined && !openHere
    if (applyContent) markHydrated(row.id)
    setPages(prev => prev.map(p => p.id === row.id
      ? { ...p, ...meta, content: applyContent ? incoming! : p.content }
      : p))
    setSelected(prev => prev?.id === row.id ? { ...prev, ...meta } : prev)
    setSelectedRight(prev => prev?.id === row.id ? { ...prev, ...meta } : prev)
  }, [markHydrated, reloadPageContent])

  const applyRemoteDelete = useCallback((id: string) => {
    if (!pagesRef.current.find(p => p.id === id)) return
    setPages(prev => prev.filter(p => p.id !== id))
    setSelected(prev => prev?.id === id ? null : prev)
    setSelectedRight(prev => prev?.id === id ? null : prev)
  }, [])

  useRealtimePages(userId, { onUpsert: applyRemoteUpsert, onDelete: applyRemoteDelete })

  // Fusionne les variantes d'un même tag (« poesie » / « poésie ») sous une
  // seule orthographe, y compris celles arrivées d'un autre appareil.
  useEffect(() => {
    if (!synced) return
    const canon = canonicalTags(pages)
    const fixes = pages
      .map(p => ({ p, tags: mergeTagVariants(p.tags || [], canon) }))
      .filter(({ p, tags }) => tags.join('\u0000') !== (p.tags || []).join('\u0000'))
    fixes.forEach(({ p, tags }) => updateTags(p.id, tags))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, synced])

  // L'app s'ouvre sur l'accueil. Une note refermée ne doit donc pas rester dans
  // l'adresse : un rechargement (mise à jour, iOS) la rouvrirait.
  useEffect(() => {
    if (selected || !window.location.pathname.startsWith('/app/p/')) return
    try { window.history.replaceState({}, '', '/app') } catch {}
  }, [selected])

  useEffect(() => {
    document.title = selected ? `Idée · ${selected.title || 'Sans titre'}` : 'Idée'
  }, [selected?.title, selected?.id])

  useEffect(() => {
    if (!selected) return
    const updated = pages.find(p => p.id === selected.id)
    if (updated && (updated.favorite !== selected.favorite || updated.favorite_position !== selected.favorite_position)) {
      setSelected(prev => prev ? { ...prev, favorite: updated.favorite, favorite_position: updated.favorite_position } : null)
    }
  }, [pages])

  const selectPageRight = useCallback((page: Page | null) => {
    setSelectedRight(page)
    setScrolledPastRight(false)
    if (page) void ensureContent(page.id)
    if (mainScrollRefRight.current) mainScrollRefRight.current.scrollTop = 0
  }, [ensureContent])

  const selectPage = useCallback((page: Page | null) => {
    setShowSettings(false)
    setShowTemplateModal(false)
    setShowQuickCapture(false)
    setShowTrash(false)
    setSelected(page)
    if (page) {
      void ensureContent(page.id)
      const slug = `${slugify(page.title || 'sans-titre')}--${page.id}`
      try { window.history.replaceState({}, '', `/app/p/${slug}`) } catch {}
    } else {
      try { window.history.replaceState({}, '', '/app') } catch {}
    }
    if (!page) return
    setOpenMap(() => {
      const allPages = [...pages, ...initialPages]
      const current = allPages.find(p => p.id === page.id)
      if (!current) return {}
      const toOpen: string[] = []
      const hasChildren = allPages.some(p => p.parent_id === page.id && !p.deleted_at)
      if (hasChildren) toOpen.push(page.id)
      let c = current
      while (c?.parent_id) { toOpen.push(c.parent_id); c = allPages.find(p => p.id === c!.parent_id) as Page }
      const next: Record<string, boolean> = {}
      toOpen.forEach(id => { next[id] = true })
      return next
    })
  }, [pages, ensureContent])

  useEffect(() => {
    if (!selected) return
    const ancestorIds = getAncestorIds(initialPages, selected.id)
    const hasChildren = initialPages.some(p => p.parent_id === selected.id && !p.deleted_at)
    const toOpen = hasChildren ? [selected.id, ...ancestorIds] : ancestorIds
    if (toOpen.length > 0) setOpenMap(prev => { const next = { ...prev }; toOpen.forEach(id => { next[id] = true }); return next })
  }, [])

  // Sticky header: observe the page title element via IntersectionObserver
  // sticky header : apparaît dès que l'on a scrollé > 80px dans le panneau
  useEffect(() => {
    const container = mainScrollRef.current
    if (!container) return
    setScrolledPast(container.scrollTop > 80)
    function onScroll() {
      setScrolledPast(container.scrollTop > 80)
    }
    container.addEventListener('scroll', onScroll, { passive: true })
    return () => container.removeEventListener('scroll', onScroll)
  }, [selected?.id, isMobile])

  // Reset scroll & sticky on page change
  useEffect(() => {
    setScrolledPast(false)
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0
  }, [selected?.id])

  useEffect(() => {
    setScrolledPastRight(false)
    if (mainScrollRefRight.current) mainScrollRefRight.current.scrollTop = 0
  }, [selectedRight?.id])

  useEffect(() => {
    if (splitMode) {
      setSelectedRight(null)
      setPagePicker('right')
    } else {
      setSelectedRight(null)
      setPagePicker(null)
    }
  }, [splitMode])

  // Keyboard shortcuts — bare keys (only when not typing in a field/editor).
  // Les handlers passent par une ref pour que l'écouteur ne soit abonné
  // qu'une seule fois (avant : réabonnement à chaque render, les fonctions
  // n'étant pas mémoïsées).
  const shortcutsRef = useRef({ confirmDeleteId, deletePage, addPage, addJournalEntry })
  useEffect(() => { shortcutsRef.current = { confirmDeleteId, deletePage, addPage, addJournalEntry } })
  useEffect(() => {
    function isTyping() {
      const el = document.activeElement as HTMLElement | null
      if (!el) return false
      const tag = el.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable
    }
    function onKeyDown(e: KeyboardEvent) {
      // ⌘+/ → focus search (safe, no browser conflict)
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault(); e.stopPropagation(); searchBarRef.current?.focus(); return
      }
      // ⌘+K → palette de commandes globale
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault(); e.stopPropagation(); setShowCmdPalette(true); return
      }
      if (e.key === 'Escape') {
        setShowCmdPalette(false)
        setShowSettings(false)
        setShowTemplateModal(false)
        setShowQuickCapture(false)
        setShowTrash(false)
        return
      }
      const { confirmDeleteId, deletePage, addPage, addJournalEntry } = shortcutsRef.current
      if (e.key === 'Enter' && !e.shiftKey && confirmDeleteId && (document.activeElement as HTMLElement | null)?.tagName !== 'TEXTAREA') {
        e.preventDefault()
        deletePage(confirmDeleteId)
        setConfirmDeleteId(null)
        return
      }
      // Bare keys — only when not in a text field
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (isTyping()) return
      if (e.key === 'n') { e.preventDefault(); addPage(null) }
      if (e.key === 'j') { e.preventDefault(); addJournalEntry() }
      if (e.key === 'f') { e.preventDefault(); setSidebarHidden(v => !v) }
      if (e.key === 'q') { e.preventDefault(); setShowQuickCapture(true) }
      if (e.key === 's') { e.preventDefault(); setSplitMode(v => !v) }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  function toggleOpen(id: string) { setOpenMap(o => ({ ...o, [id]: !o[id] })) }

  async function addPage(parentId: string | null, template?: Template) {
    if (addingPageRef.current) return
    addingPageRef.current = true
    try {
      const icons = ['📄','📝','💡','🗂️','📌','🔖','⭐','🚀','🎯','💬']
      const icon = template?.icon || icons[Math.floor(Math.random() * icons.length)]
      const { data, error } = await createClient().from('pages')
        .insert({ title: template?.title || 'Sans titre', content: template?.content || '', user_id: userId, parent_id: parentId, position: pages.length, icon, type: 'page' })
        .select().single()
      if (error || !data) { toast('Impossible de créer la page — vérifiez votre connexion.', 'error'); return }
      markHydrated(data.id)
      setPages(prev => [...prev, data]); selectPage(data); setJustCreatedId(data.id); if (parentId) setOpenMap(o => ({ ...o, [parentId]: true }))
    } finally {
      addingPageRef.current = false
    }
  }

  // Crée une page pour y poser un lien, sans y naviguer : on est en train
  // d'écrire ailleurs. `addPage` ouvre la page créée, ce qui ferait perdre le
  // fil — d'où une fonction distincte plutôt qu'un drapeau de plus.
  async function createPageForLink(title: string, parentId: string | null): Promise<Page | null> {
    const icons = ['📄','📝','💡','🗂️','📌','🔖','⭐','🚀','🎯','💬']
    const icon = icons[Math.floor(Math.random() * icons.length)]
    const { data, error } = await createClient().from('pages')
      .insert({ title: title.trim() || 'Sans titre', content: '', user_id: userId, parent_id: parentId, position: pages.length, icon, type: 'page' })
      .select().single()
    if (error || !data) { toast('Impossible de créer la page — vérifiez votre connexion.', 'error'); return null }
    markHydrated(data.id)
    setPages(prev => [...prev, data])
    if (parentId) setOpenMap(o => ({ ...o, [parentId]: true }))
    return data as Page
  }

  async function addJournalEntry() {
    const mots = ['Réflexion', 'Fragment', 'Éclat', 'Lueur', 'Souffle', 'Trace', 'Murmure', 'Impression', 'Intuition', 'Instant', 'Étincelle', 'Écho', 'Envol', 'Vibration', 'Pensée', 'Grain', 'Sillon', 'Élancement']
    const title = mots[Math.floor(Math.random() * mots.length)]
    const { data, error } = await createClient().from('pages')
      .insert({ title, content: '', user_id: userId, parent_id: null, position: pages.length, icon: '📝', type: 'journal' })
      .select().single()
    if (error || !data) { toast('Impossible de créer l\'entrée — vérifiez votre connexion.', 'error'); return }
    markHydrated(data.id)
    setPages(prev => [...prev, data]); selectPage(data); setShowJournal(false)
  }

  // Page créée depuis la liste « À écrire » d'un portail : elle reçoit les
  // tags de la section, l'entrée quitte la liste, et la page s'ouvre.
  async function createFromTodo(portal: Page, entry: PortalTodoEntry) {
    const { page, portal_config } = await createTodoPage({
      userId, portal, title: entry.title, tags: entry.tags, position: pages.length,
    })
    if (!page) { toast('Impossible de créer la page — vérifiez votre connexion.', 'error'); return }
    markHydrated(page.id)
    setPages(prev => [
      ...prev.map(p => p.id === portal.id && portal_config ? { ...p, portal_config } : p),
      ...(prev.some(p => p.id === page.id) ? [] : [page]),
    ])
    if (portal_config) syncSelectedPage(portal.id, { portal_config })
    selectPage(page); setJustCreatedId(page.id)
    const parentId = page.parent_id
    if (parentId) setOpenMap(o => ({ ...o, [parentId]: true }))
  }

  // Partie générée d'un portail (sous son introduction). La configuration
  // et les tags sont lus dans `pages`, tenu à jour en temps réel, plutôt que
  // dans la copie `selected`.
  function renderPortal(page: Page, onNavigate: (p: Page) => void) {
    if (page.type !== 'portal') return undefined
    const live = pages.find(p => p.id === page.id) || page
    return (
      <PortalView
        portal={live}
        pages={pages}
        onNavigate={onNavigate}
        onCreateFromTodo={entry => createFromTodo(live, entry)}
        onConfigure={() => setPortalConfigId(live.id)}
      />
    )
  }
  async function addPortal(parentId: string | null) {
    const created = await createPortalPage({ userId, parentId, position: pages.length })
    if (!created) { toast('Impossible de créer le portail — vérifiez votre connexion.', 'error'); return }
    markHydrated(created.id)
    setPages(prev => prev.some(p => p.id === created.id) ? prev : [...prev, created])
    selectPage(created); setJustCreatedId(created.id)
    if (parentId) setOpenMap(o => ({ ...o, [parentId]: true }))
    setPortalConfigId(created.id)
  }

  async function saveConfigOfPortal(id: string, config: NormalizedPortalConfig): Promise<boolean> {
    const { portal_config, error } = await savePortalConfig(id, config)
    if (error) { toast('Configuration non enregistrée — vérifiez votre connexion.', 'error'); return false }
    setPages(prev => prev.map(p => p.id === id ? { ...p, portal_config } : p))
    syncSelectedPage(id, { portal_config })
    return true
  }

  // Page normale ⇄ portail. Le contenu reste l'introduction ; en revenant à
  // une page, la configuration est gardée pour une reconversion.
  async function togglePortal(id: string) {
    const page = pages.find(p => p.id === id)
    if (!page) return
    if (page.type === 'portal') {
      const { error } = await convertPortalToPage(id)
      if (error) { toast('Conversion impossible — vérifiez votre connexion.', 'error'); return }
      setPages(prev => prev.map(p => p.id === id ? { ...p, type: 'page' as const } : p))
      syncSelectedPage(id, { type: 'page' })
      return
    }
    const { portal_config, error } = await convertPageToPortal(page)
    if (error) { toast('Conversion impossible — vérifiez votre connexion.', 'error'); return }
    setPages(prev => prev.map(p => p.id === id ? { ...p, type: 'portal' as const, portal_config } : p))
    syncSelectedPage(id, { type: 'portal', portal_config })
    setPortalConfigId(id)
  }

  function portalWithoutIntro(page: Page) {
    if (page.type !== 'portal') return false
    const live = pages.find(p => p.id === page.id) || page
    return !normalizePortalConfig(live.portal_config).intro_from_content
  }

  async function convertToJournal(id: string) {
    setPages(prev => prev.map(p => p.id === id ? { ...p, type: 'journal' as const, parent_id: null } : p))
    if (selected?.id === id) setSelected(prev => prev ? { ...prev, type: 'journal' as const, parent_id: null } : null)
    await persist(createClient().from('pages').update({ type: 'journal', parent_id: null }).eq('id', id))
  }

  function syncSelectedPage(id: string, patch: Partial<Page>) {
    // L'id est revérifié dans le updater : appliquée en différé (frappe en
    // transition), la mise à jour ne doit pas atterrir sur la page ouverte
    // entre-temps.
    if (selected?.id === id) setSelected(prev => prev?.id === id ? { ...prev, ...patch } : prev)
    if (selectedRight?.id === id) setSelectedRight(prev => prev?.id === id ? { ...prev, ...patch } : prev)
  }

  // Écritures « fire-and-forget » : vérifie l'erreur Supabase et prévient
  // l'utilisateur au lieu d'échouer en silence (l'état local optimiste
  // resterait sinon désynchronisé de la base sans que personne ne le sache).
  async function persist(
    query: PromiseLike<{ error: unknown }>,
    message = 'Erreur de sauvegarde — vérifiez votre connexion.'
  ): Promise<boolean> {
    try {
      const { error } = await query
      if (error) throw error
      return true
    } catch {
      toast(message, 'error')
      return false
    }
  }

  function updateTitle(value: string, pageId: string) {
    const updated_at = new Date().toISOString()
    syncSelectedPage(pageId, { title: value, updated_at })
    setPages(prev => prev.map(p => p.id === pageId ? { ...p, title: value, updated_at } : p))
    queueSave(pageId, { title: value })
  }

  async function updateIcon(id: string, icon: string) {
    setPages(prev => prev.map(p => p.id === id ? { ...p, icon } : p))
    syncSelectedPage(id, { icon })
    await persist(createClient().from('pages').update({ icon }).eq('id', id))
  }

  async function toggleFullWidth(id: string) {
    const page = pages.find(p => p.id === id)
    if (!page) return
    const full_width = !page.full_width
    setPages(prev => prev.map(p => p.id === id ? { ...p, full_width } : p))
    syncSelectedPage(id, { full_width })
    await persist(createClient().from('pages').update({ full_width }).eq('id', id))
  }

  async function updateTags(id: string, tags: string[]) {
    setPages(prev => prev.map(p => p.id === id ? { ...p, tags } : p))
    syncSelectedPage(id, { tags })
    await persist(createClient().from('pages').update({ tags }).eq('id', id))
  }

  // Réglages › Tags : renomme (ou fusionne) un tag sur toutes les pages et
  // dans les configurations de portail, en une seule action.
  async function renameTagEverywhere(from: string, to: string): Promise<boolean> {
    const patches = planTagRename(pages, from, to)
    if (patches.length === 0) return true
    const byId = new Map(patches.map(p => [p.id, p]))
    setPages(prev => prev.map(p => {
      const patch = byId.get(p.id)
      return patch ? { ...p, ...patch } : p
    }))
    patches.forEach(({ id, ...patch }) => syncSelectedPage(id, patch))
    const client = createClient()
    let failed = 0
    for (let i = 0; i < patches.length; i += 10) {
      const results = await Promise.all(patches.slice(i, i + 10).map(({ id, ...patch }) =>
        client.from('pages').update(patch).eq('id', id)))
      failed += results.filter(r => r.error).length
    }
    if (failed) { toast(`${failed} page(s) non mises à jour — vérifiez votre connexion.`, 'error'); return false }
    toast(`#${from} → #${to} : ${patches.length} page${patches.length > 1 ? 's' : ''} mise${patches.length > 1 ? 's' : ''} à jour`)
    return true
  }

  async function updateCreatedAt(id: string, iso: string) {
    setPages(prev => prev.map(p => p.id === id ? { ...p, created_at: iso } : p))
    syncSelectedPage(id, { created_at: iso })
    await persist(createClient().from('pages').update({ created_at: iso }).eq('id', id))
  }

  async function renamePage(id: string, title: string) {
    setPages(prev => prev.map(p => p.id === id ? { ...p, title } : p))
    syncSelectedPage(id, { title })
    await persist(createClient().from('pages').update({ title }).eq('id', id))
  }

  async function movePage(id: string, newParentId: string | null) {
    setPages(prev => prev.map(p => p.id === id ? { ...p, parent_id: newParentId } : p))
    syncSelectedPage(id, { parent_id: newParentId })
    if (newParentId) setOpenMap(o => ({ ...o, [newParentId]: true }))
    if (await persist(createClient().from('pages').update({ parent_id: newParentId }).eq('id', id))) {
      toast('Page déplacée.', 'success')
    }
  }

  async function duplicatePage(id: string) {
    const page = pages.find(p => p.id === id)
    if (!page) return
    // Le contenu peut ne pas être encore hydraté : on le lit directement en
    // base pour ne pas dupliquer une note vide.
    let content = page.content
    if (!hydratedRef.current.has(id)) {
      const { data: row } = await createClient().from('pages').select('content').eq('id', id).single()
      content = row?.content ?? ''
    }
    const { data, error } = await createClient().from('pages')
      .insert({ title: (page.title || 'Sans titre') + ' (copie)', content, user_id: userId, parent_id: page.parent_id, position: page.position + 0.5, icon: page.icon, type: page.type })
      .select(PAGE_META_COLUMNS).single()
    if (error || !data) { toast('Erreur lors de la duplication.', 'error'); return }
    const created = { ...data, content } as Page
    markHydrated(created.id)
    setPages(prev => [...prev, created]); selectPage(created); setJustCreatedId(created.id)
  }

  function updateContent(content: string, pageId?: string) {
    const targetId = pageId ?? selected?.id
    if (!targetId) return
    const updated_at = new Date().toISOString()
    recordLocalContent(targetId, content) // pour reconnaître l'écho Realtime
    queueSave(targetId, { content })
    // L'éditeur garde lui-même le texte : l'état de l'app n'a pas à suivre la
    // frappe en temps réel. En transition, ce re-rendu de toute l'app (liste
    // mobile comprise, montée sous le tiroir) cède la main aux frappes
    // suivantes au lieu de les retarder.
    startTransition(() => {
      syncSelectedPage(targetId, { content, updated_at })
      setPages(prev => prev.map(p => p.id === targetId ? { ...p, content, updated_at } : p))
    })
  }

  async function deletePage(id: string) {
    const deletedAt = new Date().toISOString()
    const wasJournal = selected?.id === id && selected?.type === 'journal'
    // Tout le sous-arbre part à la corbeille avec le même horodatage ; les
    // descendants déjà à la corbeille gardent le leur (supprimés séparément).
    const ids = [id, ...getDescendantIds(pages, id).filter(did => !pages.find(p => p.id === did)?.deleted_at)]
    const idSet = new Set(ids)
    ids.forEach(i => deletedTombstoneRef.current.add(i))
    setPages(prev => prev.map(p => idSet.has(p.id) ? { ...p, deleted_at: deletedAt } : p))
    if (selected && idSet.has(selected.id)) {
      if (wasJournal) {
        setSelected(null)
        setShowJournal(true)
      } else {
        setSelected(activePages.find(p => !idSet.has(p.id) && p.type !== 'journal') || null)
      }
    }
    if (selectedRight && idSet.has(selectedRight.id)) setSelectedRight(null)
    toast('Déplacé dans la corbeille.', 'info', { label: 'Annuler', onAction: () => restorePage(id) })
    await persist(createClient().from('pages').update({ deleted_at: deletedAt }).in('id', ids))
  }

  // Suppression groupée (sélection multiple mobile) : même logique que
  // deletePage mais pour plusieurs pages racines à la fois, avec un seul
  // toast/annuler pour tout le lot.
  async function deletePages(ids: string[]) {
    if (ids.length === 0) return
    const deletedAt = new Date().toISOString()
    const allIds = new Set<string>()
    ids.forEach(id => {
      allIds.add(id)
      getDescendantIds(pages, id).forEach(did => {
        if (!pages.find(p => p.id === did)?.deleted_at) allIds.add(did)
      })
    })
    const idArr = [...allIds]
    idArr.forEach(i => deletedTombstoneRef.current.add(i))
    setPages(prev => prev.map(p => allIds.has(p.id) ? { ...p, deleted_at: deletedAt } : p))
    if (selected && allIds.has(selected.id)) {
      if (selected.type === 'journal') {
        setSelected(null)
        setShowJournal(true)
      } else {
        setSelected(activePages.find(p => !allIds.has(p.id) && p.type !== 'journal') || null)
      }
    }
    if (selectedRight && allIds.has(selectedRight.id)) setSelectedRight(null)
    const count = ids.length
    toast(`${count} page${count > 1 ? 's' : ''} déplacée${count > 1 ? 's' : ''} dans la corbeille.`, 'info', {
      label: 'Annuler',
      onAction: () => ids.forEach(id => restorePage(id)),
    })
    await persist(createClient().from('pages').update({ deleted_at: deletedAt }).in('id', idArr))
  }

  async function restorePage(id: string) {
    const page = pages.find(p => p.id === id)
    if (!page) return
    // Restaure la page et les descendants supprimés dans le même lot (même
    // horodatage) — ceux mis à la corbeille séparément y restent.
    const ids = [id, ...getDescendantIds(pages, id).filter(did =>
      pages.find(p => p.id === did)?.deleted_at === page.deleted_at
    )]
    const idSet = new Set(ids)
    // La page redevient active : on lève le tombstone pour de nouveau accepter
    // ses événements Realtime.
    ids.forEach(i => deletedTombstoneRef.current.delete(i))
    // Si le parent est toujours à la corbeille, la page restaurée serait
    // invisible dans l'arborescence : on la rattache à la racine.
    const parentStillTrashed = !!(page.parent_id && pages.find(p => p.id === page.parent_id)?.deleted_at)
    setPages(prev => prev.map(p => {
      if (!idSet.has(p.id)) return p
      const restored = { ...p, deleted_at: null }
      if (p.id === id && parentStillTrashed) restored.parent_id = null
      return restored
    }))
    const ok = await persist(createClient().from('pages').update({ deleted_at: null }).in('id', ids))
    if (ok && parentStillTrashed) await persist(createClient().from('pages').update({ parent_id: null }).eq('id', id))
    if (ok) toast('Note restaurée.', 'success')
  }

  async function deleteForever(id: string) {
    // Supprime tout le sous-arbre, sinon les descendants resteraient en base
    // comme lignes orphelines invisibles.
    const ids = new Set([id, ...getDescendantIds(pages, id)])
    const deleted = pages.filter(p => ids.has(p.id))
    const surviving = pages.filter(p => !ids.has(p.id))
    ids.forEach(i => deletedTombstoneRef.current.add(i))
    setPages(prev => prev.filter(p => !ids.has(p.id)))
    if (await persist(createClient().from('pages').delete().in('id', Array.from(ids)), 'Erreur lors de la suppression définitive.')) {
      toast('Supprimée définitivement.', 'info')
      // Nettoyage best-effort des objets Storage désormais orphelins.
      void cleanupOrphanStorage(deleted, surviving)
    }
  }

  // Supprime du Storage les images / couvertures uploadées des pages
  // définitivement supprimées, sauf si un autre page survivante les référence
  // encore (les doublons partagent les mêmes URLs). Best-effort : toute erreur
  // (droits Storage manquants, réseau) laisse simplement l'objet en place.
  async function cleanupOrphanStorage(deleted: Page[], surviving: Page[]) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
    if (!supabaseUrl) return
    // Sécurité : ne rien supprimer si le contenu d'une page survivante n'est
    // pas encore hydraté — on risquerait d'effacer une image encore utilisée.
    if (!surviving.every(p => hydratedRef.current.has(p.id))) return

    // Contenu des pages supprimées (peut ne pas être hydraté à ce moment).
    let deletedFull = deleted
    const missing = deleted.filter(p => !hydratedRef.current.has(p.id))
    if (missing.length) {
      const { data } = await createClient().from('pages').select('id, content').in('id', missing.map(p => p.id))
      const byId = new Map((data || []).map(r => [r.id as string, (r.content ?? '') as string]))
      deletedFull = deleted.map(p => byId.has(p.id) ? { ...p, content: byId.get(p.id)! } : p)
    }

    const collect = (list: Page[], bucket: 'images' | 'covers') => {
      const set = new Set<string>()
      for (const p of list) {
        extractStoragePaths(p.content || '', bucket, supabaseUrl).forEach(x => set.add(x))
        if (p.cover_url) extractStoragePaths(p.cover_url, bucket, supabaseUrl).forEach(x => set.add(x))
      }
      return set
    }
    const delImages = collect(deletedFull, 'images')
    const delCovers = collect(deletedFull, 'covers')
    if (delImages.size === 0 && delCovers.size === 0) return

    const survImages = collect(surviving, 'images')
    const survCovers = collect(surviving, 'covers')
    const imagesToRemove = [...delImages].filter(x => !survImages.has(x))
    const coversToRemove = [...delCovers].filter(x => !survCovers.has(x))

    if (imagesToRemove.length) {
      const { error } = await createClient().storage.from('images').remove(imagesToRemove)
      if (error) console.error('Nettoyage images orphelines:', error.message)
    }
    if (coversToRemove.length) {
      const { error } = await createClient().storage.from('covers').remove(coversToRemove)
      if (error) console.error('Nettoyage couvertures orphelines:', error.message)
    }
  }

  async function logout() {
    await createClient().auth.signOut()
    // Vide le cache hors-ligne (données Supabase du compte) pour éviter
    // qu'un autre utilisateur du même appareil ne les retrouve hors-ligne.
    try {
      const keys = await caches.keys()
      await Promise.all(keys.map(k => caches.delete(k)))
    } catch {}
    window.location.href = '/login'
  }

  async function importPages(imported: Omit<Page, 'user_id'>[]) {
    let count = 0, errors = 0
    for (const p of imported) {
      const { data, error } = await createClient().from('pages')
        .upsert({ ...p, user_id: userId }, { onConflict: 'id', ignoreDuplicates: false })
        .select().single()
      if (error || !data) { errors++; continue }
      markHydrated(data.id) // l'upsert renvoie le content complet
      deletedTombstoneRef.current.delete(data.id) // ré-import éventuel d'un id supprimé
      setPages(prev => {
        const exists = prev.find(x => x.id === data.id)
        return exists ? prev.map(x => x.id === data.id ? data : x) : [...prev, data]
      })
      count++
    }
    return { count, errors }
  }

  const reorderSiblings = useCallback(async (activeId: string, targetId: string, position: 'before' | 'after' | 'inside') => {
    const dragged = pages.find(p => p.id === activeId)
    const target = pages.find(p => p.id === targetId)
    if (!dragged || !target) return
    let check: Page | undefined = target
    while (check) { if (check.id === activeId) return; check = pages.find(p => p.id === check!.parent_id) }
    const newParentId = position === 'inside' ? targetId : target.parent_id
    const siblings = pages.filter(p => p.parent_id === newParentId && p.id !== activeId && !p.deleted_at).sort((a, b) => a.position - b.position)
    const targetIndex = siblings.findIndex(p => p.id === targetId)
    const insertAt = position === 'before' ? targetIndex : position === 'after' ? targetIndex + 1 : siblings.length
    siblings.splice(insertAt, 0, { ...dragged, parent_id: newParentId })
    const updates = siblings.map((p, i) => ({ id: p.id, position: i, parent_id: newParentId }))
    setPages(prev => prev.map(p => { const u = updates.find(u => u.id === p.id); return u ? { ...p, position: u.position, parent_id: u.parent_id as string | null } : p }))
    if (position === 'inside') setOpenMap(o => ({ ...o, [targetId]: true }))
    const results = await Promise.all(updates.map(u => createClient().from('pages').update({ position: u.position, parent_id: u.parent_id }).eq('id', u.id)))
    if (results.some(r => r.error)) toast('Erreur lors du réordonnancement — vérifiez votre connexion.', 'error')
  }, [pages])

  function handleDragStart(e: DragStartEvent) { setActiveDragId(e.active.id as string) }
  function handleDragOver(e: DragOverEvent) {
    const { over, active } = e
    if (!over || over.id === active.id) {
      setOverId(null); setOverPosition(null)
      if (hoverTimerRef.current) { clearTimeout(hoverTimerRef.current); hoverTimerRef.current = null }
      hoverOverIdRef.current = null
      return
    }
    const overId = over.id as string
    setOverId(overId)
    const r = over.rect
    if (!r) return

    // Position before/after selon Y — affiché immédiatement
    const relY = pointerYRef.current - r.top
    const ratio = relY / r.height
    const immediatePos = ratio < 0.5 ? 'before' : 'after'

    // Si on entre sur un nouvel item, lancer le timer "inside"
    if (hoverOverIdRef.current !== overId) {
      hoverOverIdRef.current = overId
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
      setOverPosition(immediatePos)
      hoverTimerRef.current = setTimeout(() => {
        // Après 400ms sur le même item → inside + auto-expand
        if (hoverOverIdRef.current === overId) {
          setOverPosition('inside')
          setOpenMap(o => ({ ...o, [overId]: true }))
        }
      }, 400)
    } else {
      // Même item — si pas encore "inside", mettre à jour before/after
      setOverPosition(prev => prev === 'inside' ? 'inside' : immediatePos)
    }
  }
  async function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e
    const finalPosition = overPosition
    if (hoverTimerRef.current) { clearTimeout(hoverTimerRef.current); hoverTimerRef.current = null }
    hoverOverIdRef.current = null
    setActiveDragId(null); setOverId(null); setOverPosition(null)
    if (!over || active.id === over.id) return
    await reorderSiblings(active.id as string, over.id as string, finalPosition || 'after')
  }

  // Clic sur le nom de l'app : retour à l'accueil depuis n'importe quelle
  // vue, modales et panneaux refermés (conventions du design system).
  function goHome(e?: React.MouseEvent) {
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) return
    e?.preventDefault()
    setShowTrash(false); setShowJournal(false); setShowTags(false)
    setShowSettings(false); setShowHistory(false); setShowMore(false)
    setShowTemplateModal(false); setShowQuickCapture(false); setShowRecent(false)
    setShowReview(false); setShowCmdPalette(false); setContextMenu(null)
    setMoveToPageId(null); setConfirmDeleteId(null); setPagePicker(null)
    selectPage(null)
  }

  const activeDragPage = pages.find(p => p.id === activeDragId)
  const subpages = selected ? activePages.filter(p => p.parent_id === selected.id) : []
  const subpagesRight = selectedRight ? activePages.filter(p => p.parent_id === selectedRight.id) : []
  const journalSubpages = selected ? journalEntries.filter(p => p.parent_id === selected.id) : []
  const journalSubpagesRight = selectedRight ? journalEntries.filter(p => p.parent_id === selectedRight.id) : []
  const showingJournalDesktop = !isMobile && showJournal && !selected
  // Note présentée en drawer par-dessus la liste (mobile uniquement)
  const noteDrawer = NOTE_DRAWER_MOBILE && isMobile && !!selected
  function doCloseNote() {
    if (selected?.type === 'journal') { setSelected(null); setShowJournal(true) }
    else setSelected(null)
  }
  // Fermeture au tap (backdrop, « ← Pages ») : on joue d'abord la sortie du
  // drawer, puis on démonte. La fermeture au swipe, elle, reste immédiate —
  // le doigt a déjà descendu la feuille, rejouer une animation depuis le haut
  // la ferait remonter d'un cran avant de partir.
  // Écran qui reste derrière le drawer (liste ou journal). Il reculait
  // légèrement (scale 0.94) façon feuille iOS, mais l'effet se lit surtout
  // comme un dézoom parasite de la liste au moment d'ouvrir une note : on ne
  // garde que les coins arrondis. La bande visible en haut du drawer suffit à
  // donner la profondeur et à offrir une zone à taper pour fermer.
  const behindDrawerTransition = 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)'
  const behindDrawerStyle: React.CSSProperties = noteDrawer && !drawerClosing
    ? { borderRadius: 14, overflow: 'hidden', transition: behindDrawerTransition }
    : { transition: behindDrawerTransition }
  function closeNoteAnimated() {
    if (!noteDrawer) { doCloseNote(); return }
    setDrawerClosing(true)
    drawerCloseTimerRef.current = setTimeout(() => {
      drawerCloseTimerRef.current = null
      setDrawerClosing(false)
      doCloseNote()
    }, 200)
  }

  function closeSplit() {
    setSplitMode(false)
    setSelectedRight(null)
    setPagePicker(null)
  }

  function handlePickerSelect(page: Page) {
    if (pagePicker === 'right') {
      setSelectedRight(page)
    } else if (pagePicker === 'left') {
      selectPage(page)
    }
    setPagePicker(null)
  }

  if (!mounted) {
    return <div style={{ position: 'fixed', inset: 0, background: '#f0f0ec' }} />
  }

  const sidebarHiddenEff = sidebarHidden

  return (
    // `h-screen` (100vh) et non `100dvh` : la hauteur dynamique est la plus
    // courte des deux sur iPhone, et l'app s'y trouvait amputée du bas — barre
    // « Nouvelle page » remontée, bande découverte sous elle.
    <div className="flex w-full h-screen overflow-hidden" style={{ background: 'var(--app-bg)' }}>

      {/* ── Sidebar desktop ── */}
      <div
        className="hidden md:flex flex-col flex-shrink-0 relative overflow-hidden"
        style={{
          width: sidebarHiddenEff ? 0 : `${sidebarWidth}px`,
          background: 'var(--sidebar-bg)',
          borderRight: sidebarHiddenEff ? 'none' : '1px solid var(--sidebar-border)',
          transition: 'width 220ms cubic-bezier(0.4,0,0.2,1)',
          minWidth: 0,
        }}
      >
        <div onMouseDown={startResize} className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize z-10 transition-colors" onMouseEnter={e => (e.currentTarget.style.background = 'var(--btn-primary-bg)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')} title="Redimensionner">
          <div className="absolute right-0 top-0 bottom-0 w-4 -translate-x-1.5" />
        </div>

        {/* Header */}
        <div className="px-3 flex items-center justify-between gap-2" style={{ minHeight: '52px', borderBottom: '1px solid var(--sidebar-border)' }}>
          <div className="flex items-center gap-2 min-w-0">
            <a href="/app" onClick={goHome} className="flex items-center gap-2 min-w-0" title="Revenir à l'accueil">
              <img src="/apple-touch-icon.png" alt="" className="w-6 h-6 rounded-lg flex-shrink-0" />
              <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: '17px', fontWeight: 700, color: 'var(--sidebar-fg)', letterSpacing: '-0.01em', lineHeight: 1 }}>
                Idée
              </span>
            </a>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => setSidebarHidden(true)}
              className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors"
              style={{ color: 'var(--sidebar-icon)', background: 'transparent' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--sidebar-hover)'; e.currentTarget.style.color = 'var(--sidebar-fg)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sidebar-icon)' }}
              title="Masquer la sidebar"
            >
              <i className="ti ti-layout-sidebar-left-collapse" style={{ fontSize: '14px' }} />
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors"
              style={{ color: 'var(--sidebar-icon)', background: 'transparent' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--sidebar-hover)'; e.currentTarget.style.color = 'var(--sidebar-fg)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sidebar-icon)' }}
              title="Réglages"
              aria-label="Réglages"
            >
              <i className="ti ti-settings" style={{ fontSize: '15px' }} />
            </button>
          </div>
        </div>

        {/* Bouton nouvelle page — au dessus de la recherche */}
        <div className="px-2 pt-2 pb-1">
          <button
            onClick={() => showJournal ? addJournalEntry() : setShowTemplateModal(true)}
            className="w-full relative flex items-center justify-center gap-2 px-3 rounded-xl text-sm font-medium transition-colors"
            style={{ height: '40px', background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-fg)' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--btn-primary-hover)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'var(--btn-primary-bg)')}
            title={showJournal ? 'Nouvelle entrée — touche J' : 'Nouvelle page — touche N'}
          >
            <span className="flex items-center justify-center" style={{ fontSize: '15px' }}>{showJournal ? <i className="ti ti-pencil" /> : <i className="ti ti-plus" />}</span>
            <span>{showJournal ? 'Nouvelle entrée' : 'Nouvelle page'}</span>
            <kbd className="absolute text-[10px] px-1.5 py-0.5 rounded font-mono opacity-60" style={{ right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.3)' }}>
              {showJournal ? 'J' : 'N'}
            </kbd>
          </button>
        </div>

        <SearchBar ref={searchBarRef} pages={[...activePages, ...journalEntries]} onSelect={selectPage} />
        <div className="flex px-2 pt-1 pb-1 gap-1 flex-shrink-0">
          <button
            onClick={() => { setShowSettings(false); setShowTemplateModal(false); setShowQuickCapture(false); setShowJournal(false); setShowTags(false); setShowRecent(false); setShowReview(false); setSelected(s => s?.type === 'journal' ? null : s) }}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-medium transition-colors"
            style={{
              background: !showJournal && !showTags && !showRecent && !showReview ? 'var(--sidebar-selected)' : 'transparent',
              color: !showJournal && !showTags && !showRecent && !showReview ? 'var(--sidebar-selected-fg)' : 'var(--sidebar-muted)',
            }}
            onMouseEnter={e => { if (showJournal || showTags || showRecent || showReview) e.currentTarget.style.background = 'var(--sidebar-hover)' }}
            onMouseLeave={e => { e.currentTarget.style.background = !showJournal && !showTags && !showRecent && !showReview ? 'var(--sidebar-selected)' : 'transparent' }}
          >
            <i className="ti ti-file-text" style={{ fontSize: '15px', flexShrink: 0 }} /><span>Notes</span>
          </button>
          <button
            onClick={() => { setShowSettings(false); setShowTemplateModal(false); setShowQuickCapture(false); setShowJournal(true); setShowTags(false); setShowRecent(false); setShowReview(false); setSelected(null) }}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-medium transition-colors"
            style={{
              background: showJournal ? 'var(--sidebar-selected)' : 'transparent',
              color: showJournal ? 'var(--sidebar-selected-fg)' : 'var(--sidebar-muted)',
            }}
            onMouseEnter={e => { if (!showJournal) e.currentTarget.style.background = 'var(--sidebar-hover)' }}
            onMouseLeave={e => { e.currentTarget.style.background = showJournal ? 'var(--sidebar-selected)' : 'transparent' }}
          >
            <i className="ti ti-book" style={{ fontSize: '15px', flexShrink: 0 }} /><span>Journal</span>
            {journalEntries.length > 0 && <span className="text-[10px] opacity-60">{journalEntries.length}</span>}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto py-2 px-2 sidebar-scroll">
          {activePages.filter(p => p.parent_id === null).length === 0 && (
            <p className="text-xs px-3 py-3" style={{ color: 'var(--sidebar-muted)' }}>Clique sur + pour créer une page.</p>
          )}
          <FavoritesSection
            pages={activePages}
            selectedId={selected?.id || null}
            onSelect={selectPage}
            onToggleFavorite={toggleFavorite}
            onReorderFavorites={async (orderedIds) => {
              const updates = orderedIds.map((id, i) => ({ id, favorite_position: i }))
              setPages(prev => prev.map(p => { const u = updates.find(u => u.id === p.id); return u ? { ...p, favorite_position: u.favorite_position } : p }))
              const results = await Promise.all(updates.map(u => createClient().from('pages').update({ favorite_position: u.favorite_position }).eq('id', u.id)))
              if (results.some(r => r.error)) toast('Erreur lors du réordonnancement des favoris.', 'error')
            }}
            onContextMenu={(e, id) => setContextMenu({ x: e.clientX, y: e.clientY, pageId: id })}
          />
          {/* Pages récentes */}
          {(() => {
            const recent = [...pages]
              .filter(p => !p.deleted_at)
              .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
              .slice(0, 4)
            if (recent.length === 0) return null
            return (
              <div className="mb-1">
                <p className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider font-medium" style={{ color: 'var(--sidebar-muted)' }}>Récents</p>
                {recent.map(p => (
                  <button
                    key={p.id}
                    onClick={() => { selectPage(p); if (p.type === 'journal') setShowJournal(true) }}
                    onContextMenu={e => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, pageId: p.id }) }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm truncate transition-colors"
                    style={{
                      background: selected?.id === p.id ? 'var(--sidebar-selected)' : 'transparent',
                      color: selected?.id === p.id ? 'var(--sidebar-selected-fg)' : 'var(--sidebar-muted)',
                    }}
                    onMouseEnter={e => { if (selected?.id !== p.id) e.currentTarget.style.background = 'var(--sidebar-hover)' }}
                    onMouseLeave={e => { e.currentTarget.style.background = selected?.id === p.id ? 'var(--sidebar-selected)' : 'transparent' }}
                  >
                    <span className="text-sm flex-shrink-0">{p.icon || (p.type === 'journal' ? '📝' : '📄')}</span>
                    <span className="truncate text-xs">{p.title || 'Sans titre'}</span>
                  </button>
                ))}
              </div>
            )
          })()}
          <div style={{ height: '1px', background: 'var(--sidebar-border)', margin: '4px 12px 6px' }} />
          <DndContext
            sensors={sensors}
            collisionDetection={closestVertical}
            autoScroll={{ enabled: true, threshold: { x: 0, y: 0.12 } }}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
          >
            <PageTree pages={activePages} parentId={null} depth={0} selectedId={selected?.id || null}
              onSelect={selectPage} onAdd={addPage} onToggle={toggleOpen} openMap={openMap}
              overId={overId} overPosition={overPosition} isMobile={false}
              onRename={renamePage} onToggleFavorite={toggleFavorite}
              onContextMenu={(e, id) => setContextMenu({ x: e.clientX, y: e.clientY, pageId: id })} />
            <DragOverlay dropAnimation={{ duration: 220, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
              {activeDragPage && (
                <div
                  className="drag-overlay flex items-center gap-2 px-3 py-2 rounded-xl text-sm select-none"
                  style={{
                    background: 'var(--drag-bg)',
                    border: '1px solid var(--drop-indicator)',
                    color: 'var(--text-primary)',
                    boxShadow: '0 12px 32px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.08)',
                    minWidth: '120px',
                    maxWidth: '220px',
                  }}
                >
                  <span>{activeDragPage.icon}</span>
                  <span className="truncate flex-1">{activeDragPage.title || 'Sans titre'}</span>
                </div>
              )}
            </DragOverlay>
          </DndContext>
        </div>
        <div className="flex-shrink-0 px-2 py-2 space-y-1" style={{ borderTop: '1px solid var(--sidebar-border)' }}>
          {/* Tags — toujours visible */}
          <button
            onClick={() => { setShowSettings(false); setShowTemplateModal(false); setShowQuickCapture(false); setShowTags(true); setTagsInitialTag(undefined); setShowJournal(false); setShowRecent(false); setShowReview(false); setSelected(null) }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors"
            style={{
              background: showTags ? 'var(--sidebar-selected)' : 'transparent',
              color: showTags ? 'var(--sidebar-selected-fg)' : 'var(--sidebar-muted)',
            }}
            onMouseEnter={e => { if (!showTags) e.currentTarget.style.background = 'var(--sidebar-hover)' }}
            onMouseLeave={e => { e.currentTarget.style.background = showTags ? 'var(--sidebar-selected)' : 'transparent' }}
          >
            <i className="ti ti-tag" style={{ fontSize: '15px', flexShrink: 0 }} />
            <span className="flex-1 text-left">Tags</span>
            {Array.from(new Set([...activePages, ...journalEntries].flatMap(p => p.tags || []))).length > 0 && (
              <span className="text-xs" style={{ color: 'var(--sidebar-muted)' }}>
                {Array.from(new Set([...activePages, ...journalEntries].flatMap(p => p.tags || []))).length}
              </span>
            )}
          </button>
          {/* Corbeille — toujours visible */}
          <button
            onClick={() => setShowTrash(true)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors"
            style={{ color: 'var(--sidebar-muted)' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--sidebar-hover)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
          >
            <i className="ti ti-trash" style={{ fontSize: '15px', flexShrink: 0 }} /><span className="flex-1 text-left">Corbeille</span>
            {trashedPages.length > 0 && <span className="text-xs" style={{ color: 'var(--sidebar-muted)' }}>{trashedPages.length}</span>}
          </button>
          {/* Plus — replie le reste */}
          <button
            onClick={() => setShowMore(v => !v)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors"
            style={{ color: (showMore || showRecent || showReview) ? 'var(--sidebar-fg)' : 'var(--sidebar-muted)' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--sidebar-hover)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
          >
            <i className="ti ti-dots" style={{ fontSize: '15px', flexShrink: 0 }} />
            <span className="flex-1 text-left">Plus</span>
            <i className={`ti ${(showMore || showRecent || showReview) ? 'ti-chevron-up' : 'ti-chevron-down'}`} style={{ fontSize: '12px', opacity: 0.5 }} />
          </button>
          {(showMore || showRecent || showReview) && (
            <div className="space-y-0.5 pl-2">
              <button
                onClick={() => setShowQuickCapture(true)}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors"
                style={{ color: 'var(--sidebar-muted)' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--sidebar-hover)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                title="Capture rapide — touche Q"
              >
                <i className="ti ti-bolt" style={{ fontSize: '14px', flexShrink: 0 }} />
                <span className="flex-1 text-left">Capture rapide</span>
                <kbd className="text-[10px] px-1.5 py-0.5 rounded font-mono" style={{ background: 'var(--sidebar-hover)', color: 'var(--sidebar-muted)', border: '1px solid var(--sidebar-border)' }}>Q</kbd>
              </button>
              <button
                onClick={() => setSplitMode(v => !v)}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors"
                style={{ background: splitMode ? 'var(--sidebar-selected)' : 'transparent', color: splitMode ? 'var(--sidebar-selected-fg)' : 'var(--sidebar-muted)' }}
                onMouseEnter={e => { if (!splitMode) e.currentTarget.style.background = 'var(--sidebar-hover)' }}
                onMouseLeave={e => { e.currentTarget.style.background = splitMode ? 'var(--sidebar-selected)' : 'transparent' }}
                title="Vue partagée — touche S"
              >
                <i className="ti ti-layout-columns" style={{ fontSize: '14px', flexShrink: 0 }} />
                <span className="flex-1 text-left">Vue partagée</span>
                <kbd className="text-[10px] px-1.5 py-0.5 rounded font-mono" style={{ background: 'var(--sidebar-hover)', color: 'var(--sidebar-muted)', border: '1px solid var(--sidebar-border)' }}>S</kbd>
              </button>
              <button
                onClick={() => { setShowSettings(false); setShowTemplateModal(false); setShowQuickCapture(false); setShowRecent(true); setShowReview(false); setShowJournal(false); setShowTags(false); setSelected(null) }}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors"
                style={{ background: showRecent ? 'var(--sidebar-selected)' : 'transparent', color: showRecent ? 'var(--sidebar-selected-fg)' : 'var(--sidebar-muted)' }}
                onMouseEnter={e => { if (!showRecent) e.currentTarget.style.background = 'var(--sidebar-hover)' }}
                onMouseLeave={e => { e.currentTarget.style.background = showRecent ? 'var(--sidebar-selected)' : 'transparent' }}
              >
                <i className="ti ti-clock-hour-9" style={{ fontSize: '14px', flexShrink: 0 }} /><span className="flex-1 text-left">Vue récente</span>
              </button>
              <button
                onClick={() => { setShowSettings(false); setShowTemplateModal(false); setShowQuickCapture(false); setShowReview(true); setShowRecent(false); setShowJournal(false); setShowTags(false); setSelected(null) }}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors"
                style={{ background: showReview ? 'var(--sidebar-selected)' : 'transparent', color: showReview ? 'var(--sidebar-selected-fg)' : 'var(--sidebar-muted)' }}
                onMouseEnter={e => { if (!showReview) e.currentTarget.style.background = 'var(--sidebar-hover)' }}
                onMouseLeave={e => { e.currentTarget.style.background = showReview ? 'var(--sidebar-selected)' : 'transparent' }}
              >
                <i className="ti ti-refresh" style={{ fontSize: '14px', flexShrink: 0 }} /><span className="flex-1 text-left">Réviser</span>
              </button>
              <button
                onClick={() => setShowHistory(true)}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors"
                style={{ color: 'var(--sidebar-muted)' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--sidebar-hover)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                <i className="ti ti-clock-hour-4" style={{ fontSize: '14px', flexShrink: 0 }} /><span className="flex-1 text-left">Historique</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile : vue liste ── */}
      {isMobile && (NOTE_DRAWER_MOBILE || !selected) && (
        <div className="flex-1 flex flex-col overflow-hidden" style={behindDrawerStyle}>
          <MobileHomeView
            pages={[...activePages, ...journalEntries]} selectedId={null}
            onSelect={p => selectPage(p)}
            onAdd={parentId => addPage(parentId)}
            onToggleFavorite={toggleFavorite}
            onShowJournal={() => setShowJournal(true)} journalCount={journalEntries.length}
            journalTab={showJournal} onTabChange={t => setShowJournal(t === 'journal')}
            onAddJournalEntry={addJournalEntry}
            onShowSettings={() => setShowSettings(true)}
            onGoHome={goHome}
            onSelectTag={tag => { setTagsInitialTag(tag); setShowTags(true) }}
            onMoveTo={id => setMoveToPageId(id)}
            onDuplicate={id => duplicatePage(id)}
            onDeleteRequest={id => setConfirmDeleteId(id)}
            onRefresh={refreshPages}
            onDeleteMany={deletePages}
          />
        </div>
      )}

      {/* Sur mobile, le journal n'a plus d'écran à lui : c'est un onglet de
          l'accueil. Il en existait deux — on ouvrait une entrée depuis
          l'onglet (avec ses onglets et sa barre du bas) et on la refermait
          sur un écran nu « ← Pages », donc jamais la même mise en page à
          l'aller et au retour. */}

      {/* ── Mode révision, Tags, Vue récente, Corbeille, Paramètres, Historique :
          même présentation partout (modale bottom sheet mobile / dialogue
          centré desktop), indépendante de la note ouverte. ── */}
      {showReview && (
        <ReviewMode pages={[...activePages, ...journalEntries]} onNavigate={p => { selectPage(p); setShowReview(false) }} onClose={() => setShowReview(false)} />
      )}
      {showTags && (
        <TagsView pages={[...activePages, ...journalEntries]} onSelect={p => { selectPage(p); setShowTags(false); if (p.type === 'journal') setShowJournal(true) }} initialTag={tagsInitialTag} onClose={() => setShowTags(false)} />
      )}
      {showRecent && (
        <RecentView pages={[...activePages, ...journalEntries]} onSelect={p => { selectPage(p); setShowRecent(false); if (p.type === 'journal') setShowJournal(true) }} onClose={() => setShowRecent(false)} />
      )}
      {showTrash && <TrashPanel trashedPages={trashedPages} onRestore={restorePage} onDeleteForever={deleteForever} onClose={() => setShowTrash(false)} />}
      {showSettings && (
        <SettingsPanel onClose={() => setShowSettings(false)} onLogout={logout} onImport={importPages}
          pages={pages} userId={userId} userEmail={userEmail}
          onShowTrash={() => { setShowSettings(false); setShowTrash(true) }}
          onShowReview={() => { setShowSettings(false); setShowReview(true) }}
          onShowRecent={() => { setShowSettings(false); setShowRecent(true) }}
          onShowTags={() => { setShowSettings(false); setShowTagsManager(true) }} />
      )}
      {showTagsManager && (
        <TagsManager pages={pages} onRename={renameTagEverywhere} onClose={() => setShowTagsManager(false)} />
      )}
      {showHistory && <HistoryModal pages={pages} onClose={() => setShowHistory(false)} onNavigate={p => { selectPage(p); setShowHistory(false); setShowJournal(p.type === 'journal') }} />}
      {/* ── Desktop : vue journal ── */}
      {showingJournalDesktop && (
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <JournalList entries={journalEntries} selectedId={null} onSelect={p => { selectPage(p); setShowJournal(false) }} onAdd={addJournalEntry} />
        </div>
      )}

      {/* ── Bouton toggle sidebar (focus mode) ── */}
      {!isMobile && (
        <button
          onClick={() => setSidebarHidden(v => !v)}
          title={sidebarHiddenEff ? 'Afficher la sidebar' : 'Masquer la sidebar'}
          className="hidden md:flex fixed bottom-5 left-5 z-30 items-center justify-center w-8 h-8 rounded-full shadow-md"
          style={{
            background: 'var(--card-bg)',
            border: '1px solid var(--border)',
            color: 'var(--text-muted)',
            opacity: sidebarHiddenEff ? 1 : 0,
            pointerEvents: sidebarHiddenEff ? 'auto' : 'none',
            transform: sidebarHiddenEff ? 'translateX(0)' : 'translateX(-4px)',
            transition: 'opacity 180ms ease, transform 180ms ease',
          }}
          onMouseEnter={e => { e.currentTarget.style.color = 'var(--text-primary)'; e.currentTarget.style.background = 'var(--hover-bg)' }}
          onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'var(--card-bg)' }}
        >
          <i className="ti ti-layout-sidebar" style={{ fontSize: '13px' }} />
        </button>
      )}

      {/* ── Contenu principal ── */}
      {/* Backdrop du drawer : assombrit la liste restée visible derrière et
          ferme la note au tap, comme une modale bottom sheet. */}
      {noteDrawer && (
        <div
          className={drawerClosing ? 'note-drawer-backdrop-out fixed inset-0 z-40' : 'note-drawer-backdrop fixed inset-0 z-40'}
          style={{
            // S'éclaircit à mesure que la feuille descend, comme une modale iOS.
            background: `rgba(0,0,0,${(0.35 * Math.max(0, 1 - swipeCloseNote.dragY / 260)).toFixed(3)})`,
            pointerEvents: drawerClosing ? 'none' : 'auto',
            // La bande sombre au-dessus de la feuille ne doit rien faire
            // défiler ni faire rebondir la page derrière.
            touchAction: 'none',
          }}
          onClick={() => closeNoteAnimated()}
        />
      )}
      <div className={`${(isMobile && !selected) || showingJournalDesktop ? 'hidden' : ''} ${noteDrawer ? (drawerClosing ? 'note-drawer-out' : 'note-drawer') : ''} flex-1 flex overflow-hidden min-w-0`}
        style={noteDrawer ? {
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          // Cran bas : laisse une bande de la liste visible derrière (sans
          // elle, le drawer est indiscernable d'une vue plein écran et il ne
          // reste presque rien à taper pour fermer).
          top: 'calc(env(safe-area-inset-top, 0px) + 44px)',
          zIndex: 41,
          background: 'var(--card-bg)',
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          boxShadow: '0 -10px 32px rgba(0,0,0,0.28)',
          // C'est tout le conteneur qui suit le doigt : le transform du geste
          // vivait sur le panneau intérieur, hérité de la vue plein écran où
          // les deux se confondaient. En drawer, ce conteneur est la feuille
          // visible (fond, coins arrondis, ombre) et il est `overflow: hidden` :
          // ne déplacer que l'intérieur faisait glisser le contenu dans une
          // boîte immobile — la feuille semblait figée sous le doigt.
          transform: swipeCloseNote.dragY > 0 ? `translateY(${swipeCloseNote.dragY}px)` : undefined,
          transition: swipeCloseNote.dragging
            ? 'none'
            : 'top 260ms cubic-bezier(0.32, 0.72, 0, 1), border-radius 200ms ease, transform 200ms ease',
        } : undefined}
        onTouchStart={onSwipeTouchStart} onTouchEnd={onSwipeTouchEnd}>
        {/* Panneau gauche */}
        {/* Enveloppe non scrollable pour le geste swipe-down : le transform
            et l'écouteur tactile vivent ici, jamais sur l'élément qui
            scrolle lui-même (mainScrollRef, juste en dessous) — même
            séparation que les modales Paramètres/Tags (sheetRef ≠ zone
            scrollable), qui elles fonctionnent de façon fiable. Appliquer
            notre transform JS directement sur le nœud que Safari fait aussi
            rebondir nativement (overflow-y-auto) est fragile sur iOS ; les
            deux responsabilités doivent être portées par deux nœuds
            distincts. */}
        <div ref={swipeCloseNote.sheetRef} className="flex-1 flex flex-col min-w-0 overflow-hidden"
          style={noteDrawer ? { overscrollBehaviorY: 'contain' } : swipeCloseNote.style}>
        {/* Poignée du drawer : zone de préhension évidente pour le swipe down
            (hors de noteBodyRef, donc le geste y est armé sans condition). */}
        {noteDrawer && (
          <div className="flex items-center justify-center flex-shrink-0"
            style={{ height: 20 }}>
            <div className="note-drawer-grabber" />
          </div>
        )}
        <div
          ref={mainScrollRef}
          className="flex-1 overflow-y-auto min-w-0"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 48px)' }}
        >
          {splitMode && (
            <div className="sticky top-0 z-30 flex items-center justify-end gap-1 px-2 py-1" style={{ background: 'var(--card-bg)', borderBottom: '1px solid var(--border)' }}>
              <button onClick={() => setPagePicker('left')} className="w-7 h-7 flex items-center justify-center rounded-md transition-colors" style={{ color: 'var(--text-muted)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover-bg)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')} title="Changer la page">
                <i className="ti ti-arrows-exchange" style={{ fontSize: '14px' }} />
              </button>
              <button onClick={closeSplit} className="w-7 h-7 flex items-center justify-center rounded-md transition-colors" style={{ color: 'var(--text-muted)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover-bg)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')} title="Fermer la vue partagée">
                <i className="ti ti-x" style={{ fontSize: '14px' }} />
              </button>
            </div>
          )}
          {selected ? (
            <div ref={noteBodyRef}>
              {scrolledPast && (
                <>
                  <style>{`@keyframes _shi{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}`}</style>
                  {/* Enveloppe collante de hauteur nulle : l'en-tête recouvre le
                      contenu au lieu de s'y insérer. Inséré dans le flux, il
                      poussait tout de 44px, et Safari iOS (sans ancrage du
                      défilement) faisait sauter la lecture à chaque passage
                      des 80px. */}
                  <div className="sticky top-0 z-20" style={{ height: 0 }}>
                  <div className="flex items-center gap-1 px-2"
                    style={{ height: isMobile && !noteDrawer ? 'calc(44px + env(safe-area-inset-top, 0px))' : '44px', paddingTop: isMobile && !noteDrawer ? 'env(safe-area-inset-top, 0px)' : undefined, background: 'var(--card-bg)', borderBottom: '1px solid var(--border)', animation: '_shi 180ms ease both' }}>
                    {selected.type === 'journal' ? (
                      <>
                        <button
                          onClick={() => { setSelected(null); setShowJournal(true) }}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium flex-shrink-0 transition-colors"
                          style={{ color: 'var(--accent)' }}
                          onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover-bg)')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                        >
                          <svg width="6" height="10" viewBox="0 0 6 10" fill="none"><path d="M5 1L1 5l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                          Journal
                        </button>
                        <span style={{ color: 'var(--text-faint)' }}>/</span>
                        <span className="text-sm font-medium truncate px-1" style={{ color: 'var(--text-primary)' }}>
                          {selected.title || 'Sans titre'}
                        </span>
                      </>
                    ) : (() => {
                      const parent = selected.parent_id ? activePages.find(p => p.id === selected.parent_id) : null
                      return parent ? (
                        <>
                          <button
                            onClick={() => selectPage(parent)}
                            className="px-2 py-1 rounded-lg text-xs transition-colors flex-shrink-0 truncate max-w-[140px]"
                            style={{ color: 'var(--text-muted)' }}
                            onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover-bg)')}
                            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                          >
                            {parent.title || 'Sans titre'}
                          </button>
                          <span style={{ color: 'var(--text-faint)' }}>/</span>
                          <span className="text-sm font-medium truncate px-1" style={{ color: 'var(--text-primary)' }}>
                            {selected.title || 'Sans titre'}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-lg flex-shrink-0 px-1">{selected.icon || '📄'}</span>
                          <span className="text-sm font-medium flex-1 truncate" style={{ color: 'var(--text-primary)' }}>
                            {selected.title || 'Sans titre'}
                          </span>
                        </>
                      )
                    })()}
                  </div>
                  </div>
                </>
              )}
              <div
                className={`page-card relative z-10 mx-3 md:mx-auto mb-6 flex flex-col${selected.full_width ? ' is-wide' : ''}${selected.id === justCreatedId ? ' page-new-enter' : ''}`}
                onAnimationEnd={() => setJustCreatedId(null)}
              >
                <MobileTopBar
                  onBack={() => closeNoteAnimated()}
                  backLabel={selected.type === 'journal' ? 'Journal' : 'Pages'}
                  saveState={saveState}
                  safeTop={!noteDrawer}
                />
                <PageHeader
                  page={selected}
                  pages={[...activePages, ...journalEntries]}
                  userId={userId}
                  saveState={saveState}
                  isMobile={isMobile}
                  onBack={() => { setSelected(null); setShowJournal(true) }}
                  onSelectPage={selectPage}
                  onTitleChange={v => updateTitle(v, selected.id)}
                  onIconChange={emoji => updateIcon(selected.id, emoji)}
                  onTagsChange={tags => updateTags(selected.id, tags)}
                  onToggleFavorite={toggleFavorite}
                  onDelete={() => setConfirmDeleteId(selected.id)}
                  onConvertToJournal={() => convertToJournal(selected.id)}
                  onToggleFullWidth={() => toggleFullWidth(selected.id)}
                  onMoveTo={() => setMoveToPageId(selected.id)}
                  onCreatedAtChange={iso => updateCreatedAt(selected.id, iso)}
                  onRestore={(title, content) => {
                    syncSelectedPage(selected.id, { title, content })
                    setPages(prev => prev.map(p => p.id === selected.id ? { ...p, title, content } : p))
                  }}
                  onShareUpdate={updates => {
                    syncSelectedPage(selected.id, updates)
                    setPages(prev => prev.map(p => p.id === selected.id ? { ...p, ...updates } : p))
                  }}
                  onSummaryUpdate={summary => {
                    syncSelectedPage(selected.id, { summary: summary ?? undefined })
                    setPages(prev => prev.map(p => p.id === selected.id ? { ...p, summary: summary ?? undefined } : p))
                  }}
                  onTagClick={tag => { setTagsInitialTag(tag); setShowTags(true); setShowJournal(false); setShowRecent(false); setShowReview(false); setSelected(null) }}
                  onConfigurePortal={() => setPortalConfigId(selected.id)}
                  onTogglePortal={() => togglePortal(selected.id)}
                />
                <div>
                  {selected.type !== 'journal' && (
                    <SubpagesList
                      page={selected}
                      subpages={subpages}
                      journalSubpages={journalSubpages}
                      onSelect={selectPage}
                      onReorder={(a, o, p) => reorderSiblings(a, o, p)}
                      isMobile={isMobile}
                      onAddSubpage={() => addPage(selected.id)}
                    />
                  )}
                  {portalWithoutIntro(selected) ? (
                    renderPortal(selected, p => { selectPage(p); if (p.type === 'journal') setShowJournal(false) })
                  ) : hydratedIds.has(selected.id) ? (
                    // `isMobile` dans la clé : l'éditeur fixe ses extensions à
                    // sa création, et `isMobile` vaut false au premier rendu —
                    // sans remontage, un lien ouvert sur téléphone gardait
                    // poignées de glisser et contrôles de tableau du bureau.
                    <Editor
                      key={`${selected.id}:${editorNonce}:${isMobile ? 'm' : 'd'}`}
                      page={selected}
                      pages={[...activePages, ...journalEntries]}
                      onUpdate={content => updateContent(content, selected.id)}
                      onAddSubpage={() => addPage(selected.id)}
                      onNavigate={p => { selectPage(p); if (p.type === 'journal') setShowJournal(false) }}
                      onCreatePage={createPageForLink}
                      userId={userId}
                      isMobile={isMobile}
                      focusMode={sidebarHidden}
                      afterContent={renderPortal(selected, p => { selectPage(p); if (p.type === 'journal') setShowJournal(false) })}
                    />
                  ) : (
                    <ContentLoading isMobile={isMobile} />
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="hidden md:flex flex-1 items-center justify-center h-full">
              <div className="text-center">
                <p className="mb-3"><i className="ti ti-bulb" style={{ fontSize: 36, color: 'var(--text-faint)' }} /></p>
                <p className="text-lg font-medium mb-1" style={{ color: 'var(--empty-title)' }}>Aucune page sélectionnée</p>
                <button onClick={() => addPage(null)} className="text-sm text-blue-500 hover:text-blue-400 underline">Créer une page</button>
              </div>
            </div>
          )}
        </div>
        </div>

        {/* Séparateur + panneau droit (vue partagée) */}
        {splitMode && !isMobile && (
          <>
            <div style={{ width: '1px', flexShrink: 0, background: 'var(--border)' }} />
            <div ref={mainScrollRefRight} className="flex-1 overflow-y-auto min-w-0 pb-12">
              <div className="sticky top-0 z-30 flex items-center justify-end gap-1 px-2 py-1" style={{ background: 'var(--card-bg)', borderBottom: '1px solid var(--border)' }}>
                <button onClick={() => setPagePicker('right')} className="w-7 h-7 flex items-center justify-center rounded-md transition-colors" style={{ color: 'var(--text-muted)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover-bg)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')} title="Changer la page">
                  <i className="ti ti-arrows-exchange" style={{ fontSize: '14px' }} />
                </button>
                <button onClick={closeSplit} className="w-7 h-7 flex items-center justify-center rounded-md transition-colors" style={{ color: 'var(--text-muted)' }} onMouseEnter={e => (e.currentTarget.style.background = 'var(--hover-bg)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')} title="Fermer la vue partagée">
                  <i className="ti ti-x" style={{ fontSize: '14px' }} />
                </button>
              </div>
              {selectedRight ? (
                <div className={`page-card relative z-10 mx-3 md:mx-auto mb-6 flex flex-col${selectedRight.full_width ? ' is-wide' : ''}`}>
                  <PageHeader
                    page={selectedRight}
                    pages={[...activePages, ...journalEntries]}
                    userId={userId}
                    saveState={saveState}
                    isMobile={false}
                    onBack={() => setSelectedRight(null)}
                    onSelectPage={selectPageRight}
                    onTitleChange={v => updateTitle(v, selectedRight.id)}
                    onIconChange={emoji => updateIcon(selectedRight.id, emoji)}
                    onTagsChange={tags => updateTags(selectedRight.id, tags)}
                    onToggleFavorite={toggleFavorite}
                    onDelete={() => setConfirmDeleteId(selectedRight.id)}
                    onConvertToJournal={() => convertToJournal(selectedRight.id)}
                    onToggleFullWidth={() => toggleFullWidth(selectedRight.id)}
                    onMoveTo={() => setMoveToPageId(selectedRight.id)}
                    onCreatedAtChange={iso => updateCreatedAt(selectedRight.id, iso)}
                    onRestore={(title, content) => {
                      syncSelectedPage(selectedRight.id, { title, content })
                      setPages(prev => prev.map(p => p.id === selectedRight.id ? { ...p, title, content } : p))
                    }}
                    onShareUpdate={updates => {
                      syncSelectedPage(selectedRight.id, updates)
                      setPages(prev => prev.map(p => p.id === selectedRight.id ? { ...p, ...updates } : p))
                    }}
                    onSummaryUpdate={summary => {
                      syncSelectedPage(selectedRight.id, { summary: summary ?? undefined })
                      setPages(prev => prev.map(p => p.id === selectedRight.id ? { ...p, summary: summary ?? undefined } : p))
                    }}
                    onConfigurePortal={() => setPortalConfigId(selectedRight.id)}
                    onTogglePortal={() => togglePortal(selectedRight.id)}
                  />
                  {selectedRight.type !== 'journal' && (
                    <SubpagesList
                      page={selectedRight}
                      subpages={subpagesRight}
                      journalSubpages={journalSubpagesRight}
                      onSelect={selectPageRight}
                      onReorder={(a, o, p) => reorderSiblings(a, o, p)}
                      isMobile={false}
                      onAddSubpage={() => addPage(selectedRight.id)}
                    />
                  )}
                  {portalWithoutIntro(selectedRight) ? (
                    renderPortal(selectedRight, p => selectPageRight(p))
                  ) : hydratedIds.has(selectedRight.id) ? (
                    <Editor
                      key={`right-${selectedRight.id}:${editorNonce}`}
                      page={selectedRight}
                      pages={[...activePages, ...journalEntries]}
                      onUpdate={content => updateContent(content, selectedRight.id)}
                      onAddSubpage={() => addPage(selectedRight.id)}
                      onNavigate={p => selectPageRight(p)}
                      onCreatePage={createPageForLink}
                      userId={userId}
                      isMobile={false}
                      focusMode={false}
                      afterContent={renderPortal(selectedRight, p => selectPageRight(p))}
                    />
                  ) : (
                    <ContentLoading isMobile={false} />
                  )}
                </div>
              ) : (
                <div className="flex flex-1 items-center justify-center h-full min-h-[50vh]">
                  <div className="text-center">
                    <p className="mb-3"><i className="ti ti-file-text" style={{ fontSize: 30, color: 'var(--text-faint)' }} /></p>
                    <p className="text-sm font-medium mb-2" style={{ color: 'var(--empty-title)' }}>Aucune page sélectionnée</p>
                    <button
                      onClick={() => setPagePicker('right')}
                      className="text-sm px-4 py-2 rounded-xl"
                      style={{ background: 'var(--hover-bg)', color: 'var(--text-primary)' }}
                    >
                      Choisir une page
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {showTemplateModal && (
        <TemplateModal
          onSelect={t => { addPage(null, t); setShowTemplateModal(false) }}
          onNewPortal={() => { setShowTemplateModal(false); void addPortal(null) }}
          onClose={() => setShowTemplateModal(false)}
        />
      )}

      {portalConfigId && (() => {
        const portal = pages.find(p => p.id === portalConfigId)
        return portal ? (
          <PortalConfigModal
            key={portal.id}
            portal={portal}
            pages={pages}
            onSave={config => saveConfigOfPortal(portal.id, config)}
            onClose={() => setPortalConfigId(null)}
          />
        ) : null
      })()}

      {showQuickCapture && (
        <QuickCapture
          onSave={async (title, content) => {
            await addPage(null, { icon: '⚡', title, content: content ? `<p>${content}</p>` : '' })
          }}
          onClose={() => setShowQuickCapture(false)}
        />
      )}

      {confirmDeleteId && (() => {
        const page = pages.find(p => p.id === confirmDeleteId)
        if (!page) return null
        return <ConfirmTrashModal page={page} onConfirm={() => { deletePage(confirmDeleteId); setConfirmDeleteId(null) }} onCancel={() => setConfirmDeleteId(null)} />
      })()}
      {pagePicker && (
        <PagePickerModal
          pages={[...activePages, ...journalEntries]}
          onSelect={handlePickerSelect}
          onClose={() => {
            if (pagePicker === 'right' && !selectedRight) closeSplit()
            else setPagePicker(null)
          }}
          onCloseSplit={closeSplit}
        />
      )}
      {showCmdPalette && (
        <PagePickerModal
          pages={[...activePages, ...journalEntries]}
          onSelect={p => { selectPage(p); setShowCmdPalette(false) }}
          onClose={() => setShowCmdPalette(false)}
          onCloseSplit={() => setShowCmdPalette(false)}
          hideCloseSplit
        />
      )}
      {contextMenu && (() => {
        const page = pages.find(p => p.id === contextMenu.pageId)
        if (!page) return null
        return (
          <SidebarContextMenu
            x={contextMenu.x} y={contextMenu.y}
            page={page}
            isFavorite={!!page.favorite}
            onClose={() => setContextMenu(null)}
            onOpenSplit={() => { setSplitMode(true); setSelectedRight(page) }}
            onAddSubpage={() => { addPage(page.id); setOpenMap(o => ({ ...o, [page.id]: true })) }}
            onMoveTo={() => { setMoveToPageId(page.id); setContextMenu(null) }}
            onDuplicate={() => duplicatePage(page.id)}
            onRename={() => {
              // déclenche inline rename via double-clic simulé sur l'item
              const el = document.querySelector(`[data-page-rename="${page.id}"]`) as HTMLElement | null
              el?.click()
            }}
            onToggleFavorite={() => toggleFavorite(page.id)}
            onTrash={() => setConfirmDeleteId(page.id)}
          />
        )
      })()}
      {moveToPageId && (() => {
        const page = pages.find(p => p.id === moveToPageId)
        if (!page) return null
        return (
          <MoveToModal
            page={page}
            pages={activePages}
            onMove={parentId => { movePage(moveToPageId, parentId); setMoveToPageId(null) }}
            onClose={() => setMoveToPageId(null)}
          />
        )
      })()}
      <Toaster />
      <VersionToast />
    </div>
  )
}
