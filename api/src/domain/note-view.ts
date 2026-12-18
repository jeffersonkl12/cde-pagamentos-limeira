/**
 * The technical content of a model note (spec RN-NOT-09): where the camera
 * was, which IFC elements were selected, which layers were dimmed, the
 * section plane and, for a sheet, the anchor on the PDF. It is stored as
 * validated JSON and handed back untouched; the viewer interprets it.
 * Coordinates follow the viewer: Y is up.
 */

export type Vector3 = readonly [number, number, number];

export interface NoteCamera {
  readonly position: Vector3;
  readonly target: Vector3;
  readonly up?: Vector3;
  /** Vertical field of view, in degrees. */
  readonly fov?: number;
}

/** What is on the visible side is `normal · point + constant >= 0` (spec RN-NOT-09). */
export interface NoteSection {
  readonly normal: Vector3;
  readonly constant: number;
}

/** A rectangle on a PDF page, every value between 0 and 1. */
export interface NoteAnchor {
  readonly page: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface NoteView {
  readonly camera?: NoteCamera;
  /** IFC GlobalIds of the selected elements. */
  readonly guids?: readonly string[];
  /** Layer (discipline) name to opacity, 0 to 100; missing means 100. */
  readonly layers?: { readonly [layer: string]: number };
  readonly section?: NoteSection;
  readonly anchor?: NoteAnchor;
}

export const NOTE_VIEW_LIMITS = {
  guids: 2000,
  guidLength: 64,
  layers: 50,
  layerNameLength: 80,
  coordinate: 10_000_000,
  pages: 10_000,
  fovMin: 1,
  fovMax: 179,
  jsonBytes: 64 * 1024,
} as const;

const GUID_PATTERN = /^[A-Za-z0-9_$]+$/;
const OPACITY_MAX = 100;

function isRecord(value: unknown): value is { [key: string]: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCoordinate(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Math.abs(value) <= NOTE_VIEW_LIMITS.coordinate
  );
}

export function isVector3(value: unknown): value is Vector3 {
  return (
    Array.isArray(value) && value.length === 3 && value.every(isCoordinate)
  );
}

function isUnit(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1;
}

function hasOnly(
  value: { [key: string]: unknown },
  keys: readonly string[],
): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isCamera(value: unknown): value is NoteCamera {
  return (
    isRecord(value) &&
    hasOnly(value, ['position', 'target', 'up', 'fov']) &&
    isVector3(value.position) &&
    isVector3(value.target) &&
    (value.up === undefined || isVector3(value.up)) &&
    (value.fov === undefined ||
      (typeof value.fov === 'number' &&
        value.fov >= NOTE_VIEW_LIMITS.fovMin &&
        value.fov <= NOTE_VIEW_LIMITS.fovMax))
  );
}

function isSection(value: unknown): value is NoteSection {
  return (
    isRecord(value) &&
    hasOnly(value, ['normal', 'constant']) &&
    isVector3(value.normal) &&
    value.normal.some((part) => part !== 0) &&
    isCoordinate(value.constant)
  );
}

function isAnchor(value: unknown): value is NoteAnchor {
  return (
    isRecord(value) &&
    hasOnly(value, ['page', 'x', 'y', 'width', 'height']) &&
    typeof value.page === 'number' &&
    Number.isInteger(value.page) &&
    value.page >= 1 &&
    value.page <= NOTE_VIEW_LIMITS.pages &&
    isUnit(value.x) &&
    isUnit(value.y) &&
    isUnit(value.width) &&
    isUnit(value.height)
  );
}

function areGuids(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= NOTE_VIEW_LIMITS.guids &&
    value.every(
      (item) =>
        typeof item === 'string' &&
        item.length >= 1 &&
        item.length <= NOTE_VIEW_LIMITS.guidLength &&
        GUID_PATTERN.test(item),
    )
  );
}

function areLayers(value: unknown): value is { [layer: string]: number } {
  if (!isRecord(value)) {
    return false;
  }
  const entries = Object.entries(value);
  return (
    entries.length <= NOTE_VIEW_LIMITS.layers &&
    entries.every(
      ([name, opacity]) =>
        name.length >= 1 &&
        name.length <= NOTE_VIEW_LIMITS.layerNameLength &&
        !/["<>`]/.test(name) &&
        typeof opacity === 'number' &&
        opacity >= 0 &&
        opacity <= OPACITY_MAX,
    )
  );
}

/** Whether a value sent by a client is a well-formed note view (spec SEG-08: sizes and types are checked). */
export function isNoteView(value: unknown): value is NoteView {
  if (!isRecord(value)) {
    return false;
  }
  if (!hasOnly(value, ['camera', 'guids', 'layers', 'section', 'anchor'])) {
    return false;
  }
  if (JSON.stringify(value).length > NOTE_VIEW_LIMITS.jsonBytes) {
    return false;
  }
  return (
    (value.camera === undefined || isCamera(value.camera)) &&
    (value.guids === undefined || areGuids(value.guids)) &&
    (value.layers === undefined || areLayers(value.layers)) &&
    (value.section === undefined || isSection(value.section)) &&
    (value.anchor === undefined || isAnchor(value.anchor))
  );
}
