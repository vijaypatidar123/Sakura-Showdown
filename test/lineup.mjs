// Render the actual idle rigs at a single scale for side-by-side art review.
import { withBrowser, offline, logPage } from './browser-kit.mjs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const code = execFileSync('node_modules/.bin/esbuild', ['--bundle', '--minify', '--loader=js'], {
  encoding: 'utf8',
  maxBuffer: 4e6,
  input: `
  import * as T from 'three'
  import {makeFighter} from './src/fighters.js'
  import {cast} from './src/data.js'
  document.body.innerHTML='<main id="cast"></main>'
  const gallery=document.querySelector('#cast')
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
  renderer.setSize(860,1052,false)
  const cam=new T.OrthographicCamera(-1.35,1.35,1.65,-1.65,.1,100)
  cam.position.set(0,1.48,8)
  cam.lookAt(0,1.44,0)
  const scene=new T.Scene()
  for (const f of cast){
   const actor=makeFighter(f.id,0)
   scene.add(actor.root)
   actor.root.rotation.y=[.91,.85,.96,.89,.88,.84][f.id]
   for(let i=0;i<=36;i++)actor.pose({action:'idle',progress:0,clock:0,energy:0,fx:0,fz:1},i/60,1/60)
   renderer.render(scene,cam)
   const panel=document.createElement('article')
   panel.style.setProperty('--accent',f.color)
   const body=document.createElement('img')
   body.src=renderer.domElement.toDataURL()
   panel.innerHTML='<header>'+f.name+'<small>'+f.weapon+'</small></header>'
   panel.append(body)
   gallery.append(panel)
   scene.remove(actor.root)
   actor.dispose()
  }
  renderer.dispose()
 `,
});
await withBrowser(async (b) => {
  const p = await b.newPage({ viewport: { width: 1290, height: 1052 }, deviceScaleFactor: 1.5 });
  const errors = [];
  logPage(p, errors);
  await p.goto(offline);
  await p.locator('[data-act=cpu]').waitFor();
  await p.addStyleTag({
    content: `
 #cast{display:grid;grid-template-columns:repeat(3,1fr);height:100%;background:#242135;gap:1px}
 article{position:relative;overflow:hidden;background:linear-gradient(0deg,#101023 0%,#10102300 26%),radial-gradient(ellipse at 50% 73%,color-mix(in srgb,var(--accent) 39%, #13182c),#0a0c1b 97%)}
 article:before{content:"";position:absolute;inset:19% 9% auto;border-radius:50%;aspect-ratio:1;border:1px solid color-mix(in srgb,var(--accent) 46%,transparent);box-shadow:0 0 0 6px #ffffff06,inset 0 0 85px #ffffff09}
 article:after{content:"";position:absolute;bottom:4.8%;left:10%;right:10%;height:6%;background:radial-gradient(ellipse,#030518cf,transparent 65%)}
 article img{width:100%;position:absolute;left:0;bottom:0;z-index:1}
 header{position:absolute;left:6%;top:5%;font:40px/1 Title;text-transform:uppercase;letter-spacing:.02em}
 article:nth-child(4) header,article:nth-child(5) header{left:auto;right:6%;text-align:right}small{display:block;font:17px Caps;color:var(--accent);letter-spacing:.04em}
 `,
  });
  await p.addScriptTag({ content: code });
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  assert.equal(await p.locator('article').count(), 6);
  await p.screenshot({ path: 'docs/review/lineup.jpg', quality: 95 });
  await p.screenshot({ path: '.qa/lineup.jpg', quality: 86, scale: 'css' });
  assert.deepEqual(errors, []);
  await p.close();
}, 'webkit');
