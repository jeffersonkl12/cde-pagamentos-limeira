<script setup lang="ts">
import { Avatar, AvatarFallback } from '@components/ui/avatar'
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import type { PersonChipTone, PersonRowView } from '@typings/people-view.types'
import { getInitials } from '@utils/format.utils'

/** A person of a list; the default slot takes the editor that opens under the row. */
defineProps<{ person: PersonRowView; editable: boolean }>()
const emit = defineEmits<{ edit: [] }>()

const CHIP_CLASS: Record<PersonChipTone, string> = {
  master: 'border-transparent bg-foreground text-card',
  manager: 'border-foreground bg-chip text-foreground',
  finance: 'border-transparent bg-highlight text-primary',
  staff: 'border-transparent bg-chip text-foreground',
  designer: 'border-border bg-card text-muted-foreground',
}
</script>

<template>
  <li class="border-b py-3">
    <div class="flex flex-wrap items-center gap-3">
      <Avatar class="size-8">
        <AvatarFallback class="bg-chip caption font-bold">
          {{ getInitials(person.name) }}
        </AvatarFallback>
      </Avatar>
      <span class="min-w-0 flex-1 basis-48">
        <span class="block font-bold">
          {{ person.name }}
          <span v-if="person.isMe" class="block caption font-normal text-muted-foreground"
            >(você)</span
          >
        </span>
        <span v-if="person.email" class="block caption break-all text-muted-foreground">
          {{ person.email }}
        </span>
        <span class="mt-0.5 block caption">{{ person.summary }}</span>
      </span>
      <Badge v-if="person.isPending" class="border-primary bg-card text-primary">
        Convite pendente
      </Badge>
      <Badge :class="CHIP_CLASS[person.chip.tone]">{{ person.chip.label }}</Badge>
      <Button v-if="editable" variant="outline" size="sm" @click="emit('edit')">Editar</Button>
    </div>
    <slot />
  </li>
</template>
