/** Sends a file to the api, which keeps it pending until a command links it. */
import { http } from '@boot/http.boot'
import { UPLOAD_TIMEOUT_MS } from '@constants/http.constants'

/** The api reads the fields (`purpose` and where the file belongs) before the file part. */
export async function uploadFile(fields: Record<string, string>, file: File): Promise<string> {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.append(name, value)
  form.append('file', file)
  const { data } = await http.post<{ id: string }>('/files', form, { timeout: UPLOAD_TIMEOUT_MS })
  return data.id
}
