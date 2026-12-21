'use client'
import { Page } from '../../types'
import { slugify, tagKey } from '../../utils'
import { pageExcerpt } from '@/lib/portal'
import { TagBadge } from '../TagsView'

/** Adresse d'une page, la même que celle des liens internes. */
export function pageHref(page: Pick<Page, 'id' | 'title'>) {
  return `/app/p/${slugify(page.title || 'sans-titre')}--${page.id}`
}

/**
 * Carte d'une page dans un portail. C'est un vrai lien (ouvrable dans un
 * nouvel onglet) ; un clic simple navigue dans l'app sans recharger.
 */
export default function PortalCard({ page, showExcerpt, hiddenTags, onNavigate }: {
  page: Page
  showExcerpt: boolean
  hiddenTags?: Set<string> // tags à ne pas répéter sur la carte (clés tagKey)
  onNavigate: (page: Page) => void
}) {
  const excerpt = showExcerpt ? pageExcerpt(page) : ''
  const tags = (page.tags || []).filter(t => !hiddenTags || !hiddenTags.has(tagKey(t)))
  return (
    <a
      href={pageHref(page)}
      className="portal-card"
      onClick={e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        onNavigate(page)
      }}
    >
      <span className="portal-card-head">
        <span className="portal-card-icon" aria-hidden>{page.icon || (page.type === 'journal' ? '📝' : '📄')}</span>
        <span className="portal-card-title">{page.title || 'Sans titre'}</span>
      </span>
      {excerpt && <span className="portal-card-excerpt">{excerpt}</span>}
      {tags.length > 0 && (
        <span className="portal-card-tags">
          {tags.slice(0, 4).map(t => <TagBadge key={t} tag={t} />)}
          {tags.length > 4 && <span className="portal-card-more">+{tags.length - 4}</span>}
        </span>
      )}
    </a>
  )
}
