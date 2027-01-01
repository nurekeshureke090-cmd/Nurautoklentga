"""
alesia_scene.py - Blender headless render script
Alesia qamali sahnasi: Roman va Galliyalik jangchilar, devorlar, terrain

Ishlatish:
  blender -b -P alesia_scene.py -- --frames 240 --output /tmp/frames/
  ffmpeg -r 24 -i /tmp/frames/frame_%04d.png -c:v libx264 -pix_fmt yuv420p alesia.mp4
"""

import bpy
import math
import random
import sys
import os

# ─── Args ─────────────────────────────────────────────────────────────────────
argv = sys.argv
if "--" in argv:
    argv = argv[argv.index("--") + 1:]
else:
    argv = []

import argparse
parser = argparse.ArgumentParser()
parser.add_argument("--frames", type=int, default=240)
parser.add_argument("--output", type=str, default="/tmp/frames/frame_")
parser.add_argument("--resolution", type=int, default=720)
args, _ = parser.parse_known_args(argv)

# ─── Scene Reset ──────────────────────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = args.frames
scene.render.fps = 24

# ─── Render Settings (EEVEE - fast, no GPU needed) ───────────────────────────
# Engine tanlash: EEVEE_NEXT → EEVEE → Workbench (headless fallback)
for _engine in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE', 'BLENDER_WORKBENCH'):
    try:
        scene.render.engine = _engine
        print(f'[alesia] Render engine: {_engine}')
        break
    except TypeError:
        continue
scene.render.resolution_x = int(args.resolution * 16 / 9)
scene.render.resolution_y = args.resolution
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = args.output

# EEVEE sifat sozlamalari
eevee = scene.eevee
for _attr, _val in [
    ('taa_render_samples', 64),
    ('use_bloom', True),
    ('bloom_intensity', 0.05),
    ('use_ssr', True),
    ('use_gtao', True),
    ('gtao_distance', 0.2),
    ('use_shadow_jittered_viewport', True),
]:
    try:
        setattr(eevee, _attr, _val)
    except AttributeError:
        pass

# ─── World/Sky ────────────────────────────────────────────────────────────────
world = bpy.data.worlds.new("Sky")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.53, 0.70, 0.90, 1.0)   # havo ko'k
bg.inputs[1].default_value = 1.2                         # yorqinlik

# ─── Sun Light ────────────────────────────────────────────────────────────────
bpy.ops.object.light_add(type='SUN', location=(0, 0, 50))
sun = bpy.context.active_object
sun.name = "Sun"
sun.data.energy = 5.0
sun.data.color = (1.0, 0.95, 0.85)
sun.rotation_euler = (math.radians(45), 0, math.radians(-30))
try:
    sun.data.use_shadow = True
except AttributeError:
    pass
try:
    sun.data.shadow_softness_factor = 0.5
except AttributeError:
    pass

# Ambient fill
bpy.ops.object.light_add(type='SUN', location=(0, 0, 30))
fill = bpy.context.active_object
fill.name = "FillLight"
fill.data.energy = 0.8
fill.data.color = (0.7, 0.85, 1.0)   # ko'kimtir fill
fill.rotation_euler = (math.radians(60), 0, math.radians(150))
try:
    fill.data.use_shadow = False
except AttributeError:
    pass

# ─── Materiallar ─────────────────────────────────────────────────────────────

def make_material(name, color, roughness=0.8, metalness=0.0, specular=0.5):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.node_tree.nodes.clear()
    bsdf = mat.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metalness
    try:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    except KeyError:
        try:
            bsdf.inputs["Specular"].default_value = specular
        except KeyError:
            pass
    # Teri uchun subsurface scattering
    if "skin" in name.lower():
        try:
            bsdf.inputs["Subsurface Weight"].default_value = 0.15
            bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.2, 0.1)
        except KeyError:
            try:
                bsdf.inputs["Subsurface"].default_value = 0.15
            except KeyError:
                pass
    out = mat.node_tree.nodes.new("ShaderNodeOutputMaterial")
    mat.node_tree.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat

# Materiallar ro'yxati
M = {
    "grass":    make_material("grass",    (0.35, 0.45, 0.20), 0.95),
    "dirt":     make_material("dirt",     (0.45, 0.32, 0.18), 0.92),
    "stone":    make_material("stone",    (0.55, 0.50, 0.42), 0.88, specular=0.3),
    "wood":     make_material("wood",     (0.45, 0.28, 0.12), 0.85),
    "skin":     make_material("skin",     (0.85, 0.65, 0.48), 0.80),
    "red_cape": make_material("red_cape", (0.72, 0.08, 0.06), 0.75),
    "gold":     make_material("gold",     (0.83, 0.68, 0.22), 0.30, 0.90),
    "iron":     make_material("iron",     (0.65, 0.65, 0.68), 0.40, 0.85),
    "leather":  make_material("leather",  (0.30, 0.20, 0.12), 0.88),
    "teal":     make_material("teal",     (0.08, 0.42, 0.45), 0.75),
}

# ─── Yordamchi funksiyalar ────────────────────────────────────────────────────

def add_cube(name, location, scale, material, collection=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.clear()
    obj.data.materials.append(material)
    obj.hide_render = False
    if collection:
        for coll in obj.users_collection:
            coll.objects.unlink(obj)
        collection.objects.link(obj)
    return obj

def add_cylinder(name, location, radius, depth, material, rotation=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(
        radius=radius, depth=depth,
        location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj

def add_cone(name, location, radius, depth, material):
    bpy.ops.mesh.primitive_cone_add(
        radius1=radius, depth=depth, location=location
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj

# ─── Terrain ─────────────────────────────────────────────────────────────────

def build_terrain():
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0))
    terrain = bpy.context.active_object
    terrain.name = "Terrain"

    # Subdivide
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.subdivide(number_cuts=40)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Displacement
    mod = terrain.modifiers.new("Displace", type='DISPLACE')
    tex = bpy.data.textures.new("TerrainTex", type='CLOUDS')
    tex.noise_scale = 3.0
    tex.noise_depth = 4
    mod.texture = tex
    mod.strength = 3.5
    mod.direction = 'Z'

    bpy.ops.object.modifier_apply(modifier="Displace")
    terrain.data.materials.clear()
    terrain.data.materials.append(M["grass"])

    try:
        terrain.cycles.is_shadow_catcher = False
    except AttributeError:
        pass
    try:
        terrain.hide_render = False
    except AttributeError:
        pass
    return terrain

# ─── Wall (Alesia circular rampart) ──────────────────────────────────────────

def build_wall(radius, count, name_prefix):
    for i in range(count):
        angle = (i / count) * math.pi * 2
        x = math.sin(angle) * radius
        y = math.cos(angle) * radius
        z = 1.5

        width = 3.0 * radius / count

        # Asosiy blok
        color = (0.58, 0.35, 0.20) if i % 2 == 0 else (0.50, 0.30, 0.18)
        mat = make_material(f"{name_prefix}_wall_{i}", color, 0.88)
        add_cube(f"{name_prefix}_block_{i}", (x, y, z), (width, 0.5, 1.5), mat)

        # Battlements
        for j in [-1, 0, 1]:
            bx = x - math.cos(angle) * j * width * 0.6
            by = y + math.sin(angle) * j * width * 0.6
            add_cube(f"{name_prefix}_batt_{i}_{j}", (bx, by, z + 1.8),
                     (width * 0.3, 0.5, 0.6), M["stone"])

        # Minoralar
        if i % 12 == 0:
            add_cube(f"{name_prefix}_tower_{i}", (x, y, z + 3),
                     (1.5, 1.5, 3.5), M["stone"])
            # Bayroq
            add_cylinder(f"{name_prefix}_flag_pole_{i}",
                         (x, y, z + 8), 0.06, 3.5, M["wood"])
            add_cube(f"{name_prefix}_flag_{i}", (x + 0.8, y, z + 9.2),
                     (0.8, 0.05, 0.4), M["red_cape"])

# ─── Daraxt ───────────────────────────────────────────────────────────────────

def build_tree(x, y, z, height, seed):
    rng = random.Random(seed)
    # Tana
    add_cylinder(f"trunk_{seed}", (x, y, z + height*0.4),
                 0.18 + rng.random()*0.08, height*0.85, M["wood"])
    # Toj
    for layer in range(3):
        r = (0.8 + rng.random()*0.6) * (1 - layer * 0.25)
        h = height * 0.5 * (1 - layer * 0.2)
        add_cone(f"crown_{seed}_{layer}",
                 (x + rng.random()*0.2, y + rng.random()*0.2,
                  z + height * (0.75 + layer * 0.18)),
                 r, h,
                 make_material(f"leaves_{seed}_{layer}",
                               (0.12 + rng.random()*0.08,
                                0.38 + rng.random()*0.12,
                                0.10), 0.90))

# ─── Askar (Roman yoki Galliya) ───────────────────────────────────────────────

def build_soldier(x, y, z, angle, soldier_id, is_roman):
    rng = random.Random(soldier_id)
    prefix = f"soldier_{soldier_id}"

    # Oyoqlar
    for side in [-1, 1]:
        leg_x = x + math.cos(angle + math.pi/2) * 0.12 * side
        leg_y = y + math.sin(angle + math.pi/2) * 0.12 * side
        add_cylinder(f"{prefix}_leg_{side}", (leg_x, leg_y, z + 0.5),
                     0.08, 1.0, M["leather"])

    # Gavda
    add_cube(f"{prefix}_body", (x, y, z + 1.35),
             (0.22, 0.14, 0.38),
             M["red_cape"] if is_roman else M["teal"])

    # Zirh
    add_cube(f"{prefix}_armor", (x, y, z + 1.45),
             (0.26, 0.16, 0.30),
             M["iron"] if is_roman else M["leather"])

    # Bosh / yuz (sphere bilan)
    bpy.ops.mesh.primitive_uv_sphere_add(
        radius=0.15,
        location=(x, y, z + 1.95),
        segments=12, ring_count=8
    )
    head = bpy.context.active_object
    head.name = f"{prefix}_head"
    head.data.materials.clear()
    head.data.materials.append(M["skin"])

    # Ko'z (kichik qora sfera)
    for ex, ez in [(-0.05, 0.05), (0.05, 0.05)]:
        bpy.ops.mesh.primitive_uv_sphere_add(
            radius=0.025,
            location=(x + ex, y - 0.14, z + 1.95 + ez),
            segments=6, ring_count=4
        )
        eye = bpy.context.active_object
        eye.name = f"{prefix}_eye_{ex}"
        mat = make_material(f"eye_{soldier_id}_{ex}", (0.05, 0.05, 0.05), 0.1, 0.0)
        eye.data.materials.clear()
        eye.data.materials.append(mat)

    # Dubulg'a
    bpy.ops.mesh.primitive_uv_sphere_add(
        radius=0.18,
        location=(x, y, z + 2.05),
        segments=12, ring_count=6
    )
    helmet = bpy.context.active_object
    helmet.name = f"{prefix}_helmet"
    helmet.data.materials.clear()
    helmet.data.materials.append(M["gold"] if is_roman else M["iron"])

    # Plume (roman uchun)
    if is_roman:
        add_cube(f"{prefix}_plume", (x, y - 0.05, z + 2.28),
                 (0.04, 0.10, 0.12), M["red_cape"])

    # Qalqon
    shield_x = x + math.cos(angle + math.pi/2) * 0.32
    shield_y = y + math.sin(angle + math.pi/2) * 0.32
    add_cube(f"{prefix}_shield", (shield_x, shield_y, z + 1.40),
             (0.05, 0.32, 0.50),
             M["red_cape"] if is_roman else M["teal"])

    # Naiza
    bpy.ops.mesh.primitive_cylinder_add(
        radius=0.02, depth=2.5,
        location=(x - math.cos(angle+math.pi/2)*0.28,
                  y - math.sin(angle+math.pi/2)*0.28,
                  z + 1.5),
        rotation=(0.3, 0, angle)
    )
    spear = bpy.context.active_object
    spear.name = f"{prefix}_spear"
    spear.data.materials.clear()
    spear.data.materials.append(M["wood"])

# ─── Sahna qurilishi ──────────────────────────────────────────────────────────

print("[alesia] Terrain qurilmoqda...")
build_terrain()

print("[alesia] Ichki devor qurilmoqda...")
build_wall(38, 36, "inner")

print("[alesia] Tashqi devor qurilmoqda...")
build_wall(56, 48, "outer")

print("[alesia] Daraxtlar qurilmoqda...")
rng = random.Random(42)
for i in range(60):
    angle = rng.random() * math.pi * 2
    radius = 70 + rng.random() * 40
    tx = math.sin(angle) * radius
    ty = math.cos(angle) * radius
    build_tree(tx, ty, 0, 2.5 + rng.random() * 3.5, i)

print("[alesia] Roman armiyasi qurilmoqda...")
for i in range(120):
    j = i % 24
    l = i // 24
    angle = (j - 12) * 0.04
    radius = 42 + l * 2.0
    px = math.sin(angle) * radius
    py = math.cos(angle) * radius
    build_soldier(px, py, 0, angle, i, True)

print("[alesia] Galliya armiyasi qurilmoqda...")
for i in range(80):
    angle = (i % 20 - 10) * 0.03 + rng.random() * 0.02
    radius = 60 + i // 20 * 2.5 + rng.random()
    px = math.sin(angle) * radius
    py = math.cos(angle) * radius
    build_soldier(px, py, 0, angle + math.pi, i + 500, False)

# ─── Kamera ───────────────────────────────────────────────────────────────────

bpy.ops.object.camera_add(location=(-13, 77, 21))
cam = bpy.context.active_object
cam.name = "MainCamera"
scene.camera = cam

# Kamera doimo (0,0,8) ga qarasin
constraint = cam.constraints.new(type='TRACK_TO')
bpy.ops.object.empty_add(location=(0, 0, 8))
target = bpy.context.active_object
target.name = "CameraTarget"
constraint.target = target
constraint.track_axis = 'TRACK_NEGATIVE_Z'
constraint.up_axis = 'UP_Y'

# Kamera animatsiyasi
cam.location = (-13, 77, 21)
cam.keyframe_insert(data_path="location", frame=1)
cam.location = (13, 60, 14)
cam.keyframe_insert(data_path="location", frame=args.frames)

# ─── Render ───────────────────────────────────────────────────────────────────

os.makedirs(os.path.dirname(args.output), exist_ok=True)
print(f"[alesia] Render boshlanyabdi: {args.frames} ta frame → {args.output}")
bpy.ops.render.render(animation=True)
print("[alesia] Render tugadi!")
