"""Cycles contact sheet of a built character:  python art/preview.py ade out.png [body|face|glb path]"""
import bpy, sys, math, os
from mathutils import Vector
kind, out = sys.argv[1:3]; mode = sys.argv[3] if len(sys.argv) > 3 else 'body'
bpy.ops.wm.read_factory_settings(use_empty=True); root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.import_scene.gltf(filepath=f'{root}/public/models/{kind}.glb')
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.startswith('Icosphere'): o.hide_render = True
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = False; s.cycles.device = 'CPU'; s.view_settings.view_transform = 'AgX'
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .74, .72, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
def sun(rot, e, a=.2): l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.angle = a; o = bpy.data.objects.new('s', l); o.rotation_euler = rot; s.collection.objects.link(o)
sun((math.radians(50), 0, math.radians(35)), 3.2); sun((math.radians(60), 0, math.radians(215)), 1.4)
cam = bpy.data.cameras.new('c'); C = bpy.data.objects.new('c', cam); s.collection.objects.link(C); s.camera = C; files = []
H = max((o.matrix_world @ Vector(c)).z for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box)
views = {'body': [(0, H * .5, H * 2.25, 50), (-90, H * .5, H * 2.25, 50), (180, H * .5, H * 2.25, 50), (-35, H * .5, H * 2.25, 50)], 'face': [(0, 1.69, .95, 70), (-50, 1.68, .95, 70), (-90, 1.66, 1.2, 60), (180, 1.6, 1.6, 60)], 'torso': [(0, 1.3, 1.5, 55), (-40, 1.3, 1.5, 55), (40, 1.3, 1.5, 55), (180, 1.3, 1.5, 55)], 'legs': [(0, .45, 1.6, 55), (-90, .45, 1.6, 55), (40, .45, 1.6, 55), (180, .45, 1.6, 55)]}[mode]
s.render.resolution_x, s.render.resolution_y = (420, 860) if mode == 'body' else (520, 620)
for i, (a, z, d, l) in enumerate(views):
    a = math.radians(a); cam.lens = l; C.location = (math.sin(a) * d, -math.cos(a) * d, z + .03); C.rotation_euler = (math.radians(90) - .03 / d, 0, a); s.render.filepath = f'/tmp/pv{i}.png'; bpy.ops.render.render(write_still=True); files.append(s.render.filepath)
from PIL import Image
ims = [Image.open(f).convert('RGB') for f in files]; S = Image.new('RGB', (sum(i.width for i in ims), ims[0].height)); x = 0
for i in ims: S.paste(i, (x, 0)); x += i.width
S.save(out)
