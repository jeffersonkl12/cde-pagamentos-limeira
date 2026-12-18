/**
 * Stable error codes (English, for the front end to branch on) and the pt-BR
 * text shown to people (spec 8.2). Messages never reveal internals or data of
 * other clients. Add a code here before throwing it.
 */
export const ERROR_CATALOG = {
  validation_failed: {
    status: 422,
    message: 'Os dados enviados são inválidos.',
  },
  malformed_request: {
    status: 400,
    message: 'A requisição está malformada.',
  },
  unauthenticated: {
    status: 401,
    message: 'É necessário entrar para continuar.',
  },
  invalid_credentials: {
    status: 401,
    message: 'E-mail ou senha incorretos.',
  },
  invalid_mfa_code: {
    status: 401,
    message: 'Código de verificação inválido.',
  },
  forbidden: {
    status: 403,
    message: 'Você não tem permissão para realizar esta ação.',
  },
  mfa_setup_required: {
    status: 403,
    message: 'Cadastre a verificação em duas etapas para continuar.',
  },
  csrf_rejected: {
    status: 403,
    message: 'Requisição recusada por segurança.',
  },
  not_found: {
    status: 404,
    message: 'Não encontrado ou sem acesso.',
  },
  conflict: {
    status: 409,
    message: 'A operação não é permitida no estado atual.',
  },
  version_conflict: {
    status: 409,
    message:
      'O registro foi alterado por outra pessoa. Recarregue e tente de novo.',
  },
  gone: {
    status: 410,
    message: 'Este link expirou ou já foi usado.',
  },
  payload_too_large: {
    status: 413,
    message: 'O conteúdo enviado é grande demais.',
  },
  range_not_satisfiable: {
    status: 416,
    message: 'O trecho pedido do arquivo não existe.',
  },
  rate_limited: {
    status: 429,
    message: 'Muitas tentativas. Aguarde um pouco e tente novamente.',
  },
  internal_error: {
    status: 500,
    message: 'Ocorreu um erro inesperado. Tente novamente em instantes.',
  },
} as const satisfies Record<string, { status: number; message: string }>;

export type ErrorCode = keyof typeof ERROR_CATALOG;
