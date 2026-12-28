import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"

export { default as Button } from "./Button.vue"

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md border font-bold cursor-pointer transition-colors disabled:pointer-events-none disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "border-primary bg-primary text-primary-foreground hover:border-brand-strong hover:bg-brand-strong",
        destructive:
          "border-primary bg-card text-primary hover:bg-primary hover:text-primary-foreground",
        outline: "border-border bg-card text-foreground hover:border-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:border-foreground",
        ghost: "border-transparent hover:bg-accent hover:text-accent-foreground",
        link: "border-transparent text-primary underline-offset-4 hover:underline",
        // Situation filter: a pill that stays dark while selected.
        chip: "rounded-full border-border bg-card font-normal text-foreground hover:border-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-card",
        // A choice drawn as a card: orange frame and tint while selected.
        tile:
          "border-border bg-card font-normal text-foreground hover:border-foreground aria-pressed:border-brand aria-pressed:bg-highlight aria-pressed:inset-ring aria-pressed:inset-ring-brand aria-pressed:[&_svg]:text-brand",
        // Strip at the foot of a card: what waits for the viewer, or for someone else.
        strip:
          "w-full justify-start rounded-none border-x-0 border-b-0 border-t-turn-border bg-turn text-left font-normal whitespace-normal text-foreground hover:bg-turn-hover",
        stripInfo:
          "w-full justify-start rounded-none border-x-0 border-b-0 border-t-border bg-background text-left font-normal whitespace-normal text-foreground hover:bg-secondary",
        // On the brand gradient of the top bar.
        inverse:
          "border-primary-foreground/55 text-primary-foreground hover:border-primary-foreground hover:bg-primary-foreground hover:text-primary data-[state=open]:bg-primary-foreground data-[state=open]:text-primary",
        avatar:
          "rounded-full border-2 border-primary-foreground/70 bg-primary-foreground/18 text-primary-foreground hover:border-primary-foreground hover:bg-primary-foreground/30 data-[state=open]:border-primary-foreground data-[state=open]:bg-primary-foreground/30",
        // Area of the board: an underlined tab; the current page carries the orange line.
        nav: "rounded-none border-x-0 border-t-0 border-b-3 border-transparent text-muted-foreground hover:bg-foreground/5 hover:text-foreground aria-[current=page]:border-b-brand aria-[current=page]:text-foreground",
      },
      size: {
        "default": "button-text min-h-11 px-4.5 py-2",
        "xs": "min-h-8 gap-1 px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3",
        "sm": "button-text min-h-11 px-4.5 py-2",
        "lg": "button-text min-h-12 px-6 py-2",
        "icon": "size-11",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-10",
        "icon-lg": "size-12",
        "chip": "body-xs min-h-8.5 gap-1.5 px-3 py-1",
        "strip": "body-xs gap-2 px-3.5 py-2.5",
        "choice": "body-sm min-h-10.5 px-4 py-2 aria-pressed:font-bold",
        "tile": "h-full min-h-24 flex-col items-start justify-start gap-1.5 p-3 text-left whitespace-normal sm:min-h-26 sm:p-4 [&_svg:not([class*='size-'])]:size-8",
        "nav": "caption min-h-12 gap-1 px-1 py-2.5 sm:button-text sm:gap-2 sm:px-4.5",
      },
    },
    compoundVariants: [
      // A link is text inside the page, not a block the size of a button.
      { variant: "link", size: ["default", "sm"], class: "min-h-0 px-0 py-1 text-sm" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)
export type ButtonVariants = VariantProps<typeof buttonVariants>
