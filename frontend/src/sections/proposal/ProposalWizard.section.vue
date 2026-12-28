<script setup lang="ts">
import OptionToggle from '@components/proposal/OptionToggle.component.vue'
import RequestSummary from '@components/proposal/RequestSummary.component.vue'
import WizardProgress from '@components/proposal/WizardProgress.component.vue'
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from '@components/ui/field'
import { Input } from '@components/ui/input'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import { RadioGroup, RadioGroupItem } from '@components/ui/radio-group'
import { Spinner } from '@components/ui/spinner'
import { Textarea } from '@components/ui/textarea'
import { TypographyText } from '@components/ui/typography'
import { useProposalRequest } from '@composables/proposal-request.composable'
import type { Discipline } from '@constants/phase.constants'
import {
  DEMOLITION_OPTIONS,
  DISCIPLINE_CHOICES,
  INSTALLATION_ITEMS,
  LEISURE_ITEMS,
  PARKING_OPTIONS,
  REQUEST_STEPS,
  STANDARD_OPTIONS,
  TIMING_OPTIONS,
  WORK_KINDS,
} from '@constants/request.constants'
import { ArrowLeftIcon, ArrowRightIcon, PaperclipIcon, XIcon } from '@lucide/vue'
import { computed } from 'vue'

const {
  form,
  errors,
  stepIndex,
  isLastStep,
  next,
  back,
  goTo,
  toggle,
  openFilePicker,
  removeFile,
  fileProblem,
  submit,
  isPending,
  errorMessage,
} = useProposalRequest()

const currentStep = computed(() => REQUEST_STEPS[stepIndex.value])

const landArea = computed({
  get: () => form.landAreaM2 ?? '',
  set: (value: string | number) => {
    form.landAreaM2 = value === '' ? null : Number(value)
  },
})

function setDiscipline(value: Discipline, on: boolean): void {
  form.disciplines = on
    ? [...form.disciplines, value]
    : form.disciplines.filter((item) => item !== value)
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
    <WizardProgress :current-index="stepIndex" @select="goTo" />

    <Card>
      <CardHeader>
        <CardTitle>
          <template v-if="currentStep?.key === 'work'">Conte sobre a obra</template>
          <template v-else-if="currentStep?.key === 'land'">Como é o terreno?</template>
          <template v-else-if="currentStep?.key === 'scope'">Quais projetos você precisa?</template>
          <template v-else-if="currentStep?.key === 'timing'">Quando pretende começar?</template>
          <template v-else>Confira antes de enviar</template>
        </CardTitle>
        <CardDescription>
          <template v-if="currentStep?.key === 'review'"
            >Está tudo certo? Você pode voltar e corrigir qualquer passo.</template
          >
          <template v-else
            >Passo {{ stepIndex + 1 }} de {{ REQUEST_STEPS.length }}. Não precisa ter todos os
            detalhes: a Limeira esclarece o resto com você.</template
          >
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-6">
        <Alert v-if="errorMessage" variant="destructive">
          <AlertDescription>{{ errorMessage }}</AlertDescription>
        </Alert>

        <FieldGroup v-if="currentStep?.key === 'work'">
          <Field :data-invalid="Boolean(errors.name)">
            <FieldLabel for="req-name">Nome da obra</FieldLabel>
            <Input
              id="req-name"
              v-model="form.name"
              placeholder="Ex.: Residencial Vista Verde"
              :aria-invalid="Boolean(errors.name)"
            />
            <FieldError :errors="[errors.name]" />
          </Field>
          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="Boolean(errors.kind)">
              <FieldLabel for="req-kind">Tipo de obra</FieldLabel>
              <NativeSelect id="req-kind" v-model="form.kind" class="w-full">
                <NativeSelectOption value="">Escolha…</NativeSelectOption>
                <NativeSelectOption v-for="option in WORK_KINDS" :key="option" :value="option">{{
                  option
                }}</NativeSelectOption>
              </NativeSelect>
              <FieldError :errors="[errors.kind]" />
            </Field>
            <Field :data-invalid="Boolean(errors.parking)">
              <FieldLabel for="req-parking">Onde ficam as vagas?</FieldLabel>
              <NativeSelect id="req-parking" v-model="form.parking" class="w-full">
                <NativeSelectOption value="">Escolha…</NativeSelectOption>
                <NativeSelectOption
                  v-for="option in PARKING_OPTIONS"
                  :key="option"
                  :value="option"
                  >{{
                    option
                  }}</NativeSelectOption
                >
              </NativeSelect>
              <FieldError :errors="[errors.parking]" />
            </Field>
          </div>
          <Field :data-invalid="Boolean(errors.floors)">
            <FieldLabel for="req-floors">Quantos pavimentos?</FieldLabel>
            <Input
              id="req-floors"
              v-model.number="form.floors"
              type="number"
              min="1"
              class="sm:max-w-40"
              :aria-invalid="Boolean(errors.floors)"
            />
            <FieldDescription>Conte térreo, andares e subsolos.</FieldDescription>
            <FieldError :errors="[errors.floors]" />
          </Field>
          <FieldSet>
            <FieldLabel>Padrão do acabamento</FieldLabel>
            <RadioGroup v-model="form.standard" class="grid gap-3 sm:grid-cols-3">
              <label
                v-for="option in STANDARD_OPTIONS"
                :key="option.value"
                :for="`req-standard-${option.value}`"
                class="flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 transition-colors hover:border-ring"
                :class="form.standard === option.value && 'border-brand bg-brand/8'"
              >
                <RadioGroupItem
                  :id="`req-standard-${option.value}`"
                  :value="option.value"
                  class="mt-0.5"
                />
                <span class="flex flex-col gap-0.5">
                  <TypographyText as="span" class="font-semibold">{{
                    option.value
                  }}</TypographyText>
                  <TypographyText as="span" size="sm" tone="muted">{{
                    option.hint
                  }}</TypographyText>
                </span>
              </label>
            </RadioGroup>
            <FieldError :errors="[errors.standard]" />
          </FieldSet>
          <FieldSet>
            <FieldLabel>Áreas de lazer (opcional)</FieldLabel>
            <div class="grid gap-2 sm:grid-cols-3">
              <OptionToggle
                v-for="item in LEISURE_ITEMS"
                :id="`req-leisure-${item}`"
                :key="item"
                :label="item"
                :checked="form.items.includes(item)"
                @change="(on) => (form.items = toggle(form.items, item, on))"
              />
            </div>
          </FieldSet>
          <FieldSet>
            <FieldLabel>Instalações especiais (opcional)</FieldLabel>
            <div class="grid gap-2 sm:grid-cols-3">
              <OptionToggle
                v-for="item in INSTALLATION_ITEMS"
                :id="`req-install-${item}`"
                :key="item"
                :label="item"
                :checked="form.installations.includes(item)"
                @change="(on) => (form.installations = toggle(form.installations, item, on))"
              />
            </div>
          </FieldSet>
        </FieldGroup>

        <FieldGroup v-else-if="currentStep?.key === 'land'">
          <FieldSet>
            <FieldLabel>Situação do terreno</FieldLabel>
            <RadioGroup v-model="form.landOwnership" class="grid gap-3 sm:grid-cols-2">
              <label
                for="req-land-own"
                class="flex cursor-pointer items-center gap-3 rounded-lg border bg-background p-3 hover:border-ring"
                :class="form.landOwnership === 'own' && 'border-brand bg-brand/8'"
              >
                <RadioGroupItem id="req-land-own" value="own" />
                <TypographyText as="span" class="font-semibold">Já tenho o terreno</TypographyText>
              </label>
              <label
                for="req-land-search"
                class="flex cursor-pointer items-center gap-3 rounded-lg border bg-background p-3 hover:border-ring"
                :class="form.landOwnership === 'search' && 'border-brand bg-brand/8'"
              >
                <RadioGroupItem id="req-land-search" value="search" />
                <TypographyText as="span" class="font-semibold"
                  >Ainda estou procurando</TypographyText
                >
              </label>
            </RadioGroup>
          </FieldSet>
          <Field :data-invalid="Boolean(errors.address)">
            <FieldLabel for="req-address">{{
              form.landOwnership === 'own' ? 'Endereço do terreno' : 'Região de interesse'
            }}</FieldLabel>
            <Input
              id="req-address"
              v-model="form.address"
              placeholder="Rua, número, bairro e cidade"
              :aria-invalid="Boolean(errors.address)"
            />
            <FieldError :errors="[errors.address]" />
          </Field>
          <Field :data-invalid="Boolean(errors.landAreaM2)">
            <FieldLabel for="req-area">Área do terreno em m² (opcional)</FieldLabel>
            <Input
              id="req-area"
              v-model="landArea"
              type="number"
              min="0"
              class="sm:max-w-48"
              :aria-invalid="Boolean(errors.landAreaM2)"
            />
            <FieldError :errors="[errors.landAreaM2]" />
          </Field>
          <FieldSet>
            <FieldLabel>Já existe construção no terreno?</FieldLabel>
            <RadioGroup v-model="form.existingBuilding" class="grid gap-3 sm:grid-cols-2">
              <label
                for="req-existing-no"
                class="flex cursor-pointer items-center gap-3 rounded-lg border bg-background p-3 hover:border-ring"
                :class="form.existingBuilding === 'no' && 'border-brand bg-brand/8'"
              >
                <RadioGroupItem id="req-existing-no" value="no" />
                <TypographyText as="span" class="font-semibold"
                  >Não, é terreno vazio</TypographyText
                >
              </label>
              <label
                for="req-existing-yes"
                class="flex cursor-pointer items-center gap-3 rounded-lg border bg-background p-3 hover:border-ring"
                :class="form.existingBuilding === 'yes' && 'border-brand bg-brand/8'"
              >
                <RadioGroupItem id="req-existing-yes" value="yes" />
                <TypographyText as="span" class="font-semibold"
                  >Sim, já tem construção</TypographyText
                >
              </label>
            </RadioGroup>
          </FieldSet>
          <Field v-if="form.existingBuilding === 'yes'">
            <FieldLabel for="req-demolition">Haverá demolição?</FieldLabel>
            <NativeSelect id="req-demolition" v-model="form.demolition" class="w-full sm:max-w-64">
              <NativeSelectOption
                v-for="option in DEMOLITION_OPTIONS"
                :key="option"
                :value="option"
                >{{
                  option
                }}</NativeSelectOption
              >
            </NativeSelect>
          </Field>
        </FieldGroup>

        <FieldGroup v-else-if="currentStep?.key === 'scope'">
          <FieldSet>
            <FieldLabel>Projetos que você quer contratar</FieldLabel>
            <div class="grid gap-2 sm:grid-cols-2">
              <OptionToggle
                v-for="item in DISCIPLINE_CHOICES"
                :id="`req-discipline-${item.value}`"
                :key="item.value"
                :label="item.label"
                :hint="item.hint"
                :checked="form.disciplines.includes(item.value)"
                :disabled="item.locked"
                @change="(on) => setDiscipline(item.value, on)"
              />
            </div>
            <FieldError :errors="[errors.disciplines]" />
          </FieldSet>
          <Field>
            <FieldLabel>Arquivos de apoio (opcional)</FieldLabel>
            <FieldDescription>
              Fotos do terreno, matrícula, estudos anteriores… PDF, imagem, Office, DWG, IFC ou ZIP.
            </FieldDescription>
            <Button type="button" variant="outline" class="w-fit" @click="openFilePicker()">
              <PaperclipIcon />
              Anexar arquivos
            </Button>
            <FieldError :errors="[fileProblem]" />
            <ul v-if="form.files.length > 0" class="flex flex-col divide-y rounded-lg border">
              <li
                v-for="file in form.files"
                :key="file"
                class="flex items-center justify-between gap-2 p-2 pl-3"
              >
                <TypographyText as="span" size="sm" class="min-w-0 truncate">{{
                  file
                }}</TypographyText>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  :aria-label="`Remover ${file}`"
                  @click="removeFile(file)"
                  ><XIcon /></Button
                >
              </li>
            </ul>
          </Field>
        </FieldGroup>

        <FieldGroup v-else-if="currentStep?.key === 'timing'">
          <Field :data-invalid="Boolean(errors.timing)">
            <FieldLabel for="req-timing">Quando pretende começar?</FieldLabel>
            <NativeSelect id="req-timing" v-model="form.timing" class="w-full sm:max-w-96">
              <NativeSelectOption value="">Escolha…</NativeSelectOption>
              <NativeSelectOption v-for="option in TIMING_OPTIONS" :key="option" :value="option">{{
                option
              }}</NativeSelectOption>
            </NativeSelect>
            <FieldError :errors="[errors.timing]" />
          </Field>
          <Field>
            <FieldLabel for="req-notes">Algo mais que devemos saber? (opcional)</FieldLabel>
            <Textarea
              id="req-notes"
              v-model="form.notes"
              rows="4"
              placeholder="Restrições, prazos de financiamento, referências…"
            />
          </Field>
        </FieldGroup>

        <RequestSummary v-else v-bind="form" />

        <div class="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            :disabled="stepIndex === 0 || isPending"
            @click="back"
          >
            <ArrowLeftIcon />
            Voltar
          </Button>
          <Button v-if="!isLastStep" type="button" @click="next">
            Continuar
            <ArrowRightIcon />
          </Button>
          <Button v-else type="button" :disabled="isPending" @click="submit()">
            <Spinner v-if="isPending" />
            Enviar pedido
          </Button>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
