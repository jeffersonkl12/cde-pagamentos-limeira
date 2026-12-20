<script setup lang="ts">
import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@components/ui/dialog'
import { Spinner } from '@components/ui/spinner'

withDefaults(
  defineProps<{
    title: string
    description?: string
    confirmLabel: string
    cancelLabel?: string
    pending?: boolean
    destructive?: boolean
    /** Blocks the confirm button (for example while a required field is empty). */
    disabled?: boolean
    /** Shown above the buttons when the action failed. */
    error?: string | null
  }>(),
  { cancelLabel: 'Cancelar', pending: false, destructive: false, disabled: false, error: null },
)

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [] }>()
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription v-if="description">{{ description }}</DialogDescription>
      </DialogHeader>
      <slot />
      <p v-if="error" class="text-destructive body-sm" role="alert">{{ error }}</p>
      <DialogFooter class="gap-2">
        <Button variant="outline" :disabled="pending" @click="open = false">{{
          cancelLabel
        }}</Button>
        <Button
          :variant="destructive ? 'destructive' : 'default'"
          :disabled="pending || disabled"
          @click="emit('confirm')"
        >
          <Spinner v-if="pending" />
          {{ confirmLabel }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
