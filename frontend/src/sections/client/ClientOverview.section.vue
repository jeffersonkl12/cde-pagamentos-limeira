<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import PageHeader from '@components/common/PageHeader.component.vue'
import ProjectCard from '@components/project/ProjectCard.component.vue'
import ProposalCard from '@components/proposal/ProposalCard.component.vue'
import { Badge } from '@components/ui/badge'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { useClientDetail } from '@composables/client-detail.composable'
import PeopleOverview from '@sections/people/PeopleOverview.section.vue'
import { formatDate } from '@utils/date.utils'
import { formatCnpj } from '@utils/format.utils'
import { toRef } from 'vue'

const props = defineProps<{ clientId: string }>()
const { client, projects, proposals, isFirstLoad, errorMessage, reload } = useClientDetail(
  toRef(props, 'clientId'),
)
</script>

<template>
  <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" :skeletons="2" @retry="reload">
    <template v-if="client">
      <PageHeader
        :title="client.tradeName"
        :subtitle="client.legalName"
        back-to="/clientes"
        back-label="Todos os clientes"
      >
        <Badge :variant="client.active ? 'success' : 'muted'">{{
          client.active ? 'Ativo' : 'Inativo'
        }}</Badge>
      </PageHeader>
      <Card>
        <CardContent class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div class="flex flex-col">
            <TypographyText size="caption" tone="muted" as="span">CNPJ</TypographyText
            ><TypographyText class="font-semibold">{{ formatCnpj(client.cnpj) }}</TypographyText>
          </div>
          <div class="flex flex-col">
            <TypographyText size="caption" tone="muted" as="span">Cidade</TypographyText
            ><TypographyText class="font-semibold">{{ client.city }}</TypographyText>
          </div>
          <div class="flex flex-col">
            <TypographyText size="caption" tone="muted" as="span">Domínio de e-mail</TypographyText
            ><TypographyText class="font-semibold">@{{ client.emailDomain }}</TypographyText>
          </div>
          <div class="flex flex-col">
            <TypographyText size="caption" tone="muted" as="span">Cliente desde</TypographyText
            ><TypographyText class="font-semibold">{{ formatDate(client.since) }}</TypographyText>
          </div>
        </CardContent>
      </Card>

      <section class="flex flex-col gap-3">
        <TypographyTitle as="h2" size="sm">Projetos</TypographyTitle>
        <TypographyText v-if="projects.length === 0" size="sm" tone="muted"
          >Esta empresa ainda não tem projetos.</TypographyText
        >
        <div class="grid gap-4 md:grid-cols-2">
          <ProjectCard v-for="project in projects" :key="project.id" :project="project" />
        </div>
      </section>
      <section class="flex flex-col gap-3">
        <TypographyTitle as="h2" size="sm">Propostas</TypographyTitle>
        <TypographyText v-if="proposals.length === 0" size="sm" tone="muted"
          >Nenhuma proposta emitida.</TypographyText
        >
        <div class="grid gap-4 md:grid-cols-2">
          <ProposalCard
            v-for="proposal in proposals"
            :key="proposal.id"
            :proposal="proposal"
            team-view
          />
        </div>
      </section>
      <section class="flex flex-col gap-3">
        <TypographyTitle as="h2" size="sm">Pessoas</TypographyTitle>
        <PeopleOverview :client-id="client.id" />
      </section>
    </template>
  </AsyncBlock>
</template>
