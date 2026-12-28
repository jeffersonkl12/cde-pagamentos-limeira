<script setup lang="ts">
import { Label } from '@components/ui/label'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import type { AssignmentField, AssignmentView } from '@typings/people-view.types'

/** Who coordinates one project and who signs each discipline. */
defineProps<{ project: AssignmentView; editable: boolean; pending: boolean }>()
const emit = defineEmits<{ assign: [field: AssignmentField, authorId: string] }>()

/** The person holding the place may no longer be allowed to: still shown, and said so. */
const isGone = (field: AssignmentField): boolean =>
  field.currentId !== '' && !field.options.some((option) => option.id === field.currentId)
</script>

<template>
  <article class="rounded-sm border bg-card px-3.5 py-3">
    <p class="mb-2.5 flex flex-col">
      <b>{{ project.worksite }}</b>
      <span class="caption text-muted-foreground">{{ project.caption }}</span>
    </p>
    <div class="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-2.5">
      <template v-for="field in project.fields" :key="field.key">
        <Label v-if="editable" class="flex-col items-stretch gap-1">
          <span class="caption text-muted-foreground">{{ field.label }}</span>
          <NativeSelect
            class="w-full"
            :disabled="pending"
            :aria-label="`${field.label} — ${project.worksite}`"
            :model-value="field.currentId"
            @update:model-value="emit('assign', field, String($event))"
          >
            <NativeSelectOption v-if="field.currentId === ''" value="">
              — escolha —
            </NativeSelectOption>
            <NativeSelectOption v-if="isGone(field)" :value="field.currentId">
              {{ field.currentName }} (não pode mais)
            </NativeSelectOption>
            <NativeSelectOption v-for="option in field.options" :key="option.id" :value="option.id">
              {{ option.name }}
            </NativeSelectOption>
          </NativeSelect>
        </Label>
        <p v-else class="flex flex-col gap-1">
          <span class="caption text-muted-foreground">{{ field.label }}</span>
          <b class="body-sm">{{ field.currentName || '—' }}</b>
        </p>
      </template>
    </div>
  </article>
</template>
