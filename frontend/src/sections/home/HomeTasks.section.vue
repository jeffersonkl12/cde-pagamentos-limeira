<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import NextStepCard from '@components/home/NextStepCard.component.vue'
import TaskList from '@components/home/TaskList.component.vue'
import { TypographyTitle } from '@components/ui/typography'
import { useHomeTasks } from '@composables/home.composable'
import type { Task } from '@typings/task.types'
import { useRouter } from 'vue-router'

const router = useRouter()
const { nextTask, otherTasks, isFirstLoad, errorMessage, reload } = useHomeTasks()

function openTask(task: Task): void {
  router.push(task.path)
}
</script>

<template>
  <section class="flex flex-col gap-4">
    <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" :skeletons="2" @retry="reload">
      <NextStepCard :task="nextTask" :remaining="otherTasks.length" @open="openTask" />
      <div v-if="otherTasks.length > 0" class="flex flex-col gap-3">
        <TypographyTitle as="h2" size="sm">O que mais está esperando</TypographyTitle>
        <TaskList :tasks="otherTasks" @open="openTask" />
      </div>
    </AsyncBlock>
  </section>
</template>
