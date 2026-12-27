import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  test: { include: ['tests/unit/**/*.test.ts'] },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
      },
    },
  },
})
