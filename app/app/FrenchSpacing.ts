import { Extension } from '@tiptap/core'
import { Plugin } from '@tiptap/pm/state'
import type { Node as PMNode } from '@tiptap/pm/model'
import { breakableSpaces } from '@/lib/typography'

// Version éditeur : corrige au fil de la frappe et du collage. Chaque espace
// est remplacé par un seul caractère : les positions ne bougent pas.
function spacesInDoc(doc: PMNode): number[] {
  const found: number[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    if (node.type.spec.code) return false
    // Un caractère par position : code et éléments en ligne sont masqués.
    let text = ''
    node.forEach(child => {
      const readable = child.isText && !child.marks.some(m => m.type.spec.code)
      text += readable ? child.text : '\ufffc'.repeat(child.nodeSize)
    })
    for (const i of breakableSpaces(text)) found.push(pos + 1 + i)
    return false
  })
  return found
}

export const FrenchSpacing = Extension.create({
  name: 'frenchSpacing',
  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction(transactions, _old, state) {
        if (!transactions.some(t => t.docChanged)) return null
        const spaces = spacesInDoc(state.doc)
        if (!spaces.length) return null
        const tr = state.tr
        for (const at of spaces) {
          tr.replaceWith(at, at + 1, state.schema.text('\u00a0', state.doc.nodeAt(at)!.marks))
        }
        return tr
      },
    })]
  },
})
