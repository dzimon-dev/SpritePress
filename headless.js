import {chromium} from 'playwright-core';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export async function launchBrowser(executable){
  const paths=executable?[{executablePath:resolve(executable)}]:
    process.platform==='win32'?[{channel:'msedge'},{channel:'chrome'},{}]:[{channel:'chrome'},{channel:'msedge'},{}];
  let reason;
  for(const entry of paths){
    try{return await chromium.launch({...entry,headless:true,chromiumSandbox:true})}
    catch(e){reason??=e.message.split('\n')[0]}
  }
  throw Error('Could not launch a browser. Use --browser with an Edge, Chrome or Chromium executable. '+reason);
}

// This runs in an isolated WebGL context. Only the files explicitly supplied
// by the CLI are available. Rendering never visits the hosted site.
async function renderBatchItem({options,maps,sizes}){
  const [file,...images]=document.querySelector('input').files;
  const {importModel,fileKey,dispose}=window.engine;
  const files=new Map(images.map(img=>[fileKey(img.name),img]));
  const overrides=new Map(Object.entries(maps).map(([k,v])=>[Number(k),fileKey(v)]));
  const {object,fbx}=await importModel(file,files,overrides);
  try{
    if(fbx){
      for(const [index,name] of overrides){
        if(fbx.details[index]?.override!==name)throw Error('Cannot assign '+name+' to material '+index+'. Check the file, material index and UVs.');
      }
      const errors=[...fbx.missing,...fbx.failed];
      if(errors.length)throw Error('Missing or unreadable textures: '+errors.join(', '));
    }
    const canvas=document.createElement('canvas'),result={};
    for(const size of sizes){
      window.studio.draw(canvas,object,{...options,size});
      const rgba=canvas.getContext('2d').getImageData(0,0,size,size).data;
      if(!rgba.some((v,i)=>i%4===3 && v))throw Error('Empty render at '+size+' px. Check rotation, materials and geometry.');
      result[size]=canvas.toDataURL('image/png').split(',')[1];
    }
    return result;
  }finally{
    window.studio.clear();
    dispose(object);
  }
}

export async function startStudio(executable){
  const root=fileURLToPath(new URL('.',import.meta.url));
  const bundle=await build({
    absWorkingDir:root,
    stdin:{contents:"export * from './renderer.js';export {fileKey} from './fbx.js';",resolveDir:root},
    platform:'browser',format:'iife',globalName:'engine',bundle:true,minify:true,write:false
  });
  const browser=await launchBrowser(executable);
  let page;
  async function setup(){
    const next=await browser.newPage({offline:true,serviceWorkers:'block'});
    await next.setContent('<input hidden type="file" multiple>');
    await next.addScriptTag({content:bundle.outputFiles[0].text});
    await next.evaluate(()=>{window.studio=window.engine.createRenderer()});
    page=next;
  }
  try{await setup()}catch(e){await browser.close();throw e}
  return {
    close:()=>browser.close(),
    async render(model,images,options,maps,sizes){
      if(!page || page.isClosed())await setup();
      let timeout;
      try{
        await page.setInputFiles('input',[model,...images]);
        return await Promise.race([
          page.evaluate(renderBatchItem,{options,maps,sizes}),
          new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Rendering timed out')),90000)})
        ]);
      }catch(e){
        // A bad import must not contaminate the next model's context.
        await page.close().catch(()=>{});
        page=null;
        throw e;
      }finally{clearTimeout(timeout)}
    }
  };
}
