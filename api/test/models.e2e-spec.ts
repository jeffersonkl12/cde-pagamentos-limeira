import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { toBusinessDate } from '@domain';
import { AppConfig } from '@config';
import { FileStorage } from '@files';
import {
  CONVERSION_MAX_ATTEMPTS,
  ConversionQueue,
  ConversionRunner,
  ConverterHeartbeat,
  IfcConverter,
} from '@models';
import { createTestApp } from './support/create-test-app';
import {
  Cast,
  StartedProject,
  buildCast,
  startedProject,
} from './support/commerce';
import {
  bodyOf,
  bytesOf,
  errorFields,
  list,
  record,
  text,
} from './support/json';
import { publishPreliminaryStudy, upload } from './support/files';
import { World } from './support/world';
import { writeBcfZip } from '../src/modules/notes/services/bcf-zip';

/** A small but valid IFC4 model: one wall in a storey. */
const IFC = Buffer.from(`ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');
FILE_NAME('wall.ifc','2026-01-01T00:00:00',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPERSON($,$,'x',$,$,$,$,$);
#2=IFCORGANIZATION($,'x',$,$,$);
#3=IFCPERSONANDORGANIZATION(#1,#2,$);
#4=IFCAPPLICATION(#2,'1','x','x');
#5=IFCOWNERHISTORY(#3,#4,$,.ADDED.,$,$,$,0);
#6=IFCDIRECTION((1.,0.,0.));
#7=IFCDIRECTION((0.,0.,1.));
#8=IFCCARTESIANPOINT((0.,0.,0.));
#9=IFCAXIS2PLACEMENT3D(#8,#7,#6);
#10=IFCUNITASSIGNMENT((#11));
#11=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);
#12=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#9,$);
#13=IFCPROJECT('0YvctVUKr0kugbFTf53O9L',#5,'P',$,$,$,$,(#12),#10);
#14=IFCLOCALPLACEMENT($,#9);
#15=IFCSITE('1YvctVUKr0kugbFTf53O9L',#5,'S',$,$,#14,$,$,.ELEMENT.,$,$,$,$,$);
#16=IFCBUILDING('2YvctVUKr0kugbFTf53O9L',#5,'B',$,$,#14,$,$,.ELEMENT.,$,$,$);
#17=IFCBUILDINGSTOREY('3YvctVUKr0kugbFTf53O9L',#5,'L0',$,$,#14,$,$,.ELEMENT.,0.);
#18=IFCRELAGGREGATES('4YvctVUKr0kugbFTf53O9L',#5,$,$,#13,(#15));
#19=IFCRELAGGREGATES('5YvctVUKr0kugbFTf53O9L',#5,$,$,#15,(#16));
#20=IFCRELAGGREGATES('6YvctVUKr0kugbFTf53O9L',#5,$,$,#16,(#17));
#21=IFCCARTESIANPOINT((0.,0.));
#22=IFCAXIS2PLACEMENT2D(#21,$);
#23=IFCRECTANGLEPROFILEDEF(.AREA.,$,#22,4.,0.2);
#24=IFCEXTRUDEDAREASOLID(#23,#9,#7,3.);
#25=IFCSHAPEREPRESENTATION(#12,'Body','SweptSolid',(#24));
#26=IFCPRODUCTDEFINITIONSHAPE($,$,(#25));
#27=IFCWALL('7YvctVUKr0kugbFTf53O9L',#5,'W',$,$,#14,#26,$,$);
#28=IFCRELCONTAINEDINSPATIALSTRUCTURE('8YvctVUKr0kugbFTf53O9L',#5,$,$,(#27),#17);
ENDSEC;
END-ISO-10303-21;
`);

/** The smallest PNG signature the upload check accepts. */
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('thumbnail'),
]);

describe('IFC on the server (e2e)', () => {
  let app: NestExpressApplication;
  let world: World;
  let dataSource: DataSource;
  let cast: Cast;

  beforeAll(async () => {
    app = await createTestApp();
    world = new World(app);
    dataSource = app.get(DataSource);
    cast = await buildCast(world);
  });

  beforeEach(async () => {
    await world.resetRateLimits();
  });

  afterAll(async () => {
    await app.close();
  });

  const today = (): string => toBusinessDate(new Date());
  const notesUrl = (project: StartedProject): string =>
    `/api/v1/projects/${project.id}/notes`;

  const withRevision = async (
    ifc: Buffer | null = null,
  ): Promise<{ project: StartedProject; fileId: string | null }> => {
    const project = await startedProject(cast, { startOn: today() });
    await publishPreliminaryStudy(cast, project);
    let fileId: string | null = null;
    const body: Record<string, unknown> = {};
    if (ifc !== null) {
      const sent = await upload(cast.limeiraStaff.agent, {
        purpose: 'model',
        projectId: project.id,
        name: `wall-${project.id}.ifc`,
        content: ifc,
      }).expect(201);
      fileId = text(bodyOf(sent).id);
      body.ifc = [{ discipline: 'ARQ', fileId }];
    }
    await cast.limeiraStaff.agent
      .post(`/api/v1/projects/${project.id}/models/conceptual/revisions`)
      .send(body)
      .expect(201);
    return { project, fileId };
  };

  describe('BCF (RN-NOT-11)', () => {
    const view = {
      camera: {
        position: [4, 3, 8],
        target: [0, 1, 0],
        up: [0, 1, 0],
        fov: 55,
      },
      guids: ['7YvctVUKr0kugbFTf53O9L'],
      section: { normal: [0, 1, 0], constant: -2 },
    };

    it('keeps the technical content of a note and hands it back', async () => {
      const { project } = await withRevision();

      const created = await cast.staff.agent
        .post(notesUrl(project))
        .send({
          kind: 'issue',
          title: 'Wall',
          body: 'Too thick',
          phase: 'conceptual',
          view,
        })
        .expect(201);

      expect(bodyOf(created).view).toEqual(view);
      expect(bodyOf(created).origin).toBeNull();
      const bad = await cast.staff.agent
        .post(notesUrl(project))
        .send({
          kind: 'issue',
          title: 'Wall',
          body: 'x',
          phase: 'conceptual',
          view: { camera: { position: [1], target: [0, 0, 0] } },
        })
        .expect(422);
      expect(errorFields(bad)).toContain('view');
    });

    it('exports a BCF 2.1 file and imports it back as notes of the importer', async () => {
      const { project } = await withRevision();
      await cast.staff.agent
        .post(notesUrl(project))
        .send({
          kind: 'question',
          title: 'Door',
          body: 'Why here?',
          phase: 'conceptual',
          view,
        })
        .expect(201);

      const exported = await cast.staff.agent
        .get(`${notesUrl(project)}/bcf`)
        .buffer(true)
        .responseType('blob')
        .expect(200);
      expect(exported.headers['content-disposition']).toContain('.bcfzip');
      await cast.manager.get(`${notesUrl(project)}/bcf`).expect(403);
      await cast.other.master.get(`${notesUrl(project)}/bcf`).expect(404);

      const sent = await upload(cast.limeiraStaff.agent, {
        purpose: 'bcf',
        projectId: project.id,
        name: 'from-staff.bcfzip',
        content: bytesOf(exported),
      }).expect(201);
      const imported = await cast.limeiraStaff.agent
        .post(`${notesUrl(project)}/bcf`)
        .send({ fileId: text(bodyOf(sent).id), phase: 'conceptual' })
        .expect(201);

      expect(bodyOf(imported).imported).toBe(1);
      const notes = list(
        (await cast.limeiraStaff.agent.get(notesUrl(project)).expect(200)).body,
      );
      expect(notes).toHaveLength(2);
      const copy = record(notes[1]);
      expect(copy.title).toBe('Door');
      expect(copy.kind).toBe('question');
      expect(copy.fromLimeira).toBe(true);
      expect(record(copy.origin).file).toBe('from-staff.bcfzip');
      const camera = record(record(copy.view).camera);
      expect(
        list(camera.position).map((value) => Math.round(Number(value))),
      ).toEqual([4, 3, 8]);
      expect(record(copy.view).guids).toEqual(view.guids);
      expect(record(record(copy.view).section).constant).toBeCloseTo(-2, 5);
    });

    it('refuses what is not a BCF file, a version it does not know and a wrong place for the notes', async () => {
      const { project } = await withRevision();
      const send = async (content: Buffer): Promise<string> =>
        text(
          bodyOf(
            await upload(cast.staff.agent, {
              purpose: 'bcf',
              projectId: project.id,
              name: `f-${Math.random()}.bcfzip`,
              content,
            }).expect(201),
          ).id,
        );
      const importIt = (fileId: string, phase = 'conceptual') =>
        cast.staff.agent
          .post(`${notesUrl(project)}/bcf`)
          .send({ fileId, phase });

      const notZip = Buffer.concat([
        Buffer.from([0x50, 0x4b, 0x03, 0x04]),
        Buffer.from('garbage'),
      ]);
      expect(
        errorFields(await importIt(await send(notZip)).expect(422)),
      ).toContain('fileId');

      const newer = await writeBcfZip([
        { path: 'bcf.version', text: '<Version VersionId="9.9"/>' },
      ]);
      await importIt(await send(newer)).expect(422);

      const entity = await writeBcfZip([
        { path: 'bcf.version', text: '<Version VersionId="2.1"/>' },
        {
          path: 'a/markup.bcf',
          text: '<!DOCTYPE x [<!ENTITY a "b">]><Markup><Topic Guid="g"><Title>&a;</Title></Topic></Markup>',
        },
      ]);
      await importIt(await send(entity)).expect(422);

      const fine = await writeBcfZip([
        { path: 'bcf.version', text: '<Version VersionId="3.0"/>' },
        {
          path: 'a/markup.bcf',
          text: '<Markup><Topic Guid="g" TopicType="Issue"><Title>Pipe "A"</Title><CreationAuthor>w</CreationAuthor></Topic></Markup>',
        },
      ]);
      // The stage has no shared revision: nowhere for the notes to land (RN-NOT-03).
      await importIt(await send(fine), 'basic').expect(409);
      const ok = await importIt(await send(fine)).expect(201);
      expect(bodyOf(ok).imported).toBe(1);
      const note = record(
        list(
          (await cast.staff.agent.get(notesUrl(project)).expect(200)).body,
        )[0],
      );
      expect(note.title).toBe("Pipe 'A'");
      expect(note.status).toBe('open');
      expect(note.fromLimeira).toBe(false);
      expect(note.kind).toBe('issue');
      // The atomic import: a refused file leaves no note behind.
      expect(
        list((await cast.staff.agent.get(notesUrl(project)).expect(200)).body),
      ).toHaveLength(1);
    });
  });

  describe('conversion to .frag', () => {
    const runner = (): ConversionRunner =>
      new ConversionRunner(
        app.get(ConversionQueue),
        new IfcConverter(),
        app.get(FileStorage),
        app.get(AppConfig),
        new ConverterHeartbeat(),
      );

    const statusOf = async (fileId: string): Promise<string> =>
      text(
        (
          await dataSource.query<{ status: string }[]>(
            `SELECT status FROM model_conversions WHERE file_id = $1`,
            [fileId],
          )
        )[0]?.status,
      );

    it('queues the IFC with the revision, converts it and serves the result with the access of the IFC', async () => {
      const { project, fileId } = await withRevision(IFC);
      const model = text(fileId);
      expect(await statusOf(model)).toBe('pending');
      const phase = list(
        (
          await cast.master.agent
            .get(`/api/v1/projects/${project.id}/phases`)
            .expect(200)
        ).body,
      )
        .map(record)
        .find((item) => item.phase === 'conceptual');
      expect(
        record(list(record(list(phase?.revisions)[0]).files)[0]).conversion,
      ).toBe('pending');
      await cast.master.agent
        .get(`/api/v1/files/${model}/fragments`)
        .expect(404);

      for (
        let attempt = 0;
        attempt < 20 && (await statusOf(model)) !== 'done';
        attempt += 1
      ) {
        await runner().runOnce();
      }

      expect(await statusOf(model)).toBe('done');
      const status = await cast.master.agent
        .get(`/api/v1/files/${model}/conversion`)
        .expect(200);
      expect(bodyOf(status).status).toBe('done');
      expect(bodyOf(status).size).toBeGreaterThan(100);
      const frag = await cast.master.agent
        .get(`/api/v1/files/${model}/fragments`)
        .buffer(true)
        .responseType('blob')
        .expect(200);
      expect(bytesOf(frag).length).toBe(bodyOf(status).size);
      const etag = text(frag.headers.etag);
      await cast.master.agent
        .get(`/api/v1/files/${model}/fragments`)
        .set('If-None-Match', etag)
        .expect(304);
      await cast.other.master
        .get(`/api/v1/files/${model}/fragments`)
        .expect(404);
      await cast.other.master
        .get(`/api/v1/files/${model}/conversion`)
        .expect(404);
    });

    it('retries a model that cannot be converted and gives up after the attempts', async () => {
      const broken = Buffer.from(
        'ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\n#1=IFCWALL(;\nENDSEC;\nEND-ISO-10303-21;\n',
      );
      const { fileId } = await withRevision(broken);
      const model = text(fileId);
      const queue = app.get(ConversionQueue);

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        await dataSource.query(
          `UPDATE model_conversions SET available_at = now() - interval '1 second' WHERE file_id = $1 AND status = 'pending'`,
          [model],
        );
        const claimed = await queue.claim();
        // Other suites leave their own fake models in the queue: work on mine only.
        if (claimed === null || claimed.fileId !== model) {
          if (claimed !== null) {
            await queue.fail(claimed, 'not mine');
          }
          attempt -= 1;
          continue;
        }
        expect(claimed.attempts).toBe(attempt);
        await queue.fail(claimed, 'broken model');
      }

      expect(await statusOf(model)).toBe('failed');
      const status = await cast.master.agent
        .get(`/api/v1/files/${model}/conversion`)
        .expect(200);
      expect(bodyOf(status).status).toBe('failed');
      expect(bodyOf(status).error).toBe('broken model');
    });
  });

  describe('a converter that dies', () => {
    it('gives up on a model that already stopped the converter as many times as the attempts allow', async () => {
      const ifc = Buffer.from(
        'ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\n#1=IFCWALL(;\nENDSEC;\nEND-ISO-10303-21;\n',
      );
      const { fileId } = await withRevision(ifc);
      const model = text(fileId);
      await dataSource.query(
        `UPDATE model_conversions
            SET status = 'running', started_at = now() - interval '3 hours', attempts = $2
          WHERE file_id = $1`,
        [model, CONVERSION_MAX_ATTEMPTS],
      );
      const queue = app.get(ConversionQueue);

      const claimed = await queue.claim();

      // Other suites leave their own fake models in the queue: a claim of one of those is fine.
      expect(claimed?.fileId).not.toBe(model);
      if (claimed !== null) {
        await queue.fail(claimed, 'not mine');
      }
      const rows: { status: string }[] = await dataSource.query(
        `SELECT status FROM model_conversions WHERE file_id = $1`,
        [model],
      );
      expect(rows[0]?.status).toBe('failed');
    });
  });

  describe('thumbnails', () => {
    it('links a picture drawn by the reader to the revision, and only the Limeira coordinator does', async () => {
      const { project } = await withRevision();
      const sent = await upload(cast.limeiraStaff.agent, {
        purpose: 'thumbnail',
        projectId: project.id,
        name: 'p01.png',
        content: PNG,
      }).expect(201);
      const fileId = text(bodyOf(sent).id);
      const url = `/api/v1/projects/${project.id}/models/conceptual/revisions/P01/thumbnail`;

      await cast.staff.agent.post(url).send({ fileId }).expect(403);
      await cast.limeiraStaff.agent
        .post(
          `/api/v1/projects/${project.id}/models/conceptual/revisions/P09/thumbnail`,
        )
        .send({ fileId })
        .expect(404);
      await cast.limeiraStaff.agent.post(url).send({ fileId }).expect(200);

      const phases = list(
        (
          await cast.master.agent
            .get(`/api/v1/projects/${project.id}/phases`)
            .expect(200)
        ).body,
      ).map(record);
      const revision = record(
        list(phases.find((item) => item.phase === 'conceptual')?.revisions)[0],
      );
      expect(revision.thumbnailFileId).toBe(fileId);
      const image = await cast.master.agent
        .get(`/api/v1/files/${fileId}`)
        .buffer(true)
        .responseType('blob')
        .expect(200);
      expect(image.headers['content-type']).toBe('image/png');
      // Not a file of the project folder.
      await cast.limeiraStaff.agent.post(url).send({ fileId }).expect(422);
    });

    it('refuses an upload that is not an image', async () => {
      const { project } = await withRevision();

      await upload(cast.limeiraStaff.agent, {
        purpose: 'thumbnail',
        projectId: project.id,
        name: 'p01.png',
        content: Buffer.from('not a png'),
      }).expect(422);
    });
  });
});
