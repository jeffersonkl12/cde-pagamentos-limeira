<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import ClientPersonEditor from '@components/people/ClientPersonEditor.component.vue'
import PersonRow from '@components/people/PersonRow.component.vue'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { useClientPeople } from '@composables/client-people.composable'
import { useClientPersonEditor } from '@composables/client-person-editor.composable'
import { replaceWarning } from '@services/people-rules.service'
import { computed } from 'vue'

const {
  me,
  clientId,
  domain,
  data,
  rows,
  header,
  uncoordinated,
  footer,
  canAddPeople,
  canEditPeople,
  isFirstLoad,
  errorMessage,
  reload,
} = useClientPeople()

const editor = useClientPersonEditor({
  clientId,
  domain,
  data,
  myId: computed(() => me.value?.id),
  canEdit: canEditPeople,
  reload,
})
const {
  editingId,
  isAdding,
  person,
  form,
  problem,
  isBusy,
  removing,
  roles,
  projects,
  isOnlyMaster,
  canRemove,
  canResend,
} = editor
</script>

<template>
  <Card>
    <CardContent class="flex flex-col gap-3">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <TypographyTitle as="h1" size="sm">Pessoas</TypographyTitle>
        <TypographyText v-if="!isFirstLoad" size="sm" tone="muted">{{ header }}</TypographyText>
      </div>

      <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" @retry="reload">
        <p v-if="uncoordinated" class="border-l-4 border-brand bg-highlight px-3 py-2.5 body-sm">
          <b>{{ uncoordinated.names }}</b> {{ uncoordinated.rest }}
        </p>
        <ul>
          <PersonRow
            v-for="row in rows"
            :key="row.id"
            :person="row"
            :editable="canEditPeople && editingId !== row.id"
            @edit="editor.open(row.id)"
          >
            <ClientPersonEditor
              v-if="editingId === row.id"
              v-model:form="form"
              :is-new="false"
              :domain="domain"
              :roles="roles"
              :projects="projects"
              :can-assign="canEditPeople"
              :is-only-master="isOnlyMaster"
              :can-remove="canRemove"
              :can-resend="canResend"
              :problem="problem"
              :pending="isBusy"
              :warning="replaceWarning"
              @save="editor.submit"
              @cancel="editor.close"
              @remove="removing = true"
              @resend="editor.resend"
            />
          </PersonRow>
        </ul>

        <template v-if="canAddPeople">
          <div v-if="isAdding">
            <TypographyTitle as="h2" size="xs">Adicionar pessoa</TypographyTitle>
            <ClientPersonEditor
              v-model:form="form"
              is-new
              :domain="domain"
              :roles="roles"
              :projects="projects"
              :can-assign="canEditPeople"
              :is-only-master="false"
              :can-remove="false"
              :can-resend="false"
              :problem="problem"
              :pending="isBusy"
              :warning="replaceWarning"
              @save="editor.submit"
              @cancel="editor.close"
            />
          </div>
          <Button v-else variant="outline" class="self-start" @click="editor.openNew">
            + Adicionar pessoa
          </Button>
        </template>
        <TypographyText size="caption" tone="muted">{{ footer }}</TypographyText>
      </AsyncBlock>
    </CardContent>
  </Card>

  <ConfirmDialog
    v-model:open="removing"
    :title="`Remover o acesso de ${person?.name}?`"
    description="O nome continua no histórico das notas e aprovações já feitas."
    confirm-label="Remover acesso"
    destructive
    :pending="isBusy"
    @confirm="editor.remove"
  />
</template>
