// Portails automatiques : une page de type 'portal' affiche toute seule les
// pages qui portent certains tags, regroupées en sections, d'après sa
// colonne `portal_config` (migration 0004).
//
// Le regroupement est calculé côté client à partir des pages déjà en
// mémoire (App.tsx charge toutes les métadonnées, tags et résumés compris) :
// aucune requête par portail, et le portail suit en direct les ajouts,
// renommages et changements de tags.
//
// Les tags se comparent comme partout dans l'app avec `tagKey` : sans
// accents ni casse (« Poésie » = « poesie »).
import { createClient } from '@/lib/supabase/client'
import {
  Page, PortalConfig, PortalSection, PortalSort, PortalTodo,
  PORTAL_CONFIG_VERSION,
} from '@/app/app/types'
import { tagKey, canonicalTags } from '@/app/app/utils'

/** Tag que portent les anciens portails manuels : toujours exclu des sections. */
export const PORTAL_TAG = 'portail'
export const OTHERS_SECTION_TITLE = '🗂️ Autres pages du thème'
export const TODO_SECTION_TITLE = '✍️ À écrire'
export const DEFAULT_PORTAL_ICON = '🧭'

// ---------------------------------------------------------------------------
// Lecture et normalisation de la configuration
// ---------------------------------------------------------------------------

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  v.forEach(x => {
    if (typeof x !== 'string') return
    const t = x.trim()
    if (t && !out.some(o => tagKey(o) === tagKey(t))) out.push(t)
  })
  return out
}

function asSort(v: unknown): PortalSort {
  return v === 'updated' || v === 'created' ? v : 'title'
}

/** Identifiant aléatoire pour une nouvelle section (glisser-déposer). */
export function newSectionId(): string {
  return 's-' + Math.random().toString(36).slice(2, 10)
}

export type NormalizedSection = Required<PortalSection>
export type NormalizedTodo = { title: string; tags: string[] }
export type NormalizedPortalConfig = {
  version: number
  main_tag: string | null
  intro_from_content: boolean
  sections: NormalizedSection[]
  sort: PortalSort
  show_summary: boolean
  show_todo: boolean
  todo: NormalizedTodo[]
  new_page_parent_id: string | null
}

function normalizeTodo(v: unknown): NormalizedTodo | null {
  if (typeof v === 'string') {
    const title = v.trim()
    return title ? { title, tags: [] } : null
  }
  if (v && typeof v === 'object' && typeof (v as any).title === 'string') {
    const title = (v as any).title.trim()
    return title ? { title, tags: asStringArray((v as any).tags) } : null
  }
  return null
}

/**
 * Rend une configuration toujours exploitable, quel que soit ce qui est
 * stocké (null, champs manquants, ancien format, import JSON abîmé).
 * Les sections sans identifiant en reçoivent un déterministe (`sec-0`…),
 * stable d'un rendu à l'autre ; la modale les remplace à l'enregistrement.
 */
export function normalizePortalConfig(raw: unknown): NormalizedPortalConfig {
  const c: any = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  // Version 1 = format actuel. Une future version 2 se migrerait ici.
  const sectionsRaw: unknown[] = Array.isArray(c.sections) ? c.sections : []
  const usedIds = new Set<string>()
  const sections: NormalizedSection[] = []
  sectionsRaw.forEach((s: any, i) => {
    if (!s || typeof s !== 'object') return
    let id = typeof s.id === 'string' && s.id ? s.id : `sec-${i}`
    if (usedIds.has(id)) id = `${id}-${i}`
    usedIds.add(id)
    sections.push({
      id,
      title: typeof s.title === 'string' ? s.title : '',
      tags_any: asStringArray(s.tags_any),
      tags_all: asStringArray(s.tags_all),
      exclude_tags: asStringArray(s.exclude_tags),
    })
  })
  const todo: NormalizedTodo[] = []
  ;(Array.isArray(c.todo) ? c.todo : []).forEach((t: unknown) => {
    const n = normalizeTodo(t)
    if (n && !todo.some(x => tagKey(x.title) === tagKey(n.title))) todo.push(n)
  })
  const mainTag = typeof c.main_tag === 'string' && c.main_tag.trim() ? c.main_tag.trim() : null
  return {
    version: PORTAL_CONFIG_VERSION,
    main_tag: mainTag,
    intro_from_content: c.intro_from_content !== false,
    sections,
    sort: asSort(c.sort),
    show_summary: c.show_summary !== false,
    show_todo: c.show_todo !== false,
    todo,
    new_page_parent_id: typeof c.new_page_parent_id === 'string' && c.new_page_parent_id ? c.new_page_parent_id : null,
  }
}

/** Forme compacte enregistrée dans `portal_config` (et dans l'export JSON). */
export function serializePortalConfig(config: NormalizedPortalConfig | PortalConfig): PortalConfig {
  const n = normalizePortalConfig(config)
  const out: PortalConfig = {
    version: PORTAL_CONFIG_VERSION,
    main_tag: n.main_tag,
    intro_from_content: n.intro_from_content,
    sections: n.sections.map(s => {
      const sec: PortalSection = { id: s.id, title: s.title, tags_any: s.tags_any }
      if (s.tags_all.length) sec.tags_all = s.tags_all
      if (s.exclude_tags.length) sec.exclude_tags = s.exclude_tags
      return sec
    }),
    sort: n.sort,
    show_summary: n.show_summary,
    show_todo: n.show_todo,
    todo: n.todo.map((t): PortalTodo => (t.tags.length ? { title: t.title, tags: t.tags } : t.title)),
  }
  if (n.new_page_parent_id) out.new_page_parent_id = n.new_page_parent_id
  return out
}

export function emptyPortalConfig(mainTag: string | null = null): PortalConfig {
  return serializePortalConfig({ sections: [], main_tag: mainTag })
}

export function isPortal(p: Pick<Page, 'type'> | null | undefined): boolean {
  return !!p && p.type === 'portal'
}

/**
 * Tag du thème : `main_tag` s'il est renseigné, sinon le premier tag de la
 * page portail autre que « portail ». Null si aucun.
 */
export function portalMainTag(portal: Page, config: NormalizedPortalConfig): string | null {
  if (config.main_tag) return config.main_tag
  const t = (portal.tags || []).find(x => tagKey(x) !== tagKey(PORTAL_TAG))
  return t || null
}

// ---------------------------------------------------------------------------
// Texte des cartes
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  laquo: '«', raquo: '»', hellip: '…', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—',
  eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç',
  ocirc: 'ô', ucirc: 'û', ugrave: 'ù', icirc: 'î', iuml: 'ï', oelig: 'œ',
}

/** Texte brut d'un HTML Tiptap, sans DOM (utilisable au rendu serveur). */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return ''
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|pre|tr|td|th)>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
      if (code[0] === '#') {
        const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
        return isNaN(n) ? m : String.fromCharCode(n)
      }
      return ENTITIES[code] ?? ENTITIES[code.toLowerCase()] ?? m
    })
    .replace(/\s+/g, ' ')
    .trim()
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.–—-]+$/, '') + '…'
}

/**
 * Extrait d'une carte : la première phrase du résumé, sinon les 120 premiers
 * caractères du texte. Le contenu peut ne pas être encore chargé (hydratation
 * en arrière-plan) : l'extrait est alors vide, puis apparaît.
 */
export function pageExcerpt(page: Pick<Page, 'summary' | 'content'>, max = 120): string {
  const summary = (page.summary || '').replace(/\s+/g, ' ').trim()
  if (summary) {
    const m = summary.match(/^.*?[.!?…](?=\s|$)/)
    return truncate(m ? m[0] : summary, Math.max(max, 200))
  }
  return truncate(htmlToText(page.content), max)
}

// ---------------------------------------------------------------------------
// Regroupement
// ---------------------------------------------------------------------------

function keySet(tags: string[] | undefined | null): Set<string> {
  const s = new Set<string>()
  ;(tags || []).forEach(t => s.add(tagKey(t)))
  return s
}

/** Page candidate à un portail : vivante, pas un portail, pas un ancien portail manuel. */
export function isPortalCandidate(p: Page): boolean {
  if (p.deleted_at || isPortal(p)) return false
  return !keySet(p.tags).has(tagKey(PORTAL_TAG))
}

/**
 * Au moins un des `tags_any` (s'il y en a), tous les `tags_all`, aucun des
 * `exclude_tags`. Une section sans aucun tag requis ne retient rien (plutôt
 * que toutes les pages).
 */
export function pageMatchesSection(page: Page, section: NormalizedSection): boolean {
  if (!section.tags_any.length && !section.tags_all.length) return false
  const tags = keySet(page.tags)
  if (section.tags_any.length && !section.tags_any.some(t => tags.has(tagKey(t)))) return false
  if (!section.tags_all.every(t => tags.has(tagKey(t)))) return false
  if (section.exclude_tags.some(t => tags.has(tagKey(t)))) return false
  return true
}

export function sortPortalPages(pages: Page[], sort: PortalSort): Page[] {
  const copy = pages.slice()
  if (sort === 'updated') copy.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
  else if (sort === 'created') copy.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
  else copy.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'fr', { sensitivity: 'base', numeric: true }))
  return copy
}

export type PortalGroup = {
  key: string            // id de section, ou 'others'
  title: string
  pages: Page[]
  tags: string[]         // tags donnés aux pages créées depuis cette section
}
export type PortalTodoEntry = NormalizedTodo & {
  existing: Page | null  // page déjà écrite qui porte ce titre
}
export type PortalLayout = {
  config: NormalizedPortalConfig
  mainTag: string | null
  sections: PortalGroup[]
  others: PortalGroup | null   // null si pas de tag principal ou rien à y mettre
  todo: PortalTodoEntry[]
  otherPortals: Page[]
  total: number                // pages distinctes affichées
}

/**
 * Calcule tout ce qu'affiche un portail. Une page peut figurer dans plusieurs
 * sections ; « Autres pages du thème » reprend celles qui portent le tag
 * principal sans figurer dans aucune section.
 */
export function buildPortalLayout(portal: Page, allPages: Page[]): PortalLayout {
  const config = normalizePortalConfig(portal.portal_config)
  const mainTag = portalMainTag(portal, config)
  const candidates = allPages.filter(p => p.id !== portal.id && isPortalCandidate(p))

  const placed = new Set<string>()
  const sections: PortalGroup[] = config.sections.map(section => {
    const matched = candidates.filter(p => pageMatchesSection(p, section))
    matched.forEach(p => placed.add(p.id))
    const tags = section.tags_all.length ? section.tags_all.slice() : section.tags_any.slice(0, 1)
    if (mainTag && !tags.some(t => tagKey(t) === tagKey(mainTag))) tags.unshift(mainTag)
    return { key: section.id, title: section.title, pages: sortPortalPages(matched, config.sort), tags }
  })

  let others: PortalGroup | null = null
  if (mainTag) {
    const mk = tagKey(mainTag)
    const rest = candidates.filter(p => !placed.has(p.id) && keySet(p.tags).has(mk))
    rest.forEach(p => placed.add(p.id))
    if (rest.length) others = { key: 'others', title: OTHERS_SECTION_TITLE, pages: sortPortalPages(rest, config.sort), tags: [mainTag] }
  }

  const liveByTitle = new Map<string, Page>()
  allPages.forEach(p => {
    if (!p.deleted_at && !isPortal(p) && p.title) {
      const k = tagKey(p.title)
      if (!liveByTitle.has(k)) liveByTitle.set(k, p)
    }
  })
  const todo: PortalTodoEntry[] = config.todo.map(t => ({
    title: t.title,
    tags: t.tags.length ? t.tags : (mainTag ? [mainTag] : []),
    existing: liveByTitle.get(tagKey(t.title)) || null,
  }))

  const otherPortals = sortPortalPages(allPages.filter(p => isPortal(p) && !p.deleted_at && p.id !== portal.id), 'title')

  return { config, mainTag, sections, others, todo, otherPortals, total: placed.size }
}

/** « 12 pages », « 1 page », « Aucune page ». */
export function pageCountLabel(n: number): string {
  return n === 0 ? 'Aucune page' : `${n} page${n > 1 ? 's' : ''}`
}

/**
 * Tous les tags utilisés (pages vivantes, portails exclus), avec leur nombre
 * de pages, dans l'orthographe retenue par l'app : pour les listes
 * déroulantes de la modale et la page Tags.
 */
export function collectTagCounts(pages: Page[]): Array<{ tag: string; count: number }> {
  const live = pages.filter(p => !p.deleted_at && !isPortal(p))
  const canon = canonicalTags(live)
  const counts = new Map<string, { tag: string; count: number }>()
  live.forEach(p => {
    const seen = new Set<string>()
    ;(p.tags || []).forEach(t => {
      const k = tagKey(t)
      if (!k || seen.has(k)) return
      seen.add(k)
      const entry = counts.get(k)
      if (entry) entry.count++
      else counts.set(k, { tag: canon.get(k) ?? t, count: 1 })
    })
  })
  return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'fr', { sensitivity: 'base' }))
}

/** Configuration sans l'entrée « À écrire » de ce titre. */
export function withoutTodo(config: PortalConfig | null | undefined, title: string): PortalConfig {
  const n = normalizePortalConfig(config)
  return serializePortalConfig({ ...n, todo: n.todo.filter(t => tagKey(t.title) !== tagKey(title)) })
}

// ---------------------------------------------------------------------------
// Écritures Supabase (les politiques RLS limitent tout au propriétaire)
// ---------------------------------------------------------------------------

export async function savePortalConfig(pageId: string, config: PortalConfig | NormalizedPortalConfig) {
  const portal_config = serializePortalConfig(config)
  const { error } = await createClient().from('pages')
    .update({ portal_config, updated_at: new Date().toISOString() })
    .eq('id', pageId)
  return { portal_config, error }
}

/** Crée une page portail vide. Renvoie la ligne complète, ou null. */
export async function createPortalPage(opts: { userId: string; parentId: string | null; position: number; title?: string }): Promise<Page | null> {
  const { data, error } = await createClient().from('pages')
    .insert({
      title: opts.title || 'Nouveau portail',
      content: '',
      user_id: opts.userId,
      parent_id: opts.parentId,
      position: opts.position,
      icon: DEFAULT_PORTAL_ICON,
      type: 'portal',
      portal_config: emptyPortalConfig(),
    })
    .select().single()
  return error || !data ? null : (data as Page)
}

/**
 * Configuration de départ d'une page convertie : sa configuration
 * précédente si elle a déjà été un portail, sinon aucune section et le tag
 * principal déduit de ses tags (tout le thème tombe alors dans « Autres
 * pages du thème »).
 */
export function initialConfigFor(page: Page): PortalConfig {
  if (page.portal_config) return serializePortalConfig(page.portal_config)
  const main = (page.tags || []).find(t => tagKey(t) !== tagKey(PORTAL_TAG)) || null
  return emptyPortalConfig(main)
}

/** Convertit une page existante en portail ; son contenu devient l'introduction. */
export async function convertPageToPortal(page: Page) {
  const portal_config = initialConfigFor(page)
  const { error } = await createClient().from('pages')
    .update({ type: 'portal', portal_config })
    .eq('id', page.id)
  return { portal_config, error }
}

/** Repasse un portail en page normale. La configuration est gardée pour un retour. */
export async function convertPortalToPage(pageId: string) {
  const { error } = await createClient().from('pages').update({ type: 'page' }).eq('id', pageId)
  return { error }
}

/**
 * Crée la page d'une entrée « À écrire », avec ses tags, sous
 * `new_page_parent_id` (ou sous le portail lui-même), puis retire l'entrée
 * de la liste du portail.
 */
export async function createTodoPage(opts: {
  userId: string
  portal: Page
  title: string
  tags: string[]
  position: number
}): Promise<{ page: Page | null; portal_config: PortalConfig | null }> {
  const config = normalizePortalConfig(opts.portal.portal_config)
  const client = createClient()
  const { data, error } = await client.from('pages')
    .insert({
      title: opts.title.trim() || 'Sans titre',
      content: '',
      user_id: opts.userId,
      parent_id: config.new_page_parent_id || opts.portal.id,
      position: opts.position,
      icon: '📄',
      type: 'page',
      tags: opts.tags,
    })
    .select().single()
  if (error || !data) return { page: null, portal_config: null }
  const next = withoutTodo(opts.portal.portal_config, opts.title)
  const saved = await savePortalConfig(opts.portal.id, next)
  return { page: data as Page, portal_config: saved.error ? null : saved.portal_config }
}
