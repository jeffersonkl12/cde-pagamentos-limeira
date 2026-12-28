import { http } from '@boot/http.boot'

interface Page<T> {
  items: T[]
  nextCursor?: string
}

/** The largest page the api serves. */
const PAGE_SIZE = 200

/** Every item of a paginated list, following the cursor. */
export async function fetchAllPages<T>(path: string): Promise<T[]> {
  const items: T[] = []
  let cursor: string | undefined
  do {
    const { data } = await http.get<Page<T>>(path, { params: { limit: PAGE_SIZE, cursor } })
    items.push(...data.items)
    cursor = data.nextCursor
  } while (cursor)
  return items
}
