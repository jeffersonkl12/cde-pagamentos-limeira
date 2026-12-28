import { useEditorSave } from '@composables/editor-save.composable'
import type { TeamData } from '@composables/team.composable'
import {
  ROLE_CHOICE_DESCRIPTION,
  ROLE_LABEL,
  USER_ROLE,
  type UserRole,
} from '@constants/access.constants'
import { TRAININGS } from '@constants/team.constants'
import { updateDesigner, updateStaff } from '@services/team.service'
import {
  DUPLICATE_NAME,
  designerRemoval,
  roleProblem,
  staffRemoval,
} from '@services/team-rules.service'
import { saveDesigner, saveStaff } from '@services/team-save.service'
import type { DesignerForm, RoleOption, StaffForm } from '@typings/people-view.types'
import { computed, type Ref, ref, watch } from 'vue'

export interface TeamEditorSource {
  data: Ref<TeamData>
  myId: Ref<string | undefined>
  myName: Ref<string | undefined>
  canEdit: Ref<boolean>
  reload: () => Promise<void>
}

/** Which form is open: under one entry (`id`) or under the button that adds one (`null`). */
interface Editing {
  kind: 'staff' | 'designer'
  id: string | null
}

const emptyStaff = (): StaffForm => ({
  name: '',
  email: '',
  phone: '',
  role: USER_ROLE.staff,
  canAddPeople: false,
  registration: '',
})

const emptyDesigner = (): DesignerForm => ({
  name: '',
  training: TRAININGS[0],
  email: '',
  registration: '',
})

/** One editor at a time, for a staff member or for a designer. */
export function useTeamEditor(source: TeamEditorSource) {
  const editing = ref<Editing | null>(null)
  const staffForm = ref<StaffForm>(emptyStaff())
  const designerForm = ref<DesignerForm>(emptyDesigner())
  const removing = ref(false)

  function close(): void {
    editing.value = null
    removing.value = false
  }

  const { problem, isBusy, run, resend } = useEditorSave({
    reload: source.reload,
    close,
    refused: (fields) => {
      if (fields.includes('email')) return 'Esse e-mail já está cadastrado.'
      return fields.includes('name') ? DUPLICATE_NAME : null
    },
  })
  watch([staffForm, designerForm], () => {
    problem.value = null
  })

  const person = computed(() =>
    editing.value?.kind === 'staff'
      ? (source.data.value.staff.find((item) => item.id === editing.value?.id) ?? null)
      : null,
  )
  const designer = computed(() =>
    editing.value?.kind === 'designer'
      ? (source.data.value.designers.find((item) => item.id === editing.value?.id) ?? null)
      : null,
  )

  const isOnlyMaster = computed(() => {
    const masters = source.data.value.staff.filter(
      (item) => item.active && item.role === USER_ROLE.master,
    )
    return person.value?.role === USER_ROLE.master && masters.length === 1
  })
  const roles = computed<RoleOption[]>(() => {
    const all: UserRole[] = ['master', 'manager', 'staff']
    return all
      .filter((role) => source.canEdit.value || role !== USER_ROLE.master)
      .map((role) => ({
        value: role,
        label: ROLE_LABEL.limeira[role] ?? role,
        description: ROLE_CHOICE_DESCRIPTION.limeira[role] ?? '',
        disabled: isOnlyMaster.value && role !== USER_ROLE.master,
      }))
  })

  const removal = computed(() => {
    const projects = source.data.value.projects
    if (person.value) return staffRemoval(person.value, source.myName.value ?? '', projects)
    return designer.value ? designerRemoval(designer.value, projects) : null
  })

  function openStaff(id: string | null): void {
    const found = source.data.value.staff.find((item) => item.id === id)
    editing.value = { kind: 'staff', id }
    staffForm.value = found
      ? {
          ...emptyStaff(),
          name: found.name,
          email: found.email,
          role: found.role,
          canAddPeople: found.canAddPeople,
          registration: found.professionalRegistration ?? '',
        }
      : emptyStaff()
  }

  function openDesigner(id: string | null): void {
    const found = source.data.value.designers.find((item) => item.id === id)
    editing.value = { kind: 'designer', id }
    designerForm.value = found
      ? {
          name: found.name,
          training: found.training,
          email: found.email ?? '',
          registration: found.registration,
        }
      : emptyDesigner()
  }

  async function submitStaff(): Promise<void> {
    const current = person.value
    const { staff, designers, projects } = source.data.value
    if (current) {
      problem.value = roleProblem(current, staffForm.value.role, projects)
      if (problem.value) return
    }
    const save = saveStaff(current, staffForm.value, { staff, designers }, source.canEdit.value)
    if ('problem' in save) problem.value = save.problem
    else await run(save.action)
  }

  async function submitDesigner(): Promise<void> {
    const { staff, designers } = source.data.value
    const save = saveDesigner(designer.value, designerForm.value, { staff, designers })
    if ('problem' in save) problem.value = save.problem
    else await run(save.action)
  }

  async function remove(): Promise<void> {
    const staff = person.value
    const leaving = designer.value
    const message = removal.value?.done ?? ''
    const removed = await run(async () => {
      if (staff) await updateStaff(staff, { active: false })
      else if (leaving) await updateDesigner(leaving, { active: false })
      return message
    })
    if (!removed) removing.value = false
  }

  return {
    editing,
    person,
    designer,
    staffForm,
    designerForm,
    problem,
    isBusy,
    removing,
    removal,
    roles,
    isOnlyMaster,
    canRemovePerson: computed(
      () =>
        source.canEdit.value &&
        person.value !== null &&
        person.value.id !== source.myId.value &&
        !isOnlyMaster.value,
    ),
    canResend: computed(() => source.canEdit.value && person.value?.invitationPending === true),
    openStaff,
    openDesigner,
    close,
    submitStaff,
    submitDesigner,
    remove,
    resend: async () => {
      if (person.value) await resend(person.value)
    },
  }
}
