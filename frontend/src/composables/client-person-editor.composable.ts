import { useEditorSave } from '@composables/editor-save.composable'
import {
  ROLE_CHOICE_DESCRIPTION,
  ROLE_LABEL,
  USER_ROLE,
  type UserRole,
} from '@constants/access.constants'
import { updatePerson } from '@services/people.service'
import { initialMarks, newPersonProblem, projectChoices } from '@services/people-rules.service'
import { savePerson } from '@services/people-save.service'
import type { PersonForm, RoleOption } from '@typings/people-view.types'
import type { ApiProject } from '@typings/project-board.types'
import type { ApiUser } from '@typings/register.types'
import { computed, type Ref, ref, watch } from 'vue'

/** Stands for the person who is being added. */
const NEW_PERSON = 'new'

export interface PersonEditorSource {
  clientId: Ref<string>
  domain: Ref<string>
  data: Ref<{ people: ApiUser[]; projects: ApiProject[] }>
  myId: Ref<string | undefined>
  canEdit: Ref<boolean>
  reload: () => Promise<void>
}

const emptyForm = (): PersonForm => ({
  name: '',
  email: '',
  phone: '',
  role: USER_ROLE.staff,
  canAddPeople: false,
  marks: {},
})

/** The editor that opens under one person, or under the button that adds one. */
export function useClientPersonEditor(source: PersonEditorSource) {
  const editingId = ref<string | null>(null)
  const form = ref<PersonForm>(emptyForm())
  const removing = ref(false)
  const { problem, isBusy, run, resend } = useEditorSave({
    reload: source.reload,
    close,
    refused: (fields) => (fields.includes('email') ? 'Esse e-mail já está cadastrado.' : null),
  })

  const person = computed(
    () => source.data.value.people.find((item) => item.id === editingId.value) ?? null,
  )
  const isOnlyMaster = computed(() => {
    const masters = source.data.value.people.filter(
      (item) => item.active && item.role === USER_ROLE.master,
    )
    return person.value?.role === USER_ROLE.master && masters.length === 1
  })

  const roles = computed<RoleOption[]>(() => {
    const all: UserRole[] = ['master', 'manager', 'finance', 'staff']
    return all
      .filter((role) => source.canEdit.value || role !== USER_ROLE.master)
      .map((role) => ({
        value: role,
        label: ROLE_LABEL.client[role] ?? role,
        description: ROLE_CHOICE_DESCRIPTION.client[role] ?? '',
        disabled: isOnlyMaster.value && role !== USER_ROLE.master,
      }))
  })
  const projects = computed(() => projectChoices(person.value, source.data.value.projects))

  watch(form, () => {
    problem.value = null
  })

  function open(personId: string): void {
    const found = source.data.value.people.find((item) => item.id === personId)
    if (!found) return
    editingId.value = personId
    form.value = {
      ...emptyForm(),
      role: found.role,
      canAddPeople: found.canAddPeople,
      marks: initialMarks(found, source.data.value.projects),
    }
  }

  function openNew(): void {
    editingId.value = NEW_PERSON
    form.value = { ...emptyForm(), marks: initialMarks(null, source.data.value.projects) }
  }

  function close(): void {
    editingId.value = null
    removing.value = false
  }

  async function submit(): Promise<void> {
    const editing = person.value
    const { people, projects: running } = source.data.value
    if (!editing) {
      problem.value = newPersonProblem(form.value, source.domain.value, people)
      if (problem.value) return
    }
    const email = form.value.email.trim().toLowerCase()
    const former = editing
      ? null
      : (people.find((item) => !item.active && item.email.toLowerCase() === email) ?? null)
    await run((onWrite) =>
      savePerson({
        clientId: source.clientId.value,
        person: editing,
        former: source.canEdit.value ? former : null,
        form: form.value,
        projects: running,
        canAssign: source.canEdit.value,
        onWrite,
      }),
    )
  }

  async function remove(): Promise<void> {
    const leaving = person.value
    if (!leaving) return
    const removed = await run(async () => {
      await updatePerson(leaving, { active: false })
      return `Acesso de ${leaving.name} removido.`
    })
    if (!removed) removing.value = false
  }

  return {
    editingId,
    isAdding: computed(() => editingId.value === NEW_PERSON),
    person,
    form,
    problem,
    isBusy,
    removing,
    roles,
    projects,
    isOnlyMaster,
    canRemove: computed(
      () =>
        source.canEdit.value &&
        person.value !== null &&
        person.value.id !== source.myId.value &&
        !isOnlyMaster.value,
    ),
    canResend: computed(() => source.canEdit.value && person.value?.invitationPending === true),
    open,
    openNew,
    close,
    submit,
    remove,
    resend: async () => {
      if (person.value) await resend(person.value)
    },
  }
}
