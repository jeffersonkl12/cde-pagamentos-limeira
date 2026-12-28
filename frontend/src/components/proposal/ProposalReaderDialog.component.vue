<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@components/ui/dialog'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { ExternalLinkIcon, XIcon } from '@lucide/vue'
import type { ProposalReaderView } from '@typings/proposal-view.types'

defineProps<{ reader: ProposalReaderView | null }>()
const emit = defineEmits<{ close: []; approve: []; adjust: [] }>()
</script>

<template>
  <Dialog :open="reader !== null" @update:open="emit('close')">
    <DialogContent
      v-if="reader"
      :show-close-button="false"
      class="top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-none"
    >
      <header
        class="flex flex-wrap items-center gap-2 bg-primary px-4 py-2 text-primary-foreground"
      >
        <div class="flex min-w-0 flex-1 basis-60 flex-col">
          <DialogTitle class="truncate body-sm font-bold">{{ reader.title }}</DialogTitle>
          <DialogDescription class="truncate caption text-primary-foreground/80">
            {{ reader.subtitle }}
          </DialogDescription>
        </div>
        <template v-if="reader.canDecide">
          <Button variant="inverse" @click="emit('adjust')">Solicitar ajustes</Button>
          <Button v-if="reader.canApprove" variant="secondary" @click="emit('approve')">
            Aprovar
          </Button>
        </template>
        <Button
          v-if="reader.pageUrl"
          as-child
          variant="inverse"
          size="icon"
          title="Abrir em nova aba"
        >
          <a :href="reader.pageUrl" target="_blank" rel="noopener" aria-label="Abrir em nova aba">
            <ExternalLinkIcon />
          </a>
        </Button>
        <Button variant="inverse" size="icon" aria-label="Fechar a proposta" @click="emit('close')">
          <XIcon />
        </Button>
      </header>

      <!-- Limeira's own page: sandboxed, so it gets no script and no access to the session. -->
      <iframe
        v-if="reader.pageUrl"
        :src="reader.pageUrl"
        sandbox=""
        title="Proposta comercial"
        class="w-full flex-1 border-0 bg-card"
      />
      <div v-else class="flex-1 overflow-y-auto bg-background px-4 py-6">
        <div class="mx-auto flex max-w-180 flex-col gap-6 rounded-md border bg-card p-6">
          <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div v-for="fact in reader.facts" :key="fact.label" class="flex flex-col">
              <dt class="caption text-muted-foreground">{{ fact.label }}</dt>
              <dd class="body-sm font-bold">{{ fact.value }}</dd>
            </div>
          </dl>
          <TypographyText v-if="reader.message" size="sm">“{{ reader.message }}”</TypographyText>
          <section class="flex flex-col gap-2">
            <TypographyTitle as="h3" size="sm">Planos</TypographyTitle>
            <ul class="flex flex-col gap-2">
              <li
                v-for="option in reader.plans"
                :key="option.plan"
                class="flex flex-wrap items-center justify-between gap-2 rounded-md border-2 p-3.5"
                :class="{ 'border-brand': option.isRecommended }"
              >
                <span class="flex min-w-0 flex-col">
                  <b class="body-sm">
                    {{ option.plan }}
                    <span v-if="option.isRecommended" class="ml-1 eyebrow text-primary">
                      Recomendado
                    </span>
                  </b>
                  <span class="caption text-muted-foreground">{{ option.includes }}</span>
                </span>
                <span class="flex flex-col items-end">
                  <b class="body-sm">{{ option.total }}</b>
                  <span class="caption text-muted-foreground">{{ option.pricePerM2 }} por m²</span>
                </span>
              </li>
            </ul>
          </section>
          <TypographyText size="sm" tone="muted">{{ reader.installmentsText }}</TypographyText>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
