// Audio files of the Speaking recordings on disk (ARCHITECTURE §4.1 "Dónde se guarda el audio", §11 row 10).
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const EXTENSIONS = ['webm', 'ogg', 'm4a'];
const FILE_NAME = /^[1-9]\d{0,15}\.(webm|ogg|m4a)$/;

/** The server builds every file name from a numeric id and a known extension; nothing else gets through. */
function assertFileName(fileName) {
  if (typeof fileName !== 'string' || !FILE_NAME.test(fileName)) throw new TypeError(`Invalid recording file name: ${JSON.stringify(fileName)}`);
}

/**
 * @param {{ dir: string }} options
 * @returns {import('../../ports/storage.js').RecordingStorage}
 */
export function createRecordingStorage({ dir }) {
  const pathOf = (fileName) => join(dir, fileName);
  return {
    async save({ id, ext, data }) {
      if (!Number.isSafeInteger(id) || id < 1) throw new TypeError(`Invalid recording id: ${JSON.stringify(id)}`);
      if (!EXTENSIONS.includes(ext)) throw new TypeError(`Invalid recording extension: ${JSON.stringify(ext)}`);
      const fileName = `${id}.${ext}`;
      await mkdir(dir, { recursive: true });
      const temporary = pathOf(`${fileName}.tmp-${process.pid}-${Date.now()}`);
      try {
        await writeFile(temporary, data);
        await rename(temporary, pathOf(fileName));
      } catch (error) {
        await rm(temporary, { force: true });
        throw error;
      }
      return { fileName, sizeBytes: data.length };
    },

    async stat(fileName) {
      if (typeof fileName !== 'string' || !FILE_NAME.test(fileName)) return null;
      try {
        const info = await stat(pathOf(fileName));
        return info.isFile() ? { size: info.size } : null;
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },

    createReadStream(fileName, range) {
      assertFileName(fileName);
      return createReadStream(pathOf(fileName), range ? { start: range.start, end: range.end } : undefined);
    },

    async remove(fileName) {
      assertFileName(fileName);
      if (existsSync(pathOf(fileName))) await rm(pathOf(fileName), { force: true });
    },
  };
}
