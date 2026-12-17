import { briefingCode } from '@domain';
import type { Cast, StartedProject } from './commerce';
import { bodyOf, text } from './json';
import type { Agent } from './world';

export interface UploadSpec {
  readonly purpose: string;
  readonly projectId?: string;
  readonly proposalId?: string;
  readonly name: string;
  readonly content?: Buffer;
}

export function pdf(extra = ''): Buffer {
  return Buffer.from(`%PDF-1.7\n${extra}\n%%EOF\n`);
}

/** Uploads one file (multipart: the form fields first, then the file) and returns the response. */
export function upload(
  agent: Agent,
  spec: UploadSpec,
): ReturnType<Agent['post']> {
  let call = agent.post('/api/v1/files').field('purpose', spec.purpose);
  if (spec.projectId !== undefined) {
    call = call.field('projectId', spec.projectId);
  }
  if (spec.proposalId !== undefined) {
    call = call.field('proposalId', spec.proposalId);
  }
  return call.attach('file', spec.content ?? pdf(spec.name), spec.name);
}

/** Uploads a project document file and returns its id. */
export async function uploadDocumentFile(
  agent: Agent,
  projectId: string,
  name = 'file.pdf',
  content?: Buffer,
): Promise<string> {
  const response = await upload(agent, {
    purpose: 'document',
    projectId,
    name,
    content: content ?? pdf(`${name}-${Math.random()}`),
  }).expect(201);
  return text(bodyOf(response).id);
}

/** Delivers the briefing, so the preliminary study can be published (spec RN-APR-08). */
export async function deliverBriefing(
  cast: Cast,
  project: StartedProject,
): Promise<void> {
  const fileId = await uploadDocumentFile(
    cast.limeiraStaff.agent,
    project.id,
    'briefing.pdf',
  );
  await cast.limeiraStaff.agent
    .post(
      `/api/v1/projects/${project.id}/documents/${briefingCode(project.id)}/files`,
    )
    .send({ fileIds: [fileId] })
    .expect(201);
}

/** Delivers the briefing and publishes the preliminary study as the Limeira coordinator. */
export async function publishPreliminaryStudy(
  cast: Cast,
  project: StartedProject,
): Promise<void> {
  await deliverBriefing(cast, project);
  await cast.limeiraStaff.agent
    .post(`/api/v1/projects/${project.id}/phases/preliminary/publish`)
    .expect(200);
}
