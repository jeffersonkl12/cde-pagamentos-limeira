import { Injectable } from '@nestjs/common';
import { open } from 'node:fs/promises';
import { readSync } from 'node:fs';
import { dirname } from 'node:path';

const CHUNK_BYTES = 1024 * 1024;

/**
 * IFC to `.frag`, the format the reader opens fast (That Open fragments).
 * The IFC is read in blocks, never whole, so a 500 MB model does not need
 * 500 MB for its source (spec phase 7).
 */
@Injectable()
export class IfcConverter {
  async convert(path: string): Promise<Uint8Array> {
    // Loaded here and not at the top: the library and its `three` dependency are ES modules, and only the
    // converter process needs them. The api and the test runner (CommonJS) never load them.
    const { IfcImporter } = await import('@thatopen/fragments');
    const importer = new IfcImporter();
    importer.wasm = {
      path: `${dirname(require.resolve('web-ifc'))}/`,
      absolute: true,
    };
    const handle = await open(path, 'r');
    try {
      const block = new Uint8Array(CHUNK_BYTES);
      return await importer.process({
        readFromCallback: true,
        readCallback: (offset: number): Uint8Array => {
          const read = readSync(handle.fd, block, 0, CHUNK_BYTES, offset);
          return block.slice(0, read);
        },
      });
    } finally {
      await handle.close();
    }
  }
}
