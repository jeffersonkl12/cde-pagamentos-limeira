/** Limeira's own people sign in with this domain; the api enforces its configured one. */
export const LIMEIRA_EMAIL_DOMAIN = 'limeira.eng.br'

export const TRAININGS = [
  'Arquiteto(a) e urbanista',
  'Engenheiro(a) civil',
  'Engenheiro(a) eletricista',
  'Engenheiro(a) mecânico(a)',
  'Engenheiro(a) sanitarista',
] as const

/** A CAU or CREA number shorter than this is a typing mistake. */
export const MIN_REGISTRATION_LENGTH = 4
