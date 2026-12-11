import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const source = new URL('./', import.meta.url);
const output = new URL('./dist/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of ['styles.css', 'app.js']) {
  await cp(new URL(file, source), new URL(file, output));
}
await cp(new URL('./assets/', source), new URL('assets/', output), { recursive: true });

// Stamp the CSS/JS links with a content hash so browsers fetch the new files after each build.
const version = createHash('sha256')
  .update(await readFile(new URL('styles.css', source)))
  .update(await readFile(new URL('app.js', source)))
  .digest('hex').slice(0, 10);
const html = (await readFile(new URL('index.html', source), 'utf8'))
  .replace('href="/styles.css"', `href="/styles.css?v=${version}"`)
  .replace('src="/app.js"', `src="/app.js?v=${version}"`);

for (const route of ['', 'th/summary/', 'th/login/', 'th/forgotpassword/']) {
  const directory = new URL(route, output);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('index.html', directory), html);
}
console.log(`Built dist/ (assets version ${version})`);
