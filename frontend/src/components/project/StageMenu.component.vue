<script setup lang="ts">
import { Button } from '@components/ui/button'
import {
  BoxesIcon,
  BoxIcon,
  CheckIcon,
  DraftingCompassIcon,
  FolderIcon,
  LockIcon,
  MapIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
} from '@lucide/vue'
import type { StageItem, StageKey } from '@typings/project-view.types'
import { computed, ref } from 'vue'

const props = defineProps<{ items: StageItem[]; selected: StageKey }>()
const emit = defineEmits<{ select: [stage: StageKey] }>()
const isCollapsed = defineModel<boolean>('collapsed', { default: false })

const ICONS = {
  preliminary: MapIcon,
  conceptual: BoxIcon,
  basic: BoxesIcon,
  executive: DraftingCompassIcon,
  complementary: FolderIcon,
}

/** On small screens the menu is a bar that opens. */
const isOpen = ref(false)
const current = computed(() => props.items.find((item) => item.key === props.selected))

function select(stage: StageKey): void {
  isOpen.value = false
  emit('select', stage)
}
</script>

<template>
  <nav aria-label="Etapas" class="self-start rounded-sm bg-card p-2">
    <Button
      variant="ghost"
      class="h-auto w-full justify-between py-2 text-left md:hidden"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      <span class="body-sm font-bold">{{ current?.name }}</span>
      <span class="caption text-primary">trocar etapa</span>
    </Button>
    <div class="hidden items-center justify-between gap-2 px-2 pb-1 md:flex">
      <span v-if="!isCollapsed" class="eyebrow text-muted-foreground">Etapas</span>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="isCollapsed ? 'Mostrar os nomes das etapas' : 'Recolher as etapas'"
        @click="isCollapsed = !isCollapsed"
      >
        <PanelLeftOpenIcon v-if="isCollapsed" />
        <PanelLeftCloseIcon v-else />
      </Button>
    </div>
    <ul class="flex-col gap-1 md:flex" :class="isOpen ? 'flex' : 'hidden'">
      <li v-for="item in items" :key="item.key">
        <Button
          variant="ghost"
          class="h-auto w-full justify-start gap-3 border-l-3 border-transparent px-3 py-2.5 text-left whitespace-normal aria-[current=step]:border-l-brand aria-[current=step]:bg-highlight"
          :aria-current="item.key === selected ? 'step' : undefined"
          :aria-label="isCollapsed ? `${item.name} — ${item.situation}` : undefined"
          :title="isCollapsed ? `${item.name} — ${item.situation}` : undefined"
          :disabled="item.tone === 'locked'"
          @click="select(item.key)"
        >
          <LockIcon v-if="item.tone === 'locked'" />
          <CheckIcon v-else-if="item.tone === 'done'" class="text-success" />
          <component :is="ICONS[item.key]" v-else />
          <span class="flex min-w-0 flex-col" :class="isCollapsed && 'md:hidden'">
            <span class="body-sm font-bold">{{ item.name }}</span>
            <span
              class="caption font-normal"
              :class="item.tone === 'waiting' ? 'text-primary' : 'text-muted-foreground'"
              >{{
                item.situation
              }}</span
            >
          </span>
        </Button>
      </li>
    </ul>
  </nav>
</template>
