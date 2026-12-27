import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** 선생님·운영자 화면. 게임과 따로 묶어 서버 프로그램 안에 넣는다. */
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { outDir: 'dist/staff', rollupOptions: { input: 'staff.html' } },
});
