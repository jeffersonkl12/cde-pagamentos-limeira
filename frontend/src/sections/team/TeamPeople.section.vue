<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import PersonRow from '@components/people/PersonRow.component.vue'
import AssignmentCard from '@components/team/AssignmentCard.component.vue'
import DesignerEditor from '@components/team/DesignerEditor.component.vue'
import StaffEditor from '@components/team/StaffEditor.component.vue'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { useTeam } from '@composables/team.composable'
import { useTeamEditor } from '@composables/team-editor.composable'
import { LIMEIRA_EMAIL_DOMAIN } from '@constants/team.constants'
import { computed } from 'vue'

const {
  me,
  data,
  staffRows,
  designerRows,
  header,
  assignments,
  isAssigning,
  assign,
  canAddPeople,
  canEditPeople,
  isFirstLoad,
  errorMessage,
  reload,
} = useTeam()

const editor = useTeamEditor({
  data,
  myId: computed(() => me.value?.id),
  myName: computed(() => me.value?.name),
  canEdit: canEditPeople,
  reload,
})
const {
  editing,
  staffForm,
  designerForm,
  problem,
  isBusy,
  removing,
  removal,
  roles,
  isOnlyMaster,
  canRemovePerson,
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
        <TypographyTitle as="h2" size="xs">Funcionários da Limeira</TypographyTitle>
        <TypographyText size="caption" tone="muted">
          Master, Gerente e Coordenador: entram na plataforma com o e-mail @{{
            LIMEIRA_EMAIL_DOMAIN
          }}.
        </TypographyText>
        <ul>
          <PersonRow
            v-for="row in staffRows"
            :key="row.id"
            :person="row"
            :editable="canEditPeople && editing?.id !== row.id"
            @edit="editor.openStaff(row.id)"
          >
            <StaffEditor
              v-if="editing?.kind === 'staff' && editing.id === row.id"
              v-model:form="staffForm"
              :is-new="false"
              :roles="roles"
              :is-master="canEditPeople"
              :is-only-master="isOnlyMaster"
              :can-remove="canRemovePerson"
              :can-resend="canResend"
              :problem="problem"
              :pending="isBusy"
              @save="editor.submitStaff"
              @cancel="editor.close"
              @remove="removing = true"
              @resend="editor.resend"
            />
          </PersonRow>
        </ul>
        <template v-if="canAddPeople">
          <div v-if="editing?.kind === 'staff' && editing.id === null">
            <TypographyTitle as="h3" size="xs">Adicionar funcionário</TypographyTitle>
            <StaffEditor
              v-model:form="staffForm"
              is-new
              :roles="roles"
              :is-master="canEditPeople"
              :is-only-master="false"
              :can-remove="false"
              :can-resend="false"
              :problem="problem"
              :pending="isBusy"
              @save="editor.submitStaff"
              @cancel="editor.close"
            />
          </div>
          <Button v-else variant="outline" class="self-start" @click="editor.openStaff(null)">
            + Adicionar funcionário
          </Button>
        </template>

        <TypographyTitle as="h2" size="xs" class="mt-4">Projetistas</TypographyTitle>
        <TypographyText size="caption" tone="muted">
          Arquitetos e engenheiros que fazem e assinam documentos. Cadastro separado: não acessam a
          plataforma, e o cliente só vê o nome e o registro deles nos documentos que fizeram.
        </TypographyText>
        <ul v-if="designerRows.length > 0">
          <PersonRow
            v-for="row in designerRows"
            :key="row.id"
            :person="row"
            :editable="canEditPeople && editing?.id !== row.id"
            @edit="editor.openDesigner(row.id)"
          >
            <DesignerEditor
              v-if="editing?.kind === 'designer' && editing.id === row.id"
              v-model:form="designerForm"
              :is-new="false"
              :can-remove="canEditPeople"
              :problem="problem"
              :pending="isBusy"
              @save="editor.submitDesigner"
              @cancel="editor.close"
              @remove="removing = true"
            />
          </PersonRow>
        </ul>
        <TypographyText v-else size="sm" tone="muted">Nenhum projetista cadastrado.</TypographyText>
        <!-- Only the master registers designers; the api refuses anyone else. -->
        <template v-if="canEditPeople">
          <div v-if="editing?.kind === 'designer' && editing.id === null">
            <TypographyTitle as="h3" size="xs">Adicionar projetista</TypographyTitle>
            <DesignerEditor
              v-model:form="designerForm"
              is-new
              :can-remove="false"
              :problem="problem"
              :pending="isBusy"
              @save="editor.submitDesigner"
              @cancel="editor.close"
            />
          </div>
          <Button v-else variant="outline" class="self-start" @click="editor.openDesigner(null)">
            + Adicionar projetista
          </Button>
        </template>

        <TypographyTitle as="h2" size="xs" class="mt-4">Atribuições por projeto</TypographyTitle>
        <TypographyText size="caption" tone="muted">
          A coordenação fica com um Coordenador da Limeira (ou o Master): é quem fala com o cliente.
          Cada disciplina tem um autor, que assina o modelo e as pranchas.
          {{
            canEditPeople
              ? 'A mudança vale na hora e fica no registro do projeto.'
              : 'Só o Master altera.'
          }}
        </TypographyText>
        <div class="flex flex-col gap-3">
          <AssignmentCard
            v-for="project in assignments"
            :key="project.id"
            :project="project"
            :editable="canEditPeople"
            :pending="isAssigning"
            @assign="(field, authorId) => assign(project, field, authorId)"
          />
          <TypographyText v-if="assignments.length === 0" size="sm" tone="muted">
            Nenhum projeto em andamento.
          </TypographyText>
        </div>
      </AsyncBlock>
    </CardContent>
  </Card>

  <ConfirmDialog
    v-model:open="removing"
    :title="removal?.title ?? ''"
    :description="removal?.description"
    :confirm-label="removal?.label ?? ''"
    destructive
    :pending="isBusy"
    @confirm="editor.remove"
  />
</template>
