<script setup lang="ts">
import MfaDisableDialog from '@components/account/MfaDisableDialog.component.vue'
import RecoveryCodesDialog from '@components/account/RecoveryCodesDialog.component.vue'
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { useMfaDisableForm } from '@composables/mfa-disable-form.composable'
import { useMfaStatus } from '@composables/mfa-status.composable'
import { useRecoveryCodesForm } from '@composables/recovery-codes-form.composable'
import { ref } from 'vue'
import { RouterLink } from 'vue-router'

const { isEnabled, isMandatory } = useMfaStatus()
const codes = useRecoveryCodesForm()
const disabling = useMfaDisableForm()

const isRegenerating = ref(false)
const isDisabling = ref(false)

// Cleared on opening, not on closing, so the dialog does not change while it fades out.
function openCodes(): void {
  codes.reset()
  isRegenerating.value = true
}

function openDisable(): void {
  disabling.reset()
  isDisabling.value = true
}

async function submitDisable(): Promise<void> {
  if (await disabling.submit()) isDisabling.value = false
}
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>Verificação em duas etapas</CardTitle>
      <CardDescription>Além da senha, um código do seu celular na hora de entrar.</CardDescription>
    </CardHeader>
    <CardContent class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center gap-2">
        <Badge :variant="isEnabled ? 'brand' : 'outline'">
          {{ isEnabled ? 'Ativa' : 'Desativada' }}
        </Badge>
        <TypographyText v-if="isMandatory" as="span" size="sm" tone="muted">
          Obrigatória para o seu perfil.
        </TypographyText>
      </div>
      <div class="flex flex-wrap gap-2">
        <template v-if="isEnabled">
          <Button variant="outline" @click="openCodes">Gerar novos códigos de recuperação</Button>
          <Button v-if="!isMandatory" variant="outline" @click="openDisable">Desativar</Button>
        </template>
        <Button v-else as-child>
          <RouterLink :to="{ name: 'mfa-setup', query: { next: '/perfil' } }">Ativar</RouterLink>
        </Button>
      </div>
    </CardContent>
  </Card>

  <RecoveryCodesDialog
    v-model:open="isRegenerating"
    v-model:code="codes.code.value"
    :recovery-codes="codes.recoveryCodes.value"
    :code-error="codes.errors.value.code"
    :pending="codes.isPending.value"
    :error="codes.errorMessage.value"
    @submit="codes.submit"
  />
  <MfaDisableDialog
    v-model:open="isDisabling"
    v-model:password="disabling.password.value"
    v-model:code="disabling.code.value"
    :errors="disabling.errors.value"
    :pending="disabling.isPending.value"
    :error="disabling.errorMessage.value"
    @submit="submitDisable"
  />
</template>
