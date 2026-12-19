/** The page runs the same source files as the command line, so a build is only a copy. */
import { cp, rm } from 'node:fs/promises';

await rm('dist', { recursive: true, force: true });
await cp('site', 'dist', { recursive: true });
for (const folder of ['src', 'examples']) await cp(folder, `dist/${folder}`, { recursive: true });
console.log('Built dist/');
