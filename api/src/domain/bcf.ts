import type { NoteKind } from './notes';
import type { NoteCamera, NoteSection, Vector3 } from './note-view';

/**
 * Pure rules of the BCF 2.1 exchange (spec RN-NOT-11): how a note maps to a
 * topic, and how the viewer's coordinates (Y up) become BCF's (Z up, like IFC).
 */

const DEFAULT_FOV = 60;
/** When a BCF viewpoint has only a direction, the target is this far in front of the camera. */
const DEFAULT_TARGET_DISTANCE = 10;

export function toBcfType(kind: NoteKind): string {
  if (kind === 'issue') {
    return 'Issue';
  }
  return kind === 'question' ? 'Request' : 'Comment';
}

/** Anything that is not an issue or a request is a comment (spec RN-NOT-01). */
export function fromBcfType(type: string | undefined): NoteKind {
  const normal = (type ?? '').trim().toLowerCase();
  if (normal === 'issue' || normal === 'problem' || normal === 'clash') {
    return 'issue';
  }
  return normal === 'request' || normal === 'question' ? 'question' : 'comment';
}

export function toBcfStatus(status: string): string {
  switch (status) {
    case 'closed':
      return 'Closed';
    case 'addressed':
      return 'Resolved';
    case 'answered':
    case 'sent':
      return 'In Progress';
    default:
      return 'Open';
  }
}

/** Viewer (X right, Y up, Z toward the viewer) to BCF/IFC (Z up): `(x, y, z) → (x, -z, y)`. */
export function viewerToBcf(vector: Vector3): Vector3 {
  return [vector[0], -vector[2], vector[1]];
}

/** The reverse of {@link viewerToBcf}: `(x, y, z) → (x, z, -y)`. */
export function bcfToViewer(vector: Vector3): Vector3 {
  return [vector[0], vector[2], -vector[1]];
}

function minus(a: Vector3, b: Vector3): Vector3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function plus(a: Vector3, b: Vector3): Vector3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(a: Vector3, factor: number): Vector3 {
  return [a[0] * factor, a[1] * factor, a[2] * factor];
}

function dot(a: Vector3, b: Vector3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(a: Vector3): Vector3 | null {
  const length = Math.sqrt(dot(a, a));
  return length === 0 || !Number.isFinite(length) ? null : scale(a, 1 / length);
}

export interface BcfCamera {
  readonly viewPoint: Vector3;
  readonly direction: Vector3;
  readonly up: Vector3;
  readonly fov: number;
}

/** A viewer camera as a BCF perspective camera; null when it looks at its own position. */
export function cameraToBcf(camera: NoteCamera): BcfCamera | null {
  const direction = normalize(minus(camera.target, camera.position));
  if (direction === null) {
    return null;
  }
  const up = normalize(camera.up ?? [0, 1, 0]) ?? [0, 1, 0];
  return {
    viewPoint: viewerToBcf(camera.position),
    direction: viewerToBcf(direction),
    up: viewerToBcf(up),
    fov: camera.fov ?? DEFAULT_FOV,
  };
}

export function cameraFromBcf(camera: BcfCamera): NoteCamera | null {
  const direction = normalize(camera.direction);
  if (direction === null) {
    return null;
  }
  const position = bcfToViewer(camera.viewPoint);
  const up = normalize(camera.up);
  return {
    position,
    target: plus(
      position,
      scale(bcfToViewer(direction), DEFAULT_TARGET_DISTANCE),
    ),
    ...(up === null ? {} : { up: bcfToViewer(up) }),
    fov: camera.fov > 0 && camera.fov < 180 ? camera.fov : DEFAULT_FOV,
  };
}

export interface BcfPlane {
  readonly location: Vector3;
  /** BCF clips what lies on the side this vector points to. */
  readonly direction: Vector3;
}

/**
 * The viewer keeps `normal · p + constant >= 0`; BCF clips the side the
 * direction points to, so the direction is the opposite of the normal.
 */
export function sectionToBcf(section: NoteSection): BcfPlane | null {
  const normal = normalize(section.normal);
  if (normal === null) {
    return null;
  }
  const onPlane = scale(
    normal,
    -section.constant / Math.sqrt(dot(section.normal, section.normal)),
  );
  return {
    location: viewerToBcf(onPlane),
    direction: viewerToBcf(scale(normal, -1)),
  };
}

export function sectionFromBcf(plane: BcfPlane): NoteSection | null {
  const direction = normalize(plane.direction);
  if (direction === null) {
    return null;
  }
  const normal = bcfToViewer(scale(direction, -1));
  return {
    normal,
    constant: -dot(normal, bcfToViewer(plane.location)),
  };
}
