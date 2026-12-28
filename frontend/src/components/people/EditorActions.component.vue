<script setup lang="ts">
import { Button } from '@components/ui/button'

/** The buttons at the foot of a person editor. */
defineProps<{
  saveLabel: string
  removeLabel?: string
  canResend?: boolean
  pending: boolean
}>()
const emit = defineEmits<{ remove: []; resend: []; cancel: [] }>()
</script>

<template>
  <div class="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
    <span class="flex flex-wrap gap-2">
      <Button
        v-if="removeLabel"
        type="button"
        variant="destructive"
        size="sm"
        :disabled="pending"
        @click="emit('remove')"
      >
        {{ removeLabel }}
      </Button>
      <Button
        v-if="canResend"
        type="button"
        variant="outline"
        size="sm"
        :disabled="pending"
        @click="emit('resend')"
      >
        Reenviar convite
      </Button>
    </span>
    <span class="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" @click="emit('cancel')">Cancelar</Button>
      <Button type="submit" size="sm" :disabled="pending">{{ saveLabel }}</Button>
    </span>
  </div>
</template>
