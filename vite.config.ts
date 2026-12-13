import { defineConfig } from 'vite'

export default defineConfig({
  base:'./',
  build:{
    // The game loads the entire campus up front. Keep the Three.js renderer
    // cacheable between updates to gameplay and scenery.
    rolldownOptions:{
      output:{codeSplitting:{groups:[{name:'three',test:/node_modules[\\/]three[\\/]/}]}},
    },
    chunkSizeWarningLimit:640,
  },
})
