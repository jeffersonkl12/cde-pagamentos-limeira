<script setup lang="ts">
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@components/ui/dialog'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import { TypographyText } from '@components/ui/typography'
import { PROJECT_ROLE, PROJECT_ROLE_LABEL, type ProjectRole } from '@constants/access.constants'

defineProps<{
  personName: string
  projects: { id: string; worksite: string }[]
  roles: Record<string, ProjectRole>
  pending: boolean
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ change: [projectId: string, role: ProjectRole | null] }>()

const NONE = 'none'

function pick(projectId: string, value: unknown): void {
  if (value === PROJECT_ROLE.coord || value === PROJECT_ROLE.ver) emit('change', projectId, value)
  else emit('change', projectId, null)
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Acesso aos projetos</DialogTitle>
        <DialogDescription>
          O que {{ personName }} pode fazer em cada projeto. Só o coordenador comenta e aprova, e
          cada projeto tem um único coordenador.
        </DialogDescription>
      </DialogHeader>
      <ul class="flex flex-col divide-y">
        <li
          v-for="project in projects"
          :key="project.id"
          class="flex flex-wrap items-center justify-between gap-2 py-3"
        >
          <TypographyText class="font-semibold">{{ project.worksite }}</TypographyText>
          <NativeSelect
            :model-value="roles[project.id] ?? NONE"
            :disabled="pending"
            :aria-label="`Acesso ao projeto ${project.worksite}`"
            @update:model-value="(value) => pick(project.id, value)"
          >
            <NativeSelectOption :value="NONE">Sem acesso</NativeSelectOption>
            <NativeSelectOption :value="PROJECT_ROLE.ver">{{
              PROJECT_ROLE_LABEL.ver
            }}</NativeSelectOption>
            <NativeSelectOption :value="PROJECT_ROLE.coord">{{
              PROJECT_ROLE_LABEL.coord
            }}</NativeSelectOption>
          </NativeSelect>
        </li>
      </ul>
      <TypographyText v-if="projects.length === 0" size="sm" tone="muted"
        >Ainda não há projetos nesta empresa.</TypographyText
      >
    </DialogContent>
  </Dialog>
</template>
