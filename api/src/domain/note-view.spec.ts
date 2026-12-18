import { isNoteView } from './note-view';

const FULL = {
  camera: { position: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0], fov: 60 },
  guids: ['0YvctVUKr0kugbFTf53O9L', '2O2Fr$t4X7Zf8NOew3FNr2'],
  layers: { Architecture: 30, Structure: 100 },
  section: { normal: [0, 1, 0], constant: -2.5 },
  anchor: { page: 2, x: 0.1, y: 0.2, width: 0.3, height: 0.1 },
};

describe('isNoteView (RN-NOT-09)', () => {
  it('accepts a complete view and an empty one', () => {
    expect(isNoteView(FULL)).toBe(true);
    expect(isNoteView({})).toBe(true);
    expect(isNoteView({ guids: [] })).toBe(true);
  });

  it('refuses anything that is not an object, and unknown keys', () => {
    for (const value of [null, 'x', 3, [], { extra: 1 }]) {
      expect(isNoteView(value)).toBe(false);
    }
  });

  it('checks the camera', () => {
    expect(
      isNoteView({ camera: { position: [1, 2], target: [0, 0, 0] } }),
    ).toBe(false);
    expect(
      isNoteView({ camera: { position: [1, 2, NaN], target: [0, 0, 0] } }),
    ).toBe(false);
    expect(
      isNoteView({ camera: { position: [1e9, 0, 0], target: [0, 0, 0] } }),
    ).toBe(false);
    expect(
      isNoteView({
        camera: { position: [0, 0, 0], target: [0, 0, 1], fov: 0 },
      }),
    ).toBe(false);
    expect(
      isNoteView({
        camera: { position: [0, 0, 0], target: [0, 0, 1], fov: 200 },
      }),
    ).toBe(false);
    expect(
      isNoteView({ camera: { position: [0, 0, 0], target: [0, 0, 1], x: 1 } }),
    ).toBe(false);
  });

  it('checks the selected elements', () => {
    expect(isNoteView({ guids: ['has space'] })).toBe(false);
    expect(isNoteView({ guids: [''] })).toBe(false);
    expect(isNoteView({ guids: ['x'.repeat(65)] })).toBe(false);
    expect(isNoteView({ guids: Array.from({ length: 2001 }, () => 'a') })).toBe(
      false,
    );
    expect(isNoteView({ guids: [1] })).toBe(false);
  });

  it('checks the layers, the section and the anchor', () => {
    expect(isNoteView({ layers: { A: 101 } })).toBe(false);
    expect(isNoteView({ layers: { A: -1 } })).toBe(false);
    expect(isNoteView({ layers: { '<b>': 50 } })).toBe(false);
    expect(isNoteView({ section: { normal: [0, 0, 0], constant: 1 } })).toBe(
      false,
    );
    expect(
      isNoteView({ section: { normal: [0, 1, 0], constant: Infinity } }),
    ).toBe(false);
    expect(
      isNoteView({ anchor: { page: 0, x: 0, y: 0, width: 1, height: 1 } }),
    ).toBe(false);
    expect(
      isNoteView({ anchor: { page: 1.5, x: 0, y: 0, width: 1, height: 1 } }),
    ).toBe(false);
    expect(
      isNoteView({ anchor: { page: 1, x: 1.1, y: 0, width: 1, height: 1 } }),
    ).toBe(false);
  });

  it('refuses a view that is too big', () => {
    const layers: Record<string, number> = {};
    for (let index = 0; index < 50; index += 1) {
      layers[`layer-${index}`] = 50;
    }
    const guids = Array.from(
      { length: 2000 },
      (_unused, index) => `G${String(index).padStart(60, '0')}`,
    );
    expect(isNoteView({ guids, layers })).toBe(false);
  });
});
