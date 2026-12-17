import type { EntityManager } from 'typeorm';

/** E-mail addresses of the people who handle commercial matters for a client: active master and finance users (spec RN-VIS-02). */
export async function commercialRecipients(
  manager: EntityManager,
  clientId: string,
): Promise<string[]> {
  const rows: { email: string }[] = await manager.query(
    `SELECT email::text AS email FROM users
      WHERE client_id = $1 AND active AND role IN ('master', 'finance')
      ORDER BY email`,
    [clientId],
  );
  return rows.map((row) => row.email);
}
