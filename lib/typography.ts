// Espaces insécables du français : après « et avant » : ; ! ?, pour qu'aucun de
// ces signes ne se retrouve seul en début (ou, pour «, en fin) de ligne.
const PROTECTED_SPACES = /« +| +(?=[»:;!?])/g

// Positions, dans `text`, des espaces ordinaires à rendre insécables.
export function breakableSpaces(text: string): number[] {
  const found: number[] = []
  for (const m of text.matchAll(PROTECTED_SPACES)) {
    for (let i = 0; i < m[0].length; i++) if (m[0][i] === ' ') found.push(m.index! + i)
  }
  return found
}

// Recherche sans distinguer espace ordinaire et insécable : un commentaire garde
// le passage tel qu'il était affiché quand on l'a sélectionné.
export function indexOfText(text: string, passage: string): number {
  return text.replace(/\u00a0/g, ' ').indexOf(passage.replace(/\u00a0/g, ' '))
}

// Version HTML, pour l'affichage des notes déjà enregistrées. Le texte est
// examiné d'un bloc à travers les balises en ligne (`<strong>mot</strong> »`),
// sans toucher aux attributs ni au code.
const INLINE_TAG = /^<\/?(?:a|b|strong|em|i|u|s|del|mark|span)\b/i

export function protectFrenchSpaces(html: string): string {
  if (!html || !/[«»:;!?]/.test(html)) return html
  const parts = html.split(/(<[^>]*>)/)
  let run: number[] = []
  let codeDepth = 0
  const flush = () => {
    const spaces = new Set(breakableSpaces(run.map(i => parts[i]).join('')))
    if (spaces.size) {
      let offset = 0
      for (const i of run) {
        const start = offset
        offset += parts[i].length
        parts[i] = parts[i].replace(/ /g, (c, at) => (spaces.has(start + at) ? '&nbsp;' : c))
      }
    }
    run = []
  }
  parts.forEach((part, i) => {
    if (i % 2 === 0) { if (!codeDepth) run.push(i); return }
    if (INLINE_TAG.test(part)) return
    flush()
    if (/^<(?:pre|code)\b/i.test(part)) codeDepth++
    else if (/^<\/(?:pre|code)\b/i.test(part)) codeDepth = Math.max(0, codeDepth - 1)
  })
  flush()
  return parts.join('')
}
