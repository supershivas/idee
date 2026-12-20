'use client'
import { useState, useRef, useEffect } from 'react'
import { Page } from '../types'
import { tagKey } from '../utils'
import { useSwipeDownToDismiss, useBackgroundScrollLock } from './MobileNav'

const TAG_PALETTE: Array<{ bg: string; text: string; border: string }> = [
  { bg: '#dbeafe', text: '#1d4ed8', border: '#bfdbfe' },
  { bg: '#dcfce7', text: '#15803d', border: '#bbf7d0' },
  { bg: '#fef9c3', text: '#a16207', border: '#fef08a' },
  { bg: '#fce7f3', text: '#be185d', border: '#fbcfe8' },
  { bg: '#ede9fe', text: '#6d28d9', border: '#ddd6fe' },
  { bg: '#ffedd5', text: '#c2410c', border: '#fed7aa' },
  { bg: '#cffafe', text: '#0e7490', border: '#a5f3fc' },
  { bg: '#f1f5f9', text: '#475569', border: '#e2e8f0' },
]

function tagColor(tag: string) {
  let hash = 0
  for (let i = 0; i < tag.length; i++) hash = (hash * 31 + tag.charCodeAt(i)) >>> 0
  return TAG_PALETTE[hash % TAG_PALETTE.length]
}

export function TagBadge({ tag, onRemove, onClick }: { tag: string; onRemove?: () => void; onClick?: () => void }) {
  const c = tagColor(tag)
  const El = onClick ? 'button' : 'span'
  return (
    <El
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
      style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}`, cursor: onClick ? 'pointer' : 'default' }}
      {...(onClick ? { onClick, type: 'button' as const } : {})}
    >
      #{tag}
      {onRemove && (
        <button onClick={e => { e.stopPropagation(); onRemove() }} className="hover:opacity-60 transition-opacity leading-none ml-0.5"><i className="ti ti-x" /></button>
      )}
    </El>
  )
}

// ─── TagsInput ────────────────────────────────────────────────────────────────
export function TagsInput({ tags, onChange, allTags, compact, singleLine, onTagClick }: {
  tags: string[]
  onChange: (tags: string[]) => void
  allTags?: string[]
  compact?: boolean
  // Présentation en une seule ligne : les pastilles défilent horizontalement
  // plutôt que de passer à la ligne, et l'ajout se fait via une dernière
  // pastille « + tag » qui ouvre le champ. Utilisé sous le titre d'une note,
  // où la hauteur de l'en-tête compte.
  singleLine?: boolean
  onTagClick?: (tag: string) => void
}) {
  const [input, setInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [focused, setFocused] = useState(false)
  const [highlightIdx, setHighlightIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const suggestions = focused && input.trim()
    ? (allTags || []).filter(t => tagKey(t).startsWith(tagKey(input)) && !tags.some(x => tagKey(x) === tagKey(t)))
    : []

  useEffect(() => { setHighlightIdx(0) }, [input])

  function addTag(raw: string) {
    const typed = raw.trim().toLowerCase().replace(/[^a-z0-9\u00e0-\u00ff\-_]/g, '')
    // Un tag existant qui ne diffère que par les accents est réutilisé tel
    // quel : taper « poesie » range la page sous « poésie ».
    const tag = (allTags || []).find(t => tagKey(t) === tagKey(typed)) ?? typed
    if (!tag || tags.some(t => tagKey(t) === tagKey(tag))) { setInput(''); return }
    onChange([...tags, tag]); setInput('')
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setHighlightIdx(i => Math.min(i + 1, suggestions.length - 1)); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); setHighlightIdx(i => Math.max(i - 1, 0)); return }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); addTag(suggestions[highlightIdx]); return }
    }
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(input); return }
    if (e.key === 'Backspace' && !input && tags.length > 0) onChange(tags.slice(0, -1))
  }

  return (
    <div className={compact || singleLine ? 'relative' : 'relative px-6 pb-3'}>
      <div className={`flex items-center gap-1.5 min-h-[28px] ${singleLine ? 'flex-nowrap overflow-x-auto hide-scrollbar' : 'flex-wrap'}`}>
        {tags.map(tag => (
          <span key={tag} className={singleLine ? 'flex-shrink-0' : undefined}>
            <TagBadge tag={tag} onRemove={() => onChange(tags.filter(t => t !== tag))} onClick={onTagClick ? () => onTagClick(tag) : undefined} />
          </span>
        ))}
        {singleLine && !adding ? (
          <button type="button" onClick={() => { setAdding(true); setTimeout(() => inputRef.current?.focus(), 0) }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 transition-colors"
            style={{ color: 'var(--text-muted)', border: '1px dashed var(--border)', background: 'transparent' }}
            title="Ajouter un tag">
            + tag
          </button>
        ) : (
          <input ref={inputRef} value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => { setTimeout(() => { if (input.trim()) addTag(input); setFocused(false); setAdding(false) }, 150) }}
            onFocus={() => setFocused(true)}
            // En mode une ligne, le champ garde le repère « + tag » : après
            // avoir validé un tag on reste dans le champ pour en saisir un
            // autre, et sans placeholder la ligne semblait avoir perdu son
            // bouton d'ajout.
            placeholder={singleLine || tags.length === 0 ? '+ tag' : ''}
            className={`text-xs outline-none bg-transparent min-w-0 ${singleLine ? 'flex-shrink-0' : ''}`}
            style={{ color: 'var(--text-muted)', width: input ? `${input.length + 2}ch` : '5ch' }}
          />
        )}
      </div>
      {suggestions.length > 0 && (
        <div className="absolute left-0 top-full z-50 rounded-lg shadow-lg overflow-hidden"
          style={{ background: 'var(--card-bg)', border: '1px solid var(--border)', minWidth: '140px' }}>
          {suggestions.slice(0, 8).map((s, i) => (
            <button key={s} onMouseDown={e => { e.preventDefault(); addTag(s) }}
              className="w-full text-left flex items-center gap-2 px-3 py-2 text-xs transition-colors"
              style={{ background: i === highlightIdx ? 'var(--hover-bg)' : 'transparent' }}
              onMouseEnter={() => setHighlightIdx(i)}>
              <TagBadge tag={s} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── TagsView ─────────────────────────────────────────────────────────────────
// Même présentation que Paramètres/Corbeille/Historique : modale bottom
// sheet sur mobile, dialogue centré sur desktop, avec swipe vers le bas
// pour fermer.
export function TagsView({ pages, onSelect, initialTag, onClose }: { pages: Page[]; onSelect: (p: Page) => void; initialTag?: string; onClose: () => void }) {
  const contentRef = useRef<HTMLDivElement>(null)
  const swipe = useSwipeDownToDismiss(onClose, contentRef)
  const backdropRef = useBackgroundScrollLock()
  const [search, setSearch] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>(initialTag ? [initialTag] : [])
  const searchRef = useRef<HTMLInputElement>(null)

  // Count per tag, sorted by frequency desc
  const tagCounts: Record<string, number> = {}
  pages.forEach(p => {
    if (p.deleted_at) return
    ;(p.tags || []).forEach(t => { tagCounts[t] = (tagCounts[t] || 0) + 1 })
  })
  const allTags = Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a])

  const filteredPages = selectedTags.length > 0
    ? pages.filter(p => !p.deleted_at && selectedTags.every(t => (p.tags || []).includes(t)))
    : []

  // Une fois un tag choisi, le nuage ne montre plus que les tags portés par les
  // pages retenues : ce sont les seuls qui affinent encore le filtre. Les
  // autres menaient tous à « aucune page », sans rien indiquer avant le clic.
  // Les compteurs suivent, et comptent dans les pages retenues, pas dans
  // toute la bibliothèque.
  const cloudCounts: Record<string, number> = {}
  if (selectedTags.length > 0) {
    filteredPages.forEach(p => (p.tags || []).forEach(t => {
      if (!selectedTags.includes(t)) cloudCounts[t] = (cloudCounts[t] || 0) + 1
    }))
  } else {
    Object.assign(cloudCounts, tagCounts)
  }
  const cloudTags = Object.keys(cloudCounts).sort((a, b) => cloudCounts[b] - cloudCounts[a])

  const q = search.trim().toLowerCase()
  const visibleTags = q ? cloudTags.filter(t => t.includes(q)) : cloudTags

  function toggleTag(tag: string) {
    setSelectedTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])
  }

  // max count for visual weight
  const maxCount = cloudTags.length > 0 ? Math.max(...cloudTags.map(t => cloudCounts[t])) : 1

  return (
    <div role="dialog" aria-modal="true" ref={backdropRef} className="fixed inset-0 bg-black/30 z-50 flex items-end md:items-center justify-center" onClick={onClose}>
      <div ref={swipe.sheetRef} className="rounded-t-2xl md:rounded-2xl shadow-xl w-full md:w-[640px] md:mx-4 overflow-hidden flex flex-col"
        style={{ background: 'var(--card-bg)', maxHeight: '90vh', ...swipe.style }}
        onClick={e => e.stopPropagation()}>

        <div className="w-10 h-1 rounded-full mx-auto mt-3 mb-1 md:hidden" style={{ background: 'var(--border)' }} />
        <div className="flex items-center justify-between px-6 pt-4 md:pt-6 pb-2 flex-shrink-0">
          <h1 className="text-xl md:text-2xl font-semibold" style={{ color: 'var(--text-primary)' }}>Tags</h1>
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {allTags.length} tag{allTags.length !== 1 ? 's' : ''}
            </span>
            <button onClick={onClose}
              className="u-hover-bg w-8 h-8 flex items-center justify-center rounded-lg text-lg"
              style={{ color: 'var(--text-muted)' }}><i className="ti ti-x" /></button>
          </div>
        </div>

        {/* Search */}
        <div className="px-6 pb-4 flex-shrink-0" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="relative">
            <i className="ti ti-search absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ fontSize: '14px', color: 'var(--text-muted)' }} />
            <input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher un tag…"
              className="w-full text-sm rounded-xl pl-9 pr-8 py-2.5 outline-none"
              style={{ background: 'var(--hover-bg)', color: 'var(--text-primary)', border: '1px solid var(--border)' }} />
            {search && (
              <button onClick={() => { setSearch(''); searchRef.current?.focus() }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-base transition-opacity hover:opacity-60"
                style={{ color: 'var(--text-muted)' }}><i className="ti ti-x" /></button>
            )}
          </div>
        </div>

        <div ref={contentRef} className="flex-1 overflow-y-auto overscroll-contain">

        {/* Active filters */}
        {selectedTags.length > 0 && (
          <div className="px-3 py-2 md:px-6 md:py-3 flex flex-wrap gap-1.5 md:gap-2 items-center" style={{ borderBottom: '1px solid var(--border)' }}>
            <span className="text-[11px] md:text-xs flex-shrink-0" style={{ color: 'var(--text-muted)' }}>Filtres :</span>
            {selectedTags.map(tag => {
              const c = tagColor(tag)
              return (
                <button key={tag} onClick={() => toggleTag(tag)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 md:px-2.5 md:py-1 rounded-full text-[11px] md:text-xs font-medium transition-all"
                  style={{ background: c.text, color: '#fff', border: `1px solid ${c.text}` }}>
                  #{tag} <i className="ti ti-x opacity-70" />
                </button>
              )
            })}
            <button onClick={() => setSelectedTags([])}
              className="text-xs ml-auto transition-opacity hover:opacity-70 flex-shrink-0"
              style={{ color: 'var(--text-muted)' }}>
              Effacer tout
            </button>
          </div>
        )}

        {/* Pages list — au-dessus du nuage de tags dès qu'un filtre est actif,
            pour voir les résultats sans avoir à faire défiler les tags. */}
        {selectedTags.length > 0 && (
          <div style={{ borderBottom: '1px solid var(--border)' }}>
            {filteredPages.length === 0 ? (
              <p className="text-sm px-6 py-5" style={{ color: 'var(--text-muted)' }}>
                Aucune page avec {selectedTags.length > 1 ? 'ces tags combinés' : 'ce tag'}.
              </p>
            ) : filteredPages.map(page => (
              <button key={page.id} onClick={() => onSelect(page)}
                className="u-hover-bg w-full text-left flex items-center gap-3 px-6 py-3"
                style={{ borderTop: '1px solid var(--border-light)' }}>
                <span className="text-lg flex-shrink-0">{page.icon || '📄'}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>{page.title || 'Sans titre'}</p>
                  {(page.tags || []).length > 0 && (
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {(page.tags || []).filter(t => !selectedTags.includes(t)).map(t => (
                        <TagBadge key={t} tag={t} />
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-xs flex-shrink-0" style={{ color: 'var(--text-faint)' }}><i className="ti ti-arrow-right" /></span>
              </button>
            ))}
          </div>
        )}

        {/* Empty state */}
        {allTags.length === 0 && (
          <div className="text-center py-16" style={{ color: 'var(--text-muted)' }}>
            <p className="mb-3"><i className="ti ti-tag" style={{ fontSize: 36, color: 'var(--text-faint)' }} /></p>
            <p className="text-sm">Aucun tag pour l'instant.</p>
            <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>Ajoute des tags sous le titre d'une page.</p>
          </div>
        )}

        {/* Tag cloud */}
        {allTags.length > 0 && (
          <div className="px-3 py-3 md:px-6 md:py-5">
            {selectedTags.length > 0 && (
              <p className="text-[10px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                {cloudTags.length > 0 ? 'Affiner encore' : 'Aucun tag associé'}
              </p>
            )}
            <div className="flex flex-wrap gap-1.5 md:gap-2">
            {visibleTags.map(tag => {
              const c = tagColor(tag)
              const count = cloudCounts[tag]
              const isSelected = selectedTags.includes(tag)
              // visual weight: opacity 0.6→1 based on relative frequency
              const weight = maxCount > 1 ? 0.6 + 0.4 * (count - 1) / (maxCount - 1) : 1
              return (
                <button key={tag} onClick={() => toggleTag(tag)}
                  className="inline-flex items-center gap-1 md:gap-1.5 px-2 py-1 md:px-3 md:py-1.5 rounded-full text-xs md:text-sm font-medium transition-all"
                  style={{
                    background: isSelected ? c.text : c.bg,
                    color: isSelected ? '#fff' : c.text,
                    border: `1px solid ${isSelected ? c.text : c.border}`,
                    boxShadow: isSelected ? `0 0 0 2px ${c.border}` : 'none',
                    opacity: isSelected ? 1 : weight,
                    transform: isSelected ? 'scale(1.05)' : 'scale(1)',
                  }}>
                  #{tag}
                  <span className="text-[10px] md:text-xs opacity-60">{count}</span>
                </button>
              )
            })}
            {visibleTags.length === 0 && search && (
              <p className="text-sm py-2" style={{ color: 'var(--text-muted)' }}>
                Aucun tag correspondant à «&nbsp;{search}&nbsp;».
              </p>
            )}
            </div>
          </div>
        )}

        </div>
      </div>
    </div>
  )
}
