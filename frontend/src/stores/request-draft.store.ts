import type { Discipline } from '@constants/phase.constants'
import { DISCIPLINE_CHOICES } from '@constants/request.constants'
import { emptyAnswers } from '@services/request-answers.service'
import type { RequestAnswers, RequestOrigin, SentRequest } from '@typings/request.types'
import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'

const everyDiscipline = (): Discipline[] => DISCIPLINE_CHOICES.map((item) => item.value)

/** The request being written. It stays while the person leaves the screen and comes back. */
export const useRequestDraftStore = defineStore('request-draft', () => {
  const ownerId = ref<string | null>(null)
  const isStarted = ref(false)
  const step = ref(0)
  const answers = ref<RequestAnswers>(emptyAnswers())
  const disciplines = ref<Discipline[]>(everyDiscipline())
  const files = shallowRef<File[]>([])
  const origin = ref<RequestOrigin | null>(null)
  const sent = ref<SentRequest | null>(null)

  function reset(): void {
    isStarted.value = false
    step.value = 0
    answers.value = emptyAnswers()
    disciplines.value = everyDiscipline()
    files.value = []
    origin.value = null
    sent.value = null
  }

  /** Someone else signing in on the same page does not inherit the draft. */
  function claim(userId: string): void {
    if (ownerId.value !== userId) reset()
    ownerId.value = userId
  }

  return { ownerId, isStarted, step, answers, disciplines, files, origin, sent, reset, claim }
})
