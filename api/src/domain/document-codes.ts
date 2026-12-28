import type { Discipline } from './proposal';

/**
 * Names and codes of project documents (spec RN-DOC-05, ISO 19650 style).
 */

/** `PROJECT-ORIGINATOR-VOLUME-LEVEL-TYPE-DISCIPLINE-NUMBER`, e.g. `1234-LIM-XX-XX-BR-CRD-0001`. */
export function isDocumentCode(code: string, projectId: string): boolean {
  const pattern = new RegExp(
    `^${projectId}-[A-Z0-9]{3}-[A-Z0-9]{2}-[A-Z0-9]{2}-[A-Z]{2}-[A-Z]{3}-[0-9]{4}$`,
  );
  return pattern.test(code);
}

export function briefingCode(projectId: string): string {
  return `${projectId}-LIM-XX-XX-BR-CRD-0001`;
}

/** The code Limeira's documents get when it does not give one: the next number of the project. */
export function limeiraDocumentCode(projectId: string, number: number): string {
  return `${projectId}-LIM-XX-XX-DC-GEN-${String(number).padStart(4, '0')}`;
}

export function clientRequestCode(number: number): string {
  return `REQ-${String(number).padStart(2, '0')}`;
}

export const DOCUMENT_CATEGORIES = [
  'information_management',
  'calculation_reports',
  'descriptive_memorials',
  'material_lists',
  'technical_specifications',
  'technical_responsibility',
  'reports',
  'user_manual',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export interface SheetFileName {
  readonly projectId: string;
  readonly discipline: string;
  readonly revision: string;
}

const SHEET_NAME =
  /^([^-]+)-LIM-[A-Z0-9]{2}-[A-Z0-9]{2}-DR-([A-Z]{3})-\d{4}_([A-Z]\d{2})\.pdf$/;

/** Reads `PROJECT-LIM-VV-NN-DR-SIGLA-NNNN_REV.pdf`; null when the name does not follow the standard. */
export function parseSheetFileName(name: string): SheetFileName | null {
  const match = SHEET_NAME.exec(name);
  if (match === null) {
    return null;
  }
  const [, projectId, discipline, revision] = match;
  if (
    projectId === undefined ||
    discipline === undefined ||
    revision === undefined
  ) {
    return null;
  }
  return { projectId, discipline, revision };
}

/**
 * The revision of a set of sheets as written in its file names (spec RN-APR-07):
 * P01, P02… while the client analyses it; released for the works, C plus the
 * number of the approved P. A released set is stored as the revision after it.
 */
export function sheetRevisionCode(rev: number, released: boolean): string {
  const number = String(released ? rev - 1 : rev).padStart(2, '0');
  return `${released ? 'C' : 'P'}${number}`;
}

export function isDiscipline(
  value: string,
  allowed: readonly Discipline[],
): boolean {
  return allowed.some((discipline) => discipline === value);
}
