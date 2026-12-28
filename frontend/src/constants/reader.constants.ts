/** The IFC reader, served by the api on the same origin as the portal. */
export const READER_URL = '/leitor/index.html?portal=1'

export const READER_WINDOW_NAME = 'leitor-ifc-limeira'
export const READER_WINDOW_FEATURES = 'popup,width=1680,height=1050'

/** How long the frame has to tell its view before the new window opens without it. */
export const READER_VIEW_WAIT_MS = 1500

/** A model that takes longer than this to draw its picture is given up. */
export const THUMBNAIL_TIMEOUT_MS = 180_000

/** Phones get no 3D model: too small to move around, read properties and write notes. */
export const PHONE_QUERY =
  '(pointer: coarse) and (max-width: 599px), (pointer: coarse) and (max-height: 599px)'

/** Ids and colours the reader gives to each kind of note, against the kinds of the api. */
export const READER_NOTE_KINDS = {
  comment: 'comentario',
  question: 'duvida',
  issue: 'problema',
} as const
