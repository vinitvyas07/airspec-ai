import { defineConfig } from 'vite'

// Relative assets support repository Pages paths and a user's personal Pages root.
export default defineConfig({ base: './', build: { outDir: 'dist' } })
