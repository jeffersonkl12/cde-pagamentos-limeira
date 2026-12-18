import {
  bcfToViewer,
  cameraFromBcf,
  cameraToBcf,
  fromBcfType,
  sectionFromBcf,
  sectionToBcf,
  toBcfStatus,
  toBcfType,
  viewerToBcf,
} from './bcf';

function close(actual: readonly number[], expected: readonly number[]): void {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, index) =>
    expect(value).toBeCloseTo(expected[index] ?? NaN, 6),
  );
}

describe('BCF topic mapping (RN-NOT-01, RN-NOT-11)', () => {
  it('maps kinds both ways', () => {
    expect(toBcfType('issue')).toBe('Issue');
    expect(toBcfType('question')).toBe('Request');
    expect(toBcfType('comment')).toBe('Comment');
    expect(fromBcfType('Issue')).toBe('issue');
    expect(fromBcfType(' request ')).toBe('question');
    expect(fromBcfType('Clash')).toBe('issue');
    expect(fromBcfType('Fault')).toBe('comment');
    expect(fromBcfType(undefined)).toBe('comment');
  });

  it('maps statuses', () => {
    expect(toBcfStatus('open')).toBe('Open');
    expect(toBcfStatus('answered')).toBe('In Progress');
    expect(toBcfStatus('sent')).toBe('In Progress');
    expect(toBcfStatus('addressed')).toBe('Resolved');
    expect(toBcfStatus('closed')).toBe('Closed');
  });
});

describe('axes', () => {
  it('turns the viewer up axis into the BCF Z axis and back', () => {
    expect(viewerToBcf([1, 2, 3])).toEqual([1, -3, 2]);
    expect(bcfToViewer(viewerToBcf([4, 5, 6]))).toEqual([4, 5, 6]);
  });
});

describe('camera', () => {
  it('looks from the position to the target, in BCF axes', () => {
    const camera = cameraToBcf({
      position: [0, 0, 10],
      target: [0, 0, 0],
      up: [0, 1, 0],
      fov: 50,
    });

    expect(camera).not.toBeNull();
    close(camera?.viewPoint ?? [], [0, -10, 0]);
    close(camera?.direction ?? [], [0, 1, 0]);
    close(camera?.up ?? [], [0, 0, 1]);
    expect(camera?.fov).toBe(50);
  });

  it('survives a round trip, keeping the direction and the position', () => {
    const original = {
      position: [3, 4, 5],
      target: [1, 1, 1],
      up: [0, 1, 0],
      fov: 70,
    } as const;
    const back = cameraFromBcf(
      cameraToBcf(original) ?? {
        viewPoint: [0, 0, 0],
        direction: [0, 1, 0],
        up: [0, 0, 1],
        fov: 60,
      },
    );

    close(back?.position ?? [], original.position);
    const wanted = [-2, -3, -4];
    const length = Math.sqrt(29);
    const got = [
      (back?.target[0] ?? 0) - original.position[0],
      (back?.target[1] ?? 0) - original.position[1],
      (back?.target[2] ?? 0) - original.position[2],
    ];
    close(
      got.map((part) => part / 10),
      wanted.map((part) => part / length),
    );
    expect(back?.fov).toBe(70);
  });

  it('has no camera when it looks at itself, or the direction is empty', () => {
    expect(cameraToBcf({ position: [1, 1, 1], target: [1, 1, 1] })).toBeNull();
    expect(
      cameraFromBcf({
        viewPoint: [0, 0, 0],
        direction: [0, 0, 0],
        up: [0, 0, 1],
        fov: 60,
      }),
    ).toBeNull();
  });

  it('falls back to a 60 degree field of view', () => {
    expect(cameraToBcf({ position: [0, 0, 0], target: [0, 0, 1] })?.fov).toBe(
      60,
    );
    expect(
      cameraFromBcf({
        viewPoint: [0, 0, 0],
        direction: [0, 1, 0],
        up: [0, 0, 1],
        fov: 0,
      })?.fov,
    ).toBe(60);
  });
});

describe('section plane', () => {
  it('clips the side opposite to the visible one', () => {
    // Visible: y >= 2 (normal up, constant -2), so the plane is at y = 2 and BCF clips downwards.
    const plane = sectionToBcf({ normal: [0, 1, 0], constant: -2 });

    close(plane?.location ?? [], [0, 0, 2]);
    close(plane?.direction ?? [], [0, 0, -1]);
  });

  it('survives a round trip', () => {
    const original = { normal: [0, 2, 0], constant: -4 } as const;
    const back = sectionFromBcf(
      sectionToBcf(original) ?? { location: [0, 0, 0], direction: [0, 0, 1] },
    );

    close(back?.normal ?? [], [0, 1, 0]);
    expect(back?.constant).toBeCloseTo(-2, 6);
  });

  it('refuses an empty direction', () => {
    expect(sectionToBcf({ normal: [0, 0, 0], constant: 1 })).toBeNull();
    expect(
      sectionFromBcf({ location: [0, 0, 0], direction: [0, 0, 0] }),
    ).toBeNull();
  });
});
