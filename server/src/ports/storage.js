/**
 * Port RecordingStorage (adapters.storage).
 * Audio files on disk (async).
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} RecordingStorage
 * @property {Function} save `save(r: {id: number, ext: 'webm' | 'ogg' | 'm4a', data: Buffer}): Promise<{fileName: string, sizeBytes: number}>`
 * @property {Function} stat `stat(fileName: string): Promise<{size: number} | null>`
 * @property {Function} createReadStream `createReadStream(fileName: string, range?: {start: number, end: number}): ReadableStream`
 * @property {Function} remove `remove(fileName: string): Promise<void>` - no error if missing
 */

/** Method names every implementation of RecordingStorage must provide. */
export const recordingStorageMethods = ["save","stat","createReadStream","remove"];
