<script setup lang="ts">
import RecoveryCodeList from '@components/account/RecoveryCodeList.component.vue'
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { computed } from 'vue'

const props = defineProps<{
  recoveryCodes: string[]
  codeError?: string
  pending: boolean
  error: string | null
}>()
const open = defineModel<boolean>('open', { required: true })
const code = defineModel<string>('code', { required: true })
const emit = defineEmits<{ submit: [] }>()

const hasCodes = computed(() => props.recoveryCodes.length > 0)

// The new codes are shown only here: a stray click or Escape must not throw them away.
function keepCodes(event: Event): void {
  if (hasCodes.value) event.preventDefault()
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="max-h-[90vh] overflow-y-auto sm:max-w-lg"
      :show-close-button="!hasCodes"
      @interact-outside="keepCodes"
      @escape-key-down="keepCodes"
    >
      <DialogHeader>
        <DialogTitle>Novos códigos de recuperação</DialogTitle>
        <DialogDescription>
          {{
            hasCodes
              ? 'Guarde estes códigos: eles não serão mostrados de novo e os antigos deixaram de valer.'
              : 'Os códigos antigos deixam de valer. Para confirmar, digite o código do aplicativo.'
          }}
        </DialogDescription>
      </DialogHeader>

      <template v-if="hasCodes">
        <RecoveryCodeList :codes="recoveryCodes" />
        <DialogFooter>
          <Button @click="open = false">Já guardei os códigos</Button>
        </DialogFooter>
      </template>

      <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="emit('submit')">
        <Alert v-if="error" variant="destructive">
          <AlertDescription>{{ error }}</AlertDescription>
        </Alert>
        <Field :data-invalid="Boolean(codeError)">
          <FieldLabel for="recovery-mfa-code">Código de 6 números</FieldLabel>
          <Input
            id="recovery-mfa-code"
            v-model="code"
            inputmode="numeric"
            autocomplete="one-time-code"
            :aria-invalid="Boolean(codeError)"
          />
          <FieldError :errors="[codeError]" />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" :disabled="pending" @click="open = false">
            Cancelar
          </Button>
          <Button type="submit" :disabled="pending">
            <Spinner v-if="pending" />
            Gerar códigos
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
