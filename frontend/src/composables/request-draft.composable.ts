import { useCurrentUser } from '@composables/current-user.composable'
import { emptyAnswers } from '@services/request-answers.service'
import { useRequestDraftStore } from '@stores/request-draft.store'
import type { RequestOrigin } from '@typings/request.types'
import { formatDate } from '@utils/date.utils'
import { computed } from 'vue'

/** Whether a request is half written, and starting one again from an expired proposal. */
export function useRequestDraft() {
  const { me } = useCurrentUser()
  const draft = useRequestDraftStore()
  if (me.value) draft.claim(me.value.id)

  const hasDraft = computed(() => draft.isStarted && !draft.sent)

  function startFrom(origin: RequestOrigin): void {
    draft.reset()
    draft.origin = origin
    draft.answers = {
      ...emptyAnswers(),
      name: origin.worksite,
      address: origin.location,
      region: origin.location,
      notes: `Nova proposta para ${origin.worksite} (a ${origin.id} expirou em ${formatDate(origin.expiredOn)}).`,
    }
  }

  return { hasDraft, startFrom }
}
