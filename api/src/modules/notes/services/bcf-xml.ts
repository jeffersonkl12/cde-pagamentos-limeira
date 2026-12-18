import { XMLParser } from 'fast-xml-parser';
import { isVector3 } from '@domain';
import type { BcfCamera, BcfPlane, Vector3 } from '@domain';

/**
 * The XML of a BCF file (versions 2.1 and 3.0), written and read by hand-made
 * functions so that nothing from the file is trusted: every value is narrowed
 * before it is used (spec RN-NOT-11, SEG-08).
 */

export interface BcfComment {
  readonly author: string;
  readonly date: string | null;
  readonly text: string;
}

export interface BcfTopic {
  readonly guid: string;
  readonly type: string | undefined;
  readonly title: string;
  readonly author: string;
  readonly date: string | null;
  readonly description: string;
  readonly comments: readonly BcfComment[];
  /** The `.bcfv` files the topic points to, in order. */
  readonly viewpointFiles: readonly string[];
}

export interface BcfViewpoint {
  readonly camera: BcfCamera | null;
  readonly guids: readonly string[];
  readonly planes: readonly BcfPlane[];
}

export interface BcfTopicOut {
  readonly guid: string;
  readonly type: string;
  readonly status: string;
  readonly index: number;
  readonly title: string;
  readonly author: string;
  readonly date: string;
  readonly description: string;
  readonly comments: readonly {
    readonly guid: string;
    readonly author: string;
    readonly date: string;
    readonly text: string;
  }[];
  readonly viewpoint: { readonly guid: string; readonly file: string } | null;
}

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8"?>\n';
const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};
// Characters XML 1.0 cannot carry at all.
const INVALID_XML = new RegExp(
  `[${String.fromCharCode(0)}-${String.fromCharCode(8)}${String.fromCharCode(11)}${String.fromCharCode(12)}${String.fromCharCode(14)}-${String.fromCharCode(31)}]`,
  'g',
);

function esc(value: string): string {
  return value
    .replace(INVALID_XML, '')
    .replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
}

export function versionXml(): string {
  return `${XML_HEADER}<Version VersionId="2.1"><DetailedVersion>2.1</DetailedVersion></Version>\n`;
}

export function markupXml(topic: BcfTopicOut): string {
  const comments = topic.comments
    .map(
      (comment) =>
        `  <Comment Guid="${esc(comment.guid)}">\n    <Date>${esc(comment.date)}</Date>\n    <Author>${esc(comment.author)}</Author>\n    <Comment>${esc(comment.text)}</Comment>\n  </Comment>\n`,
    )
    .join('');
  const viewpoint =
    topic.viewpoint === null
      ? ''
      : `  <Viewpoints Guid="${esc(topic.viewpoint.guid)}">\n    <Viewpoint>${esc(topic.viewpoint.file)}</Viewpoint>\n  </Viewpoints>\n`;
  return (
    `${XML_HEADER}<Markup>\n` +
    `  <Topic Guid="${esc(topic.guid)}" TopicType="${esc(topic.type)}" TopicStatus="${esc(topic.status)}">\n` +
    `    <Title>${esc(topic.title)}</Title>\n` +
    `    <Index>${topic.index}</Index>\n` +
    `    <CreationDate>${esc(topic.date)}</CreationDate>\n` +
    `    <CreationAuthor>${esc(topic.author)}</CreationAuthor>\n` +
    `    <Description>${esc(topic.description)}</Description>\n` +
    `  </Topic>\n${comments}${viewpoint}</Markup>\n`
  );
}

function vectorXml(tag: string, vector: Vector3): string {
  return `<${tag}><X>${vector[0]}</X><Y>${vector[1]}</Y><Z>${vector[2]}</Z></${tag}>`;
}

export function viewpointXml(guid: string, view: BcfViewpoint): string {
  const camera =
    view.camera === null
      ? ''
      : `  <PerspectiveCamera>\n    ${vectorXml('CameraViewPoint', view.camera.viewPoint)}\n    ${vectorXml('CameraDirection', view.camera.direction)}\n    ${vectorXml('CameraUpVector', view.camera.up)}\n    <FieldOfView>${view.camera.fov}</FieldOfView>\n  </PerspectiveCamera>\n`;
  const selection =
    view.guids.length === 0
      ? ''
      : `    <Selection>\n${view.guids.map((id) => `      <Component IfcGuid="${esc(id)}"/>\n`).join('')}    </Selection>\n`;
  const planes =
    view.planes.length === 0
      ? ''
      : `  <ClippingPlanes>\n${view.planes
          .map(
            (plane) =>
              `    <ClippingPlane>${vectorXml('Location', plane.location)}${vectorXml('Direction', plane.direction)}</ClippingPlane>\n`,
          )
          .join('')}  </ClippingPlanes>\n`;
  return (
    `${XML_HEADER}<VisualizationInfo Guid="${esc(guid)}">\n` +
    (selection === '' ? '' : `  <Components>\n${selection}  </Components>\n`) +
    `${camera}${planes}</VisualizationInfo>\n`
  );
}

// ---------------------------------------------------------------- reading

const ARRAY_TAGS = new Set([
  'Comment',
  'Viewpoints',
  'Component',
  'ClippingPlane',
]);
const MAX_TEXT = 4000;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: true,
  isArray: (name) => ARRAY_TAGS.has(name),
});

type Json = { [key: string]: unknown };

function isJson(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function list(value: unknown): unknown[] {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

/** The text of an element, whether or not it also has attributes. */
function textOf(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (isJson(value)) {
    const inner = value['#text'];
    return typeof inner === 'string' ? inner : undefined;
  }
  return undefined;
}

function attributeOf(value: unknown, name: string): string | undefined {
  if (!isJson(value)) {
    return undefined;
  }
  const attribute = value[`@_${name}`];
  return typeof attribute === 'string' ? attribute : undefined;
}

function parseXml(xml: string): Json | null {
  // A DTD is how entity bombs and external entities are written: nothing legitimate in BCF uses one.
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    return null;
  }
  try {
    const parsed: unknown = parser.parse(xml);
    return isJson(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function clip(value: string | undefined): string {
  return (value ?? '').slice(0, MAX_TEXT);
}

function dateOf(value: string | undefined): string | null {
  if (value === undefined) {
    return null;
  }
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export function parseVersion(xml: string): string | null {
  const root = parseXml(xml);
  const version = root === null ? undefined : root.Version;
  return attributeOf(version, 'VersionId') ?? null;
}

export function parseMarkup(xml: string): BcfTopic | null {
  const root = parseXml(xml);
  const markup = root?.Markup;
  if (!isJson(markup) || !isJson(markup.Topic)) {
    return null;
  }
  const topic = markup.Topic;
  const guid = attributeOf(topic, 'Guid');
  if (guid === undefined || guid === '') {
    return null;
  }
  const comments: BcfComment[] = [];
  for (const entry of list(markup.Comment)) {
    if (isJson(entry)) {
      // `Comment` is also the name of the text inside a comment, so the array rule gave it a list.
      const text = clip(textOf(list(entry.Comment)[0])).trim();
      if (text !== '') {
        comments.push({
          author: clip(textOf(entry.Author)).slice(0, 200),
          date: dateOf(textOf(entry.Date)),
          text,
        });
      }
    }
  }
  const viewpointFiles: string[] = [];
  for (const entry of list(markup.Viewpoints)) {
    const file = isJson(entry) ? textOf(entry.Viewpoint) : undefined;
    if (file !== undefined && file !== '') {
      viewpointFiles.push(file);
    }
  }
  return {
    guid,
    type: attributeOf(topic, 'TopicType'),
    title: clip(textOf(topic.Title)).trim().slice(0, 200),
    author: clip(textOf(topic.CreationAuthor)).slice(0, 200),
    date: dateOf(textOf(topic.CreationDate)),
    description: clip(textOf(topic.Description)).trim(),
    comments,
    viewpointFiles,
  };
}

function vectorOf(value: unknown): Vector3 | null {
  if (!isJson(value)) {
    return null;
  }
  const parts = [value.X, value.Y, value.Z].map((part) =>
    typeof part === 'string' ? Number(part) : Number.NaN,
  );
  return isVector3(parts)
    ? [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]
    : null;
}

export function parseViewpoint(xml: string): BcfViewpoint | null {
  const root = parseXml(xml);
  const info = root?.VisualizationInfo;
  if (!isJson(info)) {
    return null;
  }
  let camera: BcfCamera | null = null;
  const perspective = info.PerspectiveCamera;
  if (isJson(perspective)) {
    const viewPoint = vectorOf(perspective.CameraViewPoint);
    const direction = vectorOf(perspective.CameraDirection);
    const up = vectorOf(perspective.CameraUpVector);
    const fov = Number(textOf(perspective.FieldOfView));
    if (viewPoint !== null && direction !== null && up !== null) {
      camera = {
        viewPoint,
        direction,
        up,
        fov: Number.isFinite(fov) ? fov : 0,
      };
    }
  }
  const guids: string[] = [];
  const components = isJson(info.Components) ? info.Components : null;
  const selection =
    components !== null && isJson(components.Selection)
      ? components.Selection
      : null;
  for (const component of list(selection?.Component)) {
    const id = attributeOf(component, 'IfcGuid');
    if (id !== undefined && /^[A-Za-z0-9_$]{1,64}$/.test(id)) {
      guids.push(id);
    }
  }
  const planes: BcfPlane[] = [];
  const clipping = isJson(info.ClippingPlanes) ? info.ClippingPlanes : null;
  for (const entry of list(clipping?.ClippingPlane)) {
    if (isJson(entry)) {
      const location = vectorOf(entry.Location);
      const direction = vectorOf(entry.Direction);
      if (location !== null && direction !== null) {
        planes.push({ location, direction });
      }
    }
  }
  return { camera, guids, planes };
}
