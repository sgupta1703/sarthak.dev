import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The 3D desk is lazy-loaded, so in dev its dependencies would otherwise be
  // discovered (and re-optimized) only after the page has loaded.
  optimizeDeps: {
    include: [
      'three', '@react-three/fiber', '@react-three/drei', '@react-three/postprocessing', 'postprocessing',
      'zustand', 'maath', 'detect-gpu', '@react-three/rapier',
      'three/examples/jsm/lights/RectAreaLightUniformsLib.js', 'three/examples/jsm/utils/BufferGeometryUtils.js',
      'three/examples/jsm/geometries/RoundedBoxGeometry.js',
    ],
  },
})
