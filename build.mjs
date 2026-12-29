import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const read = (f) => fs.readFileSync(f, 'utf8');
const tmp = fs.mkdtempSync('.build-');
const out = (n, b) => fs.writeFileSync(tmp + '/' + n, b);
const files = Object.fromEntries(
  fs
    .readdirSync('assets')
    .filter((n) => n.endsWith('.webp'))
    .map((n) => [n, 'assets/' + n]),
);
Object.assign(files, {
  'display.woff2':
    'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-900-italic.woff2',
  'type.woff2':
    'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2',
  'regular.woff2': 'node_modules/@fontsource/barlow/files/barlow-latin-600-normal.woff2',
});
const licenses = ['three', '@fontsource/barlow', '@fontsource/barlow-condensed']
  .map((m) => m + '\n' + read('node_modules/' + m + '/LICENSE'))
  .join('\n');
const style = read('src/style.css') + '\n' + read('src/touch.css');
const base = read('src/index.html');
function bundle(hosted) {
  return execFileSync(
    'node_modules/.bin/esbuild',
    [
      'src/main.js',
      '--bundle',
      '--target=es2020',
      '--minify',
      '--legal-comments=none',
      '--define:HOSTED=' + hosted,
      '--log-level=warning',
    ],
    { encoding: 'utf8', maxBuffer: 8e6 },
  );
}
fs.mkdirSync('release', { recursive: true });
try {
  let css = style;
  for (const [name, src] of Object.entries(files)) {
    let b = fs.readFileSync(src);
    out(name, b);
    assert(css.includes('url(' + name + ')'), name);
    css = css.replaceAll(
      'url(' + name + ')',
      'url(data:' +
        (name.endsWith('webp') ? 'image/webp' : 'font/woff2') +
        ';base64,' +
        b.toString('base64') +
        ')',
    );
  }
  const sdk = '<script src="https://www.youtube.com/game_api/v1"></script>';
  out('index.html', base.replace('<!--sdk-->', sdk));
  out('game.js', bundle(true));
  out('style.css', style);
  out('licenses.txt', licenses);
  const bloom = Array.from(
    { length: 5 },
    (_, i) =>
      '<path transform="rotate(' +
      i * 72 +
      ' 33 33)" d="M33 28 Q16 16 27 3 L33 8 L39 3 Q50 16 33 28Z"/>',
  ).join('');
  const icon =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 66 66" fill="#ff7399"><rect fill="#0c1126" width="66" height="66" rx="16"/>' +
    bloom +
    '<circle cx="33" cy="33" r="4" fill="#ffc456"/></svg>';
  const html = base
    .replace(
      '<!--sdk-->',
      '<link rel="icon" href="data:image/svg+xml,' + encodeURIComponent(icon) + '">',
    )
    .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
    .replace(
      '<script src="game.js"></script>',
      () => '<script>' + bundle(false).replace(/<\/script/gi, '<\\/script') + '</script>',
    );
  out('offline.html', html + '\n<!--' + licenses.replaceAll('--', '- -') + '-->');
  const list = fs
    .readdirSync(tmp)
    .filter((file) => file !== 'offline.html')
    .sort();
  // Keep identical portal packages byte reproducible, including ZIP timestamps.
  for (const file of list) fs.utimesSync(tmp + '/' + file, 946684800, 946684800);
  execFileSync('zip', ['-Xq', 'release.zip', ...list], {
    cwd: tmp,
    env: { ...process.env, TZ: 'UTC' },
  });
  const zip = 'release/Sakura-Showdown-Playables.zip';
  execFileSync('unzip', ['-tq', tmp + '/release.zip']);
  fs.renameSync(tmp + '/release.zip', zip);
  fs.renameSync(tmp + '/offline.html', 'release/Sakura-Showdown.html');
  console.log(list.length, 'files,', fs.statSync(zip).size, 'bytes zipped');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
