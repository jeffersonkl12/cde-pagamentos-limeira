<script setup lang="ts">
import RequestKindStep from '@components/request/RequestKindStep.component.vue'
import RequestLandStep from '@components/request/RequestLandStep.component.vue'
import RequestOverview from '@components/request/RequestOverview.component.vue'
import RequestPlaceStep from '@components/request/RequestPlaceStep.component.vue'
import RequestProgramStep from '@components/request/RequestProgramStep.component.vue'
import RequestProgress from '@components/request/RequestProgress.component.vue'
import RequestScopeStep from '@components/request/RequestScopeStep.component.vue'
import RequestSent from '@components/request/RequestSent.component.vue'
import RequestSidebar from '@components/request/RequestSidebar.component.vue'
import RequestTimingStep from '@components/request/RequestTimingStep.component.vue'
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Spinner } from '@components/ui/spinner'
import { TypographyTitle } from '@components/ui/typography'
import { useProposalRequest } from '@composables/proposal-request.composable'
import { REQUEST_STEPS } from '@constants/request.constants'
import { ChevronLeftIcon } from '@lucide/vue'
import { nextTick, useTemplateRef, watch } from 'vue'

const request = useProposalRequest()
const {
  answers,
  disciplines,
  originId,
  step,
  stepIndex,
  isLastStep,
  canContinue,
  problem,
  kind,
  items,
  hasLand,
  places,
  fileNames,
  fileProblem,
  rows,
  reviewRows,
  sentence,
  mapsHref,
  sender,
  sent,
  isPending,
  errorMessage,
} = request

const card = useTemplateRef<HTMLElement>('card')
const questionId = 'req-question'

// The next question starts at the top, and is read out.
watch([stepIndex, () => sent.value !== null], async () => {
  await nextTick()
  window.scrollTo({ top: 0, behavior: 'smooth' })
  card.value?.focus({ preventScroll: true })
})
</script>

<template>
  <nav
    aria-label="Localização"
    class="sticky top-0 z-10 flex items-center gap-2.5 border-b bg-background py-2.5"
  >
    <Button
      type="button"
      variant="outline"
      class="min-h-10 gap-1.5 border-foreground pr-3.5 pl-2 body-sm hover:bg-foreground hover:text-card"
      @click="request.leave()"
    >
      <ChevronLeftIcon />
      Propostas
    </Button>
    <span aria-hidden="true" class="body-lg text-faint">›</span>
    <span class="truncate body-sm font-bold">Nova proposta</span>
  </nav>

  <RequestSent v-if="sent" v-bind="sent" @leave="request.leave()" />

  <template v-else>
    <header
      class="flex flex-col gap-5.5 rounded-sm bg-foreground px-4.5 pt-5.5 pb-4.5 text-card sm:px-8 sm:pt-7.5 sm:pb-6"
    >
      <div>
        <p class="kicker text-brand">
          Nova proposta<template v-if="originId"> · a partir da {{ originId }}</template>
        </p>
        <TypographyTitle as="h1" size="hero" class="mt-1 mb-2">
          Conte o que vocês têm em mente
        </TypographyTitle>
        <p class="max-w-160 button-text text-card/80">
          Leva cerca de 3 minutos. Sem formulário longo: só o que a Limeira precisa para preparar a
          proposta.
        </p>
      </div>
      <RequestProgress :current="stepIndex" />
    </header>

    <div class="grid items-start gap-5 min-[56.25rem]:grid-cols-[minmax(0,1fr)_17.5rem]">
      <section
        ref="card"
        tabindex="-1"
        :aria-labelledby="questionId"
        class="min-w-0 rounded-sm border bg-card px-4 py-5 outline-none sm:px-8 sm:py-7"
      >
        <p class="kicker text-primary">Passo {{ stepIndex + 1 }} de {{ REQUEST_STEPS.length }}</p>
        <TypographyTitle :id="questionId" size="step" class="mt-1.5 mb-1">
          {{ step.title }}
        </TypographyTitle>
        <p class="mb-5.5 text-muted-foreground">{{ step.subtitle }}</p>

        <Alert v-if="errorMessage" variant="destructive" class="mb-4">
          <AlertDescription>{{ errorMessage }}</AlertDescription>
        </Alert>

        <form
          class="flex flex-col gap-2.5"
          novalidate
          @submit.prevent="request.goTo(stepIndex + 1)"
        >
          <RequestKindStep
            v-if="step.key === 'kind'"
            :answers="answers"
            :labelledby="questionId"
            @change="request.update"
          />
          <RequestPlaceStep
            v-else-if="step.key === 'place'"
            :answers="answers"
            :places="places"
            :has-land="hasLand"
            @change="request.update"
            @search-map="request.searchMap()"
          />
          <RequestProgramStep
            v-else-if="step.key === 'program'"
            :answers="answers"
            :kind="kind"
            :items="items"
            @change="request.update"
          />
          <RequestLandStep
            v-else-if="step.key === 'land'"
            :answers="answers"
            :has-land="hasLand"
            @change="request.update"
          />
          <RequestScopeStep
            v-else-if="step.key === 'scope'"
            :answers="answers"
            :disciplines="disciplines"
            @change="request.update"
            @disciplines="request.setDisciplines"
          />
          <RequestTimingStep
            v-else-if="step.key === 'timing'"
            :answers="answers"
            :file-names="fileNames"
            :file-problem="fileProblem"
            @change="request.update"
            @attach="request.openFilePicker()"
            @remove="request.removeFile"
          />
          <RequestOverview
            v-else
            :sentence="sentence"
            :rows="reviewRows"
            :maps-href="mapsHref"
            editable
            @edit="request.goTo"
          />
        </form>

        <div class="mt-6.5 flex justify-between gap-3 border-t pt-4.5">
          <Button
            v-if="stepIndex > 0"
            type="button"
            variant="outline"
            :disabled="isPending"
            @click="request.goTo(stepIndex - 1)"
          >
            Voltar
          </Button>
          <span v-else />
          <Button v-if="isLastStep" type="button" :disabled="isPending" @click="request.submit()">
            <Spinner v-if="isPending" />
            Enviar pedido
          </Button>
          <Button
            v-else
            type="button"
            :aria-disabled="!canContinue"
            @click="request.goTo(stepIndex + 1)"
          >
            Continuar
          </Button>
        </div>
        <p v-if="problem" role="alert" class="mt-2 body-xs font-bold text-primary">{{ problem }}</p>
      </section>

      <div class="hidden self-stretch min-[56.25rem]:block">
        <RequestSidebar :rows="rows" :sender="sender" />
      </div>
    </div>
  </template>
</template>
