<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { CircleCheckIcon, CircleDashedIcon } from '@lucide/vue'
import type { ApprovalBox } from '@typings/project-view.types'

defineProps<{ box: ApprovalBox }>()
const emit = defineEmits<{ approve: []; adjust: [] }>()
</script>

<template>
  <section
    class="flex flex-col gap-3 rounded-sm border border-turn-border p-4 sm:p-5"
    :class="box.kind === 'approval' ? 'bg-turn' : 'bg-background'"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <TypographyTitle as="h3" size="sm">{{ box.title }}</TypographyTitle>
      <span class="caption font-bold text-muted-foreground">{{ box.side }}</span>
    </div>
    <TypographyText v-if="box.deadline" size="sm" class="font-bold">{{
      box.deadline
    }}</TypographyText>
    <ul v-if="box.steps.length" class="flex flex-col gap-1.5">
      <li v-for="step in box.steps" :key="step.label" class="flex items-center gap-2 body-sm">
        <CircleCheckIcon v-if="step.isDone" class="size-4 shrink-0 text-success" />
        <CircleDashedIcon v-else class="size-4 shrink-0 text-primary" />
        <span class="flex-1">{{ step.label }}</span>
        <span v-if="step.tag" class="caption text-muted-foreground">{{ step.tag }}</span>
      </li>
    </ul>
    <TypographyText v-for="line in box.text" :key="line" size="sm" tone="muted">{{
      line
    }}</TypographyText>
    <template v-if="box.canDecide">
      <TypographyText v-if="box.blockedReason" size="sm" tone="destructive">{{
        box.blockedReason
      }}</TypographyText>
      <div class="flex flex-wrap gap-2">
        <Button variant="outline" @click="emit('adjust')">
          Solicitar ajustes{{ box.openNotes ? ` (${box.openNotes})` : '' }}
        </Button>
        <Button :disabled="box.blockedReason !== ''" @click="emit('approve')">{{
          box.approveLabel
        }}</Button>
      </div>
    </template>
  </section>
</template>
