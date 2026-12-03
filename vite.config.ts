import {copyFileSync, mkdirSync} from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

// Three.js loads these files by URL at runtime, so Vite cannot discover them
// from the module graph. Copy only the assets used by scene.js.
const copyThreeRuntimeAssets = () => ({
  name: 'copy-three-runtime-assets',
  closeBundle() {
    const runtimeAssets = [
      '3DM/DoricBuilding.glb',
      '3DM/PhotoFrameEmpty.glb',
      'images/textures/whiteSkyBox.jpg',
      'images/textures/inna1.png',
      'images/textures/ScreenMenu.png',
    ];

    runtimeAssets.forEach((asset) => {
      const destination = path.resolve(__dirname, 'docs', asset);
      mkdirSync(path.dirname(destination), {recursive: true});
      copyFileSync(path.resolve(__dirname, asset), destination);
    });
  },
});

export default defineConfig({
  plugins: [copyThreeRuntimeAssets()],
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  build: {
    outDir: 'docs',
  },
});
