"""Prépare un personnage pour le jeu : maillage généré + dessin -> squelette, poids, texture nette.
blender -b -P modele.py -- modele.glb dessin.png points.json dossier_sortie [triangles] [texture]
Repère du jeu en sortie : x = droite du personnage, y = haut, z = vers son dos, en studs."""
import bpy, sys, json, os, math, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
A = sys.argv[sys.argv.index('--') + 1:]
glb, dessin, pts, out = [os.path.abspath(a) for a in A[:4]]
TRIS = int(A[4]) if len(A) > 4 else 16000
TEX = int(A[5]) if len(A) > 5 else 1024
os.makedirs(out, exist_ok=True)
P = json.load(open(pts, encoding='utf8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = o.data
def verts():
    v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); return v.reshape(-1, 3)
v = verts()
# --- calage : le dessin est une vue de face sans perspective ; mêmes bords haut/bas, même axe
im = bpy.data.images.load(dessin); W, H = im.size
px = np.empty(W * H * 4, 'f4'); im.pixels.foreach_get(px); px = px.reshape(H, W, 4)[::-1, :, :3]
ink = px.min(2) < .9
ys, xs = np.where(ink); top, bot, lef, rig = ys.min(), ys.max(), xs.min(), xs.max()
print('BOITE dessin', lef, rig, top, bot, 'modele', v.min(0), v.max(0))
S = (v[:, 2].max() - v[:, 2].min()) / (bot - top)          # unité par pixel
sx = (v[:, 0].max() - v[:, 0].min()) / (rig - lef)
z0, x0 = v[:, 2].max(), (v[:, 0].max() + v[:, 0].min()) / 2
cx = (lef + rig) / 2
print('echelles', S, sx)
def unit(p):  # pixel -> x,z du modèle
    return (p[0] - cx) * sx + x0, z0 - (p[1] - top) * S
U = P['taille'] / (v[:, 2].max() - v[:, 2].min())           # studs par unité
bvh = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
def depth(x, z):  # milieu de la matière à cet endroit
    a = bvh.ray_cast(Vector((x, -5, z)), Vector((0, 1, 0)))[0]; b = bvh.ray_cast(Vector((x, 5, z)), Vector((0, -1, 0)))[0]
    return (a.y + b.y) / 2 if a and b else 0
if 'nez' in P:  # ce qui flotte devant le visage (mèche) est rabattu vers le front
    x, z = unit(P['nez']); nez = bvh.ray_cast(Vector((x, -5, z)), Vector((0, 1, 0)))[0].y; lim = unit((0, P['menton']))[1]
    k = (v[:, 2] > lim) & (v[:, 1] < nez); print('MECHE', nez, v[k, 1].min() if k.any() else None)
    v[k, 1] = nez + (v[k, 1] - nez) * .22; me.vertices.foreach_set('co', v.ravel()); me.update()
# --- allègement, en gardant les coupures de texture
def alleger(ob, n):
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, n / len(ob.data.polygons)); m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='d')
# --- couleur : le dessin de face, la texture générée ailleurs
lourd = o.copy(); lourd.data = me.copy(); lourd.name = 'lourd'; bpy.context.collection.objects.link(lourd)
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
alleger(o, TRIS); me = o.data
for p in me.polygons: p.use_smooth = True
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
uv = me.uv_layers.new(name='uv')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.004, area_weight=.3)
bpy.ops.object.mode_set(mode='OBJECT')
v = verts(); no = np.empty(len(v) * 3, 'f4'); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3)
b2 = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
# visibilité de face, par sommet
wg = np.zeros(len(v), 'f4')
for i in range(len(v)):
    f = -no[i, 1]
    if f > .12 and b2.ray_cast(Vector(v[i] + no[i] * .004 + np.array([0, -.003, 0])), Vector((0, -1, 0)))[0] is None: wg[i] = min(1, (f - .12) / .22)
qx = (v[:, 0] - x0) / sx + cx; qy = (z0 - v[:, 2]) / S + top
at = me.attributes.new('face', 'FLOAT', 'POINT'); at.data.foreach_set('value', wg)
u2 = me.uv_layers.new(name='proj'); L = len(me.loops); vi = np.empty(L, 'i4'); me.loops.foreach_get('vertex_index', vi)
u2.data.foreach_set('uv', np.stack([qx / W, 1 - qy / H], 1)[vi].astype('f4').ravel())
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 4
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); sc.cycles.device = 'GPU'
except Exception as e: print('CPU', e)
# 1) couleur générée, reportée du lourd vers le léger
T1 = bpy.data.images.new('gen', TEX, TEX); mat = bpy.data.materials.new('m'); mat.use_nodes = True; nt = mat.node_tree
me.materials.clear(); me.materials.append(mat)
bk = nt.nodes.new('ShaderNodeTexImage'); bk.image = T1; nt.nodes.active = bk; bk.select = True
for mt in lourd.data.materials:
    n2 = mt.node_tree; b = next(x for x in n2.nodes if x.type == 'BSDF_PRINCIPLED'); s = b.inputs['Base Color'].links[0].from_socket
    e = n2.nodes.new('ShaderNodeEmission'); n2.links.new(s, e.inputs[0]); n2.links.new(e.outputs[0], next(x for x in n2.nodes if x.type == 'OUTPUT_MATERIAL').inputs[0])
me.uv_layers['uv'].active_render = True; me.uv_layers.active = me.uv_layers['uv']
bpy.ops.object.select_all(action='DESELECT'); lourd.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = .02; sc.render.bake.max_ray_distance = .05
bpy.ops.object.bake(type='EMIT', margin=6, use_clear=True)
sc.render.bake.use_selected_to_active = False
# 2) mélange avec le dessin
def tex(img, uvname, nc=False):
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; t.extension = 'EXTEND'; un = nt.nodes.new('ShaderNodeUVMap'); un.uv_map = uvname; nt.links.new(un.outputs[0], t.inputs[0]); return t
m1 = bpy.data.images.new('masque', W, H, float_buffer=False); m1.colorspace_settings.name = 'Non-Color'
fg = np.zeros((H, W), 'f4')
lab = ~ink; seen = np.zeros_like(lab); seen[0, :] = lab[0, :]; seen[-1, :] = lab[-1, :]; seen[:, 0] = lab[:, 0]; seen[:, -1] = lab[:, -1]
while True:  # fond blanc relié aux bords
    n = seen.copy(); n[1:] |= seen[:-1]; n[:-1] |= seen[1:]; n[:, 1:] |= seen[:, :-1]; n[:, :-1] |= seen[:, 1:]; n &= lab
    if n.sum() == seen.sum(): break
    seen = n
fg = ~seen
for _ in range(3): fg[1:-1, 1:-1] = fg[1:-1, 1:-1] & fg[:-2, 1:-1] & fg[2:, 1:-1] & fg[1:-1, :-2] & fg[1:-1, 2:]
q = np.ones((H, W, 4), 'f4'); q[..., :3] = fg[::-1, :, None]; m1.pixels.foreach_set(q.ravel()); m1.update()
A1, B1, M1 = tex(T1, 'uv'), tex(im, 'proj'), tex(m1, 'proj')
B1.interpolation = 'Cubic'
an = nt.nodes.new('ShaderNodeAttribute'); an.attribute_name = 'face'
mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; nt.links.new(an.outputs['Fac'], mu.inputs[0]); nt.links.new(M1.outputs[0], mu.inputs[1])
mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; nt.links.new(mu.outputs[0], mx.inputs['Factor'])
ci = [i for i in mx.inputs if i.type == 'RGBA']; nt.links.new(A1.outputs[0], ci[0]); nt.links.new(B1.outputs[0], ci[1])
em = nt.nodes.new('ShaderNodeEmission')
nt.links.new(em.outputs[0], next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL').inputs[0])
for x in nt.nodes: x.select = False
bk.select = True; nt.nodes.active = bk
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
def cuire(prise, nom, lin=False):
    I = bpy.data.images.new(nom, TEX, TEX)
    if lin: I.colorspace_settings.name = 'Non-Color'
    bk.image = I; nt.links.new(prise, em.inputs[0]); bpy.ops.object.bake(type='EMIT', margin=8, use_clear=True)
    q = np.empty(TEX * TEX * 4, 'f4'); I.pixels.foreach_get(q); return I, q.reshape(TEX, TEX, 4)[..., :3].copy()
# la couleur générée dérive (peau trop rouge) : on apprend la correction là où le dessin se voit, on l'applique partout
_, cd = cuire(B1.outputs[0], 'd'); _, cm = cuire(mu.outputs[0], 'm', True)
ah = me.attributes.new('haut', 'FLOAT', 'POINT'); ah.data.foreach_set('value', ((v[:, 2] - v[:, 2].min()) / np.ptp(v[:, 2])).astype('f4'))
nh = nt.nodes.new('ShaderNodeAttribute'); nh.attribute_name = 'haut'; _, ch = cuire(nh.outputs['Fac'], 'h', True)
# la hauteur compte aussi : le noir des cheveux n'est pas le bleu nuit du pantalon
q = np.empty(TEX * TEX * 4, 'f4'); T1.pixels.foreach_get(q); q = q.reshape(TEX, TEX, 4); cg = q[..., :3].copy()
ok = (cm[..., 0] > .85) & ((cd.max(2) > .16) | (cg.max(2) < .33));  # hors traits d'encre, mais en gardant les vrais noirs
fz = np.concatenate([cg, ch[..., :1] * .45], 2); a_, b_ = fz[ok], cd[ok]
rng = np.random.default_rng(1); K = a_[rng.choice(len(a_), 40, False)]
sub = rng.choice(len(a_), min(40000, len(a_)), False); a_, b_ = a_[sub], b_[sub]
for _ in range(25):
    g = ((a_[:, None] - K) ** 2).sum(2).argmin(1); K = np.array([a_[g == i].mean(0) if (g == i).any() else K[i] for i in range(len(K))])
nb = np.array([(g == i).sum() for i in range(len(K))]); dl = np.array([np.median(b_[g == i], 0) - np.median(a_[g == i, :3], 0) if nb[i] > 60 else np.zeros(3) for i in range(len(K))])
fl = fz.reshape(-1, 4); co = np.zeros((len(fl), 3), 'f4')
for i in range(0, len(fl), 200000):
    w_ = np.exp(-((fl[i:i + 200000, None] - K) ** 2).sum(2) / (2 * .07 ** 2)) * (nb > 60) + 1e-9; co[i:i + 200000] = w_ @ dl / w_.sum(1)[:, None]
q[..., :3] = np.clip(cg + co.reshape(cg.shape), 0, 1); T1.pixels.foreach_set(q.ravel()); T1.update()
T2, _ = cuire([x for x in mx.outputs if x.type == 'RGBA'][0], 'couleur')
T2.filepath_raw = out + '/couleur.png'; T2.file_format = 'PNG'; T2.save()
# --- squelette : os à partir des points relevés sur le dessin
arm = bpy.data.armatures.new('a'); ao = bpy.data.objects.new('a', arm); bpy.context.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
J = {}
for b in P['os']:
    x, z = unit(b['p']); y = depth(x, z) + b.get('y', 0) / U
    J[b['n']] = Vector((x, y, z))
for b in P['os']:
    e = arm.edit_bones.new(b['n']); e.head = J[b['n']]
    if 'fin' in b: x, z = unit(b['fin']); e.tail = Vector((x, (depth(x, z) if not b.get('soft') else J[b['n']].y) + b.get('yfin', 0) / U, z))
    else: e.tail = J[b['vers']]
    if b.get('up'): e.parent = arm.edit_bones[b['up']]
bpy.ops.object.mode_set(mode='OBJECT')
# --- poids : distance à chaque os, limitée aux zones voisines, puis lissée
v = verts(); n = len(v); names = [b['n'] for b in P['os']]
qx = (v[:, 0] - x0) / sx + cx; qy = (z0 - v[:, 2]) / S + top
D = np.zeros((n, len(names)), 'f8')
for i, b in enumerate(P['os']):
    e = arm.bones[b['n']]; a = np.array(e.head_local); c = np.array(e.tail_local); d = c - a
    t = np.clip(((v - a) @ d) / (d @ d), 0, 1); D[:, i] = np.linalg.norm(v - (a + t[:, None] * d), axis=1) * U / b.get('r', 1)
    if 'zone' in b:  # zone du dessin où cet os a le droit d'agir : x0,y0,x1,y1 (au-delà, interdit)
        X0, Y0, X1, Y1 = b['zone']; off = np.maximum.reduce([X0 - qx, qx - X1, Y0 - qy, qy - Y1, np.zeros(n)]); D[:, i] += off * S * U * 5
    if 'sauf' in b:  # rectangle interdit (la main devant un pan de tissu, par exemple)
        X0, Y0, X1, Y1 = b['sauf']; D[:, i] += 5 * ((qx > X0) & (qx < X1) & (qy > Y0) & (qy < Y1))
    if 'dos' in b: D[:, i] += np.maximum(0, (J[b['n']].y - v[:, 1]) * U + b['dos']) * 5   # seulement derrière
    if 'devant' in b: D[:, i] += np.maximum(0, (v[:, 1] - J[b['n']].y) * U - b['devant']) * 5
Wt = 1 / (D + .03) ** 5; Wt /= Wt.sum(1)[:, None]
ed = np.empty(len(me.edges) * 2, 'i4'); me.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2)
deg = np.bincount(ed.ravel(), minlength=n)[:, None]
for _ in range(P.get('lissage', 5)):
    acc = np.zeros_like(Wt); np.add.at(acc, ed[:, 0], Wt[ed[:, 1]]); np.add.at(acc, ed[:, 1], Wt[ed[:, 0]])
    Wt = .5 * Wt + .5 * np.where(deg > 0, acc / np.maximum(deg, 1), Wt)
# un îlot de matière plus petit que la main suit un seul os : pas d'étirement
Wt[Wt < .04] = 0; order = np.argsort(-Wt, 1)[:, :4]; w4 = np.take_along_axis(Wt, order, 1); w4 /= w4.sum(1)[:, None]
for i, nm in enumerate(names): o.vertex_groups.new(name=nm)
for i in range(n):
    for k in range(4):
        if w4[i, k] > 0: o.vertex_groups[int(order[i, k])].add([i], float(w4[i, k]), 'REPLACE')
m = o.modifiers.new('a', 'ARMATURE'); m.object = ao; o.parent = ao
# --- sortie : un sommet par couple (point, texture)
no = np.empty(n * 3, 'f4'); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3)
uvv = np.empty(L * 2, 'f4'); me.uv_layers['uv'].data.foreach_get('uv', uvv); uvv = uvv.reshape(-1, 2)
key = np.concatenate([vi[:, None], np.round(uvv * 65535).astype('i4')], 1); uq, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
tri = np.empty(len(me.polygons) * 3, 'i4'); me.polygons.foreach_get('vertices', tri)
F = inv.reshape(-1, 3)
sol = v[:, 2].min(); pb = np.array([x0, float(J['Root'].y), 0])
def game(p): p = np.atleast_2d(p); return np.stack([-(p[:, 0] - pb[0]) * U, (p[:, 2] - sol) * U, (p[:, 1] - pb[1]) * U], 1)
G = game(v); GN = np.stack([-no[:, 0], no[:, 2], no[:, 1]], 1)
mid = (G.min(0) + G.max(0)) / 2; G -= mid
scale = float(np.abs(G).max()) * 1.0001
idx = {nm: i + 1 for i, nm in enumerate(names)}; bones = []
for b in P['os']:
    p = game(np.array(J[b['n']]))[0] - mid; r = dict(n=b['n'], p=[round(float(x), 4) for x in p])
    if b.get('up'): r['up'] = idx[b['up']]
    if b.get('droit'): e = arm.bones[b['n']]; q = game(np.array(e.tail_local))[0] - game(np.array(e.head_local))[0]; r['dir'] = [round(float(x), 4) for x in q]
    if b.get('comme'): r['like'] = idx[b['comme']]
    if b.get('soft'): r['soft'] = b['soft']
    bones.append(r)
nv = len(uq); rec = np.zeros(nv, dtype=[('p', '<i2', 3), ('n', 'i1', 3), ('u', '<u2', 2), ('b', 'u1', 4), ('w', 'u1', 4)])
s = uq[:, 0]; rec['p'] = np.round(G[s] / scale * 32767); rec['n'] = np.round(GN[s] * 127)
rec['u'][:, 0] = uq[:, 1]; rec['u'][:, 1] = 65535 - uq[:, 2]
wq = np.floor(w4 * 255).astype(int); wq[:, 0] += 255 - wq.sum(1); rec['b'] = order[s]; rec['w'] = wq[s]
ip = np.empty(TEX * TEX * 4, 'f4'); T2.pixels.foreach_get(ip); ip = (np.clip(ip.reshape(TEX, TEX, 4)[::-1], 0, 1) * 255).round().astype('u1'); ip[..., 3] = 255
ip[..., :3] = (ip[..., :3] // 4) * 4 + 2     # aplats : se compresse mieux, invisible à l'œil
hd = json.dumps(dict(nv=nv, nt=len(F), scale=scale, tex=TEX, bones=bones, offset=[round(float(x), 4) for x in mid + np.array([0, -3, 0])])).encode()
assert nv < 65536
with open(out + '/modele.bin', 'wb') as f: f.write(len(hd).to_bytes(4, 'little') + hd + rec.tobytes() + F.astype('<u2').tobytes() + ip.tobytes())
# matière simple pour les photos d'essai
bk.image = T2; em2 = nt.links.new(bk.outputs[0], em.inputs[0]); uu = nt.nodes.new('ShaderNodeUVMap'); uu.uv_map = 'uv'; nt.links.new(uu.outputs[0], bk.inputs[0])
bpy.data.objects.remove(lourd); bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=out + '/modele.blend')
print('FAIT', nv, 'sommets', len(F), 'triangles')
