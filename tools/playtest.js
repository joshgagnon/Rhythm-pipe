// Makes a copy of the game for testers, frozen while work goes on here:
//   node tools/playtest.js 1
// Without the tuning tools, with its own saves, and marked with a number so feedback says which one it is about.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

// The form that collects stats: its "pre-filled link", saved in tools/collector.txt. Without it, copies send nothing.
function collector() {
  const link = process.env.COLLECTOR ?? (existsSync('tools/collector.txt') ? readFileSync('tools/collector.txt', 'utf8').trim() : '');
  if (!link) return '';
  const url = new URL(link), field = [...url.searchParams.keys()].find((key) => /^entry\.\d+$/.test(key));
  if (!field || !url.pathname.endsWith('/viewform') || !['docs.google.com', 'localhost'].includes(url.hostname)) throw new Error('That is not a pre-filled Google Forms link');
  return `${url.origin}${url.pathname.replace(/viewform$/, 'formResponse')} ${field}`;
}

const number = Number(process.argv[2]);
if (!Number.isInteger(number) || number < 1) throw new Error('Which playtest? For example: node tools/playtest.js 1');
if (execSync('git status --porcelain src index.html style.css', { encoding: 'utf8' })) throw new Error('Commit first, so the copy matches a commit');
const commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim(), out = 'export/playtest';
const files = `${out}/${commit}`; // a new folder each time, so browsers never mix an old copy with a new one
rmSync(out, { recursive: true, force: true });
mkdirSync(files, { recursive: true });
for (const file of ['src', 'style.css']) cpSync(file, `${files}/${file}`, { recursive: true });
writeFileSync(`${out}/.nojekyll`, ''); // GitHub Pages: serve the files as they are
const page = readFileSync('index.html', 'utf8').replace('<html lang="en">', `<html lang="en" data-playtest="Playtest ${number}, ${commit}" data-collector="${collector()}">`).replace(', with a tuning panel for the physics', '')
  .replace('href="style.css"', `href="${commit}/style.css"`).replace('src="src/main.js"', `src="${commit}/src/main.js"`);
if (!page.includes('data-playtest') || !page.includes(`${commit}/style.css`) || !page.includes(`${commit}/src/main.js`)) throw new Error('index.html has changed, so the copy could not be marked');
writeFileSync(`${out}/index.html`, page);
console.log(`Playtest ${number} (${commit}) is in ${out}, ${collector() ? 'and sends stats' : 'and sends no stats: there is no tools/collector.txt'}`);
