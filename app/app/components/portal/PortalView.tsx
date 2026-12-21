'use client'
import { useMemo, useState } from 'react'
import { Page } from '../../types'
import { tagKey } from '../../utils'
import {
  buildPortalLayout, pageCountLabel, PortalGroup, PortalTodoEntry, TODO_SECTION_TITLE,
} from '@/lib/portal'
import PortalCard, { pageHref } from './PortalCard'

/**
 * Partie générée d'un portail, sous son introduction (le contenu Tiptap de
 * la page) : sections de cartes, « Autres pages du thème », « À écrire »
 * et liens vers les autres portails. Tout est recalculé à partir des pages
 * en mémoire : le portail suit sans délai les ajouts et les changements de tags.
 */
export default function PortalView({ portal, pages, onNavigate, onCreateFromTodo, onConfigure }: {
  portal: Page
  pages: Page[]
  onNavigate: (page: Page) => void
  onCreateFromTodo?: (entry: PortalTodoEntry) => Promise<void>
  onConfigure?: () => void
}) {
  const layout = useMemo(() => buildPortalLayout(portal, pages), [portal, pages])
  const { config, sections, others, todo, otherPortals, mainTag } = layout
  const groups: PortalGroup[] = others ? sections.concat(others) : sections
  const isEmpty = sections.length === 0 && !others && (!config.show_todo || todo.length === 0)

  return (
    <div className="portal-view">
      {isEmpty ? (
        <div className="portal-empty">
          <p className="portal-empty-title">Ce portail est encore vide</p>
          <p className="portal-empty-text">
            {mainTag
              ? <>Aucune page ne porte le tag <strong>#{mainTag}</strong>. Ajoutez des sections pour y ranger vos pages par tags.</>
              : <>Choisissez un tag principal et des sections : les pages qui portent ces tags s’afficheront ici toutes seules.</>}
          </p>
          {onConfigure && (
            <button type="button" className="portal-btn portal-btn-primary" onClick={onConfigure}>
              <i className="ti ti-settings" aria-hidden /> Configurer le portail
            </button>
          )}
        </div>
      ) : (
        <p className="portal-summary">
          {pageCountLabel(layout.total)} dans ce portail
          {mainTag && <> · thème <strong>#{mainTag}</strong></>}
        </p>
      )}

      {groups.map(group => (
        <PortalSectionBlock
          key={group.key}
          group={group}
          showExcerpt={config.show_summary}
          onNavigate={onNavigate}
        />
      ))}

      {config.show_todo && todo.length > 0 && (
        <section className="portal-section">
          <header className="portal-section-head">
            <h2 className="portal-section-title">{TODO_SECTION_TITLE}</h2>
            <span className="portal-count">{todo.length} à écrire</span>
          </header>
          <ul className="portal-todo">
            {todo.map(entry => (
              <TodoRow key={entry.title} entry={entry} onNavigate={onNavigate} onCreate={onCreateFromTodo} />
            ))}
          </ul>
        </section>
      )}

      {otherPortals.length > 0 && (
        <nav className="portal-footer" aria-label="Autres portails">
          <p className="portal-footer-label">Autres portails</p>
          <div className="portal-footer-links">
            {otherPortals.map(p => (
              <a
                key={p.id}
                href={pageHref(p)}
                className="portal-chip"
                onClick={e => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
                  e.preventDefault()
                  onNavigate(p)
                }}
              >
                <span aria-hidden>{p.icon || '🧭'}</span>
                <span>{p.title || 'Sans titre'}</span>
              </a>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}

function PortalSectionBlock({ group, showExcerpt, onNavigate }: {
  group: PortalGroup
  showExcerpt: boolean
  onNavigate: (page: Page) => void
}) {
  // Les tags qui définissent la section ne sont pas répétés sur chaque carte.
  const hidden = useMemo(() => new Set(group.tags.map(tagKey)), [group.tags])
  return (
    <section className="portal-section">
      <header className="portal-section-head">
        <h2 className="portal-section-title">{group.title || 'Section sans titre'}</h2>
        <span className="portal-count">{pageCountLabel(group.pages.length)}</span>
      </header>
      {group.pages.length === 0 ? (
        <p className="portal-section-empty">Aucune page pour l’instant.</p>
      ) : (
        <div className="portal-grid">
          {group.pages.map(p => (
            <PortalCard key={p.id} page={p} showExcerpt={showExcerpt} hiddenTags={hidden} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </section>
  )
}

function TodoRow({ entry, onNavigate, onCreate }: {
  entry: PortalTodoEntry
  onNavigate: (page: Page) => void
  onCreate?: (entry: PortalTodoEntry) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const existing = entry.existing
  return (
    <li className="portal-todo-row">
      <span className="portal-todo-title">
        {existing ? <s>{entry.title}</s> : entry.title}
        {entry.tags.length > 0 && (
          <span className="portal-todo-tags">{entry.tags.map(t => `#${t}`).join(' ')}</span>
        )}
      </span>
      {existing ? (
        <a
          href={pageHref(existing)}
          className="portal-btn"
          onClick={e => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
            e.preventDefault()
            onNavigate(existing)
          }}
        >
          <i className="ti ti-arrow-up-right" aria-hidden /> Déjà écrite
        </a>
      ) : onCreate ? (
        <button
          type="button"
          className="portal-btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try { await onCreate(entry) } finally { setBusy(false) }
          }}
        >
          <i className="ti ti-plus" aria-hidden /> {busy ? 'Création…' : 'Créer la page'}
        </button>
      ) : null}
    </li>
  )
}
