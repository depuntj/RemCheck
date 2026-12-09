import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { defineConfig, type TestProjectInlineConfiguration } from 'vitest/config';

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const backend = (
  name: string,
  include: string,
  extra: object = {},
): TestProjectInlineConfiguration => ({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    alias: {
      '@remcheck/contracts': fromRoot('./backend/libs/contracts/src/index.ts'),
      '@remcheck/common': fromRoot('./backend/libs/common/src/index.ts'),
    },
  },
  test: {
    name,
    include: [include],
    environment: 'node',
    setupFiles: [fromRoot('./backend/test/setup-env.ts')],
    ...extra,
  },
});

export default defineConfig({
  test: {
    projects: [
      'frontend/vite.config.ts',
      backend('unit', 'backend/**/src/**/*.spec.ts'),
      backend('int', 'backend/**/test/**/*.int-spec.ts', {
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 60_000,
      }),
      backend('e2e', 'backend/test/**/*.e2e-spec.ts', {
        fileParallelism: false,
        testTimeout: 60_000,
        hookTimeout: 120_000,
      }),
    ],
  },
});
