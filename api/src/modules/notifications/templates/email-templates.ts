import type { JsonValue } from '@common';

export interface EmailContent {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

export interface EmailContext {
  /** Public address of the portal, for the links. */
  readonly publicUrl: string;
}

type Payload = { readonly [key: string]: JsonValue };

interface Template {
  readonly subject: string;
  readonly lines: readonly string[];
}

/** A person's name or any other text coming from the payload, as plain text. */
function textOf(payload: Payload, key: string): string {
  const value = payload[key];
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : '';
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const PORTAL =
  'Acesse o portal CDE da Limeira Engenharia para ver os detalhes.';

/** What each event of a contracting says to the client (spec 9.2). */
const CONTRACT_EVENTS: { readonly [event: string]: Template } = {
  sent: {
    subject: 'Contrato disponível para assinatura',
    lines: ['O contrato do seu projeto foi enviado para assinatura.', PORTAL],
  },
  resent: {
    subject: 'Nova versão do contrato',
    lines: ['Uma nova versão do contrato foi enviada para assinatura.', PORTAL],
  },
  signed: {
    subject: 'Contrato assinado por todos',
    lines: [
      'Todos os signatários assinaram o contrato.',
      'A primeira parcela foi cobrada. Assim que o pagamento for confirmado, a Limeira inicia o projeto.',
    ],
  },
  cancelled: {
    subject: 'Contratação cancelada',
    lines: ['A contratação foi cancelada pela Limeira.', 'Motivo: {reason}'],
  },
  installment_released: {
    subject: 'Parcela liberada para pagamento',
    lines: [
      'A parcela {n} do contrato foi liberada e a cobrança {chargeId} foi emitida.',
      PORTAL,
    ],
  },
  charge_reissued: {
    subject: 'Nova cobrança emitida',
    lines: [
      'A cobrança da parcela {n} venceu e foi substituída pela cobrança {chargeId}.',
      PORTAL,
    ],
  },
  receipt_returned: {
    subject: 'Comprovante de pagamento devolvido',
    lines: [
      'O comprovante da parcela {n} não pôde ser confirmado.',
      'Motivo: {reason}',
      'Envie um novo comprovante pelo portal.',
    ],
  },
  installment_paid: {
    subject: 'Pagamento confirmado',
    lines: ['O pagamento da parcela {n} foi confirmado. Obrigado!'],
  },
  project_started: {
    subject: 'Seu projeto foi iniciado',
    lines: ['A Limeira iniciou o projeto. Acompanhe as etapas pelo portal.'],
  },
};

/** What each event of a project says to whoever has to act on it (spec 9.2). */
const PROJECT_EVENTS: { readonly [event: string]: Template } = {
  preliminary_published: {
    subject: 'Estudo preliminar publicado',
    lines: ['O estudo preliminar do projeto foi publicado.', PORTAL],
  },
  revision_shared: {
    subject: 'Nova revisão para sua aprovação',
    lines: ['Uma nova revisão do modelo ({phase}) foi compartilhada.', PORTAL],
  },
  sheets_shared: {
    subject: 'Pranchas para sua análise',
    lines: ['Um novo conjunto de pranchas foi compartilhado.', PORTAL],
  },
  sheets_released: {
    subject: 'Pranchas liberadas para obra',
    lines: [
      'As pranchas da disciplina {discipline} foram liberadas (A2).',
      PORTAL,
    ],
  },
  version_published: {
    subject: 'Versão final publicada',
    lines: ['A versão aprovada da fase {phase} foi publicada.', PORTAL],
  },
  phase_approved: {
    subject: 'Fase aprovada pelo cliente',
    lines: ['A fase {phase} foi aprovada.', PORTAL],
  },
  adjustments_requested: {
    subject: 'Ajustes solicitados pelo cliente',
    lines: ['O cliente pediu ajustes na fase {phase}.', PORTAL],
  },
  note_created: {
    subject: 'Nova nota no projeto',
    lines: ['Há uma nova nota ({code}) aguardando resposta.', PORTAL],
  },
  note_replied: {
    subject: 'Nota respondida',
    lines: ['A nota {code} recebeu uma resposta.', PORTAL],
  },
  replanning_proposed: {
    subject: 'Replanejamento proposto',
    lines: [
      'Foi proposto um replanejamento de datas que aguarda decisão.',
      PORTAL,
    ],
  },
  replanning_approved: {
    subject: 'Replanejamento aprovado',
    lines: ['O replanejamento de datas foi aprovado.', PORTAL],
  },
  replanning_refused: {
    subject: 'Replanejamento recusado',
    lines: ['O replanejamento de datas foi recusado.', PORTAL],
  },
  replanning_acknowledgement: {
    subject: 'Confirme que está ciente da nova data',
    lines: ['A data final do projeto mudou. Registre sua ciência no portal.'],
  },
  replanning_acknowledged: {
    subject: 'Replanejamento reconhecido pelo cliente',
    lines: ['O cliente registrou ciência do replanejamento.'],
  },
  document_uploaded: {
    subject: 'Documento enviado pelo cliente',
    lines: ['O cliente enviou o documento {code} para conferência.', PORTAL],
  },
  document_delivered: {
    subject: 'Documento entregue',
    lines: ['O documento {code} foi entregue.', PORTAL],
  },
  document_approved: {
    subject: 'Documento aprovado',
    lines: ['O documento {code} foi aprovado pela Limeira.'],
  },
  document_returned: {
    subject: 'Documento devolvido',
    lines: ['O documento {code} foi devolvido para correção.', PORTAL],
  },
  delivery_complete: {
    subject: 'Entrega final completa',
    lines: [
      'Todos os arquivos finais do projeto foram entregues.',
      'Baixe tudo pelo portal: o projeto é arquivado depois que todos os arquivos finais são baixados ou 60 dias após a entrega.',
    ],
  },
  project_archived: {
    subject: 'Projeto arquivado',
    lines: [
      'O projeto foi arquivado. Todos os arquivos continuam disponíveis para download.',
    ],
  },
  approval_reminder_ahead: {
    subject: 'Lembrete: prazo de aprovação se aproxima',
    lines: [
      'O prazo para aprovar a fase {phase} termina em 2 dias úteis ({dueOn}).',
      PORTAL,
    ],
  },
  approval_reminder_due: {
    subject: 'Lembrete: hoje é o prazo de aprovação',
    lines: ['Hoje termina o prazo para aprovar a fase {phase}.', PORTAL],
  },
  approval_reminder_overdue: {
    subject: 'Aprovação em atraso',
    lines: [
      'O prazo para aprovar a fase {phase} venceu em {dueOn}. A Limeira não pode seguir adiante sem a sua resposta.',
      PORTAL,
    ],
  },
};

const GENERIC: Template = {
  subject: 'Atualização no seu projeto',
  lines: [PORTAL],
};

function fill(line: string, payload: Payload): string {
  return line.replace(/\{(\w+)\}/g, (_match, key: string) =>
    textOf(payload, key),
  );
}

function page(
  template: Template,
  payload: Payload,
  extra: string[] = [],
): EmailContent {
  const lines = [
    ...template.lines.map((line) => fill(line, payload)),
    ...extra,
  ].filter((line) => line.trim() !== '');
  const text = `${lines.join('\n\n')}\n\n— Limeira Engenharia\n`;
  const html = `<!doctype html><html lang="pt-BR"><body>${lines
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('')}<p>— Limeira Engenharia</p></body></html>`;
  return { subject: template.subject, text, html };
}

function invitation(payload: Payload, context: EmailContext): EmailContent {
  const link = `${context.publicUrl.replace(/\/$/, '')}/definir-senha?token=${encodeURIComponent(textOf(payload, 'token'))}`;
  const name = textOf(payload, 'name');
  const intro = `Olá${name === '' ? '' : `, ${name}`}! Use o link abaixo para definir sua senha no portal CDE da Limeira Engenharia. O link vale por tempo limitado e só pode ser usado uma vez.`;
  const content = page(
    { subject: 'Defina sua senha no CDE Limeira', lines: [intro] },
    payload,
    [link],
  );
  return {
    ...content,
    html: content.html.replace(
      `<p>${escapeHtml(link)}</p>`,
      `<p><a href="${escapeHtml(link)}">Definir minha senha</a></p>`,
    ),
  };
}

/**
 * The subject and body of the e-mail an outbox message asks for, in plain
 * text and HTML. Text coming from people is always escaped in the HTML; the
 * only link built here is the one of the invitation (spec 9.4, SEG-17: the
 * token is never logged).
 */
export function renderEmail(
  kind: string,
  payload: Payload,
  context: EmailContext,
): EmailContent {
  if (kind === 'invitation.email') {
    return invitation(payload, context);
  }
  if (kind === 'proposal_request.out_of_scope.email') {
    return page(
      {
        subject: 'Resposta ao seu pedido de proposta',
        lines: [
          'Recebemos o seu pedido e, neste momento, ele está fora do nosso escopo.',
          '{message}',
        ],
      },
      payload,
    );
  }
  const event = textOf(payload, 'event');
  if (kind === 'contract.email') {
    return page(CONTRACT_EVENTS[event] ?? GENERIC, payload);
  }
  return page(PROJECT_EVENTS[event] ?? GENERIC, payload);
}
