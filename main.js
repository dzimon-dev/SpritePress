import {fileKey,imagePattern} from './fbx.js';
import * as T from 'three';
import {createRenderer,importModel,dispose,defaults,lights,sizes,maxOutlineWidth} from './renderer.js';
const $=s=>document.querySelector(s), id=s=>document.getElementById(s);
const glyphs={box:'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5M12 12v10',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2.2Q12 12 12 14M12 17v.3',upload:'M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4',download:'M12 3v13m-5-5 5 5 5-5M3 16v3q0 2 2 2h14q2 0 2-2v-3',grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',reset:'M3 10a9 9 0 1 1 1 7 M3 4v6h6',plus:'M4 12h16M12 4v16',minus:'M4 12h16',pixel:'M3 21v-9h5V7h5V3h8v9h-5v5h-5v4z',orb:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M7 11Q8 7 12 7',close:'M5 5l14 14M5 19 19 5'};
document.querySelectorAll('i').forEach(el=>el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[el.dataset.i]+'"/></svg>');
const press=(el,on)=>el.setAttribute('aria-pressed',String(on));
let timer;
function message(t,ms=3800){clearTimeout(timer);id('status').textContent=t;if(ms)timer=setTimeout(()=>message('',0),ms)}
id('help').onclick=()=>id('guide').showModal();id('close').onclick=()=>id('guide').close();
let renderer,current,filename,frame,glow=0,pixel=true,size=defaults.size,zoom=defaults.zoom,view='icon';
const preview=id('preview'),width=id('outlineWidth');
width.max=maxOutlineWidth;
width.value=defaults.outlineWidth;
const axes=['Pitch','Yaw','Roll'];
for(let a of axes){
 id('pose').insertAdjacentHTML('beforeend','<label for="'+a+'">'+a+'</label><input id="'+a+'" type="range" min="-180" max="180" value="0"><output for="'+a+'"></output>');
 id(a).oninput=request;
}
for(let n of sizes){
 const b=document.createElement('button');b.textContent=n;b.onclick=()=>{size=n;request()};id('sizes').append(b)
}
function lightMode(n){
 glow=n;
 [...$('.lights').children].forEach((b,i)=>press(b,i===n))
}
[...$('.lights').children].forEach((b,i)=>b.onclick=()=>{lightMode(i);request()});
function draw(target,n,retro,withOutline,clear){
 renderer.draw(target,current,{
  size:n,style:retro?'pixel':'smooth',light:lights[glow],
  pitch:+id('Pitch').value,yaw:+id('Yaw').value,roll:+id('Roll').value,zoom,
  outline:withOutline?id('ink').value:null,outlineWidth:+width.value,background:clear?null:id('bg').value
 });
}
function render(){
 frame=0;
 axes.forEach(a=>{let input=id(a);input.nextElementSibling.textContent=input.value+'°';input.style.setProperty('--progress',(+input.value+180)/3.6+'%')});
 id('level').textContent=zoom+'%';
 [...id('sizes').children].forEach(b=>press(b,+b.textContent===size));
 press(id('pixel'),pixel);press(id('smooth'),!pixel);
 press(id('icon'),view==='icon');press(id('model'),view==='model');
 id('stroke').hidden=id('ink').hidden=!id('outline').checked;
 width.style.setProperty('--progress',(+width.value-1)*100/(maxOutlineWidth-1)+'%');
 id('widthValue').textContent=width.value+' px';
 width.setAttribute('aria-valuetext',width.value+' px');
 id('bg').hidden=id('transparent').checked;
 if(!current)return;
 if(view==='icon')draw(preview,size,pixel,id('outline').checked,id('transparent').checked);
 else draw(preview,768,false,false,true)
}
function request(){if(!frame)frame=requestAnimationFrame(render)}
function resetView(){axes.forEach(a=>id(a).value=0);zoom=100;request()}
function select(obj,name,keepView){
 const first=!current;
 dispose(current);
 current=obj;
 filename=name;id('filename').textContent=name;
 id('textures').hidden=!fbx;
 id('empty').hidden=true;
 for(const el of document.querySelectorAll('.stagetop,.viewport,.stagebase'))el.hidden=false;
 id('download').disabled=false;
 if(first||keepView)request();else resetView()
}
let pending=0, fbx=null;
const maps=id('maps'), slots=id('slots');
function showMaps(){
 if(!fbx)return;
 const {details,files,overrides,missing,failed,unused,loaded}=fbx;
 const summary=[loaded+' texture '+(loaded===1?'slot':'slots')+' loaded.'];
 if(missing.length)summary.push('Missing files — '+missing.join(', ')+'.');
 if(failed.length)summary.push('Couldn’t decode '+failed.join(', ')+'.');
 if(unused.length)summary.push('Unassigned files — '+unused.map(k=>files.get(k).name).join(', ')+'.');
 id('mapInfo').textContent=summary.join(' ');
 slots.replaceChildren();
 details.forEach(({name,original,uv},i)=>{
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent=name;select.disabled=!uv;
  select.add(new Option(uv?'Original · '+original:'No UV coordinates',''));
  if(uv)for(const [key,file] of files)select.add(new Option(file.name,key));
  select.value=overrides.get(i)??'';
  label.append(select);slots.append(label);
 });
 if(!maps.open)maps.showModal()
}
id('textures').onclick=showMaps;
id('closeMaps').onclick=()=>maps.close();
id('addImages').onclick=()=>id('images').click();
id('choices').onsubmit=e=>{
 e.preventDefault();
 const overrides=new Map();
 slots.querySelectorAll('select').forEach((el,i)=>{if(el.value)overrides.set(i,el.value)});
 maps.close();load([],overrides)
};
function warn(t){if(maps.open)id('mapInfo').textContent=t;else message(t,6500)}
async function load(selection,apply=null){
 const inputs=Array.from(selection);
 if(!inputs.length&&!apply)return;
 const models=inputs.filter(f=>/\.(glb|gltf|stl|obj|fbx)$/i.test(f.name));
 const images=inputs.filter(f=>imagePattern.test(f.name));
 const updating=models.length===0&&fbx&&(images.length||apply);
 const file=updating?fbx.file:models[0];
 if(models.length>1)return warn('Choose one model at a time, along with its texture files.');
 if(!file)return warn('Choose a GLB, self-contained glTF, OBJ, STL or FBX. Include separate images with your FBX.');
 const ext=file.name.split('.').pop().toLowerCase();
 if(images.length&&ext!=='fbx')return warn('Separate images work with FBX. Import this model by itself.');
 const files=new Map(updating?fbx.files:[]);
 const batch=new Set();
 for(const img of images){
  const key=fileKey(img.name);
  if(batch.has(key))return warn('Two images have the same filename. Choose one copy of '+img.name+'.');
  batch.add(key);files.set(key,img)
 }
 if(file.size+[...files.values()].reduce((n,f)=>n+f.size,0)>50000000)return warn('Choose a model and images totaling 50 MB or less.');
 const token=++pending;
 if(maps.open)maps.close();
 message(ext==='fbx'?'Loading FBX and textures…':'Opening model…',0);
 try{
  const overrides=apply??(updating?fbx.overrides:new Map());
  const {object,fbx:next}=await importModel(file,files,overrides);
  if(token!==pending){dispose(object);return}
  fbx=next;
  select(object,file.name,!!updating);
  message('',0);
  if(fbx){
   if(fbx.failed.length||fbx.missing.length||fbx.unused.length){
    if(!apply)showMaps();
    else message('Some images are missing or unused. Open Textures for details.',5500)
   }else if(fbx.loaded)message('Loaded '+fbx.loaded+' texture '+(fbx.loaded===1?'slot':'slots'),2000)
  }
 }catch(e){
  if(token===pending)message(ext==='fbx'?'Couldn’t open this FBX. Try exporting a binary FBX with fewer than 2M triangles.':'Couldn’t open this model. Try an uncompressed GLB with embedded textures and under 2M triangles.',6000)
 }
}
id('empty').onclick=id('import').onclick=()=>id('file').click();
for(const input of [id('file'),id('images')])input.onchange=e=>{load(e.target.files);e.target.value=''};
window.ondragover=e=>{e.preventDefault();document.body.classList.add('dragging')};
window.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('dragging')};
window.ondrop=e=>{e.preventDefault();document.body.classList.remove('dragging');load(e.dataTransfer.files)};
id('resetView').onclick=resetView;
id('reset').onclick=()=>{
 pixel=true;view='icon';size=defaults.size;lightMode(0);id('outline').checked=id('transparent').checked=true;
 id('bg').value='#dcd6f6';id('ink').value=defaults.outline;width.value=defaults.outlineWidth;resetView()
};
for(let v of ['icon','model'])id(v).onclick=()=>{view=v;request()};
for(let s of ['pixel','smooth'])id(s).onclick=()=>{pixel=s==='pixel';view='icon';request()};
for(let i of ['ink','outline','outlineWidth','bg','transparent'])id(i).oninput=()=>{view='icon';request()};
id('grid').onclick=()=>press(id('grid'),!id('stage').classList.toggle('nogrid'));
function magnify(n){zoom=T.MathUtils.clamp(n,20,300);request()}
id('level').onclick=()=>magnify(100);
id('minus').onclick=()=>magnify(zoom-10);id('plus').onclick=()=>magnify(zoom+10);
const orbit=$('.viewport');let drag;
orbit.onwheel=e=>{e.preventDefault();magnify(zoom-Math.sign(e.deltaY)*5)};
orbit.onpointerdown=e=>{drag=[e.clientX,e.clientY,+id('Yaw').value,+id('Pitch').value];orbit.setPointerCapture(e.pointerId)};
orbit.onlostpointercapture=()=>drag=null;
const angle=x=>T.MathUtils.euclideanModulo(Math.round(x)+180,360)-180;
orbit.onpointermove=e=>{if(drag){id('Yaw').value=angle(drag[2]+(e.clientX-drag[0])*.65);id('Pitch').value=angle(drag[3]+(e.clientY-drag[1])*.65);request()}};
preview.onkeydown=e=>{
 let a=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key);if(a<0)return;
 e.preventDefault();const el=id(a<2?'Yaw':'Pitch');el.value=angle(+el.value+(a%2?5:-5));request()
};
id('download').onclick=()=>{
 if(!current)return;
 const png=document.createElement('canvas');draw(png,size,pixel,id('outline').checked,id('transparent').checked);
 const a=document.createElement('a');a.download=filename.replace(/\.[^.]*$/,'')+'-'+size+'.png';
 a.href=png.toDataURL();a.click();message('PNG ready · '+size+' × '+size,1800)
};
async function init(){
 renderer=createRenderer();
 lightMode(0);
 message('',0);request()
}
init().catch(e=>{console.error(e);message('The renderer could not start. Enable WebGL 2 or open this studio in another browser.',0)});
