#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {existsSync} from 'node:fs';
import {readdir,readFile,stat,mkdir,writeFile,rename,unlink} from 'node:fs/promises';
import {basename,dirname,extname,join,relative,resolve,sep} from 'node:path';
import {randomUUID} from 'node:crypto';
import {defaults,lights,sizes,maxOutlineWidth} from './renderer.js';
import {fileKey,imagePattern} from './fbx.js';
import {startStudio} from './headless.js';

const help = [
 'SpriteCooker · model to PNG',
 'Usage: node cli.js <file-or-folder> [options]',
 '',
 '  -o, --out DIR            Output folder (default: icons next to the input models)',
 '  -r, --recursive          Include subfolders and mirror their structure',
 '  -s, --sizes LIST         Comma-separated pixels: '+sizes.join(',')+' (default: 96)',
 '      --style NAME         pixel or smooth',
 '      --light NAME         studio, warm or cool',
 '      --pitch DEG          X rotation, -180 to 180',
 '      --yaw DEG            Y rotation, -180 to 180',
 '      --roll DEG           Z rotation, -180 to 180',
 '      --zoom PERCENT       20 to 300 (default: 100)',
 '      --outline COLOR      Hex RRGGBB or none (default: 18122c)',
 '      --outline-width PX   Whole pixels from 1 to '+maxOutlineWidth+' (default: '+defaults.outlineWidth+')',
 '      --background COLOR   Hex RRGGBB or transparent (default)',
 '      --textures DIR       Extra folder for FBX textures',
 '      --config FILE        JSON overrides by relative model path (see README)',
 '      --overwrite          Replace existing PNGs',
 '      --browser FILE       Path to an installed Edge, Chrome or Chromium',
 '  -h, --help               Show usage',
 '',
 'Example: node cli.js ./models -r -s 32,64,96 --yaw 25 --pitch 12 -o ./renders'
].join('\n');

const supported = /\.(glb|gltf|obj|stl|fbx)$/i;
const string = {type:'string'};
const flags = {
  out:{...string,short:'o'},sizes:{...string,short:'s'},recursive:{type:'boolean',short:'r'},
  help:{type:'boolean',short:'h'},overwrite:{type:'boolean'},
  config:string,textures:string,browser:string,style:string,light:string,
  pitch:string,yaw:string,roll:string,zoom:string,outline:string,'outline-width':string,background:string
};
function check(ok,msg){ if(!ok)throw Error(msg); }
function settings(values,label){
  check(values && typeof values==='object' && !Array.isArray(values),label+' must be an object');
  const result={};
  for(let [key,v] of Object.entries(values)){
    const invalid='Invalid '+label+' '+key+' ('+v+')';
    if(key==='outline-width'||key==='outlineWidth'){
      check(['number','string'].includes(typeof v) && Number.isInteger(+v) && +v>=1 && +v<=maxOutlineWidth,
        invalid+'. Expected a whole number from 1 to '+maxOutlineWidth+' pixels.');
      result.outlineWidth=+v;
      continue;
    }
    if(['pitch','yaw','roll','zoom'].includes(key)){
      const [min,max]=key==='zoom'?[20,300]:[-180,180];
      check(['number','string'].includes(typeof v) && String(v).trim() && Number.isInteger(+v) && +v>=min && +v<=max,invalid);
      v=+v;
    }else if(key==='outline'||key==='background'){
      if(v===(key==='outline'?'none':'transparent') || v===null)v=null;
      else {
        check(typeof v==='string' && /^#?[a-f0-9]{6}$/i.test(v),invalid);
        v='#'+v.replace(/^#/,'');
      }
    }else if(key==='light')check(lights.includes(v),invalid);
    else if(key==='style')check(['pixel','smooth'].includes(v),invalid);
    else if(key==='maps'){
      check(v && typeof v==='object' && !Array.isArray(v),invalid);
      for(const [slot,name] of Object.entries(v)){
        check(/^(0|[1-9]\d*)$/.test(slot) && typeof name==='string' && imagePattern.test(name) && !/[\\/]/.test(name),invalid);
      }
    }else throw Error('Unknown '+label+' option: '+key);
    result[key]=v;
  }
  return result;
}

async function scan(dir,recursive,out,found=[]){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,entry.name);
    if(entry.isFile() && supported.test(entry.name))found.push(path);
    else if(recursive && entry.isDirectory() && path!==out && entry.name!=='node_modules' && !entry.name.startsWith('.')){
      await scan(path,true,out,found);
    }
  }
  return found;
}

async function textures(model,extra){
  if(!/\.fbx$/i.test(model))return [];
  const parent=dirname(model);
  const folders=[join(parent,basename(model,extname(model))+'.fbm'),parent,join(parent,'textures'),extra];
  const files=new Map();
  for(const folder of new Set(folders.filter(Boolean))){
    if(!existsSync(folder))continue;
    const seen=new Set();
    for(const entry of await readdir(folder,{withFileTypes:true})){
      if(!entry.isFile()||!imagePattern.test(entry.name))continue;
      const key=fileKey(entry.name);
      check(!seen.has(key),'Ambiguous texture in '+folder+': '+entry.name);
      seen.add(key);
      if(!files.has(key))files.set(key,join(folder,entry.name));
    }
  }
  return [...files.values()];
}

async function save(path,data,overwrite){
  await mkdir(dirname(path),{recursive:true});
  if(!overwrite)return writeFile(path,data,{flag:'wx'});
  const tmp=path+'.'+randomUUID()+'.tmp';
  await writeFile(tmp,data,{flag:'wx'});
  try { await rename(tmp,path); }
  catch(e){await unlink(tmp).catch(()=>{});throw e}
}

async function run(){
  // Node's parser otherwise treats a negative angle as another flag.
  const args=process.argv.slice(2);
  for(let i=0;i<args.length && args[i]!=='--';i++){
    if(/^--(pitch|yaw|roll)$/.test(args[i]) && /^-\d+$/.test(args[i+1]))args[i]+='='+args.splice(i+1,1)[0];
  }
  const {values,positionals}=parseArgs({args,options:flags,allowPositionals:true});
  if(values.help){console.log(help);return}
  check(positionals.length===1,'Specify a single model or folder. See --help.');
  const {out,recursive,sizes:list,config,textures:extra,overwrite,browser,...options}=values;
  const input=resolve(positionals[0]),isDir=(await stat(input)).isDirectory();
  const base=isDir?input:dirname(input),dest=out?resolve(out):join(base,'icons');
  if(extra)check((await stat(extra)).isDirectory(),'--textures must name a folder');
  const requested=[...new Set((list??String(defaults.size)).split(',').map(Number))];
  check(requested.every(n=>sizes.includes(n)),'Choose sizes from '+sizes.join(', '));
  const models=isDir?(await scan(base,recursive,dest)).sort():supported.test(input)?[input]:[];
  check(models.length,'No supported model files found. Use -r for subfolders.');
  const presets=config?JSON.parse((await readFile(config,'utf8')).replace(/^\uFEFF/,'')):{};
  check(presets && typeof presets==='object'&&!Array.isArray(presets),'Expected a JSON object keyed by model path');
  const common=settings(options,'command-line');
  const outputs=new Set(), jobs=[];
  let skipped=0,written=0,failed=0;
  for(const model of models){
    const name=relative(base,model).split(sep).join('/');
    const override=Object.hasOwn(presets,name)?settings(presets[name],name):{};
    const {maps={},...options}={...common,...override};
    check(!Object.keys(maps).length || /\.fbx$/i.test(model),'Texture overrides require FBX: '+name);
    const targets=[];
    for(const size of requested){
      const path=join(dest,name.slice(0,-extname(name).length)+'-'+size+'.png');
      const key=fileKey(path);
      check(!outputs.has(key),'Two models would write '+path+'. Rename one model or run them separately.');
      outputs.add(key);
      if(!overwrite && existsSync(path)){
        check((await stat(path)).isFile(),'Output is not a file: '+path);
        skipped++;console.log('SKIP '+path);continue;
      }
      targets.push({size,path});
    }
    if(targets.length)jobs.push({model,name,options,maps,targets});
  }

  const studio=jobs.length?await startStudio(browser):null;
  try {
    for(const job of jobs){
      try {
        const {model,name,options,maps,targets}=job;
        check((await stat(model)).size<=50000000,'Model exceeds 50 MB');
        const images=await studio.render(model,await textures(model,extra && resolve(extra)),options,maps,targets.map(t=>t.size));
        for(const {size,path} of targets){
          await save(path,Buffer.from(images[size],'base64'),overwrite);
          written++;console.log('OK '+name+' -> '+path);
        }
      } catch(e){
        failed++;
        console.error('ERROR '+job.name+': '+e.message.split('\n')[0]);
      }
    }
  } finally {await studio?.close()}
  console.log(written+' PNGs written, '+skipped+' skipped, '+failed+' models failed.');
  if(failed)process.exitCode=1;
}
run().catch(e=>{console.error('SpriteCooker: '+e.message);process.exitCode=1});
