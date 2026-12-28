<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import type { ProposalActionKey, ProposalCardView } from '@typings/proposal-view.types'
import { cn } from 'cn'

defineProps<{ card: ProposalCardView }>()
const emit = defineEmits<{ action: [key: ProposalActionKey] }>()
</script>

<template>
  <article
    :class="
      cn(
        'flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between',
        (card.tag === 'request' || card.tag === 'outOfScope') &&
          'border-l-3 border-l-primary pl-3.5',
      )
    "
  >
    <div class="flex min-w-0 flex-1 flex-col items-start gap-1">
      <p
        class="body-sm"
        :class="card.status.isStrong ? 'font-bold text-primary' : 'text-muted-foreground'"
      >
        {{ card.status.text }}
      </p>
      <TypographyTitle as="h3" size="sm">{{ card.title }}</TypographyTitle>
      <TypographyText size="sm" tone="muted">{{ card.facts }}</TypographyText>
      <TypographyText v-if="card.price" size="sm" class="mt-2">
        {{ card.price.prefix }} <b>{{ card.price.plan }}</b> · <b>{{ card.price.total }}</b>
        <template v-if="card.price.suffix"> · {{ card.price.suffix }}</template>
      </TypographyText>
      <div
        v-if="card.quote"
        class="mt-2 w-full max-w-160 rounded-md border-l-3 border-brand bg-turn px-3 py-2.5"
      >
        <p class="caption font-bold text-muted-foreground">{{ card.quote.label }}</p>
        <p class="body-sm">“{{ card.quote.text }}”</p>
      </div>
      <TypographyText v-for="note in card.notes" :key="note" size="caption" tone="muted">
        {{ note }}
      </TypographyText>
      <ol
        v-if="card.steps"
        class="mt-2.5 grid w-full max-w-160 grid-cols-4 gap-1.5"
        aria-label="Contratação"
      >
        <li
          v-for="step in card.steps"
          :key="step.label"
          class="border-t-4 pt-2 caption"
          :class="{
            'border-primary text-primary': step.state === 'done',
            'border-brand font-bold text-primary': step.state === 'current',
            'text-muted-foreground': step.state === 'todo',
          }"
          :aria-current="step.state === 'current' ? 'step' : undefined"
        >
          {{ step.label }}
        </li>
      </ol>
    </div>
    <div class="flex flex-wrap gap-2 *:flex-1 md:max-w-105 md:justify-end md:*:flex-none">
      <template v-for="action in card.actions" :key="action.key">
        <Button v-if="action.href" as-child variant="outline">
          <a :href="action.href" target="_blank" rel="noopener">{{ action.label }}</a>
        </Button>
        <Button
          v-else
          type="button"
          :variant="action.isPrimary ? 'default' : 'outline'"
          @click="emit('action', action.key)"
        >
          {{ action.label }}
        </Button>
      </template>
    </div>
  </article>
</template>
