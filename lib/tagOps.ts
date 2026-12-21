// Renommer un tag partout, ou le fusionner dans un autre (même opération :
// si le nouveau nom existe déjà, les deux tags n'en font plus qu'un).
// Touche aussi les configurations de portail qui citent ce tag, pour que
// les portails continuent d'afficher les mêmes pages.
import { Page, PortalConfig } from '@/app/app/types'
import { tagKey } from '@/app/app/utils'
import { normalizePortalConfig, serializePortalConfig } from './portal'

export type TagPatch = { id: string; tags?: string[]; portal_config?: PortalConfig }

function renameIn(list: string[], fromKey: string, to: string): string[] {
  const out: string[] = []
  list.forEach(t => {
    const next = tagKey(t) === fromKey ? to : t
    if (!out.some(o => tagKey(o) === tagKey(next))) out.push(next)
  })
  return out
}

function sameList(a: string[], b: string[]) {
  return a.length === b.length && a.every((x, i) => x === b[i])
}

/**
 * Modifications à appliquer pour renommer `from` en `to` sur toutes les
 * pages, y compris celles de la corbeille (une page restaurée garde ainsi
 * des tags cohérents). Ne renvoie que les pages qui changent.
 */
export function planTagRename(pages: Page[], from: string, to: string): TagPatch[] {
  const target = to.trim()
  const fromKey = tagKey(from)
  if (!target || !fromKey) return []
  const patches: TagPatch[] = []
  pages.forEach(p => {
    const patch: TagPatch = { id: p.id }
    const tags = p.tags || []
    if (tags.some(t => tagKey(t) === fromKey)) {
      const next = renameIn(tags, fromKey, target)
      if (!sameList(next, tags)) patch.tags = next
    }
    if (p.portal_config) {
      const c = normalizePortalConfig(p.portal_config)
      const renamed = {
        ...c,
        main_tag: c.main_tag && tagKey(c.main_tag) === fromKey ? target : c.main_tag,
        sections: c.sections.map(s => ({
          ...s,
          tags_any: renameIn(s.tags_any, fromKey, target),
          tags_all: renameIn(s.tags_all, fromKey, target),
          exclude_tags: renameIn(s.exclude_tags, fromKey, target),
        })),
        todo: c.todo.map(t => ({ ...t, tags: renameIn(t.tags, fromKey, target) })),
      }
      const before = JSON.stringify(serializePortalConfig(c))
      const after = serializePortalConfig(renamed)
      if (JSON.stringify(after) !== before) patch.portal_config = after
    }
    if (patch.tags || patch.portal_config) patches.push(patch)
  })
  return patches
}
