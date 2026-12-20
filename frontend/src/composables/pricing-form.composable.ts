import { PLAN, type Plan } from '@constants/phase.constants'
import type { PricePerM2Cents } from '@typings/proposal.types'
import { useForm } from 'vee-validate'

export type ValidityDays = 7 | 15 | 30

export interface PricingInput {
  areaM2: number
  validityDays: ValidityDays
  pricePerM2Cents: PricePerM2Cents
  defaultPlan: Plan
}

interface PricingValues {
  areaM2: number
  validityDays: number
  lite: number
  full: number
  ultra: number
  defaultPlan: Plan
}

const DEFAULTS: PricingValues = {
  areaM2: 1000,
  validityDays: 15,
  lite: 150,
  full: 260,
  ultra: 480,
  defaultPlan: PLAN.Full,
}

const positive = (message: string) => (value: unknown) =>
  (typeof value === 'number' && value > 0) || message

function toValidity(days: number): ValidityDays {
  if (days === 7) return 7
  if (days === 30) return 30
  return 15
}

/** The price table of a proposal, typed in reais per m² and read back in cents. */
export function usePricingForm() {
  const { defineField, errors, validate, resetForm, values } = useForm<PricingValues>({
    initialValues: DEFAULTS,
    validationSchema: {
      areaM2: positive('Informe a área em m².'),
      lite: positive('Informe o preço.'),
      full: positive('Informe o preço.'),
      ultra: positive('Informe o preço.'),
    },
  })
  const [areaM2] = defineField('areaM2')
  const [validityDays] = defineField('validityDays')
  const [lite] = defineField('lite')
  const [full] = defineField('full')
  const [ultra] = defineField('ultra')
  const [defaultPlan] = defineField('defaultPlan')

  function load(initial: Partial<PricingValues> = {}): void {
    resetForm({ values: { ...DEFAULTS, ...initial } })
  }

  /** The values in the shape the service wants, or null when something is invalid. */
  async function read(): Promise<PricingInput | null> {
    const { valid } = await validate()
    if (!valid) return null
    return {
      areaM2: values.areaM2,
      validityDays: toValidity(Number(values.validityDays)),
      defaultPlan: values.defaultPlan,
      pricePerM2Cents: {
        Lite: Math.round(values.lite * 100),
        Full: Math.round(values.full * 100),
        Ultra: Math.round(values.ultra * 100),
      },
    }
  }

  return { areaM2, validityDays, lite, full, ultra, defaultPlan, errors, load, read }
}
