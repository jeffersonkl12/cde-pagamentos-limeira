/** An error answered by the api: a stable English `code` and a pt-BR `message` (ADR 0002). */
export class ApiError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

const FALLBACK_MESSAGE = 'Não foi possível concluir. Tente novamente em instantes.'

interface ErrorBody {
  code?: string
  message?: string
}

function readBody(error: unknown): ErrorBody | null {
  if (typeof error !== 'object' || error === null || !('response' in error)) return null
  const response = error.response
  if (typeof response !== 'object' || response === null || !('data' in response)) return null
  const data = response.data
  // The api wraps every failure: `{ error: { code, rule?, message, details? } }`.
  if (typeof data !== 'object' || data === null || !('error' in data)) return null
  const body = data.error
  if (typeof body !== 'object' || body === null) return null
  return {
    code: 'code' in body && typeof body.code === 'string' ? body.code : undefined,
    message: 'message' in body && typeof body.message === 'string' ? body.message : undefined,
  }
}

/** The text to show a person for any error thrown by a service. */
export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return readBody(error)?.message ?? FALLBACK_MESSAGE
}

/** The stable error code, to branch on (never on the message). */
export function getErrorCode(error: unknown): string | null {
  if (error instanceof ApiError) return error.code
  return readBody(error)?.code ?? null
}
