import { useAction } from '@composables/action.composable'
import { useAuth } from '@composables/auth.composable'
import { beginMfaSetup, confirmMfaSetup } from '@services/auth.service'
import { getErrorCode } from '@services/error.service'
import { useSessionStore } from '@stores/session.store'
import type { MfaSetup } from '@typings/auth.types'
import { checkAppCode, compactCode } from '@utils/code.utils'
import { toSafePath } from '@utils/route.utils'
import { useClipboard } from '@vueuse/core'
import { useForm } from 'vee-validate'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

// Authenticator apps show the key in groups of four, which is easier to type.
const SECRET_GROUP = /.{1,4}/g

/** Turning the second factor on: get a key, prove the app has it, keep the recovery codes. */
export function useMfaEnrollment() {
  const router = useRouter()
  const route = useRoute()
  const session = useSessionStore()
  const { signOut } = useAuth()
  const { copy, copied: isCopied } = useClipboard({ legacy: true })

  const setup = ref<MfaSetup | null>(null)
  /** Answered once by the api; kept only while this screen is open. */
  const recoveryCodes = ref<string[]>([])

  const isRequired = computed(() => session.me?.mfa.setupRequired ?? false)
  const groupedSecret = computed(() => setup.value?.secret.match(SECRET_GROUP)?.join(' ') ?? '')

  const { defineField, handleSubmit, errors } = useForm<{ code: string }>({
    initialValues: { code: '' },
    validationSchema: { code: checkAppCode },
  })
  const [code] = defineField('code')

  async function goNext(): Promise<void> {
    await router.replace(toSafePath(route.query.next))
  }

  const leave = useAction(async () => {
    await signOut()
    await router.push({ name: 'login' })
  })

  const start = useAction(
    async () => {
      try {
        setup.value = await beginMfaSetup()
      } catch (error) {
        if (getErrorCode(error) !== 'conflict') throw error
        // Turned on in another tab or device: only a new sign-in gives a session without the restriction.
        toast.info('A verificação em duas etapas já está ativa. Entre novamente.')
        await leave.run()
      }
    },
    { toastError: false },
  )

  const confirm = useAction(
    async (value: string) => {
      recoveryCodes.value = await confirmMfaSetup(value)
      // The api lifted the restriction of this session; the guards must see it too.
      session.updateMfa({ enabled: true, setupRequired: false, graceEndsAt: null })
    },
    { toastError: false },
  )

  const submit = handleSubmit((values) => confirm.run(compactCode(values.code)))

  return {
    setup,
    groupedSecret,
    recoveryCodes,
    isRequired,
    code,
    errors,
    start: start.run,
    isStarting: start.isPending,
    startError: start.errorMessage,
    submit,
    isConfirming: confirm.isPending,
    confirmError: confirm.errorMessage,
    copy,
    isCopied,
    goNext,
    leave: leave.run,
  }
}
