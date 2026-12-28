import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {STLExporter} from 'three/addons/exporters/STLExporter.js';
import {OBJExporter} from 'three/addons/exporters/OBJExporter.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import assert from 'node:assert/strict';
globalThis.self=globalThis;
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

// Generate a minimal mesh in memory for the loader checks.
globalThis.FileReader=class {
 async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
};
const bytes=await new GLTFExporter().parseAsync(new T.Mesh(new T.BoxGeometry(1,2,3)),{binary:true});
const obj=prepare(await gltf(bytes));
obj.updateMatrixWorld(true);
const n=new T.Box3().setFromObject(obj,true).getSize(new T.Vector3());
assert(Math.abs(Math.max(...n)-2)<.00001);
const stl=new STLExporter().parse(obj,{binary:true});
prepare(new T.Mesh(new STLLoader().parse(stl.buffer)));
prepare(new OBJLoader().parse(new OBJExporter().parse(obj)));
console.log('Parsed GLB, OBJ and binary STL');
