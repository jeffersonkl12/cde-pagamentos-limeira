/** Which of the picked files can go with a proposal request. */
import { REQUEST_FILE_EXTENSIONS } from '@constants/request.constants'

export interface RequestFileSelection {
  files: File[]
  /** Why something was left out; empty when everything was taken. */
  problem: string
}

function isAccepted(file: File): boolean {
  const extension = file.name.split('.').at(-1)?.toLowerCase() ?? ''
  return file.name.includes('.') && REQUEST_FILE_EXTENSIONS.includes(extension) && file.size > 0
}

/** A file with a name already on the list is ignored; `limit` is unknown until the api says it. */
export function addRequestFiles(
  current: File[],
  picked: File[],
  limit: number | null,
): RequestFileSelection {
  const names = new Set(current.map((file) => file.name))
  const fresh = picked.filter((file) => !names.has(file.name))
  const accepted = fresh.filter(isAccepted)
  const files = [...current, ...accepted].slice(0, limit ?? undefined)
  const problems: string[] = []
  const refused = fresh.filter((file) => !isAccepted(file)).map((file) => file.name)
  if (refused.length > 0) {
    problems.push(`Não dá para anexar (tipo não aceito ou arquivo vazio): ${refused.join(', ')}.`)
  }
  if (current.length + accepted.length > files.length) {
    problems.push(`Cabem no máximo ${limit} arquivos por pedido.`)
  }
  return { files, problem: problems.join(' ') }
}
