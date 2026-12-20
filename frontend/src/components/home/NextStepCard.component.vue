<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { ArrowRightIcon, CircleCheckIcon } from '@lucide/vue'
import type { Task } from '@typings/task.types'
import { describeDeadline } from '@utils/date.utils'

defineProps<{ task: Task | null; remaining: number }>()
const emit = defineEmits<{ open: [task: Task] }>()
</script>

<template>
  <section
    v-if="task"
    class="flex flex-col gap-4 rounded-xl bg-brand-gradient p-5 text-primary-foreground shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6"
  >
    <div class="flex min-w-0 flex-col gap-1.5">
      <TypographyText
        as="span"
        size="caption"
        class="font-semibold tracking-wide text-primary-foreground/80 uppercase"
      >
        Seu próximo passo
      </TypographyText>
      <TypographyTitle as="h2" size="md" class="text-primary-foreground">{{
        task.title
      }}</TypographyTitle>
      <TypographyText class="text-primary-foreground/90">{{ task.context }}</TypographyText>
      <TypographyText v-if="task.dueOn" size="sm" class="text-primary-foreground/90">
        {{ task.overdue ? 'Atrasado: ' : 'Prazo: ' }}{{ describeDeadline(task.dueOn) }}
      </TypographyText>
    </div>
    <div class="flex shrink-0 flex-col items-start gap-1 sm:items-end">
      <Button variant="secondary" size="lg" @click="emit('open', task)">
        {{ task.actionLabel }}
        <ArrowRightIcon />
      </Button>
      <TypographyText v-if="remaining > 0" size="caption" class="text-primary-foreground/80">
        e mais {{ remaining }} {{ remaining === 1 ? 'tarefa' : 'tarefas' }} na fila
      </TypographyText>
    </div>
  </section>
  <section v-else class="flex items-center gap-4 rounded-xl border bg-card p-5 sm:p-6">
    <span
      class="flex size-12 shrink-0 items-center justify-center rounded-full bg-success/12 text-success"
    >
      <CircleCheckIcon class="size-6" />
    </span>
    <div class="flex flex-col gap-0.5">
      <TypographyTitle as="h2" size="md">Tudo em dia por aqui</TypographyTitle>
      <TypographyText tone="muted"
        >Nenhuma ação sua é necessária agora. Avisaremos quando algo mudar.</TypographyText
      >
    </div>
  </section>
</template>
