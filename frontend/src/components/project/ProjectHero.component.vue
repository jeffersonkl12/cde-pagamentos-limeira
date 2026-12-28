<script setup lang="ts">
import ProgressRing from '@components/common/ProgressRing.component.vue'
import { Button } from '@components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@components/ui/dropdown-menu'
import { TabsList, TabsTrigger } from '@components/ui/tabs'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { ChevronDownIcon } from '@lucide/vue'
import type { HeroView } from '@typings/project-view.types'

defineProps<{ hero: HeroView }>()
const emit = defineEmits<{ select: [projectId: string] }>()

const tabClass =
  'flex-none rounded-none border-b-3 border-transparent px-4 text-card/70 data-[state=active]:border-brand data-[state=active]:bg-transparent data-[state=active]:text-card'
</script>

<template>
  <header class="flex flex-col gap-5 rounded-sm bg-foreground px-4 pt-6 text-card sm:px-8 sm:pt-7">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex min-w-0 flex-1 flex-col items-start gap-2">
        <span
          class="rounded-full px-3 py-1 caption font-bold"
          :class="hero.isLate ? 'bg-brand text-brand-foreground' : 'bg-card/12 text-card'"
          >{{
            hero.statusText
          }}</span
        >
        <DropdownMenu v-if="hero.siblings.length > 1">
          <DropdownMenuTrigger as-child>
            <Button
              variant="ghost"
              class="h-auto min-h-11 justify-start gap-2 px-0 text-left whitespace-normal hover:bg-transparent hover:text-card"
              :aria-label="`Projeto ${hero.worksite}. Trocar de projeto`"
            >
              <TypographyTitle as="h1" size="lg" class="text-card">{{
                hero.worksite
              }}</TypographyTitle>
              <ChevronDownIcon class="size-5 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" class="max-h-80 w-72">
            <DropdownMenuItem
              v-for="project in hero.siblings"
              :key="project.id"
              :aria-current="project.id === hero.id ? 'true' : undefined"
              class="flex flex-col items-start gap-0 aria-[current=true]:bg-highlight"
              @select="emit('select', project.id)"
            >
              <span class="body-sm font-bold">{{ project.worksite }}</span>
              <span class="caption text-muted-foreground">projeto {{ project.id }}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <TypographyTitle v-else as="h1" size="lg" class="text-card">{{
          hero.worksite
        }}</TypographyTitle>
        <TypographyText size="sm" class="text-card/70">{{ hero.subtitle }}</TypographyText>
        <dl class="flex flex-wrap gap-x-8 gap-y-2">
          <div v-for="coordinator in hero.coordinators" :key="coordinator.role">
            <dt class="eyebrow text-card/60">{{ coordinator.role }}</dt>
            <dd class="body-sm">
              <a
                v-if="coordinator.email"
                :href="`mailto:${coordinator.email}`"
                class="underline-offset-4 hover:underline"
                >{{
                  coordinator.name
                }}</a
              >
              <span v-else>A indicar pelo Master</span>
            </dd>
          </div>
        </dl>
      </div>
      <div class="flex flex-col items-center gap-1">
        <ProgressRing :percent="hero.percent" inverted class="size-16 sm:size-22" />
        <span class="caption text-card/70">concluído</span>
      </div>
    </div>

    <dl class="grid grid-cols-2 gap-4 border-t border-card/15 pt-4 lg:grid-cols-4">
      <div v-for="fact in hero.facts" :key="fact.label" class="flex flex-col gap-1">
        <dt class="eyebrow text-card/60">{{ fact.label }}</dt>
        <dd class="body-sm font-bold">
          {{ fact.value }}
          <span
            v-if="fact.delay"
            class="ml-1 inline-block rounded-full bg-brand px-2 py-0.5 caption text-brand-foreground"
            >{{
              fact.delay
            }}</span
          >
        </dd>
      </div>
    </dl>

    <TabsList class="self-start rounded-none bg-transparent p-0">
      <TabsTrigger value="project" :class="tabClass">Empreendimento</TabsTrigger>
      <TabsTrigger value="schedule" :class="tabClass">Cronograma</TabsTrigger>
    </TabsList>
  </header>
</template>
