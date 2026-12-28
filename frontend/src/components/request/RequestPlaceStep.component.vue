<script setup lang="ts">
import ChoiceChips from '@components/request/ChoiceChips.component.vue'
import QuestionLabel from '@components/request/QuestionLabel.component.vue'
import { Button } from '@components/ui/button'
import { Input } from '@components/ui/input'
import { LAND_OWNERSHIP_OPTIONS } from '@constants/request.constants'
import { MapPinIcon } from '@lucide/vue'
import type { RequestAnswers } from '@typings/request.types'

defineProps<{
  answers: RequestAnswers
  /** Where this client already builds with Limeira. */
  places: readonly string[]
  hasLand: boolean
}>()
const emit = defineEmits<{ change: [patch: Partial<RequestAnswers>]; searchMap: [] }>()

function pickOwnership(value: string): void {
  const chosen = LAND_OWNERSHIP_OPTIONS.find((item) => item.value === value)
  if (chosen) emit('change', { landOwnership: chosen.value })
}
</script>

<template>
  <QuestionLabel id="req-ownership" text="O terreno já é de vocês?" />
  <ChoiceChips
    :options="LAND_OWNERSHIP_OPTIONS"
    :selected="[answers.landOwnership]"
    labelledby="req-ownership"
    @pick="pickOwnership"
  />

  <template v-if="hasLand">
    <QuestionLabel for="req-address" text="Endereço completo do terreno" />
    <Input
      id="req-address"
      class="max-w-160"
      maxlength="160"
      autocomplete="street-address"
      placeholder="Rua, número, bairro, cidade – UF"
      :model-value="answers.address"
      @update:model-value="emit('change', { address: String($event) })"
    />
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button type="button" variant="outline" size="sm" @click="emit('searchMap')">
        <MapPinIcon />
        Procurar no Google Maps
      </Button>
      <span class="body-xs text-muted-foreground"
        >Ache o terreno no mapa e cole aqui o endereço ou o link de compartilhar.</span
      >
    </div>
    <QuestionLabel for="req-maps" text="Link do Google Maps" hint="opcional" />
    <Input
      id="req-maps"
      class="max-w-160"
      maxlength="300"
      inputmode="url"
      placeholder="https://maps.app.goo.gl/…"
      :model-value="answers.mapsLink"
      @update:model-value="emit('change', { mapsLink: String($event) })"
    />
  </template>

  <template v-else-if="answers.landOwnership === 'search'">
    <QuestionLabel for="req-region" text="Em que bairros ou região vocês procuram?" />
    <Input
      id="req-region"
      class="max-w-130"
      maxlength="100"
      autocomplete="off"
      placeholder="Ex.: Barra da Tijuca ou Recreio, RJ"
      :model-value="answers.region"
      @update:model-value="emit('change', { region: String($event) })"
    />
    <div v-if="places.length > 0" class="flex flex-wrap items-center gap-x-2 gap-y-1.5">
      <span class="body-xs text-muted-foreground">Onde vocês já constroem com a Limeira:</span>
      <Button
        v-for="place in places"
        :key="place"
        type="button"
        variant="link"
        class="body-xs underline"
        @click="emit('change', { region: place })"
      >
        {{ place }}
      </Button>
    </div>
  </template>
</template>
