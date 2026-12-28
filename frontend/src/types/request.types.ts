/** The questionnaire of a proposal request, as the portal sends it in `answers`. */
export type LandOwnership = 'own' | 'negotiating' | 'search'

export interface RequestAnswers {
  name: string
  kind: string
  landOwnership: LandOwnership | ''
  address: string
  mapsLink: string
  region: string
  parking: string
  basements: number | null
  floors: number | null
  units: number | null
  bedrooms: string[]
  standard: string
  items: string[]
  installations: string[]
  landAreaM2: number | null
  landAreaMinM2: number | null
  landAreaMaxM2: number | null
  existingBuilding: 'yes' | 'no' | ''
  buildingKind: string
  buildingPlan: string
  goal: string
  timing: string
  notes: string
  /** Only in requests sent before the files were uploaded: their names. */
  files: string[]
}

/** A line of "Seu pedido"; `step` is where the answer is changed. */
export interface RequestSummaryRow {
  step: number
  label: string
  value: string
}

/** The proposal a new request starts from, when the client asks again. */
export interface RequestOrigin {
  id: string
  worksite: string
  location: string
  expiredOn: string
}

/** What the confirmation screen says about the request just sent. */
export interface SentRequest {
  name: string
  sentAt: string
  sentBy: string
  dueOn: string
}
