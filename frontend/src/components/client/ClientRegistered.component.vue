<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyTitle } from '@components/ui/typography'

/** The confirmation after a company is registered. */
defineProps<{
  tradeName: string
  legalName: string
  emailDomain: string
  masterName: string
  masterEmail: string
}>()
const emit = defineEmits<{ leave: []; another: [] }>()
</script>

<template>
  <div role="status" class="flex flex-col items-start gap-3.5 rounded-sm border bg-card p-5 sm:p-8">
    <TypographyTitle as="h1" size="md">Cliente cadastrado</TypographyTitle>
    <p class="max-w-160 text-muted-foreground">
      <b class="text-foreground">{{ tradeName }}</b> ({{ legalName }}) já está na aba Clientes.
      {{ masterName }} é o Master da empresa e recebe o convite por e-mail ({{ masterEmail }}) para
      criar a senha; a partir daí, cadastra as pessoas da empresa (só e-mails @{{ emailDomain }}).
    </p>
    <div class="flex flex-wrap gap-2">
      <Button type="button" @click="emit('leave')">Voltar a Clientes</Button>
      <Button type="button" variant="outline" @click="emit('another')">
        Cadastrar outro cliente
      </Button>
    </div>
  </div>
</template>
