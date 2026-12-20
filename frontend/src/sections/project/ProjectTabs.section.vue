<script setup lang="ts">
import { Tabs, TabsList, TabsTrigger } from '@components/ui/tabs'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const props = defineProps<{ projectId: string }>()
const route = useRoute()
const router = useRouter()

const tabs = [
  { value: 'project', label: 'Resumo', suffix: '' },
  { value: 'project-notes', label: 'Notas', suffix: '/notas' },
  { value: 'project-documents', label: 'Documentos', suffix: '/documentos' },
  { value: 'project-schedule', label: 'Cronograma', suffix: '/cronograma' },
]

const current = computed(() => String(route.name ?? 'project'))

function go(value: string | number): void {
  const tab = tabs.find((item) => item.value === value)
  if (tab) router.push(`/projetos/${props.projectId}${tab.suffix}`)
}
</script>

<template>
  <Tabs :model-value="current" @update:model-value="go">
    <TabsList class="w-full justify-start overflow-x-auto sm:w-fit">
      <TabsTrigger v-for="tab in tabs" :key="tab.value" :value="tab.value">{{
        tab.label
      }}</TabsTrigger>
    </TabsList>
  </Tabs>
</template>
