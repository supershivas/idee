export type PageType = 'page' | 'journal' | 'portal'

// --- Portails automatiques (colonne pages.portal_config, migration 0004) ---
// Format stocké et exporté tel quel ; lib/portal.ts le normalise à la
// lecture (champs manquants, anciens formats) via normalizePortalConfig.
export const PORTAL_CONFIG_VERSION = 1
export type PortalSort = 'title' | 'updated' | 'created'
export type PortalSection = {
  id?: string            // clé stable pour le glisser-déposer, générée si absente
  title: string          // ex. « 🪐 Planètes et lunes »
  tags_any: string[]     // au moins un de ces tags (vide = aucune contrainte)
  tags_all?: string[]    // tous ces tags
  exclude_tags?: string[] // aucun de ces tags
}
// Une entrée « À écrire » : un simple titre, ou un titre et ses tags.
export type PortalTodo = string | { title: string; tags?: string[] }
export type PortalConfig = {
  version?: number           // PORTAL_CONFIG_VERSION ; absent = 1
  main_tag?: string | null   // tag du thème (section « Autres pages du thème »)
  intro_from_content?: boolean
  sections: PortalSection[]
  sort?: PortalSort
  show_summary?: boolean
  show_todo?: boolean
  todo?: PortalTodo[]
  new_page_parent_id?: string | null // parent des pages créées depuis « À écrire » (défaut : le portail)
}

// État de la sauvegarde différée (contenu + titre) :
// 'pending' = modifications en attente d'envoi, 'saving' = écriture en cours,
// 'error' = échec (nouvel essai automatique), 'saved' = tout est persisté.
export type SaveState = 'saved' | 'pending' | 'saving' | 'error'
export type Page = {
  id: string
  parent_id: string | null
  title: string
  content: string
  icon: string
  tags?: string[]
  favorite?: boolean
  favorite_position?: number | null
  type?: PageType
  position: number
  created_at: string
  updated_at: string
  deleted_at?: string | null
  summary?: string | null
  cover_url?: string | null
  is_shared?: boolean
  share_token?: string | null
  comments_enabled?: boolean
  full_width?: boolean
  portal_config?: PortalConfig | null
}
export function formatSubtitle(date: string) {
  return new Date(date).toLocaleString('fr-FR', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  })
}
export function formatDate(date: string) {
  return new Date(date).toLocaleString('fr-FR', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  })
}
