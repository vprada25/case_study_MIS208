import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const config: NextConfig = {
  // The monorepo root, where the shared lockfile lives.
  turbopack: { root: fileURLToPath(new URL('..', import.meta.url)) },
};

export default config;
