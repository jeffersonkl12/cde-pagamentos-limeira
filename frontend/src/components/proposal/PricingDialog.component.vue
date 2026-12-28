<script setup lang="ts">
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
import { Field, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import { Spinner } from '@components/ui/spinner'
import { Textarea } from '@components/ui/textarea'
import { PLAN, type Plan } from '@constants/phase.constants'

defineProps<{
  title: string
  description: string
  confirmLabel: string
  errors: Partial<Record<'areaM2' | 'lite' | 'full' | 'ultra', string>>
  pending: boolean
  error: string | null
  /** A new version says what changed. */
  askChanges?: boolean
  changesError?: string
}>()
const changes = defineModel<string>('changes', { default: '' })
const open = defineModel<boolean>('open', { required: true })
const areaM2 = defineModel<number>('areaM2', { required: true })
const validityDays = defineModel<number>('validityDays', { required: true })
const lite = defineModel<number>('lite', { required: true })
const full = defineModel<number>('full', { required: true })
const ultra = defineModel<number>('ultra', { required: true })
const defaultPlan = defineModel<Plan>('defaultPlan', { required: true })
const emit = defineEmits<{ confirm: [] }>()
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>{{ description }}</DialogDescription>
      </DialogHeader>
      <form class="flex flex-col gap-4" novalidate @submit.prevent="emit('confirm')">
        <Alert v-if="error" variant="destructive"
          ><AlertDescription>{{ error }}</AlertDescription></Alert
        >
        <FieldGroup>
          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="Boolean(errors.areaM2)">
              <FieldLabel for="price-area">Área construída (m²)</FieldLabel>
              <Input
                id="price-area"
                v-model.number="areaM2"
                type="number"
                min="1"
                :aria-invalid="Boolean(errors.areaM2)"
              />
              <FieldError :errors="[errors.areaM2]" />
            </Field>
            <Field>
              <FieldLabel for="price-validity">Validade da proposta</FieldLabel>
              <NativeSelect id="price-validity" v-model="validityDays" class="w-full">
                <NativeSelectOption :value="7">7 dias</NativeSelectOption>
                <NativeSelectOption :value="15">15 dias</NativeSelectOption>
                <NativeSelectOption :value="30">30 dias</NativeSelectOption>
              </NativeSelect>
            </Field>
          </div>
          <div class="grid gap-4 sm:grid-cols-3">
            <Field :data-invalid="Boolean(errors.lite)">
              <FieldLabel for="price-lite">Lite (R$/m²)</FieldLabel>
              <Input
                id="price-lite"
                v-model.number="lite"
                type="number"
                min="1"
                :aria-invalid="Boolean(errors.lite)"
              />
              <FieldError :errors="[errors.lite]" />
            </Field>
            <Field :data-invalid="Boolean(errors.full)">
              <FieldLabel for="price-full">Full (R$/m²)</FieldLabel>
              <Input
                id="price-full"
                v-model.number="full"
                type="number"
                min="1"
                :aria-invalid="Boolean(errors.full)"
              />
              <FieldError :errors="[errors.full]" />
            </Field>
            <Field :data-invalid="Boolean(errors.ultra)">
              <FieldLabel for="price-ultra">Ultra (R$/m²)</FieldLabel>
              <Input
                id="price-ultra"
                v-model.number="ultra"
                type="number"
                min="1"
                :aria-invalid="Boolean(errors.ultra)"
              />
              <FieldError :errors="[errors.ultra]" />
            </Field>
          </div>
          <Field>
            <FieldLabel for="price-default">Plano sugerido ao cliente</FieldLabel>
            <NativeSelect id="price-default" v-model="defaultPlan" class="w-full sm:max-w-48">
              <NativeSelectOption v-for="plan in Object.values(PLAN)" :key="plan" :value="plan">{{
                plan
              }}</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field v-if="askChanges" :data-invalid="Boolean(changesError)">
            <FieldLabel for="price-changes">O que mudou nesta versão (o cliente lê)</FieldLabel>
            <Textarea
              id="price-changes"
              v-model="changes"
              rows="3"
              maxlength="2000"
              :aria-invalid="Boolean(changesError)"
            />
            <FieldError :errors="[changesError]" />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button type="button" variant="outline" :disabled="pending" @click="open = false"
            >Cancelar</Button
          >
          <Button type="submit" :disabled="pending"
            ><Spinner v-if="pending" />{{ confirmLabel }}</Button
          >
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
