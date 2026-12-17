import fs from 'node:fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SAFARI_UNSAFE_EMAIL_LOOKBEHIND =
  '/(?<=^|\\s|\\p{P}|\\p{S})([-\\.\\w+]+)@([-\\w]+(?:\\.[-\\w]+)+)/gu';
const SAFARI_SAFE_EMAIL_REGEX =
  '/([-\\.\\w+]+)@([-\\w]+(?:\\.[-\\w]+)+)/gu';

function patchSafariRegexLookbehinds(code: string): string {
  if (!code.includes('(?<=^|\\s|\\p{P}|\\p{S})')) return code;
  return code.split(SAFARI_UNSAFE_EMAIL_LOOKBEHIND).join(SAFARI_SAFE_EMAIL_REGEX);
}

function iosSafariRegexCompatPlugin() {
  return {
    name: 'ios-safari-regex-compat',
    enforce: 'pre' as const,
    transform(code: string, id: string) {
      if (id.includes('mdast-util-gfm-autolink-literal') && code.includes('(?<=')) {
        return { code: patchSafariRegexLookbehinds(code), map: null };
      }
      return null;
    },
  };
}

export default defineConfig(({ mode }) => {
    loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        hmr: false,
      },
      plugins: [
        iosSafariRegexCompatPlugin(),
        react(),
        tailwindcss(),
      ],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, './src'),
        },
        dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
      },
      build: {
        rollupOptions: {
          output: {
            manualChunks(id) {
              if (!id.includes('node_modules')) return undefined;
              if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/scheduler/')) {
                return 'vendor-react';
              }
              if (id.includes('/motion/') || id.includes('/framer-motion/')) {
                return 'vendor-motion';
              }
              if (id.includes('/lucide-react/')) {
                return 'vendor-icons';
              }
              if (id.includes('/firebase/') || id.includes('/@firebase/')) {
                return 'vendor-firebase';
              }
              if (id.includes('/three/')) {
                return 'vendor-three';
              }
              if (id.includes('/recharts/') || id.includes('/d3-') || id.includes('/react-redux/') || id.includes('/use-sync-external-store/')) {
                return 'vendor-charts';
              }
              if (
                id.includes('/docx/') ||
                id.includes('/pptxgenjs/') ||
                id.includes('/jspdf/') ||
                id.includes('/jszip/')
              ) {
                return 'vendor-docs';
              }
              if (
                id.includes('/react-markdown/') ||
                id.includes('/remark-') ||
                id.includes('/rehype-') ||
                id.includes('/unified/') ||
                id.includes('/mdast-') ||
                id.includes('/hast-') ||
                id.includes('/micromark')
              ) {
                return 'vendor-markdown';
              }
              if (id.includes('/katex/')) {
                return 'vendor-katex';
              }
              return undefined;
            },
          },
        },
      },
      optimizeDeps: {
        include: [
          'react',
          'react-dom',
          'react-dom/client',
          'react/jsx-runtime',
          'react/jsx-dev-runtime',
          '@dnd-kit/core',
          '@dnd-kit/sortable',
          '@dnd-kit/utilities',
          'motion/react',
          'lucide-react',
          'react-markdown',
          'remark-gfm',
          'react-syntax-highlighter',
          'react-syntax-highlighter/dist/esm/styles/prism',
          'cannon-es',
          'd3',
          'docx',
          'firebase/app',
          'firebase/auth',
          'fuse.js',
          'JSCPP',
          'jspdf',
          'jszip',
          'mermaid',
          'pptxgenjs',
          'recharts',
          'three',
          'three/examples/jsm/controls/OrbitControls.js',
          'three/examples/jsm/environments/RoomEnvironment.js',
          'three/examples/jsm/exporters/GLTFExporter.js',
          'three/examples/jsm/exporters/OBJExporter.js',
          'three/examples/jsm/loaders/GLTFLoader.js',
          'three/examples/jsm/loaders/MTLLoader.js',
          'three/examples/jsm/loaders/OBJLoader.js',
        ],
        esbuildOptions: {
          plugins: [
            {
              name: 'esbuild-ios-safari-regex-compat',
              setup(build) {
                build.onLoad({ filter: /mdast-util-gfm-autolink-literal[\\/]lib[\\/]index\.js$/ }, async (args) => {
                  const source = await fs.promises.readFile(args.path, 'utf8');
                  return {
                    contents: patchSafariRegexLookbehinds(source),
                    loader: 'js',
                  };
                });
              },
            },
          ],
        },
      },
    };
});
