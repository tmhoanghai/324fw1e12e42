import { WorkspaceFile } from '../types';

export function detectWorkspaceLanguages(files: WorkspaceFile[]): string[] {
  const langs = new Set<string>();
  for (const f of files) {
    const ext = (f.path.split('.').pop() || '').toLowerCase();
    if (ext === 'tsx' || ext === 'ts') langs.add('TypeScript');
    else if (ext === 'jsx' || ext === 'js' || ext === 'mjs') langs.add('JavaScript');
    else if (ext === 'vue') langs.add('Vue');
    else if (ext === 'svelte') langs.add('Svelte');
    else if (ext === 'html' || ext === 'htm') langs.add('HTML');
    else if (ext === 'css' || ext === 'scss') langs.add('CSS');
    else if (ext === 'py') langs.add('Python');
    else if (ext === 'json') langs.add('JSON');
    else if (ext === 'sql') langs.add('SQL');
    else if (ext === 'go') langs.add('Go');
    else if (ext === 'rs') langs.add('Rust');
    else if (ext === 'cpp' || ext === 'cc' || ext === 'cxx' || ext === 'c' || ext === 'h' || ext === 'hpp') langs.add('C/C++');
    else if (ext === 'java') langs.add('Java');
    else if (ext === 'kt' || ext === 'kts') langs.add('Kotlin');
    else if (ext === 'gradle') langs.add('Gradle');
    else if (ext === 'frag' || ext === 'vert' || ext === 'glsl') langs.add('GLSL');
    else if (ext === 'bf' || ext === 'b') langs.add('Brainfuck');
    else if (ext === 'md') langs.add('Markdown');
    else if (ext === 'php') langs.add('PHP');
  }
  return Array.from(langs);
}
