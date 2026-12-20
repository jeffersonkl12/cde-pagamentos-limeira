<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import {
  CONTRACT_STAGE,
  type ContractStage,
  type ProposalStatus,
} from '@constants/status.constants'
import { computed } from 'vue'

const props = defineProps<{
  status: ProposalStatus
  stage: ContractStage | null
  hasChangeRequest: boolean
  pending: boolean
}>()
const emit = defineEmits<{
  revise: []
  renew: []
  sendContract: []
  startProject: []
  cancel: []
}>()

const canCancel = computed(
  () =>
    props.stage === CONTRACT_STAGE.contract ||
    props.stage === CONTRACT_STAGE.signature ||
    props.stage === CONTRACT_STAGE.payment ||
    props.stage === CONTRACT_STAGE.start,
)
const hasActions = computed(
  () =>
    props.status === 'revision' ||
    props.status === 'expired' ||
    props.stage === CONTRACT_STAGE.contract ||
    props.stage === CONTRACT_STAGE.start ||
    canCancel.value,
)
</script>

<template>
  <Card v-if="hasActions">
    <CardHeader>
      <CardTitle>Ações da Limeira</CardTitle>
      <CardDescription>O que a equipe pode fazer agora nesta contratação.</CardDescription>
    </CardHeader>
    <CardContent class="flex flex-wrap gap-2">
      <Button v-if="status === 'revision'" :disabled="pending" @click="emit('revise')"
        >Enviar nova versão da proposta</Button
      >
      <Button v-if="status === 'expired'" :disabled="pending" @click="emit('renew')"
        >Renovar validade (15 dias)</Button
      >
      <Button
        v-if="stage === CONTRACT_STAGE.contract"
        :disabled="pending"
        @click="emit('sendContract')"
      >
        {{ hasChangeRequest ? 'Reenviar contrato ajustado' : 'Enviar contrato para assinatura' }}
      </Button>
      <Button
        v-if="stage === CONTRACT_STAGE.start"
        :disabled="pending"
        @click="emit('startProject')"
        >Abrir o projeto</Button
      >
      <Button v-if="canCancel" variant="outline" :disabled="pending" @click="emit('cancel')"
        >Cancelar contratação</Button
      >
    </CardContent>
  </Card>
</template>
