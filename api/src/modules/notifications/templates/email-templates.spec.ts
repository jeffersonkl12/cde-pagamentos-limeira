import { renderEmail } from './email-templates';

const CONTEXT = { publicUrl: 'https://cde.example.test/' };

describe('renderEmail', () => {
  it('builds the invitation link from the public URL and escapes the name', () => {
    const mail = renderEmail(
      'invitation.email',
      { name: 'Ana <b>Maria</b>', token: 'a+b/c=', to: 'ana@example.test' },
      CONTEXT,
    );

    expect(mail.subject).toBe('Defina sua senha no CDE Limeira');
    expect(mail.text).toContain(
      'https://cde.example.test/definir-senha?token=a%2Bb%2Fc%3D',
    );
    expect(mail.html).toContain(
      '<a href="https://cde.example.test/definir-senha?token=a%2Bb%2Fc%3D">',
    );
    expect(mail.text).toContain('Ana <b>Maria</b>');
    expect(mail.html).not.toContain('<b>');
  });

  it('fills the placeholders of a contract event and keeps unknown ones empty', () => {
    const mail = renderEmail(
      'contract.email',
      { event: 'receipt_returned', n: 2, reason: 'pagamento não identificado' },
      CONTEXT,
    );

    expect(mail.subject).toBe('Comprovante de pagamento devolvido');
    expect(mail.text).toContain('parcela 2');
    expect(mail.text).toContain('Motivo: pagamento não identificado');
    expect(mail.text).not.toContain('{');
  });

  it('escapes text written by people in the HTML part', () => {
    const mail = renderEmail(
      'proposal_request.out_of_scope.email',
      { message: '<script>alert(1)</script> & mais' },
      CONTEXT,
    );

    expect(mail.html).toContain(
      '&lt;script&gt;alert(1)&lt;/script&gt; &amp; mais',
    );
    expect(mail.html).not.toContain('<script>');
  });

  it('uses a generic message for an event it does not know', () => {
    const mail = renderEmail(
      'project.email',
      { event: 'something_new' },
      CONTEXT,
    );

    expect(mail.subject).toBe('Atualização no seu projeto');
    expect(mail.text.length).toBeGreaterThan(20);
  });

  it('has a subject for every event the system queues', () => {
    const events = [
      'preliminary_published',
      'revision_shared',
      'sheets_shared',
      'sheets_released',
      'version_published',
      'phase_approved',
      'adjustments_requested',
      'note_created',
      'note_replied',
      'replanning_proposed',
      'replanning_approved',
      'replanning_refused',
      'replanning_acknowledgement',
      'replanning_acknowledged',
      'document_uploaded',
      'document_delivered',
      'delivery_complete',
      'project_archived',
    ];
    for (const event of events) {
      expect(renderEmail('project.email', { event }, CONTEXT).subject).not.toBe(
        'Atualização no seu projeto',
      );
    }
    for (const event of [
      'sent',
      'resent',
      'signed',
      'cancelled',
      'installment_released',
      'charge_reissued',
      'receipt_returned',
      'installment_paid',
      'project_started',
    ]) {
      expect(
        renderEmail('contract.email', { event }, CONTEXT).subject,
      ).not.toBe('Atualização no seu projeto');
    }
  });
});
