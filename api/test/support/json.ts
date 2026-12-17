/** Narrowing helpers: supertest types `response.body` as `any`, and tests should not rely on that. */

export function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Expected a JSON object, got ${JSON.stringify(value)}`);
  }
  return Object.fromEntries(Object.entries(value));
}

export function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`Expected a JSON array, got ${JSON.stringify(value)}`);
  }
  return value;
}

export function text(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error(`Expected a string, got ${JSON.stringify(value)}`);
  }
  return value;
}

export function numeric(value: unknown): number {
  if (typeof value !== 'number') {
    throw new Error(`Expected a number, got ${JSON.stringify(value)}`);
  }
  return value;
}

interface WithBody {
  readonly body: unknown;
}

/** The JSON object returned by the API. */
export function bodyOf(response: WithBody): Record<string, unknown> {
  return record(response.body);
}

/** `error.code` of an API error response. */
export function errorCode(response: WithBody): string {
  return text(record(bodyOf(response).error).code);
}

/** `error.rule` of an API error response, if any. */
export function errorRule(response: WithBody): string | undefined {
  const rule = record(bodyOf(response).error).rule;
  return typeof rule === 'string' ? rule : undefined;
}

/** The `field` names listed in `error.details.fields` of a validation or conflict response. */
export function errorFields(response: WithBody): string[] {
  const details = record(record(bodyOf(response).error).details);
  return list(details.fields).map((entry) => text(record(entry).field));
}

/** The rules listed in `error.details.fields[].rules`, flattened. */
export function errorRules(response: WithBody): string[] {
  const details = record(record(bodyOf(response).error).details);
  return list(details.fields).flatMap((entry) =>
    list(record(entry).rules).map(text),
  );
}

/** Items of a paginated response. */
export function itemsOf(response: WithBody): Record<string, unknown>[] {
  return list(bodyOf(response).items).map(record);
}

/** The bytes of a binary response (`responseType('blob')`). */
export function bytesOf(response: WithBody): Buffer {
  if (!Buffer.isBuffer(response.body)) {
    throw new Error('Expected a binary response body');
  }
  return response.body;
}
