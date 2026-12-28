import {readFBX,fileKey} from './fbx.js';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
globalThis.window=globalThis;
const dir=process.argv[2] ?? 'FBX-check';
const bytes=async name=>new Uint8Array(await readFile(join(dir,name))).buffer;
const red=await bytes('Fire Red.png'),blue=await bytes('Ocean Blue.png');
const files=new Map([['ocean blue.png',new File([blue],'ocean blue.PNG')],['fire red.png',new File([red],'FIRE RED.png')]]);
const decode=async blob=>({bytes:await blob.arrayBuffer()});
const ext=await bytes('external.fbx');
function maps(result){
 const list=[];
 result.model.traverse(o=>{if(o.isMesh)for(let m of [o.material].flat())list.push(m.map?.image?.bytes)});
 return list
}
for(const [file,textures] of [['embedded.fbx',new Map()],['external.fbx',files]]){
 const result=await readFBX(await bytes(file),textures,new Map(),decode);
 console.log(file,result.loaded,result.details,result.missing,result.failed);
 assert.equal(result.loaded,2);
 assert.deepEqual(result.unused,[]);
 const data=maps(result);
 assert.equal(data.length,2);
 data.forEach((v,i)=>assert.deepEqual(v,/Fire Red/.test(result.details[i].original)||result.details[i].name==='Fire Red'?red:blue));
}
const missing=await readFBX(ext,new Map([['ocean blue.png',files.get('ocean blue.png')]]),new Map(),decode);
assert.deepEqual(missing.missing,['Fire Red.png']);
assert.equal(missing.loaded,1);
assert.ok(maps(missing).includes(undefined));
const manual=await readFBX(await bytes('plain.fbx'),files,new Map([[0,fileKey('FIRE RED.PNG')]]),decode);
assert.deepEqual(maps(manual)[0],red);
assert.deepEqual(manual.unused,['ocean blue.png']);
const replaced=await readFBX(await bytes('embedded.fbx'),files,new Map([[0,'fire red.png']]),decode);
assert.ok(maps(replaced).every(v=>Buffer.from(v).equals(Buffer.from(red))));
const error=await readFBX(ext,files,new Map(),async()=>{throw Error('Invalid image')});
assert.equal(error.failed.length,2);
assert.equal(error.loaded,0);
console.log('Missing image, manual assignment and unreadable texture checks passed');
