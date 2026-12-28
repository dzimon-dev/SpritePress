import {readFBX,fileKey,imagePattern} from './fbx.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
const $=s=>document.querySelector(s), id=s=>document.getElementById(s);
const glyphs={box:'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5M12 12v10',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2.2Q12 12 12 14M12 17v.3',upload:'M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4',download:'M12 3v13m-5-5 5 5 5-5M3 16v3q0 2 2 2h14q2 0 2-2v-3',grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',reset:'M3 10a9 9 0 1 1 1 7 M3 4v6h6',plus:'M4 12h16M12 4v16',minus:'M4 12h16',pixel:'M3 21v-9h5V7h5V3h8v9h-5v5h-5v4z',orb:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M7 11Q8 7 12 7',close:'M5 5l14 14M5 19 19 5'};
document.querySelectorAll('i').forEach(el=>el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[el.dataset.i]+'"/></svg>');
const press=(el,on)=>el.setAttribute('aria-pressed',String(on));
let timer;
function message(t,ms=3800){clearTimeout(timer);id('status').textContent=t;if(ms)timer=setTimeout(()=>message('',0),ms)}
id('help').onclick=()=>id('guide').showModal();id('close').onclick=()=>id('guide').close();
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,100);
camera.position.z=10;
const pivot=new T.Group();scene.add(pivot);
const ambient=new T.HemisphereLight(0xfffaff,0x9da2d7,1.58);
function light(x,y,z,i){const l=new T.DirectionalLight(0xffffff,i);l.position.set(x,y,z);scene.add(l);return l}
const key=light(-4,6,4,2.24), rim=light(3,3,-4,2.7),fill=light(2,1,4,.48);
scene.add(ambient);
const palettes=[[0xfff6e8,0x9bc5ff,0xd7dafa],[0xffb762,0xff7840,0xffcbab],[0x89bfff,0xce90ff,0x96a6ff]];
let renderer,current,filename,frame,glow=0,pixel=true,size=96,zoom=100,view='icon';
const preview=id('preview');
const axes=['Pitch','Yaw','Roll'];
for(let a of axes){
 id('pose').insertAdjacentHTML('beforeend','<label for="'+a+'">'+a+'</label><input id="'+a+'" type="range" min="-180" max="180" value="0"><output for="'+a+'"></output>');
 id(a).oninput=request;
}
for(let n of [32,64,96,128,256,512]){
 const b=document.createElement('button');b.textContent=n;b.onclick=()=>{size=n;request()};id('sizes').append(b)
}
function lightMode(n){
 glow=n;[key,rim,fill].forEach((l,i)=>l.color.set(palettes[n][i]));
 [...$('.lights').children].forEach((b,i)=>press(b,i===n))
}
[...$('.lights').children].forEach((b,i)=>b.onclick=()=>{lightMode(i);request()});
function fit(){
 pivot.position.set(0,0,0);
 pivot.rotation.set(...axes.map(a=>T.MathUtils.degToRad(+id(a).value)),'ZXY');
 pivot.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(pivot,true),center=bounds.getCenter(new T.Vector3()),extent=bounds.getSize(new T.Vector3());
 pivot.position.copy(center).negate();
 const span=Math.max(extent.x,extent.y,.0001)/(.87*zoom/100);
 camera.left=camera.bottom=-span/2;camera.right=camera.top=span/2;camera.updateProjectionMatrix()
}
const scratch=document.createElement('canvas'),ctx=scratch.getContext('2d',{willReadFrequently:true});
function draw(target,n,retro,withOutline,clear){
 fit();
 const supersample=n<128?4:n<=512?2:1, side=n*supersample;
 if(renderer.domElement.width!==side)renderer.setSize(side,side,false);
 renderer.render(scene,camera);
 scratch.width=scratch.height=n;
 ctx.imageSmoothingQuality='high';ctx.drawImage(renderer.domElement,0,0,n,n);
 const im=ctx.getImageData(0,0,n,n),d=im.data;
 const border=withOutline?new Uint8Array(d.length/4):null;
 if(retro||withOutline)for(let i=0;i<d.length;i+=4){
   if(retro){
    d[i+3]=d[i+3]>105?255:0;
    for(let j=i;j<i+3;j++)d[j]=Math.round(d[j]/8)*8;
   }
   if(withOutline && d[i+3]>126){
    let k=i/4;if(k%n)border[k-1]=1;if(k%n!==n-1)border[k+1]=1;border[k+n]=border[k-n]=1;
   }
 }
 if(withOutline){
  const rgb=id('ink').value.slice(1).match(/../g).map(s=>parseInt(s,16));
  for(let k=0;k<border.length;k++)if(border[k]&&d[k*4+3]<128)d.set([...rgb,255],k*4)
 }
 ctx.putImageData(im,0,0);
 target.width=target.height=n;target.classList.toggle('pixel',retro);
 const out=target.getContext('2d');
 if(!clear){out.fillStyle=id('bg').value;out.fillRect(0,0,n,n)}
 out.drawImage(scratch,0,0)
}
function render(){
 frame=0;
 axes.forEach(a=>{let input=id(a);input.nextElementSibling.textContent=input.value+'°';input.style.setProperty('--progress',(+input.value+180)/3.6+'%')});
 id('level').textContent=zoom+'%';
 [...id('sizes').children].forEach(b=>press(b,+b.textContent===size));
 press(id('pixel'),pixel);press(id('smooth'),!pixel);
 press(id('icon'),view==='icon');press(id('model'),view==='model');
 id('ink').hidden=!id('outline').checked;id('bg').hidden=id('transparent').checked;
 if(!current)return;
 if(view==='icon')draw(preview,size,pixel,id('outline').checked,id('transparent').checked);
 else draw(preview,768,false,false,true)
}
function request(){if(!frame)frame=requestAnimationFrame(render)}
function resetView(){axes.forEach(a=>id(a).value=0);zoom=100;request()}
function select(obj,name,keepView){
 const first=!current;
 dispose(current);
 pivot.clear();current=obj;pivot.add(obj);
 filename=name;id('filename').textContent=name;
 id('textures').hidden=!fbx;
 id('empty').hidden=true;
 for(const el of document.querySelectorAll('.stagetop,.viewport,.stagebase'))el.hidden=false;
 id('download').disabled=false;
 if(first||keepView)request();else resetView()
}
function gltf(buffer){
 const manager=new T.LoadingManager();
 manager.setURLModifier(u=>{if(!/^(blob:|data:)/i.test(u))throw Error('Use an embedded GLB');return u});
 let failed=false;manager.onError=()=>failed=true;
 return new GLTFLoader(manager).parseAsync(buffer,'').then(g=>{if(failed)throw Error('Texture failed');return g.scene})
}
function prepare(obj){
 let triangles=0;
 obj.traverse(m=>{
  if(m.isLight||m.isCamera)m.visible=false;
  if(!m.isMesh)return;
  const g=m.geometry;
  triangles+=(g.index?.count??g.attributes.position.count)/3;
  if(!g.attributes.normal)g.computeVertexNormals();
 });
 if(!triangles||triangles>2000000)throw Error('Invalid mesh');
 const bounds=new T.Box3().setFromObject(obj,true),extent=bounds.getSize(new T.Vector3()),s=Math.max(...extent);
 if(!Number.isFinite(s)||s<=0)throw Error('Empty model');
 const group=new T.Group();group.add(obj);group.scale.setScalar(2/s);
 return group
}
function dispose(obj){obj?.traverse(m=>{if(m.isMesh){m.geometry.dispose();for(let mat of [m.material].flat()){for(let v of Object.values(mat))if(v?.isTexture)v.dispose();mat.dispose()}}})}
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
 let obj,next=null;
 try{
  const buf=await file.arrayBuffer();
  if(token!==pending)return;
  if(ext==='fbx'){
   const overrides=apply??(updating?fbx.overrides:new Map());
   const {model,...result}=await readFBX(buf,files,overrides);
   obj=model;next={file,files,overrides,...result}
  }else if(ext==='obj')obj=new OBJLoader().parse(new TextDecoder().decode(buf));
  else if(ext==='stl')obj=new T.Mesh(new STLLoader().parse(buf),new T.MeshStandardMaterial({color:0xb8c6df,side:T.DoubleSide}));
  else obj=await gltf(buf);
  if(token!==pending){dispose(obj);return}
  const ready=prepare(obj);
  fbx=next;
  select(ready,file.name,!!updating);
  message('',0);
  if(fbx){
   if(fbx.failed.length||fbx.missing.length||fbx.unused.length){
    if(!apply)showMaps();
    else message('Some images are missing or unused. Open Textures for details.',5500)
   }else if(fbx.loaded)message('Loaded '+fbx.loaded+' texture '+(fbx.loaded===1?'slot':'slots'),2000)
  }
 }catch(e){
  if(obj&&obj.parent!==current)dispose(obj);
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
 pixel=true;view='icon';size=96;lightMode(0);id('outline').checked=id('transparent').checked=true;
 id('bg').value='#dcd6f6';id('ink').value='#18122c';resetView()
};
for(let v of ['icon','model'])id(v).onclick=()=>{view=v;request()};
for(let s of ['pixel','smooth'])id(s).onclick=()=>{pixel=s==='pixel';view='icon';request()};
for(let i of ['ink','outline','bg','transparent'])id(i).oninput=()=>{view='icon';request()};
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
 renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
 lightMode(0);
 message('',0);request()
}
init().catch(e=>{console.error(e);message('The renderer could not start. Enable WebGL 2 or open this studio in another browser.',0)});
