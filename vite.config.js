import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  optimizeDeps: {
    exclude: ['webgpu-video-upscaler']
  },
  worker: {
    format: 'es'
  }
});