<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Input } from '@components/ui/input'
import { SearchIcon } from '@lucide/vue'

defineProps<{
  label: string
  placeholder: string
  options: { key: string; label: string; count: number; selected: boolean }[]
  /** "2 de 5 projetos" while something is filtered; empty otherwise. */
  resultText: string
}>()
const query = defineModel<string>('query', { required: true })
const emit = defineEmits<{ toggle: [key: string]; clear: [] }>()
</script>

<template>
  <!-- "is": Vue does not know the <search> element yet and would look for a component. -->
  <component is="search" class="flex flex-wrap items-center gap-x-3 gap-y-2.5" :aria-label="label">
    <div class="relative flex basis-full sm:max-w-105 sm:flex-1 sm:basis-65">
      <SearchIcon
        class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        class="h-10 pl-9 text-sm"
        autocomplete="off"
        :aria-label="label"
        :placeholder="placeholder"
        :model-value="query"
        @update:model-value="query = String($event)"
      />
    </div>
    <slot />
    <fieldset
      class="flex min-w-0 basis-full no-scrollbar gap-1.5 overflow-x-auto sm:basis-auto sm:flex-wrap sm:overflow-visible"
      aria-label="Filtrar por situação"
    >
      <Button
        v-for="option in options"
        :key="option.key"
        type="button"
        variant="chip"
        size="chip"
        :aria-pressed="option.selected"
        :disabled="option.count === 0 && !option.selected"
        @click="emit('toggle', option.key)"
      >
        {{ option.label }}
        <span class="caption font-bold">{{ option.count }}</span>
      </Button>
    </fieldset>
    <p v-if="resultText" class="basis-full body-xs text-muted-foreground" aria-live="polite">
      {{ resultText }}
      <Button type="button" variant="link" size="xs" class="ml-2" @click="emit('clear')">
        Limpar filtros
      </Button>
    </p>
  </component>
</template>
