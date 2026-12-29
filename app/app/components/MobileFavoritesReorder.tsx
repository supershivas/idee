'use client'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Page } from '../types'

// Favoris de l'accueil mobile en mode « Réorganiser ». Un mode à part, avec une
// poignée : sur une ligne ordinaire, l'appui long ouvre déjà la sélection et
// le glissement latéral la corbeille ou le favori.
export function MobileFavoritesReorder({ favorites, onReorder }: {
  favorites: Page[]
  onReorder: (orderedIds: string[]) => void
}) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = favorites.map(p => p.id)

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const from = ids.indexOf(active.id as string), to = ids.indexOf(over.id as string)
    if (from === -1 || to === -1) return
    onReorder(arrayMove(ids, from, to))
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {favorites.map(page => <ReorderRow key={page.id} page={page} />)}
      </SortableContext>
    </DndContext>
  )
}

function ReorderRow({ page }: { page: Page }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: page.id })
  return (
    <div
      ref={setNodeRef}
      className="relative flex items-center gap-2 px-3 py-3 rounded-xl"
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 1 : undefined,
        background: isDragging ? 'var(--card-bg)' : undefined,
        boxShadow: isDragging ? '0 4px 16px rgba(0,0,0,0.16)' : undefined,
      }}
    >
      <span className="text-xl flex-shrink-0">{page.icon || '📄'}</span>
      <span className="flex-1 min-w-0 text-sm truncate" style={{ color: 'var(--text-primary)' }}>{page.title || 'Sans titre'}</span>
      {/* `touch-action: none` sur la seule poignée : le reste de la ligne fait
          toujours défiler la liste. Le geste ne remonte pas au conteneur, qui
          le prendrait pour un tirer-pour-actualiser. */}
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        onTouchStart={e => e.stopPropagation()}
        aria-label={`Déplacer ${page.title || 'Sans titre'}`}
        className="flex-shrink-0 w-11 h-11 -my-2 -mr-1 flex items-center justify-center rounded-lg"
        style={{ color: 'var(--text-muted)', touchAction: 'none' }}
      >
        <i className="ti ti-grip-vertical" style={{ fontSize: 18 }} />
      </button>
    </div>
  )
}
