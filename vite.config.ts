import { defineConfig } from 'vitest/config';

/** 게임. 서버가 dist/game을 함께 내보낸다. */
export default defineConfig({
  build: { outDir: 'dist/game' },
  test: { include: ['tests/*.test.ts'] },
});
