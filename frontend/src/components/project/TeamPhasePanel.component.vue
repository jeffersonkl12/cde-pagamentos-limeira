<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import {
  PHASE_KIND,
  PHASE_STATUS,
  type PhaseKind,
  type PhaseStatus,
} from '@constants/phase.constants'
import { computed } from 'vue'

const props = defineProps<{
  kind: PhaseKind
  status: PhaseStatus
  canAct: boolean
  pending: boolean
}>()
const emit = defineEmits<{ share: []; publish: [] }>()

const canShare = computed(
  () =>
    props.kind === PHASE_KIND.model &&
    (props.status === PHASE_STATUS.available ||
      props.status === PHASE_STATUS.adjustmentsRequested ||
      props.status === PHASE_STATUS.inApproval),
)
const canPublish = computed(
  () =>
    (props.kind === PHASE_KIND.model || props.kind === PHASE_KIND.sheets) &&
    props.status === PHASE_STATUS.approved,
)
</script>

<template>
  <Card v-if="canAct && (canShare || canPublish)">
    <CardHeader>
      <CardTitle>Ações da Limeira</CardTitle>
      <CardDescription>
        {{
          canPublish
            ? 'A etapa foi aprovada. Publique a versão final para a obra.'
            : 'Envie uma nova versão para o cliente analisar e aprovar.'
        }}
      </CardDescription>
    </CardHeader>
    <CardContent class="flex flex-wrap gap-2">
      <Button v-if="canShare" :disabled="pending" @click="emit('share')"
        >Compartilhar nova versão</Button
      >
      <Button v-if="canPublish" :disabled="pending" @click="emit('publish')"
        >Publicar versão final</Button
      >
    </CardContent>
  </Card>
</template>
