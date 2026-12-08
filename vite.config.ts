import { alphaTab } from '@coderline/alphatab-vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // The alphaTab plugin sets up its audio worker and copies its music font and guitar
  // soundfont into public/font and public/soundfont.
  plugins: [react(), alphaTab()],
})
