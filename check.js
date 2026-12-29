import * as T from 'three';
import {addOutline,importModel} from './renderer.js';
import {STLExporter} from 'three/addons/exporters/STLExporter.js';
import {OBJExporter} from 'three/addons/exporters/OBJExporter.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import assert from 'node:assert/strict';
globalThis.self=globalThis;
globalThis.FileReader=class {
 async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
};
const mesh=new T.Mesh(new T.BoxGeometry(1,2,3));
const formats={
 glb:await new GLTFExporter().parseAsync(mesh,{binary:true}),
 stl:new STLExporter().parse(mesh,{binary:true}).buffer,
 obj:new OBJExporter().parse(mesh)
};
for(const [ext,bytes] of Object.entries(formats)){
 const {object}=await importModel(new File([bytes],'test.'+ext));
 const n=new T.Box3().setFromObject(object,true).getSize(new T.Vector3());
 assert(Math.abs(Math.max(...n)-2)<.00001);
}
console.log('Parsed GLB, OBJ and binary STL');

// Keep the center color and an exact radius on each axis, even at a row edge.
for(const width of [1,3,8]){
 const n=24,pixels=new Uint8ClampedArray(n*n*4);
 const offset=(x,y)=>(y*n+x)*4;
 pixels.set([1,2,3,255],offset(0,10));
 addOutline(pixels,n,'#abcdef',width);
 assert.deepEqual([...pixels.slice(offset(0,10),offset(1,10))],[1,2,3,255]);
 for(let x=1;x<=width;x++)assert.deepEqual([...pixels.slice(offset(x,10),offset(x+1,10))],[171,205,239,255]);
 assert.equal(pixels[offset(width+1,10)+3],0);
 assert.equal(pixels[offset(n-1,9)+3],0);
 assert.equal(pixels[offset(1,11)+3],width===1?0:255);
}
console.log('Outline width, interior, color and row boundaries passed.');
