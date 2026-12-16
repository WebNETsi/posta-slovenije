import { defineConfig } from 'tsup'

const external = ['payload', '@payloadcms/ui', 'react', 'react-dom', 'react/jsx-runtime', 'pdf-lib']

export default defineConfig([
  {
    entry: { index: 'src/index.ts', 'payload/index': 'src/payload/index.ts' },
    format: ['esm'],
    target: 'node20',
    dts: true,
    clean: false,
    sourcemap: false,
    splitting: true,
    external,
  },
  {
    // The admin panel: a client component, kept in its own file so the directive survives.
    entry: { 'payload/client': 'src/payload/client.tsx' },
    format: ['esm'],
    target: 'es2022',
    dts: true,
    clean: false,
    splitting: false,
    external,
    banner: { js: "'use client';" },
  },
  {
    entry: { cli: 'src/cli/index.ts' },
    format: ['esm'],
    target: 'node20',
    dts: false,
    clean: false,
    splitting: false,
    external,
    banner: { js: '#!/usr/bin/env node' },
  },
])
