"""blender -b modele.blend -P photo.py -- sortie.png : planche face / trois-quarts / dos, au repos puis en pose de combat"""
import bpy, sys, math, os
from mathutils import Vector, Matrix, Quaternion, Euler
out = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
sc = bpy.context.scene; a = bpy.data.objects['a']; o = [x for x in bpy.data.objects if x.type == 'MESH'][0]
sc.render.engine = 'BLENDER_WORKBENCH'; s = sc.display.shading; s.light = 'STUDIO'; s.color_type = 'TEXTURE'; s.show_shadows = False
sc.display.render_aa = '8'
sc.render.resolution_x, sc.render.resolution_y = 560, 800; sc.view_settings.view_transform = 'Standard'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera = cam
h = o.dimensions.z; mid = Vector((0, 0, min(v.co.z for v in o.data.vertices) + h * .5)); cam.data.type = 'ORTHO'; cam.data.ortho_scale = h * 1.12
w = bpy.data.worlds.new('w'); sc.world = w; s.background_type = 'VIEWPORT'; s.background_color = (.75, .73, .78)
def pose(d):  # d : os -> rotation voulue du membre entier, en degrés, dans le repère du dessin (x, y, z)
    tot = {}
    for b in a.data.bones:
        q = Euler([math.radians(k) for k in d.get(b.name, (0, 0, 0))]).to_matrix()
        up = tot[b.parent.name] if b.parent else Matrix.Identity(3); tot[b.name] = up @ q
        r = b.matrix_local.to_3x3(); a.pose.bones[b.name].rotation_mode = 'QUATERNION'; a.pose.bones[b.name].rotation_quaternion = (r.inverted() @ q @ r).to_quaternion()
P = [{}, {'RS': (0, -38, 0), 'LS': (0, 38, 0)}, {'RS': (-70, -40, 0), 'RE': (-20, 0, 0), 'LS': (10, 30, 0), 'LE': (-80, 0, 0), 'Waist': (8, 0, 25), 'RH': (-45, 0, 0), 'RK': (50, 0, 0), 'LH': (25, 0, 0), 'LK': (20, 0, 0)}]
files = []
for i, (p, ang) in enumerate([(0, 0), (0, 180), (1, 35), (1, 0), (2, -40), (2, 145)]):
    pose(P[p]); t = math.radians(ang); d = Vector((math.sin(t), -math.cos(t), .05))
    cam.location = mid + d * 5; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{out[:-4]}_{i}.png'; bpy.ops.render.render(write_still=True); files.append(sc.render.filepath)
import numpy as np
A = []
for f in files:
    im = bpy.data.images.load(f); W, H = im.size; q = np.empty(W * H * 4, 'f4'); im.pixels.foreach_get(q); A.append(q.reshape(H, W, 4)); 
sh = np.concatenate([np.concatenate(A[3:], 1), np.concatenate(A[:3], 1)], 0)
R = bpy.data.images.new('p', sh.shape[1], sh.shape[0]); R.pixels.foreach_set(sh.ravel()); R.filepath_raw = out; R.file_format = 'PNG'; R.save()
for f in files: os.remove(f)
