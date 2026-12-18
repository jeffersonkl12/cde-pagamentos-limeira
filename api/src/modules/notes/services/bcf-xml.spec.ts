import {
  markupXml,
  parseMarkup,
  parseVersion,
  parseViewpoint,
  versionXml,
  viewpointXml,
} from './bcf-xml';

const TOPIC = {
  guid: '11111111-1111-4111-8111-111111111111',
  type: 'Issue',
  status: 'Open',
  index: 3,
  title: 'Wall <clashes> & "more"',
  author: 'Ana',
  date: '2026-03-01T12:00:00.000Z',
  description: 'The wall hits the beam.',
  comments: [
    {
      guid: '22222222-2222-4222-8222-222222222222',
      author: 'Bia',
      date: '2026-03-02T12:00:00.000Z',
      text: 'Checked, still there.',
    },
  ],
  viewpoint: {
    guid: '33333333-3333-4333-8333-333333333333',
    file: 'a/viewpoint.bcfv',
  },
} as const;

describe('BCF XML', () => {
  it('writes the version and reads it back', () => {
    expect(parseVersion(versionXml())).toBe('2.1');
    expect(parseVersion('<Version VersionId="3.0"></Version>')).toBe('3.0');
    expect(parseVersion('not xml')).toBeNull();
  });

  it('round-trips a topic with escaping, comments and the viewpoint reference', () => {
    const topic = parseMarkup(markupXml(TOPIC));

    expect(topic).toEqual({
      guid: TOPIC.guid,
      type: 'Issue',
      title: TOPIC.title,
      author: 'Ana',
      date: TOPIC.date,
      description: TOPIC.description,
      comments: [
        {
          author: 'Bia',
          date: '2026-03-02T12:00:00.000Z',
          text: 'Checked, still there.',
        },
      ],
      viewpointFiles: ['a/viewpoint.bcfv'],
    });
  });

  it('round-trips a viewpoint', () => {
    const xml = viewpointXml('33333333-3333-4333-8333-333333333333', {
      camera: {
        viewPoint: [1, -2, 3],
        direction: [0, 1, 0],
        up: [0, 0, 1],
        fov: 55,
      },
      guids: ['0YvctVUKr0kugbFTf53O9L', '2O2Fr$t4X7Zf8NOew3FNr2'],
      planes: [{ location: [0, 0, 2], direction: [0, 0, -1] }],
    });

    expect(parseViewpoint(xml)).toEqual({
      camera: {
        viewPoint: [1, -2, 3],
        direction: [0, 1, 0],
        up: [0, 0, 1],
        fov: 55,
      },
      guids: ['0YvctVUKr0kugbFTf53O9L', '2O2Fr$t4X7Zf8NOew3FNr2'],
      planes: [{ location: [0, 0, 2], direction: [0, 0, -1] }],
    });
  });

  it('reads a topic written the way BCF 3.0 tools write it', () => {
    const xml = `<?xml version="1.0"?>
      <Markup><Topic Guid="abc" TopicType="Request" TopicStatus="Active">
        <Title>Door</Title><CreationDate>2026-01-05T10:00:00Z</CreationDate>
        <CreationAuthor>x@y.z</CreationAuthor><Description>Too narrow</Description></Topic>
        <Comment Guid="c1"><Date>2026-01-06T10:00:00Z</Date><Author>w</Author><Comment>ok</Comment></Comment>
        <Viewpoints Guid="v1"><Viewpoint>v1.bcfv</Viewpoint><Snapshot>s.png</Snapshot></Viewpoints>
      </Markup>`;

    expect(parseMarkup(xml)).toMatchObject({
      guid: 'abc',
      type: 'Request',
      title: 'Door',
      comments: [{ text: 'ok' }],
      viewpointFiles: ['v1.bcfv'],
    });
  });

  it('ignores dangerous or broken input', () => {
    const bomb =
      '<!DOCTYPE x [<!ENTITY a "aaaa">]><Markup><Topic Guid="g"><Title>&a;</Title></Topic></Markup>';

    expect(parseMarkup(bomb)).toBeNull();
    expect(parseViewpoint(bomb)).toBeNull();
    expect(
      parseMarkup('<Markup><Topic><Title>x</Title></Topic></Markup>'),
    ).toBeNull();
    expect(parseMarkup('<<<')).toBeNull();
    expect(
      parseViewpoint(
        '<VisualizationInfo><PerspectiveCamera><CameraViewPoint><X>a</X></CameraViewPoint></PerspectiveCamera></VisualizationInfo>',
      ),
    ).toEqual({
      camera: null,
      guids: [],
      planes: [],
    });
  });

  it('drops element ids that are not IFC GlobalIds', () => {
    const xml =
      '<VisualizationInfo><Components><Selection><Component IfcGuid="ok_1$"/><Component IfcGuid="bad id"/></Selection></Components></VisualizationInfo>';

    expect(parseViewpoint(xml)?.guids).toEqual(['ok_1$']);
  });
});
