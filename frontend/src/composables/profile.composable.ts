import { useAction } from '@composables/action.composable'
import { updatePreferences, updateProfile } from '@services/auth.service'
import { useSessionStore } from '@stores/session.store'
import type { NotificationPreferences } from '@typings/auth.types'
import { computed, ref, watch } from 'vue'

/** The signed-in person's own data: the phone and the notification choices. */
export function useProfile() {
  const session = useSessionStore()
  const me = computed(() => session.me)
  const phone = ref(session.me?.phone ?? '')

  watch(me, (next) => {
    phone.value = next?.phone ?? ''
  })

  const savePhone = useAction(
    async () => {
      session.setMe(await updateProfile({ phone: phone.value.trim() }))
    },
    { success: 'Telefone atualizado.' },
  )

  const savePreferences = useAction(async (next: NotificationPreferences) => {
    session.setMe(await updatePreferences(next))
  })

  function togglePreference(key: keyof NotificationPreferences, value: boolean): Promise<boolean> {
    if (!session.me) return Promise.resolve(false)
    return savePreferences.run({ ...session.me.notificationPreferences, [key]: value })
  }

  return {
    me,
    phone,
    savePhone: savePhone.run,
    isSavingPhone: savePhone.isPending,
    togglePreference,
  }
}
