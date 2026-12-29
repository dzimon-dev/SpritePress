import {readFBX} from './fbx.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';

export const sizes = [32,64,96,128,256,512];
export const lights = ['studio','warm','cool'];
export const maxOutlineWidth = 8;
export const defaults = {
  size:96, style:'pixel', light:'studio', pitch:0, yaw:0, roll:0, zoom:100,
  outline:'#18122c', outlineWidth:1, background:null
};

export async function importModel(file, files=new Map(), overrides=new Map()) {
  if(file.size>50000000)throw Error('Model exceeds 50 MB');
  const buf=await file.arrayBuffer();
  const ext=file.name.split('.').pop().toLowerCase();
  let obj, fbx=null;
  if(ext==='fbx'){
    const {model,...result}=await readFBX(buf,files,overrides);
    obj=model;fbx={file,files,overrides,...result};
  }else if(ext==='obj')obj=new OBJLoader().parse(new TextDecoder().decode(buf));
  else if(ext==='stl')obj=new T.Mesh(new STLLoader().parse(buf),new T.MeshStandardMaterial({color:0xb8c6df,side:T.DoubleSide}));
  else if(ext==='glb'||ext==='gltf')obj=await gltf(buf);
  else throw Error('Unsupported model format');
  try { return {object:prepare(obj),fbx}; }
  catch(e){dispose(obj);throw e}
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
export function dispose(obj){
 obj?.traverse(m=>{
  if(!m.isMesh)return;
  m.geometry.dispose();
  for(const mat of [m.material].flat()){
   for(const v of Object.values(mat))if(v?.isTexture){
    v.image?.close?.();
    v.dispose();
   }
   mat.dispose();
  }
 });
}

// Expand each opaque run by a circular brush in output-pixel coordinates.
// Keep the original four-neighbor footprint at width 1. Never paint over the
// subject or let pixels at the sides wrap onto the next row.
export function addOutline(pixels,n,color,width){
  const mask=new Uint8Array(n*n);
  const radius=width===1 ? 1 : width+0.5;
  const spans=Array.from({length:width+1},(_,dy)=>Math.floor(Math.sqrt(radius*radius-dy*dy)));
  for(let y=0;y<n;y++){
    const row=y*n;
    let x=0;
    while(x<n){
      if(pixels[(row+x)*4+3]<=126){x++;continue}
      const start=x++;
      while(x<n && pixels[(row+x)*4+3]>126)x++;
      for(let line=Math.max(0,y-width);line<=Math.min(n-1,y+width);line++){
        const pad=spans[Math.abs(line-y)];
        mask.fill(1,line*n+Math.max(0,start-pad),line*n+Math.min(n,x+pad));
      }
    }
  }
  const rgba=[...color.slice(1).match(/../g).map(s=>parseInt(s,16)),255];
  for(let k=0;k<mask.length;k++){
    if(mask[k] && pixels[k*4+3]<128)pixels.set(rgba,k*4);
  }
}

export function createRenderer(){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,100);
 camera.position.z=10;
 const pivot=new T.Group();scene.add(pivot);
 const ambient=new T.HemisphereLight(0xfffaff,0x9da2d7,1.58);
 function light(x,y,z,i){const l=new T.DirectionalLight(0xffffff,i);l.position.set(x,y,z);scene.add(l);return l}
 const key=light(-4,6,4,2.24), rim=light(3,3,-4,2.7),fill=light(2,1,4,.48);
 scene.add(ambient);
 const palettes=[[0xfff6e8,0x9bc5ff,0xd7dafa],[0xffb762,0xff7840,0xffcbab],[0x89bfff,0xce90ff,0x96a6ff]];
 const scratch=document.createElement('canvas'),ctx=scratch.getContext('2d',{willReadFrequently:true});

 function fit(pitch,yaw,roll,zoom,coverage){
   pivot.position.set(0,0,0);
   pivot.rotation.set(...[pitch,yaw,roll].map(T.MathUtils.degToRad),'ZXY');
   pivot.updateMatrixWorld(true);
   const bounds=new T.Box3().setFromObject(pivot,true),center=bounds.getCenter(new T.Vector3()),extent=bounds.getSize(new T.Vector3());
   pivot.position.copy(center).negate();
   const span=Math.max(extent.x,extent.y,.0001)/(coverage*zoom/100);
   camera.left=camera.bottom=-span/2;camera.right=camera.top=span/2;camera.updateProjectionMatrix()
  }

 function draw(target,object,settings={}){
   const {size:n,style,light,pitch,yaw,roll,zoom,outline,outlineWidth,background}={...defaults,...settings};
   if(object.parent!==pivot){pivot.clear();pivot.add(object)}
   [key,rim,fill].forEach((l,i)=>l.color.set(palettes[lights.indexOf(light)][i]));
   const retro=style==='pixel';
   // Keep one clear pixel around the outline at the default zoom, even on 32 px icons.
   const coverage=outline ? Math.min(.87,1-2*(outlineWidth+1)/n) : .87;
   fit(pitch,yaw,roll,zoom,coverage);
   const supersample=n<128?4:n<=512?2:1, side=n*supersample;
   if(renderer.domElement.width!==side)renderer.setSize(side,side,false);
   renderer.render(scene,camera);
   scratch.width=scratch.height=n;
   ctx.imageSmoothingQuality='high';ctx.drawImage(renderer.domElement,0,0,n,n);
   const im=ctx.getImageData(0,0,n,n),d=im.data;
   if(retro)for(let i=0;i<d.length;i+=4){
     d[i+3]=d[i+3]>105?255:0;
     for(let j=i;j<i+3;j++)d[j]=Math.round(d[j]/8)*8;
   }
   if(outline)addOutline(d,n,outline,outlineWidth);
   ctx.putImageData(im,0,0);
   target.width=target.height=n;target.classList.toggle('pixel',retro);
   const out=target.getContext('2d');
   if(background){out.fillStyle=background;out.fillRect(0,0,n,n)}
   out.drawImage(scratch,0,0)
  }
 return {draw,clear(){pivot.clear();renderer.renderLists.dispose()}};
}
