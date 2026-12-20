import { toast } from 'vue-sonner'

/** Files are not served in the mock phase: say so, instead of pretending a download happened. */
export function useDownload() {
  function download(fileName: string): void {
    toast.info(`Download de “${fileName}” (simulado nesta demonstração).`)
  }
  return { download }
}
