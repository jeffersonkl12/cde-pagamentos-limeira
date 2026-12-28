import { getErrorCode, getErrorMessage, getRefusedFields } from '@services/error.service'
import { resendInvitation } from '@services/people.service'
import type { PersonProblem } from '@typings/people-view.types'
import type { ApiUser } from '@typings/register.types'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

export interface EditorSaveOptions {
  reload: () => Promise<void>
  close: () => void
  /** What the api refused about a field, in the words of the screen. */
  refused: (fields: string[]) => string | null
}

/** What the person editors share: saving, explaining a refusal and sending the invitation again. */
export function useEditorSave({ reload, close, refused }: EditorSaveOptions) {
  const problem = ref<PersonProblem | null>(null)
  const isBusy = ref(false)

  /**
   * Runs one change and resolves to whether it went through. After a partial write, or when
   * someone else edited first, the screen shows what the api holds now.
   */
  async function run(action: (onWrite: () => void) => Promise<string>): Promise<boolean> {
    isBusy.value = true
    let writes = 0
    try {
      const message = await action(() => {
        writes += 1
      })
      await reload()
      close()
      toast.success(message)
      return true
    } catch (error) {
      const message = refused(getRefusedFields(error)) ?? getErrorMessage(error)
      if (writes > 0 || getErrorCode(error) === 'version_conflict') {
        await reload()
        close()
        toast.error(message)
      } else {
        problem.value = { field: null, message }
      }
      return false
    } finally {
      isBusy.value = false
    }
  }

  async function resend(person: ApiUser): Promise<void> {
    isBusy.value = true
    try {
      await resendInvitation(person.id)
      toast.success(`Novo convite enviado para ${person.email}. O link vale 72 horas.`)
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      isBusy.value = false
    }
  }

  return { problem, isBusy, run, resend }
}
