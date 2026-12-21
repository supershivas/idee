'use client'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Page } from '../types'
import { normalizeStr, tagKey } from '../utils'
import { collectTagCounts } from '@/lib/portal'

/**
 * Réglages › Tags : tous les tags avec leur nombre de pages. Renommer un tag
 * le change sur toutes les pages ; lui donner le nom d'un tag existant
 * fusionne les deux.
 */
export default function TagsManager({ pages, onRename, onClose }: {
  pages: Page[]
  onRename: (from: string, to: string) => Promise<boolean>
  onClose: () => void
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)

  const tags = useMemo(() => collectTagCounts(pages), [pages])
  const shown = useMemo(() => {
    const q = normalizeStr(query.trim())
    return q ? tags.filter(t => normalizeStr(t.tag).includes(q)) : tags
  }, [tags, query])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || busy) return
      if (editing) setEditing(null); else onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [editing, busy, onClose])

  function startEdit(tag: string) { setEditing(tag); setValue(tag) }

  const target = value.trim().replace(/^#/, '')
  const source = editing ? tags.find(t => t.tag === editing) : null
  const mergeWith = editing && target && tagKey(target) !== tagKey(editing)
    ? tags.find(t => tagKey(t.tag) === tagKey(target)) : null
  const unchanged = !target || target === editing

  async function submit() {
    if (!editing || unchanged || busy) return
    setBusy(true)
    const ok = await onRename(editing, mergeWith ? mergeWith.tag : target)
    setBusy(false)
    if (ok) setEditing(null)
  }

  if (!mounted || typeof document === 'undefined') return null

  return createPortal(
    <div
      role="dialog" aria-modal="true" aria-label="Tags"
      className="portal-modal-backdrop"
      onMouseDown={e => {
        e.nativeEvent.stopImmediatePropagation()
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <div className="portal-modal">
        <header className="portal-modal-head">
          <h2 className="portal-modal-title"><i className="ti ti-tags" aria-hidden /> Tags <span className="portal-count">{tags.length}</span></h2>
          <button type="button" className="portal-icon-btn" onClick={onClose} aria-label="Fermer" disabled={busy}>
            <i className="ti ti-x" aria-hidden />
          </button>
        </header>
        <div className="px-5 pt-3 pb-2 flex-shrink-0" style={{ borderBottom: '1px solid var(--border)' }}>
          <input
            className="portal-input"
            placeholder="Filtrer les tags…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          <p className="portal-help mt-2">Donner à un tag le nom d’un autre les fusionne. Les portails qui les utilisent suivent.</p>
        </div>
        <div className="portal-modal-body" style={{ gap: 0, paddingTop: 4 }}>
          {shown.length === 0 && <p className="portal-help py-6 text-center">Aucun tag</p>}
          <ul className="tags-manager-list">
            {shown.map(t => (
              <li key={t.tag} className="tags-manager-row">
                {editing === t.tag ? (
                  <div className="tags-manager-edit">
                    <div className="portal-inline">
                      <input
                        autoFocus
                        className="portal-input"
                        value={value}
                        list="tags-manager-options"
                        aria-label={`Nouveau nom pour #${t.tag}`}
                        onChange={e => setValue(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void submit() } }}
                      />
                    </div>
                    <p className="portal-help">
                      {unchanged
                        ? 'Saisissez un nouveau nom, ou celui d’un tag existant pour fusionner.'
                        : mergeWith
                          ? <>Fusionne <strong>#{t.tag}</strong> ({source?.count}) dans <strong>#{mergeWith.tag}</strong> ({mergeWith.count}).</>
                          : <>Renomme <strong>#{t.tag}</strong> en <strong>#{target}</strong> sur {t.count} page{t.count > 1 ? 's' : ''}.</>}
                    </p>
                    <div className="flex justify-end gap-2">
                      <button type="button" className="portal-btn" onClick={() => setEditing(null)} disabled={busy}>Annuler</button>
                      <button type="button" className="portal-btn portal-btn-primary" onClick={submit} disabled={busy || unchanged}>
                        {busy ? 'En cours…' : mergeWith ? 'Fusionner' : 'Renommer'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="tags-manager-name">#{t.tag}</span>
                    <span className="portal-count">{t.count} page{t.count > 1 ? 's' : ''}</span>
                    <button
                      type="button" className="portal-icon-btn" onClick={() => startEdit(t.tag)}
                      aria-label={`Renommer ou fusionner #${t.tag}`} disabled={busy}
                    >
                      <i className="ti ti-pencil" aria-hidden />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          <datalist id="tags-manager-options">
            {tags.filter(t => t.tag !== editing).map(t => <option key={t.tag} value={t.tag} />)}
          </datalist>
        </div>
      </div>
    </div>,
    document.body
  )
}
