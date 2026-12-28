<script setup lang="ts">
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import type { DisciplineOption, IfcEntry } from '@typings/project-view.types'
import { ref, watch } from 'vue'

const props = defineProps<{
  title: string
  description: string
  disciplines: DisciplineOption[]
  /** Set when the upload was asked for one discipline only. */
  only: string | null
  pending: boolean
  error: string | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [entries: IfcEntry[]] }>()

const entries = ref<IfcEntry[]>([])

watch(open, (isOpen) => {
  if (isOpen) entries.value = []
})

/** The discipline written in the file name, to save the person a choice. */
function named(fileName: string): string | undefined {
  const words = fileName.toUpperCase().split(/[^A-Z]+/)
  return props.disciplines.find((item) => words.includes(item.key))?.key
}

function pick(event: Event): void {
  const input = event.target
  const files = input instanceof HTMLInputElement ? [...(input.files ?? [])] : []
  const found = files.map((file) => named(file.name))
  // A file that names none takes the next discipline no other file has.
  const free = props.disciplines.map((item) => item.key).filter((key) => !found.includes(key))
  entries.value = files.map((file, position) => ({
    file,
    discipline: props.only ?? found[position] ?? free.shift() ?? props.disciplines[0]?.key ?? '',
  }))
}
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="title"
    :description="description"
    confirm-label="Compartilhar com o cliente"
    :pending="pending"
    :error="error"
    :disabled="entries.length === 0"
    @confirm="emit('confirm', entries)"
  >
    <FieldGroup>
      <Field>
        <FieldLabel for="ifc-input">{{ only ? 'Arquivo IFC' : 'Arquivos IFC' }}</FieldLabel>
        <Input id="ifc-input" type="file" accept=".ifc" :multiple="!only" @change="pick" />
        <FieldDescription v-if="!only">Um arquivo por disciplina.</FieldDescription>
      </Field>
      <template v-if="!only">
        <Field v-for="(entry, position) in entries" :key="`${position}-${entry.file.name}`">
          <FieldLabel :for="`ifc-discipline-${position}`" class="break-all">
            Disciplina de {{ entry.file.name }}
          </FieldLabel>
          <NativeSelect :id="`ifc-discipline-${position}`" v-model="entry.discipline">
            <NativeSelectOption v-for="item in disciplines" :key="item.key" :value="item.key">
              {{ item.name }}
            </NativeSelectOption>
          </NativeSelect>
        </Field>
      </template>
    </FieldGroup>
  </ConfirmDialog>
</template>
