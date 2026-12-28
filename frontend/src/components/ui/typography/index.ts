import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export { default as TypographySubtitle } from './TypographySubtitle.vue'
export { default as TypographyText } from './TypographyText.vue'
export { default as TypographyTitle } from './TypographyTitle.vue'

export const titleVariants = cva('text-balance', {
  variants: {
    size: {
      xl: 'title-xl',
      lg: 'title-lg',
      md: 'title-md',
      sm: 'title-sm',
      xs: 'title-xs',
      hero: 'title-sm sm:title-hero',
      step: 'title-sm sm:title-step',
    },
  },
  defaultVariants: { size: 'lg' },
})

export const subtitleVariants = cva('text-balance text-muted-foreground', {
  variants: {
    size: { lg: 'subtitle-lg', md: 'subtitle-md', sm: 'subtitle-sm' },
  },
  defaultVariants: { size: 'md' },
})

export const textVariants = cva('text-pretty', {
  variants: {
    size: { lg: 'body-lg', md: 'body-md', sm: 'body-sm', caption: 'caption' },
    tone: {
      default: 'text-foreground',
      muted: 'text-muted-foreground',
      destructive: 'text-destructive',
      primary: 'text-primary',
      success: 'text-success',
      warning: 'text-warning',
    },
  },
  defaultVariants: { size: 'md', tone: 'default' },
})

export type TitleVariants = VariantProps<typeof titleVariants>
export type SubtitleVariants = VariantProps<typeof subtitleVariants>
export type TextVariants = VariantProps<typeof textVariants>
