'use client'
import { useEffect, useMemo, useState } from 'react'
import { Page } from './types'
import { createClient } from '@/lib/supabase/client'

const OPEN_KEY = 'idee:backlinks-open'

/**
 * « 🔗 Mentionné dans » : pages dont le HTML contient un lien interne vers
 * celle-ci (`data-page-id="<id>"`), en plus des sections « Pages liées »
 * écrites à la main.
 *
 * Deux sources réunies :
 * - les contenus en mémoire (tous hydratés en arrière-plan par App.tsx) :
 *   instantané, et suit les modifications en direct ;
 * - une requête `ilike` à l'ouverture de la page, qui couvre les premières
 *   secondes, avant la fin de cette hydratation.
 */
export function Backlinks({ currentPage, pages, onNavigate }: {
  currentPage: Page
  pages: Page[]
  onNavigate: (p: Page) => void
}) {
  const needle = `data-page-id="${currentPage.id}"`
  const [remoteIds, setRemoteIds] = useState<string[]>([])
  // Replié ou non : préférence locale, lue après le montage (pas de
  // localStorage pendant le rendu serveur ni dans l'initialiseur).
  const [open, setOpen] = useState(true)
  useEffect(() => {
    try { if (localStorage.getItem(OPEN_KEY) === '0') setOpen(false) } catch {}
  }, [])
  function toggle() {
    setOpen(v => {
      try { localStorage.setItem(OPEN_KEY, v ? '0' : '1') } catch {}
      return !v
    })
  }

  useEffect(() => {
    let cancelled = false
    setRemoteIds([])
    createClient().from('pages')
      .select('id')
      .is('deleted_at', null)
      .neq('id', currentPage.id)
      .ilike('content', `%${needle}%`)
      .then(({ data }) => { if (!cancelled && data) setRemoteIds(data.map(r => r.id as string)) })
    return () => { cancelled = true }
  }, [currentPage.id, needle])

  const backlinks = useMemo(() => {
    const remote = new Set(remoteIds)
    return pages
      .filter(p => {
        if (p.id === currentPage.id || p.deleted_at) return false
        // Contenu en mémoire s'il est chargé, sinon réponse du serveur.
        if (p.content) return p.content.includes(needle)
        return remote.has(p.id)
      })
      .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'fr', { sensitivity: 'base' }))
  }, [pages, currentPage.id, needle, remoteIds])

  if (backlinks.length === 0) return null

  const parentTitle = (p: Page) => {
    const parent = p.parent_id ? pages.find(x => x.id === p.parent_id) : null
    return parent ? parent.title || 'Sans titre' : p.type === 'journal' ? 'Journal' : null
  }

  return (
    <section className="backlinks px-4 md:px-8 py-4" style={{ borderTop: '1px solid var(--border)', maxWidth: '720px' }}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="u-hover-bg flex items-center gap-2 -mx-2 px-2 rounded-lg text-left"
        style={{ minHeight: 44, color: 'var(--text-secondary)' }}
      >
        <i className={`ti ti-chevron-${open ? 'down' : 'right'}`} style={{ fontSize: 14, color: 'var(--text-muted)' }} aria-hidden />
        <span className="text-sm font-semibold">🔗 Mentionné dans</span>
        <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--hover-bg)', color: 'var(--text-muted)' }}>
          {backlinks.length} page{backlinks.length > 1 ? 's' : ''}
        </span>
      </button>
      {open && (
        <ul className="flex flex-col mt-1">
          {backlinks.map(page => {
            const where = parentTitle(page)
            return (
              <li key={page.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(page)}
                  className="u-hover-bg w-full flex items-center gap-2.5 px-3 rounded-lg text-left"
                  style={{ minHeight: 44, color: 'var(--text-secondary)' }}
                >
                  <span className="text-base flex-shrink-0">{page.icon || (page.type === 'journal' ? '📝' : '📄')}</span>
                  <span className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>{page.title || 'Sans titre'}</span>
                  {where && <span className="text-xs truncate flex-shrink-0 max-w-[40%]" style={{ color: 'var(--text-muted)' }}>{where}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
