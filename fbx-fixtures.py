import bpy
from pathlib import Path
folder=Path(__file__).parent/'FBX-check'
folder.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
for i,(name,rgba) in enumerate([('Fire Red',(1,0,0,1)),('Ocean Blue',(0,0,1,1))]):
    bpy.ops.mesh.primitive_cube_add(location=(i*2.7,0,0))
    obj=bpy.context.object
    mat=bpy.data.materials.new(name)
    if bpy.app.version<(5,0,0):mat.use_nodes=True
    obj.data.materials.append(mat)
    image=bpy.data.images.new(name,8,8)
    image.pixels[:]=list(rgba)*64
    image.filepath_raw=str(folder/(name+'.png'))
    image.file_format='PNG'
    image.save()
    node=mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image=image
    mat.node_tree.links.new(node.outputs['Color'],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
for embed in [True,False]:
    out=folder/('embedded.fbx' if embed else 'external.fbx')
    bpy.ops.export_scene.fbx(filepath=str(out),path_mode='COPY' if embed else 'ABSOLUTE',embed_textures=embed,bake_anim=False)
for obj in bpy.context.scene.objects: obj.data.materials.clear()
bpy.ops.export_scene.fbx(filepath=str(folder/'plain.fbx'),bake_anim=False)
