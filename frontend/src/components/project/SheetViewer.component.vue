<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@components/ui/dialog'
import { Textarea } from '@components/ui/textarea'
import { TypographyText } from '@components/ui/typography'
import { DISCIPLINE_LABEL } from '@constants/phase.constants'
import { MessageSquarePlusIcon, MinusIcon, PlusIcon } from '@lucide/vue'
import type { SheetSet } from '@typings/phase.types'
import { cn } from 'cn'
import { computed, ref, watch } from 'vue'

const props = defineProps<{ set: SheetSet | null; canComment: boolean; pending: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ comment: [payload: { sheetCode: string; text: string }] }>()

interface Pin {
  x: number
  y: number
}

const sheetIndex = ref(0)
const zoom = ref(1)
const isCommenting = ref(false)
const pin = ref<Pin | null>(null)
const text = ref('')

const sheet = computed(() => props.set?.sheets[sheetIndex.value] ?? null)
const sheetStyle = computed(() => ({
  transform: `scale(${zoom.value})`,
  transformOrigin: 'top left',
}))

watch(open, (isOpen) => {
  if (!isOpen) return
  sheetIndex.value = 0
  zoom.value = 1
  isCommenting.value = false
  pin.value = null
  text.value = ''
})

function place(event: MouseEvent): void {
  if (!isCommenting.value) return
  const target = event.currentTarget
  if (!(target instanceof HTMLElement)) return
  const box = target.getBoundingClientRect()
  pin.value = {
    x: ((event.clientX - box.left) / box.width) * 100,
    y: ((event.clientY - box.top) / box.height) * 100,
  }
}

function send(): void {
  if (!sheet.value || !text.value.trim()) return
  emit('comment', { sheetCode: sheet.value.code, text: text.value.trim() })
  pin.value = null
  text.value = ''
  isCommenting.value = false
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>{{ set ? DISCIPLINE_LABEL[set.discipline] : '' }}</DialogTitle>
        <DialogDescription
          >Confira as pranchas.
          {{ canComment ? 'Use “Comentar” para marcar um ponto.' : '' }}</DialogDescription
        >
      </DialogHeader>
      <div class="grid gap-4 lg:grid-cols-[14rem_1fr]">
        <ul class="flex gap-2 overflow-x-auto lg:flex-col">
          <li v-for="(item, index) in set?.sheets ?? []" :key="item.code" class="shrink-0">
            <button
              type="button"
              :class="
                cn(
                  'w-full rounded-md border p-2 text-left transition-colors',
                  index === sheetIndex ? 'border-brand bg-brand/8' : 'hover:bg-muted',
                )
              "
              @click="sheetIndex = index"
            >
              <TypographyText as="span" size="caption" tone="muted">{{ item.code }}</TypographyText>
              <TypographyText as="span" size="sm" class="block font-semibold">{{
                item.title
              }}</TypographyText>
            </button>
          </li>
        </ul>
        <div class="flex min-w-0 flex-col gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              aria-label="Diminuir"
              :disabled="zoom <= 0.5"
              @click="zoom -= 0.25"
              ><MinusIcon /></Button
            >
            <Badge variant="muted">{{ Math.round(zoom * 100) }}%</Badge>
            <Button
              size="icon"
              variant="outline"
              aria-label="Aumentar"
              :disabled="zoom >= 2"
              @click="zoom += 0.25"
              ><PlusIcon /></Button
            >
            <Button
              v-if="canComment"
              :variant="isCommenting ? 'default' : 'outline'"
              @click="
                isCommenting = !isCommenting;
                pin = null;
              "
            >
              <MessageSquarePlusIcon />
              Comentar
            </Button>
            <Badge variant="warning" class="ml-auto">Prancha ilustrativa</Badge>
          </div>
          <div class="max-h-[26rem] overflow-auto rounded-lg border bg-muted p-3">
            <button
              type="button"
              :disabled="!isCommenting"
              :class="
                cn(
                  'relative block aspect-[1.414] w-full bg-card text-left shadow-sm',
                  isCommenting && 'cursor-crosshair',
                )
              "
              :style="sheetStyle"
              @click="place"
            >
              <svg viewBox="0 0 297 210" class="size-full text-muted-foreground" aria-hidden="true">
                <rect
                  x="6"
                  y="6"
                  width="285"
                  height="198"
                  class="fill-none stroke-current"
                  stroke-width="0.6"
                />
                <rect
                  x="40"
                  y="30"
                  width="150"
                  height="110"
                  class="fill-none stroke-current"
                  stroke-width="0.8"
                />
                <line x1="40" y1="85" x2="190" y2="85" class="stroke-current" stroke-width="0.5" />
                <line
                  x1="115"
                  y1="30"
                  x2="115"
                  y2="140"
                  class="stroke-current"
                  stroke-width="0.5"
                />
                <rect
                  x="205"
                  y="150"
                  width="80"
                  height="48"
                  class="fill-none stroke-current"
                  stroke-width="0.6"
                />
                <text x="210" y="165" class="fill-current" font-size="6">{{ sheet?.code }}</text>
                <text x="210" y="175" class="fill-current" font-size="5">{{ sheet?.title }}</text>
              </svg>
              <span
                v-if="pin"
                class="absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-brand text-brand-foreground shadow"
                :style="{ left: `${pin.x}%`, top: `${pin.y}%` }"
              >
                <MessageSquarePlusIcon class="size-3.5" />
              </span>
            </button>
          </div>
          <div v-if="pin" class="flex flex-col gap-2">
            <Textarea
              v-model="text"
              rows="3"
              placeholder="O que você quer dizer sobre este ponto da prancha?"
              aria-label="Comentário"
            />
            <div class="flex gap-2">
              <Button :disabled="pending || !text.trim()" @click="send">Enviar como nota</Button>
              <Button variant="ghost" @click="pin = null">Cancelar</Button>
            </div>
          </div>
          <TypographyText v-else-if="isCommenting" size="sm" tone="muted"
            >Clique na prancha para marcar o ponto do comentário.</TypographyText
          >
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
