'use client'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Page, PortalSort } from '../../types'
import { tagKey } from '../../utils'
import {
  collectTagCounts, newSectionId, normalizePortalConfig, pageMatchesSection, isPortalCandidate,
  portalMainTag, NormalizedPortalConfig, NormalizedSection, NormalizedTodo,
} from '@/lib/portal'

type TagCount = { tag: string; count: number }

/**
 * Configuration d'un portail : tag principal, sections (ajout, suppression,
 * ordre par glisser-déposer, tags), liste « À écrire » et options.
 * Rien n'est enregistré avant « Enregistrer ».
 */
export default function PortalConfigModal({ portal, pages, onSave, onClose }: {
  portal: Page
  pages: Page[]
  onSave: (config: NormalizedPortalConfig) => Promise<boolean>
  onClose: () => void
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])

  const [draft, setDraft] = useState<NormalizedPortalConfig>(() => {
    const n = normalizePortalConfig(portal.portal_config)
    // Identifiants provisoires (`sec-0`) remplacés par des identifiants stables.
    return { ...n, sections: n.sections.map(s => (/^sec-\d/.test(s.id) ? { ...s, id: newSectionId() } : s)) }
  })
  const [saving, setSaving] = useState(false)
  const [todoInput, setTodoInput] = useState('')

  const tagCounts = useMemo(() => collectTagCounts(pages), [pages])
  const candidates = useMemo(() => pages.filter(p => p.id !== portal.id && isPortalCandidate(p)), [pages, portal.id])
  const inferredMain = portalMainTag({ ...portal, portal_config: null } as Page, { ...draft, main_tag: null })
  const parentOptions = useMemo(
    () => pages
      .filter(p => !p.deleted_at && p.type !== 'journal')
      .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'fr', { sensitivity: 'base' })),
    [pages]
  )

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape' && !saving) onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  function patch(p: Partial<NormalizedPortalConfig>) { setDraft(d => ({ ...d, ...p })) }
  function patchSection(id: string, p: Partial<NormalizedSection>) {
    setDraft(d => ({ ...d, sections: d.sections.map(s => (s.id === id ? { ...s, ...p } : s)) }))
  }
  function addSection() {
    setDraft(d => ({
      ...d,
      sections: d.sections.concat({ id: newSectionId(), title: '', tags_any: [], tags_all: [], exclude_tags: [] }),
    }))
  }
  function removeSection(id: string) {
    setDraft(d => ({ ...d, sections: d.sections.filter(s => s.id !== id) }))
  }
  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e
    if (!over || active.id === over.id) return
    setDraft(d => {
      const from = d.sections.findIndex(s => s.id === active.id)
      const to = d.sections.findIndex(s => s.id === over.id)
      return from < 0 || to < 0 ? d : { ...d, sections: arrayMove(d.sections, from, to) }
    })
  }
  function addTodo() {
    const title = todoInput.trim()
    if (!title) return
    setDraft(d => (d.todo.some(t => tagKey(t.title) === tagKey(title)) ? d : { ...d, todo: d.todo.concat({ title, tags: [] }) }))
    setTodoInput('')
  }
  function patchTodo(index: number, p: Partial<NormalizedTodo>) {
    setDraft(d => ({ ...d, todo: d.todo.map((t, i) => (i === index ? { ...t, ...p } : t)) }))
  }
  function moveTodo(index: number, delta: number) {
    setDraft(d => {
      const to = index + delta
      if (to < 0 || to >= d.todo.length) return d
      return { ...d, todo: arrayMove(d.todo, index, to) }
    })
  }

  async function save() {
    if (saving) return
    setSaving(true)
    const clean: NormalizedPortalConfig = {
      ...draft,
      sections: draft.sections.map(s => ({ ...s, title: s.title.trim() })),
    }
    const ok = await onSave(clean)
    setSaving(false)
    if (ok) onClose()
  }

  if (!mounted || typeof document === 'undefined') return null

  return createPortal(
    <div
      role="dialog" aria-modal="true" aria-label="Configurer le portail"
      className="portal-modal-backdrop"
      onMouseDown={e => {
        e.nativeEvent.stopImmediatePropagation()
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div className="portal-modal">
        <header className="portal-modal-head">
          <h2 className="portal-modal-title"><i className="ti ti-settings" aria-hidden /> Configurer le portail</h2>
          <button type="button" className="portal-icon-btn" onClick={onClose} aria-label="Fermer" disabled={saving}>
            <i className="ti ti-x" aria-hidden />
          </button>
        </header>

        <div className="portal-modal-body">
          <section className="portal-field">
            <label className="portal-label" htmlFor="portal-main-tag">Tag principal du thème</label>
            <p className="portal-help">
              Les pages qui le portent sans entrer dans aucune section vont dans « 🗂️ Autres pages du thème ».
            </p>
            <select
              id="portal-main-tag" className="portal-input"
              value={draft.main_tag ?? ''}
              onChange={e => patch({ main_tag: e.target.value || null })}
            >
              <option value="">{inferredMain ? `Automatique : #${inferredMain} (tag du portail)` : 'Aucun'}</option>
              {tagCounts.map(t => <option key={t.tag} value={t.tag}>#{t.tag} ({t.count})</option>)}
            </select>
          </section>

          <section className="portal-field">
            <div className="portal-field-head">
              <span className="portal-label">Sections</span>
              <span className="portal-help">Glissez la poignée pour réordonner.</span>
            </div>
            {draft.sections.length === 0 && (
              <p className="portal-help portal-help-box">Aucune section : tout le thème s’affiche dans « Autres pages du thème ».</p>
            )}
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={draft.sections.map(s => s.id)} strategy={verticalListSortingStrategy}>
                <div className="portal-sections-edit">
                  {draft.sections.map(section => (
                    <SectionEditor
                      key={section.id}
                      section={section}
                      tagCounts={tagCounts}
                      matchCount={candidates.filter(p => pageMatchesSection(p, section)).length}
                      onChange={p => patchSection(section.id, p)}
                      onRemove={() => removeSection(section.id)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
            <button type="button" className="portal-btn portal-btn-dashed" onClick={addSection}>
              <i className="ti ti-plus" aria-hidden /> Ajouter une section
            </button>
          </section>

          <section className="portal-field">
            <span className="portal-label">✍️ À écrire</span>
            <p className="portal-help">Chaque entrée aura un bouton « Créer la page ». Sans tag choisi, la page reçoit le tag principal.</p>
            <ul className="portal-todo-edit">
              {draft.todo.map((t, i) => (
                <li key={i} className="portal-todo-edit-row">
                  <div className="portal-todo-edit-main">
                    <input
                      className="portal-input"
                      value={t.title}
                      aria-label="Titre de la page à écrire"
                      onChange={e => patchTodo(i, { title: e.target.value })}
                      onBlur={e => { if (!e.target.value.trim()) setDraft(d => ({ ...d, todo: d.todo.filter((_, j) => j !== i) })) }}
                    />
                    <TagPicker value={t.tags} tagCounts={tagCounts} onChange={tags => patchTodo(i, { tags })} placeholder="Tags" />
                  </div>
                  <div className="portal-todo-edit-actions">
                    <button type="button" className="portal-icon-btn" onClick={() => moveTodo(i, -1)} disabled={i === 0} aria-label="Monter">
                      <i className="ti ti-arrow-up" aria-hidden />
                    </button>
                    <button type="button" className="portal-icon-btn" onClick={() => moveTodo(i, 1)} disabled={i === draft.todo.length - 1} aria-label="Descendre">
                      <i className="ti ti-arrow-down" aria-hidden />
                    </button>
                    <button type="button" className="portal-icon-btn" onClick={() => setDraft(d => ({ ...d, todo: d.todo.filter((_, j) => j !== i) }))} aria-label="Retirer">
                      <i className="ti ti-trash" aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="portal-inline">
              <input
                className="portal-input"
                placeholder="Titre d’une page à écrire…"
                value={todoInput}
                onChange={e => setTodoInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTodo() } }}
              />
              <button type="button" className="portal-btn" onClick={addTodo} disabled={!todoInput.trim()}>
                <i className="ti ti-plus" aria-hidden /> Ajouter
              </button>
            </div>
          </section>

          <section className="portal-field">
            <span className="portal-label">Affichage</span>
            <label className="portal-row-label" htmlFor="portal-sort">
              <span>Ordre des pages</span>
              <select id="portal-sort" className="portal-input portal-input-auto" value={draft.sort}
                onChange={e => patch({ sort: e.target.value as PortalSort })}>
                <option value="title">Par titre</option>
                <option value="updated">Modifiées récemment</option>
                <option value="created">Créées récemment</option>
              </select>
            </label>
            <Check label="Afficher l’introduction (le texte de la page)" checked={draft.intro_from_content} onChange={v => patch({ intro_from_content: v })} />
            <Check label="Afficher un extrait sur les cartes" checked={draft.show_summary} onChange={v => patch({ show_summary: v })} />
            <Check label="Afficher la liste « À écrire »" checked={draft.show_todo} onChange={v => patch({ show_todo: v })} />
            <label className="portal-row-label" htmlFor="portal-parent">
              <span>Ranger les pages créées sous</span>
              <select id="portal-parent" className="portal-input portal-input-auto" value={draft.new_page_parent_id ?? ''}
                onChange={e => patch({ new_page_parent_id: e.target.value || null })}>
                <option value="">Ce portail</option>
                {parentOptions.filter(p => p.id !== portal.id).map(p => (
                  <option key={p.id} value={p.id}>{p.icon || '📄'} {p.title || 'Sans titre'}</option>
                ))}
              </select>
            </label>
          </section>
        </div>

        <footer className="portal-modal-foot">
          <button type="button" className="portal-btn" onClick={onClose} disabled={saving}>Annuler</button>
          <button type="button" className="portal-btn portal-btn-primary" onClick={save} disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="portal-check">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  )
}

function SectionEditor({ section, tagCounts, matchCount, onChange, onRemove }: {
  section: NormalizedSection
  tagCounts: TagCount[]
  matchCount: number
  onChange: (p: Partial<NormalizedSection>) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: section.id })
  const [advanced, setAdvanced] = useState(section.tags_all.length > 0 || section.exclude_tags.length > 0)
  const noTags = !section.tags_any.length && !section.tags_all.length
  return (
    <div
      ref={setNodeRef}
      className={`portal-section-edit${isDragging ? ' is-dragging' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="portal-section-edit-head">
        <button
          type="button" ref={setActivatorNodeRef} className="portal-icon-btn portal-drag-handle"
          aria-label="Déplacer la section" {...attributes} {...listeners}
        >
          <i className="ti ti-grip-vertical" aria-hidden />
        </button>
        <input
          className="portal-input"
          placeholder="Titre de la section, ex. 🪐 Planètes et lunes"
          value={section.title}
          onChange={e => onChange({ title: e.target.value })}
        />
        <button type="button" className="portal-icon-btn" onClick={onRemove} aria-label="Supprimer la section">
          <i className="ti ti-trash" aria-hidden />
        </button>
      </div>
      <div className="portal-section-edit-row">
        <span className="portal-mini-label">Au moins un de ces tags</span>
        <TagPicker value={section.tags_any} tagCounts={tagCounts} onChange={tags_any => onChange({ tags_any })} />
      </div>
      {advanced ? (
        <>
          <div className="portal-section-edit-row">
            <span className="portal-mini-label">Et tous ces tags</span>
            <TagPicker value={section.tags_all} tagCounts={tagCounts} onChange={tags_all => onChange({ tags_all })} />
          </div>
          <div className="portal-section-edit-row">
            <span className="portal-mini-label">Sauf les pages avec</span>
            <TagPicker value={section.exclude_tags} tagCounts={tagCounts} onChange={exclude_tags => onChange({ exclude_tags })} />
          </div>
        </>
      ) : (
        <button type="button" className="portal-link-btn" onClick={() => setAdvanced(true)}>
          + Tags obligatoires ou exclus
        </button>
      )}
      <p className="portal-help">
        {noTags ? 'Choisissez au moins un tag.' : `${matchCount} page${matchCount > 1 ? 's' : ''} correspond${matchCount > 1 ? 'ent' : ''}`}
      </p>
    </div>
  )
}

/** Tags choisis en pastilles + liste déroulante des tags existants (avec leur nombre de pages). */
function TagPicker({ value, tagCounts, onChange, placeholder }: {
  value: string[]
  tagCounts: TagCount[]
  onChange: (tags: string[]) => void
  placeholder?: string
}) {
  const chosen = new Set(value.map(tagKey))
  const options = tagCounts.filter(t => !chosen.has(tagKey(t.tag)))
  return (
    <div className="portal-tagpicker">
      {value.map(t => (
        <span key={t} className="portal-tag-chip">
          #{t}
          <button type="button" onClick={() => onChange(value.filter(x => x !== t))} aria-label={`Retirer #${t}`}>
            <i className="ti ti-x" aria-hidden />
          </button>
        </span>
      ))}
      <select
        className="portal-tag-select"
        value=""
        aria-label="Ajouter un tag"
        onChange={e => { const v = e.target.value; if (v) onChange(value.concat(v)) }}
      >
        <option value="">{placeholder ? `+ ${placeholder}` : '+ Tag'}</option>
        {options.map(t => <option key={t.tag} value={t.tag}>#{t.tag} ({t.count})</option>)}
      </select>
    </div>
  )
}
