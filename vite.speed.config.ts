import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** 크롬북 속도 시험. 인터넷 없이 여는 파일 하나로 묶는다. */
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { outDir: 'dist/speed', rollupOptions: { input: 'speed.html' } },
});
