<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import CarouselControls from '@components/common/CarouselControls.component.vue'
import ListFilters from '@components/common/ListFilters.component.vue'
import BoardProjectCard from '@components/project/BoardProjectCard.component.vue'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { Carousel, CarouselContent, CarouselItem } from '@components/ui/carousel'
import { NativeSelect } from '@components/ui/native-select'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { useCurrentUser } from '@composables/current-user.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useProjectBoard } from '@composables/project-board.composable'
import { RouterLink } from 'vue-router'

const {
  projects,
  visible,
  query,
  stage,
  stages,
  filters,
  resultText,
  toggle,
  clear,
  isFirstLoad,
  errorMessage,
  reload,
} = useProjectBoard()
const { isTeam } = useCurrentUser()
const { canSeeProposals } = usePermissions()
</script>

<template>
  <Card>
    <CardContent class="flex flex-col gap-4">
      <TypographyTitle size="sm">
        Projetos em andamento
        <span class="ml-1 body-sm font-normal text-faint">{{ projects.length || '' }}</span>
      </TypographyTitle>
      <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" @retry="reload">
        <div v-if="projects.length === 0 && isTeam">
          <TypographyText tone="muted" class="py-8 text-center">
            Nenhum projeto em andamento.
          </TypographyText>
        </div>
        <div v-else-if="projects.length === 0" class="flex max-w-155 flex-col items-start gap-1.5">
          <TypographyText class="font-bold">Nenhum projeto em andamento.</TypographyText>
          <template v-if="canSeeProposals">
            <TypographyText tone="muted">
              Para começar, peça uma proposta: conte sobre o empreendimento e a Limeira responde com
              escopo, prazo e valor.
            </TypographyText>
            <Button as-child class="mt-2">
              <RouterLink :to="{ name: 'proposal-new' }">Pedir proposta</RouterLink>
            </Button>
          </template>
          <TypographyText v-else tone="muted">
            Os projetos aparecem aqui quando a sua empresa contratar a Limeira. Propostas são
            pedidas pelo Master da empresa.
          </TypographyText>
        </div>
        <div v-else class="flex flex-col gap-4">
          <ListFilters
            v-model:query="query"
            label="Buscar projetos"
            :placeholder="
              isTeam
                ? 'Buscar obra, código, local ou cliente'
                : 'Buscar obra, código, local ou pessoa'
            "
            :options="filters"
            :result-text="resultText"
            @toggle="toggle"
            @clear="clear"
          >
            <div class="basis-full *:w-full sm:basis-auto sm:*:w-fit">
              <NativeSelect v-model="stage" class="h-10 text-sm" aria-label="Etapa">
                <option value="">Todas as etapas</option>
                <option v-for="title in stages" :key="title" :value="title">{{ title }}</option>
              </NativeSelect>
            </div>
          </ListFilters>
          <TypographyText v-if="visible.length === 0" tone="muted" class="py-8 text-center">
            Nenhum projeto encontrado com essa busca e esses filtros.
          </TypographyText>
          <Carousel
            v-else
            class="@container"
            aria-label="Projetos em andamento"
            :opts="{ align: 'start', containScroll: 'trimSnaps' }"
          >
            <CarouselContent>
              <CarouselItem
                v-for="project in visible"
                :key="project.id"
                class="basis-[86%] @xl:basis-1/2 @4xl:basis-1/3"
              >
                <BoardProjectCard :project="project" />
              </CarouselItem>
            </CarouselContent>
            <CarouselControls item-name="Projeto" />
          </Carousel>
        </div>
      </AsyncBlock>
    </CardContent>
  </Card>
</template>
