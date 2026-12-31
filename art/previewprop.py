"""python art/previewprop.py ade-oathkeeper out.png"""
import bpy, sys, math, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{root}/public/models/{sys.argv[1]}.glb')
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = False
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .74, .72, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
for rot, e in (((50, 0, 35), 3), ((60, 0, 215), 1.5), ((70, 0, -60), 2)): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.angle = .3; o = bpy.data.objects.new('s', l); o.rotation_euler = [math.radians(a) for a in rot]; s.collection.objects.link(o)
cam = bpy.data.cameras.new('c'); C = bpy.data.objects.new('c', cam); s.collection.objects.link(C); s.camera = C; cam.type = 'ORTHO'
from mathutils import Matrix, Vector
fs = []
# game Z (blade) is Blender -Y; look along game X with the hilt up
for i, (cen, sc, eye) in enumerate(((.42, 1.25, (1, 0, 0)), (.05, .36, (1, 0, 0)), (.05, .36, (.75, .1, .6)), (.45, .35, (.9, -.1, .3)))):
    cam.ortho_scale = sc; e = Vector(eye).normalized(); t = Vector((0, -cen, 0)); up = Vector((0, 1, 0)); x = up.cross(e).normalized(); y = e.cross(x); C.matrix_world = Matrix.Translation(t + e * 3) @ Matrix((x, y, e)).transposed().to_4x4()
    s.render.resolution_x, s.render.resolution_y = 460, 900; s.render.filepath = f'/tmp/pp{i}.png'; bpy.ops.render.render(write_still=True); fs.append(s.render.filepath)
from PIL import Image
S = Image.new('RGB', (460 * 4, 900)); [S.paste(Image.open(f).convert('RGB'), (i * 460, 0)) for i, f in enumerate(fs)]; S.save(sys.argv[2])
