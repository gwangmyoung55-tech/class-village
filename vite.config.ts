import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';

/** 게임. 한 파일로 묶어 서버 프로그램 안에 넣는다. */
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { outDir: 'dist/game' },
  test: { include: ['tests/*.test.ts'] },
});
