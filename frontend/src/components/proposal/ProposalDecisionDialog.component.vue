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
import { Field, FieldError, FieldLabel } from '@components/ui/field'
import { RadioGroup, RadioGroupItem } from '@components/ui/radio-group'
import { Spinner } from '@components/ui/spinner'
import { Textarea } from '@components/ui/textarea'
import type { Plan } from '@constants/phase.constants'
import type { ProposalDecision } from '@typings/proposal-view.types'

defineProps<{
  decision: ProposalDecision | null
  notesError: string
  error: string | null
  pending: boolean
}>()
const plan = defineModel<Plan>('plan', { required: true })
const notes = defineModel<string>('notes', { required: true })
const emit = defineEmits<{ close: []; approve: []; adjust: []; read: [] }>()
</script>

<template>
  <Dialog :open="decision !== null" @update:open="emit('close')">
    <DialogContent v-if="decision" class="max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{{ decision.title }}</DialogTitle>
        <DialogDescription>{{ decision.context }}</DialogDescription>
      </DialogHeader>

      <div
        class="flex flex-col items-start gap-2 rounded-r-md border-l-3 border-primary bg-background px-3.5 py-3"
      >
        <b class="body-sm">Antes de decidir</b>
        <p v-for="line in decision.review" :key="line" class="body-sm text-muted-foreground">
          {{ line }}
        </p>
        <Button type="button" variant="outline" size="xs" @click="emit('read')">
          Ler proposta completa
        </Button>
      </div>

      <RadioGroup v-if="decision.canApprove" v-model="plan" class="gap-2" aria-label="Plano">
        <label
          v-for="option in decision.plans"
          :key="option.plan"
          :for="`plan-${option.plan}`"
          class="flex cursor-pointer items-center gap-3 rounded-md border-2 p-3.5 has-data-[state=checked]:border-brand"
        >
          <RadioGroupItem :id="`plan-${option.plan}`" :value="option.plan" />
          <span class="flex min-w-0 flex-1 flex-col">
            <b class="body-sm">
              {{ option.plan }}
              <span v-if="option.isRecommended" class="ml-1 eyebrow text-primary">
                Recomendado
              </span>
            </b>
            <span class="caption text-muted-foreground">{{ option.includes }}</span>
          </span>
          <b class="body-sm whitespace-nowrap">{{ option.total }}</b>
        </label>
      </RadioGroup>

      <Field :data-invalid="Boolean(notesError)">
        <FieldLabel for="decision-notes">
          <!-- One child: the label lays its children side by side, and this is one sentence. -->
          <span>
            Observações
            <span class="font-normal text-muted-foreground">
              — opcionais ao aprovar; ao solicitar ajustes, descreva o ajuste
            </span>
          </span>
        </FieldLabel>
        <Textarea
          id="decision-notes"
          v-model="notes"
          rows="3"
          maxlength="2000"
          :aria-invalid="Boolean(notesError)"
        />
        <FieldError :errors="[notesError]" />
      </Field>
      <p v-if="error" class="body-sm text-destructive" role="alert">{{ error }}</p>

      <DialogFooter class="gap-2">
        <Button
          type="button"
          :variant="decision.canApprove ? 'destructive' : 'default'"
          :disabled="pending"
          @click="emit('adjust')"
        >
          Solicitar ajustes
        </Button>
        <Button
          v-if="decision.canApprove"
          type="button"
          :disabled="pending"
          @click="emit('approve')"
        >
          <Spinner v-if="pending" />
          Aprovar
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
