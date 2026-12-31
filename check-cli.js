// Integration check for the local CLI and the built website, without a network connection.
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {STLExporter} from 'three/addons/exporters/STLExporter.js';
import {OBJExporter} from 'three/addons/exporters/OBJExporter.js';
import {launchBrowser} from './headless.js';

const root=await mkdtemp(join(tmpdir(),'spritecooker-'));
const input=join(root,'models'),out=join(root,'icons'),nested=join(input,'nested');
const config=join(root,'angles.json');
const run=(...args)=>promisify(execFile)(process.execPath,['cli.js',input,'-r','--out',out,'--sizes','32,96','--config',config,...args]);
globalThis.FileReader=class {
 async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
};

async function check(){
  await mkdir(nested,{recursive:true});
  const mesh=new T.Mesh(new T.IcosahedronGeometry(1),new T.MeshStandardMaterial({color:0x26bbad,flatShading:true}));
  mesh.scale.set(0.7,1,0.82);
  mesh.updateMatrixWorld(true);
  const model=join(input,'gem.glb');
  await writeFile(model,new Uint8Array(await new GLTFExporter().parseAsync(mesh,{binary:true})));
  await writeFile(join(nested,'metal.stl'),new Uint8Array(new STLExporter().parse(mesh,{binary:true}).buffer));
  await writeFile(join(nested,'jewel.obj'),new OBJExporter().parse(mesh));
  await writeFile(join(input,'bad.glb'),'not a model');
  await writeFile(config,JSON.stringify({'nested/jewel.obj':{roll:-45,style:'smooth',background:'e5a450',outline:'none'}}));
  await assert.rejects(run(),error=>{
    assert.equal(error.code,1);
    assert.match(error.stderr,/bad\.glb/);
    assert.match(error.stdout,/6 PNGs written, 0 skipped, 1 models failed/);
    return true;
  });
  assert.equal((await readdir(join(out,'nested'))).length,4);
  const golden=await readFile(join(out,'gem-96.png'));
  assert.equal(golden.readUInt32BE(16),96);
  assert.equal(golden.readUInt32BE(20),96);
  await rm(join(input,'bad.glb'));
  const skipped=await run('--yaw','-20');
  assert.match(skipped.stdout,/6 skipped/);
  assert.deepEqual(await readFile(join(out,'gem-96.png')),golden);

  await assert.rejects(run('--outline-width','1.5'),e=>/whole number/.test(e.stderr));
  const thick=await run('--overwrite','--outline-width','3');
  assert.match(thick.stdout,/6 PNGs written/);
  const outlined=await readFile(join(out,'gem-96.png'));
  assert.ok(!outlined.equals(golden),'Wider outlines should change the image');
  const browser=await launchBrowser();
  try{
    const page=await browser.newPage({offline:true});
    await page.goto(pathToFileURL(join(process.cwd(),'dist','index.html')).href);
    await page.setInputFiles('#file',model);
    async function exported(){
      const download=page.waitForEvent('download',{timeout:15000});
      await page.click('#download',{timeout:15000});
      return readFile(await (await download).path());
    }
    assert.ok((await exported()).equals(golden),'Default CLI and website exports differ');
    await page.locator('#outlineWidth').press('Home');
    await page.locator('#outlineWidth').press('ArrowRight');
    await page.locator('#outlineWidth').press('ArrowRight');
    assert.ok((await exported()).equals(outlined),'3 px CLI and website exports differ');
    await page.uncheck('#outline');
    await page.locator('#stroke').waitFor({state:'hidden',timeout:3000});
    await page.check('#outline');
    assert.equal(await page.inputValue('#outlineWidth'),'3');
    await page.click('#reset');
    assert.equal(await page.inputValue('#outlineWidth'),'1');
    assert.ok((await exported()).equals(golden),'Reset should restore the 1 px outline');
    console.log('CLI and website exports match at 1 and 3 px. Toggle and reset passed.');
  }finally{await browser.close()}
  const repeat=await run('--overwrite','--pitch','-30','--light','cool');
  assert.match(repeat.stdout,/6 PNGs written, 0 skipped, 0 models failed/);
  assert.ok(!(await readFile(join(out,'gem-96.png'))).equals(golden));
  console.log('Mixed GLB, OBJ, STL, recursion, error recovery, skip and overwrite passed.');
}
try{await check()}finally{await rm(root,{recursive:true,force:true})}
