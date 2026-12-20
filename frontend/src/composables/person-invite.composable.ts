import { useAction } from '@composables/action.composable'
import { SIDE, USER_ROLE, type UserRole } from '@constants/access.constants'
import { createPerson } from '@services/people.service'
import { isValidEmail } from '@utils/format.utils'
import { useForm } from 'vee-validate'
import { computed, type Ref } from 'vue'

interface InviteValues {
  name: string
  email: string
  phone: string
  role: UserRole
  canAddPeople: boolean
}

/** The invitation form: a new person gets an account and an e-mail to choose a password. */
export function usePersonInvite(clientId: Ref<string | null>, onDone: () => Promise<void>) {
  const { defineField, handleSubmit, errors, resetForm } = useForm<InviteValues>({
    initialValues: { name: '', email: '', phone: '', role: USER_ROLE.staff, canAddPeople: false },
    validationSchema: {
      name: (value: unknown) =>
        (typeof value === 'string' && value.trim().length > 2) || 'Digite o nome completo.',
      email: (value: unknown) =>
        (typeof value === 'string' && isValidEmail(value)) || 'Digite um e-mail válido.',
      role: (value: unknown) => Boolean(value) || 'Escolha o perfil.',
    },
  })
  const [name] = defineField('name')
  const [email] = defineField('email')
  const [phone] = defineField('phone')
  const [role] = defineField('role')
  const [canAddPeople] = defineField('canAddPeople')

  const invite = useAction(
    async (values: InviteValues) => {
      await createPerson(clientId.value, values)
      await onDone()
      resetForm()
    },
    { success: 'Convite enviado por e-mail.', toastError: false },
  )

  const submit = handleSubmit((values) => invite.run(values))

  const side = computed(() => (clientId.value ? SIDE.client : SIDE.limeira))

  return {
    name,
    email,
    phone,
    role,
    canAddPeople,
    errors,
    side,
    submit,
    isPending: invite.isPending,
    errorMessage: invite.errorMessage,
    clearError: invite.clearError,
    reset: resetForm,
  }
}
