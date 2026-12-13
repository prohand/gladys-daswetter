// -----------------------------------------------------------------------------
// Small persistent cache under /data, the only writable volume of the
// container (the rootfs is read-only).
//
// It keeps what costs the most quota to learn again after a restart: the
// resolved location (the free plan allows 20 searches a day and 10 locations
// a month) and the texts of the weather symbols. Never the API key: it stays
// in the Gladys configuration.
//
// Writing is best effort: a cache that cannot be written only costs requests,
// it never stops the integration.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'store' });

export const DEFAULT_DATA_DIR = '/data';
const FILE_NAME = 'daswetter-cache.json';

/**
 * A JSON store kept in memory and mirrored to `<dataDir>/daswetter-cache.json`.
 * `dataDir: null` keeps it in memory only (tests).
 */
export function createStore(dataDir = process.env.DATA_DIR || DEFAULT_DATA_DIR) {
  let state = {};
  let loaded = false;
  const file = dataDir ? join(dataDir, FILE_NAME) : null;

  async function load() {
    if (loaded) {
      return;
    }
    loaded = true;
    if (!file) {
      return;
    }
    try {
      state = JSON.parse(await readFile(file, 'utf8')) ?? {};
    } catch (err) {
      if (err.code !== 'ENOENT') {
        logger.warn(`Cache ${file} unreadable, starting empty: ${err.message}`);
      }
      state = {};
    }
  }

  async function save() {
    if (!file) {
      return;
    }
    try {
      await mkdir(dataDir, { recursive: true });
      // Write then rename: a crash mid-write never leaves a truncated cache.
      await writeFile(`${file}.tmp`, JSON.stringify(state));
      await rename(`${file}.tmp`, file);
    } catch (err) {
      logger.warn(`Cache ${file} not written: ${err.message}`);
    }
  }

  return {
    async get(key) {
      await load();
      return state[key];
    },
    async set(key, value) {
      await load();
      state[key] = value;
      await save();
    },
  };
}
