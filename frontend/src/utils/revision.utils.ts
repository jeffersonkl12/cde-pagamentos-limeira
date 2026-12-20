import type { Revision } from '@typings/phase.types'

/** Plain words for a revision code: "P02" is "Versão 2", "C01" is "Versão aprovada". */
export function describeRevision(revision: Revision): { title: string; detail: string } {
  const number = Number(revision.code.slice(1)) || 1
  if (revision.state === 'published') {
    return { title: `Versão aprovada ${number}`, detail: 'Aprovada e publicada pela Limeira' }
  }
  if (revision.archived) {
    return { title: `Versão ${number}`, detail: 'Substituída por uma versão mais nova' }
  }
  return { title: `Versão ${number}`, detail: 'Compartilhada para a sua análise' }
}
