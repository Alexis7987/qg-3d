import os
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
OUT_GLB = os.path.join(PROJECT_DIR, "public", "models", "room.glb")
OUT_QA = os.path.join(PROJECT_DIR, "qa", "blender_check.png")

os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(os.path.dirname(OUT_QA), exist_ok=True)

random.seed(42)

# ---------------------------------------------------------------------------
# Scene reset
# ---------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0


def get_collection(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    scene.collection.children.link(col)
    return col


COL_ARCH = get_collection("Architecture")
COL_FURN = get_collection("Furniture")
COL_TECH = get_collection("Tech")
COL_PROPS = get_collection("Props")


# ---------------------------------------------------------------------------
# Color & material helpers
# ---------------------------------------------------------------------------
def hex_to_linear(hex_str):
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))

    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (s2l(r), s2l(g), s2l(b), 1.0)


def make_mat(
    name,
    color="#808080",
    roughness=0.6,
    metallic=0.0,
    emission=None,
    emission_strength=0.0,
    alpha=1.0,
    transmission=0.0,
    ior=1.45,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_linear(color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if transmission > 0.0 and "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_to_linear(emission)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0 or transmission > 0.0:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
    return mat


# Palette (sobre, chaleureuse, anti-néon)
MAT_SOCLE = make_mat("Socle_Mat", "#14171D", roughness=0.78)
MAT_CUT_CAP = make_mat("CutCap_Mat", "#101318", roughness=0.88)
MAT_WALL = make_mat("Wall_Slate", "#1B2028", roughness=0.86)
MAT_BASEBOARD = make_mat("Baseboard_Mat", "#14181F", roughness=0.72)

MAT_WOOD_WALNUT = make_mat("Wood_Walnut", "#4A3222", roughness=0.40)
MAT_WOOD_WALNUT_DARK = make_mat("Wood_Walnut_Dark", "#362317", roughness=0.44)
MAT_WOOD_SLAT = make_mat("Wood_Slat", "#63412A", roughness=0.46)
MAT_PARQUET = [
    make_mat("Parquet_A", "#6B4C35", roughness=0.46),
    make_mat("Parquet_B", "#5E412C", roughness=0.50),
    make_mat("Parquet_C", "#74543B", roughness=0.44),
    make_mat("Parquet_D", "#563B27", roughness=0.52),
]

MAT_RUG = make_mat("Rug_Mat", "#1E222A", roughness=0.95)
MAT_RUG_BORDER = make_mat("Rug_Border", "#171A20", roughness=0.96)
MAT_FELT = make_mat("Acoustic_Felt", "#12151B", roughness=0.97)
MAT_DESK_MAT = make_mat("Desk_Mat_Felt", "#1B1F27", roughness=0.93)

MAT_METAL_BLACK = make_mat("Metal_Black", "#1D2128", roughness=0.38, metallic=0.82)
MAT_METAL_GUN = make_mat("Metal_Gunmetal", "#2C323C", roughness=0.32, metallic=0.88)
MAT_METAL_BRASS = make_mat("Metal_Brass", "#B68C52", roughness=0.34, metallic=0.90)
MAT_PLASTIC_DARK = make_mat("Plastic_Dark", "#1F232B", roughness=0.55)
MAT_FABRIC_CHAIR = make_mat("Fabric_Chair", "#232832", roughness=0.90)
MAT_FABRIC_MESH = make_mat("Fabric_Mesh", "#1A1E26", roughness=0.86)

MAT_KEYCAP = make_mat("Keycap_Slate", "#2D323C", roughness=0.62)
MAT_KEYCAP_MOD = make_mat("Keycap_Mod", "#1D2128", roughness=0.64)
MAT_ACCENT = make_mat("Accent_Amber", "#D97B48", roughness=0.50)

MAT_PC_CASE = make_mat("PC_Case_Mat", "#181B21", roughness=0.42, metallic=0.68)
MAT_PC_PCB = make_mat("PC_PCB_Mat", "#12151A", roughness=0.68, metallic=0.12)
MAT_PC_ALU = make_mat("PC_Alu_Mat", "#3A404B", roughness=0.30, metallic=0.92)
MAT_PC_FAN_BLADE = make_mat("PC_Fan_Blade", "#454D5B", roughness=0.40, metallic=0.35)
MAT_PC_GLASS = make_mat(
    "PC_Glass_Mat", "#9DB0C8", roughness=0.06, metallic=0.05, alpha=0.18, transmission=0.0, ior=1.52
)
MAT_PC_LED = make_mat(
    "PC_LED_Mat", "#FFB86B", roughness=0.20, emission="#FFB86B", emission_strength=2.2
)
MAT_PC_LED_COOL = make_mat(
    "PC_LED_Cool", "#8CB8E8", roughness=0.20, emission="#7FB2EB", emission_strength=1.4
)

MAT_WIN_GLASS = make_mat(
    "Window_Glass_Mat", "#5B88BD", roughness=0.08, metallic=0.04, alpha=0.16, ior=1.50
)
MAT_WIN_BLIND = make_mat("Window_Blind_Mat", "#2A313D", roughness=0.56, metallic=0.25)

MAT_SCREEN_MAIN = make_mat(
    "Screen_Main_Mat", "#101620", roughness=0.18, emission="#2B415C", emission_strength=0.6
)
MAT_SCREEN_SIDE = make_mat(
    "Screen_Side_Mat", "#10151E", roughness=0.18, emission="#25364D", emission_strength=0.5
)

MAT_LAMP_BULB = make_mat(
    "Lamp_Bulb_Mat", "#FFE1B5", roughness=0.15, emission="#FFB86B", emission_strength=8.5
)
MAT_LAMP_INNER = make_mat(
    "Lamp_Inner_Mat", "#F2CFA0", roughness=0.35, emission="#FFB86B", emission_strength=1.2
)

MAT_CERAMIC_CREAM = make_mat("Ceramic_Cream", "#CFC7BA", roughness=0.62)
MAT_CERAMIC_TERRA = make_mat("Ceramic_Terra", "#8F5740", roughness=0.72)
MAT_SOIL = make_mat("Soil_Mat", "#261B14", roughness=0.96)
MAT_COFFEE = make_mat("Coffee_Mat", "#24160E", roughness=0.14)
MAT_LEAF_A = make_mat("Leaf_A", "#35533E", roughness=0.58)
MAT_LEAF_B = make_mat("Leaf_B", "#406147", roughness=0.54)
MAT_STEM = make_mat("Stem_Mat", "#2E4634", roughness=0.70)

MAT_PAPER = make_mat("Paper_Mat", "#DDD6C8", roughness=0.88)
MAT_ART_MAT = make_mat("Art_Mat", "#DCD7CC", roughness=0.86)
MAT_ART_DARK = make_mat("Art_Dark", "#21262F", roughness=0.82)
MAT_ART_BLUE = make_mat("Art_Blue", "#4A6687", roughness=0.82)
MAT_ART_TERRA = make_mat("Art_Terra", "#B06544", roughness=0.80)

BOOK_MATS = [
    make_mat("Book_Slate", "#2D3642", roughness=0.78),
    make_mat("Book_Sand", "#BDB3A2", roughness=0.80),
    make_mat("Book_Charcoal", "#1F232A", roughness=0.76),
    make_mat("Book_Terra", "#8E4F39", roughness=0.76),
    make_mat("Book_Sage", "#46584E", roughness=0.78),
    make_mat("Book_Navy", "#27374B", roughness=0.78),
]


# ---------------------------------------------------------------------------
# Geometry helpers
# ---------------------------------------------------------------------------
def link_obj(obj, col=COL_PROPS, parent=None):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def set_smooth(mesh, smooth=True):
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
    mesh.update()


def make_empty(name, loc=(0, 0, 0), rot=(0, 0, 0), col=COL_PROPS, parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.location = loc
    emp.rotation_euler = rot
    return link_obj(emp, col, parent)


def make_box(
    name,
    size=(1, 1, 1),
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    mat=None,
    bevel=0.004,
    segments=2,
    col=COL_PROPS,
    parent=None,
    smooth=False,
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0.0 and len(bm.edges) > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            offset_type="OFFSET",
            segments=segments,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        set_smooth(mesh, True)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat is not None:
        obj.data.materials.append(mat)
    return link_obj(obj, col, parent)


def make_cyl(
    name,
    radius=0.1,
    radius_top=None,
    depth=1.0,
    verts=24,
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    mat=None,
    bevel=0.0,
    segments=2,
    col=COL_PROPS,
    parent=None,
    smooth=True,
):
    r2 = radius if radius_top is None else radius_top
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=verts,
        radius1=radius,
        radius2=r2,
        depth=depth,
    )
    if bevel > 0.0:
        cap_edges = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if cap_edges:
            bmesh.ops.bevel(
                bm,
                geom=cap_edges,
                offset=bevel,
                offset_type="OFFSET",
                segments=segments,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh, smooth)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat is not None:
        obj.data.materials.append(mat)
    return link_obj(obj, col, parent)


def make_segment_rod(name, p0, p1, radius=0.01, verts=14, mat=None, col=COL_PROPS, parent=None):
    v0 = Vector(p0)
    v1 = Vector(p1)
    diff = v1 - v0
    length = diff.length
    mid = (v0 + v1) * 0.5
    quat = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    obj = make_cyl(
        name,
        radius=radius,
        depth=length,
        verts=verts,
        loc=tuple(mid),
        rot=tuple(quat.to_euler()),
        mat=mat,
        col=col,
        parent=parent,
        smooth=True,
    )
    return obj


def make_uv_quad(name, width, height, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, col=COL_TECH, parent=None):
    """Creates a vertical quad facing -Y in local space with upright UVs (0..1)."""
    hw, hh = width * 0.5, height * 0.5
    verts = [
        (-hw, 0.0, -hh),  # bottom-left
        (hw, 0.0, -hh),   # bottom-right
        (hw, 0.0, hh),    # top-right
        (-hw, 0.0, hh),   # top-left
    ]
    faces = [(0, 1, 2, 3)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for i, uv in enumerate(uvs):
        uv_layer.data[i].uv = uv
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat is not None:
        obj.data.materials.append(mat)
    return link_obj(obj, col, parent)


# ---------------------------------------------------------------------------
# 1. ARCHITECTURE (Room cutaway + diorama socle + parquet + rug)
# ---------------------------------------------------------------------------
ROOM_X0, ROOM_X1 = -2.00, 2.00
ROOM_Y0, ROOM_Y1 = -1.90, 1.90
WALL_T = 0.18
WALL_H = 2.52
SOCLE_H = 0.24
RUG_TOP = 0.012

# Diorama base socle (solid thick plinth underneath floor and walls)
socle_x0, socle_x1 = ROOM_X0 - WALL_T, ROOM_X1
socle_y0, socle_y1 = ROOM_Y0, ROOM_Y1 + WALL_T
make_box(
    "Diorama_Socle",
    size=(socle_x1 - socle_x0, socle_y1 - socle_y0, SOCLE_H),
    loc=((socle_x0 + socle_x1) * 0.5, (socle_y0 + socle_y1) * 0.5, -0.02 - SOCLE_H * 0.5),
    mat=MAT_SOCLE,
    bevel=0.010,
    segments=2,
    col=COL_ARCH,
)

# Subtle recessed architectural shadow line around the lower socle perimeter
make_box(
    "Diorama_Socle_Foot",
    size=(socle_x1 - socle_x0 - 0.08, socle_y1 - socle_y0 - 0.08, 0.028),
    loc=((socle_x0 + socle_x1) * 0.5, (socle_y0 + socle_y1) * 0.5, -0.02 - SOCLE_H - 0.014),
    mat=MAT_CUT_CAP,
    bevel=0.004,
    segments=1,
    col=COL_ARCH,
)

# Subfloor slab
make_box(
    "Floor_Sub",
    size=(ROOM_X1 - ROOM_X0, ROOM_Y1 - ROOM_Y0, 0.012),
    loc=(0.0, 0.0, -0.014),
    mat=MAT_CUT_CAP,
    bevel=0.0,
    col=COL_ARCH,
)

# Staggered warm parquet planks (top exactly Z = 0.0)
parquet_root = make_empty("Floor_Parquet", col=COL_ARCH)
plank_w = 0.20
plank_h = 0.012
plank_l = 0.96
gap = 0.0025
n_rows = int(round((ROOM_X1 - ROOM_X0) / plank_w))
for r in range(n_rows):
    px = ROOM_X0 + (r + 0.5) * plank_w
    offset = (r % 3) * 0.34
    py = ROOM_Y0 - plank_l + offset
    while py < ROOM_Y1:
        y_start = max(ROOM_Y0, py)
        y_end = min(ROOM_Y1, py + plank_l - gap)
        seg_l = y_end - y_start
        if seg_l > 0.04:
            mat = random.choice(MAT_PARQUET)
            make_box(
                f"Plank_{r}_{int((y_start - ROOM_Y0) * 100)}",
                size=(plank_w - gap, seg_l, plank_h),
                loc=(px, (y_start + y_end) * 0.5, -plank_h * 0.5),
                mat=mat,
                bevel=0.0018,
                segments=1,
                col=COL_ARCH,
                parent=parquet_root,
            )
        py += plank_l

# Dark matte rug covering desk + chair footprint (top Z = RUG_TOP = 0.012)
rug_root = make_empty("Rug", col=COL_ARCH)
rug_w, rug_d = 2.86, 2.52
rug_cx, rug_cy = -0.02, 0.52
make_box(
    "Rug_Body",
    size=(rug_w, rug_d, RUG_TOP),
    loc=(rug_cx, rug_cy, RUG_TOP * 0.5),
    mat=MAT_RUG,
    bevel=0.005,
    segments=2,
    col=COL_ARCH,
    parent=rug_root,
)
# Subtle inset border band
for side_name, sz, lc in [
    ("Rug_Trim_N", (rug_w - 0.16, 0.05, 0.002), (rug_cx, rug_cy + rug_d * 0.5 - 0.10, RUG_TOP + 0.0005)),
    ("Rug_Trim_S", (rug_w - 0.16, 0.05, 0.002), (rug_cx, rug_cy - rug_d * 0.5 + 0.10, RUG_TOP + 0.0005)),
    ("Rug_Trim_W", (0.05, rug_d - 0.16, 0.002), (rug_cx - rug_w * 0.5 + 0.10, rug_cy, RUG_TOP + 0.0005)),
    ("Rug_Trim_E", (0.05, rug_d - 0.16, 0.002), (rug_cx + rug_w * 0.5 - 0.10, rug_cy, RUG_TOP + 0.0005)),
]:
    make_box(side_name, size=sz, loc=lc, mat=MAT_RUG_BORDER, bevel=0.001, col=COL_ARCH, parent=rug_root)

# Left Wall (X = -2.00 .. -2.18) with window opening
WIN_Y0, WIN_Y1 = -0.45, 0.90
WIN_Z0, WIN_Z1 = 0.86, 2.08
wall_l_root = make_empty("Wall_Left", col=COL_ARCH)
wx_c = ROOM_X0 - WALL_T * 0.5

# Segments around window opening
make_box("Wall_L_Bottom", (WALL_T, (ROOM_Y1 + WALL_T) - ROOM_Y0, WIN_Z0 + 0.02),
         (wx_c, (ROOM_Y0 + ROOM_Y1 + WALL_T) * 0.5, (WIN_Z0 - 0.02) * 0.5),
         mat=MAT_WALL, bevel=0.003, col=COL_ARCH, parent=wall_l_root)
make_box("Wall_L_Top", (WALL_T, (ROOM_Y1 + WALL_T) - ROOM_Y0, WALL_H - WIN_Z1),
         (wx_c, (ROOM_Y0 + ROOM_Y1 + WALL_T) * 0.5, (WALL_H + WIN_Z1) * 0.5),
         mat=MAT_WALL, bevel=0.003, col=COL_ARCH, parent=wall_l_root)
make_box("Wall_L_Front", (WALL_T, WIN_Y0 - ROOM_Y0, WIN_Z1 - WIN_Z0),
         (wx_c, (ROOM_Y0 + WIN_Y0) * 0.5, (WIN_Z0 + WIN_Z1) * 0.5),
         mat=MAT_WALL, bevel=0.003, col=COL_ARCH, parent=wall_l_root)
make_box("Wall_L_Back", (WALL_T, (ROOM_Y1 + WALL_T) - WIN_Y1, WIN_Z1 - WIN_Z0),
         (wx_c, (WIN_Y1 + ROOM_Y1 + WALL_T) * 0.5, (WIN_Z0 + WIN_Z1) * 0.5),
         mat=MAT_WALL, bevel=0.003, col=COL_ARCH, parent=wall_l_root)

# Crisp cut-cap trim strips along top and front cutaway edges of left wall
make_box("Wall_L_CapTop", (WALL_T + 0.002, (ROOM_Y1 + WALL_T) - ROOM_Y0 + 0.002, 0.018),
         (wx_c, (ROOM_Y0 + ROOM_Y1 + WALL_T) * 0.5, WALL_H + 0.008),
         mat=MAT_CUT_CAP, bevel=0.002, col=COL_ARCH, parent=wall_l_root)
make_box("Wall_L_CapFront", (WALL_T + 0.002, 0.016, WALL_H + 0.036),
         (wx_c, ROOM_Y0 - 0.007, WALL_H * 0.5 - 0.002),
         mat=MAT_CUT_CAP, bevel=0.002, col=COL_ARCH, parent=wall_l_root)
# Left baseboard
make_box("Baseboard_Left", (0.018, ROOM_Y1 - ROOM_Y0, 0.095),
         (ROOM_X0 + 0.009, (ROOM_Y0 + ROOM_Y1) * 0.5, 0.0475),
         mat=MAT_BASEBOARD, bevel=0.002, col=COL_ARCH, parent=wall_l_root)

# Back/Right Wall (Y = 1.90 .. 2.08)
wall_b_root = make_empty("Wall_Back", col=COL_ARCH)
wy_c = ROOM_Y1 + WALL_T * 0.5
make_box("Wall_B_Main", (ROOM_X1 - ROOM_X0, WALL_T, WALL_H + 0.02),
         ((ROOM_X0 + ROOM_X1) * 0.5, wy_c, (WALL_H - 0.02) * 0.5),
         mat=MAT_WALL, bevel=0.003, col=COL_ARCH, parent=wall_b_root)
make_box("Wall_B_CapTop", (ROOM_X1 - ROOM_X0 + 0.002, WALL_T + 0.002, 0.018),
         ((ROOM_X0 + ROOM_X1) * 0.5, wy_c, WALL_H + 0.008),
         mat=MAT_CUT_CAP, bevel=0.002, col=COL_ARCH, parent=wall_b_root)
make_box("Wall_B_CapRight", (0.016, WALL_T + 0.002, WALL_H + 0.036),
         (ROOM_X1 + 0.007, wy_c, WALL_H * 0.5 - 0.002),
         mat=MAT_CUT_CAP, bevel=0.002, col=COL_ARCH, parent=wall_b_root)
make_box("Baseboard_Back", (ROOM_X1 - ROOM_X0, 0.018, 0.095),
         ((ROOM_X0 + ROOM_X1) * 0.5, ROOM_Y1 - 0.009, 0.0475),
         mat=MAT_BASEBOARD, bevel=0.002, col=COL_ARCH, parent=wall_b_root)


# ---------------------------------------------------------------------------
# 2. WINDOW FRAME + BLINDS (Left Wall)
# ---------------------------------------------------------------------------
win_root = make_empty("Window_Frame", col=COL_ARCH)
win_w = WIN_Y1 - WIN_Y0
win_h = WIN_Z1 - WIN_Z0
win_cy = (WIN_Y0 + WIN_Y1) * 0.5
win_cz = (WIN_Z0 + WIN_Z1) * 0.5
ft = 0.045

# Outer casing
make_box("Win_Casing_Bottom", (WALL_T + 0.08, win_w + 0.12, 0.034),
         (wx_c + 0.03, win_cy, WIN_Z0 - 0.008), mat=MAT_METAL_BLACK, bevel=0.004, col=COL_ARCH, parent=win_root)
make_box("Win_Casing_Top", (WALL_T + 0.03, win_w + 0.08, ft),
         (wx_c, win_cy, WIN_Z1 - ft * 0.4), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_ARCH, parent=win_root)
make_box("Win_Casing_L", (WALL_T + 0.03, ft, win_h),
         (wx_c, WIN_Y0 + ft * 0.4, win_cz), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_ARCH, parent=win_root)
make_box("Win_Casing_R", (WALL_T + 0.03, ft, win_h),
         (wx_c, WIN_Y1 - ft * 0.4, win_cz), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_ARCH, parent=win_root)

# Thin interior mullions (2x2 architectural grid)
make_box("Win_Mullion_V", (0.032, 0.022, win_h - 0.06),
         (wx_c - 0.01, win_cy, win_cz), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_ARCH, parent=win_root)
make_box("Win_Mullion_H", (0.032, win_w - 0.06, 0.022),
         (wx_c - 0.01, win_cy, win_cz + 0.08), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_ARCH, parent=win_root)

# Glass pane (will have castShadow = false in Three.js)
make_box("Window_Glass", (0.008, win_w - 0.06, win_h - 0.06),
         (wx_c - 0.025, win_cy, win_cz), mat=MAT_WIN_GLASS, bevel=0.0, col=COL_ARCH, parent=win_root)

# Fine horizontal venetian blinds over the upper ~42% of the window
blind_top_z = WIN_Z1 - 0.075
for i in range(9):
    bz = blind_top_z - i * 0.056
    make_box(f"Window_Blind_{i}", (0.034, win_w - 0.09, 0.004),
             (wx_c + 0.032, win_cy, bz), rot=(0.0, math.radians(-18), 0.0),
             mat=MAT_WIN_BLIND, bevel=0.0006, col=COL_ARCH, parent=win_root)
# Top headrail & two vertical cord tapes
make_box("Window_Blind_Rail", (0.048, win_w - 0.08, 0.030),
         (wx_c + 0.032, win_cy, WIN_Z1 - 0.048), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_ARCH, parent=win_root)
for cy_off in (-0.38, 0.38):
    make_box(f"Window_Blind_Cord_{cy_off:+.2f}", (0.003, 0.003, 0.50),
             (wx_c + 0.032, win_cy + cy_off, blind_top_z - 0.22), mat=MAT_METAL_GUN, bevel=0.0, col=COL_ARCH, parent=win_root)


# ---------------------------------------------------------------------------
# 3. RIGHT/BACK WALL DECOR (Acoustic Wood Slats + Minimalist Wall Frame)
# ---------------------------------------------------------------------------
acoustic_root = make_empty("Acoustic_Panel", col=COL_ARCH)
ac_x0, ac_x1 = -1.24, 1.12
ac_z0, ac_z1 = 0.72, 2.26
ac_w = ac_x1 - ac_x0
ac_h = ac_z1 - ac_z0
ac_cx = (ac_x0 + ac_x1) * 0.5
ac_cz = (ac_z0 + ac_z1) * 0.5

make_box("Acoustic_Backing", (ac_w, 0.012, ac_h),
         (ac_cx, ROOM_Y1 - 0.006, ac_cz), mat=MAT_FELT, bevel=0.001, col=COL_ARCH, parent=acoustic_root)

slat_w = 0.026
slat_d = 0.024
slat_step = 0.051
sx = ac_x0 + 0.022
idx = 0
while sx <= ac_x1 - 0.02:
    make_box(f"Acoustic_Slat_{idx}", (slat_w, slat_d, ac_h),
             (sx, ROOM_Y1 - 0.012 - slat_d * 0.5, ac_cz),
             mat=MAT_WOOD_SLAT, bevel=0.0025, segments=1, col=COL_ARCH, parent=acoustic_root)
    sx += slat_step
    idx += 1

# Minimalist Wall Frame (right of acoustic panel)
frame_root = make_empty("Wall_Frame", loc=(1.55, ROOM_Y1 - 0.015, 1.56), col=COL_PROPS)
fw, fh, fd, fbar = 0.56, 0.72, 0.026, 0.022
make_box("Frame_Top", (fw, fd, fbar), (0, 0, fh * 0.5 - fbar * 0.5), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_PROPS, parent=frame_root)
make_box("Frame_Bot", (fw, fd, fbar), (0, 0, -fh * 0.5 + fbar * 0.5), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_PROPS, parent=frame_root)
make_box("Frame_L", (fbar, fd, fh - fbar * 2), (-fw * 0.5 + fbar * 0.5, 0, 0), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_PROPS, parent=frame_root)
make_box("Frame_R", (fbar, fd, fh - fbar * 2), (fw * 0.5 - fbar * 0.5, 0, 0), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_PROPS, parent=frame_root)
# Passe-partout mat + minimal geometric Bauhaus composition
make_box("Frame_Mat", (fw - fbar * 2, 0.008, fh - fbar * 2), (0, 0.004, 0), mat=MAT_ART_MAT, bevel=0.0, col=COL_PROPS, parent=frame_root)
make_box("Art_Block_Dark", (0.28, 0.004, 0.36), (-0.06, -0.002, -0.06), mat=MAT_ART_DARK, bevel=0.001, col=COL_PROPS, parent=frame_root)
make_cyl("Art_Circle_Terra", radius=0.105, depth=0.005, verts=36,
         loc=(0.075, -0.004, 0.115), rot=(math.radians(90), 0, 0), mat=MAT_ART_TERRA, col=COL_PROPS, parent=frame_root)
make_box("Art_Bar_Blue", (0.14, 0.005, 0.22), (0.095, -0.006, -0.10), mat=MAT_ART_BLUE, bevel=0.001, col=COL_PROPS, parent=frame_root)


# ---------------------------------------------------------------------------
# 4. DESK (Walnut slab + beveled steel frame legs + cable tray + slim drawer)
# ---------------------------------------------------------------------------
DESK_W, DESK_D = 2.36, 0.84
DESK_CX, DESK_CY = 0.0, 1.38
DESK_TOP = 0.75
DESK_THICK = 0.042

desk_root = make_empty("Desk", col=COL_FURN)

make_box(
    "Desk_Top",
    size=(DESK_W, DESK_D, DESK_THICK),
    loc=(DESK_CX, DESK_CY, DESK_TOP - DESK_THICK * 0.5),
    mat=MAT_WOOD_WALNUT,
    bevel=0.006,
    segments=3,
    col=COL_FURN,
    parent=desk_root,
)

# Slim recessed cable grommet
make_box(
    "Desk_Cable_Tray",
    size=(1.10, 0.12, 0.04),
    loc=(-0.05, DESK_CY + 0.28, DESK_TOP - DESK_THICK - 0.05),
    mat=MAT_METAL_BLACK,
    bevel=0.002,
    col=COL_FURN,
    parent=desk_root,
)

# Architectural rectangular loop steel legs (resting on RUG_TOP = 0.012)
leg_t = 0.032
leg_h = (DESK_TOP - DESK_THICK) - RUG_TOP
leg_z_c = RUG_TOP + leg_h * 0.5
leg_d = DESK_D - 0.10
for side, lx in [("L", -1.04), ("R", 1.04)]:
    make_box(f"Desk_Leg_{side}_Front", (leg_t, leg_t, leg_h),
             (lx, DESK_CY - leg_d * 0.5 + leg_t * 0.5, leg_z_c), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_FURN, parent=desk_root)
    make_box(f"Desk_Leg_{side}_Back", (leg_t, leg_t, leg_h),
             (lx, DESK_CY + leg_d * 0.5 - leg_t * 0.5, leg_z_c), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_FURN, parent=desk_root)
    make_box(f"Desk_Leg_{side}_Bot", (leg_t, leg_d, leg_t * 0.85),
             (lx, DESK_CY, RUG_TOP + leg_t * 0.425), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_FURN, parent=desk_root)
    make_box(f"Desk_Leg_{side}_Top", (leg_t, leg_d, leg_t * 0.85),
             (lx, DESK_CY, DESK_TOP - DESK_THICK - leg_t * 0.425), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_FURN, parent=desk_root)

# Rear structural crossbar
make_box("Desk_Crossbar", (2.08, 0.026, 0.042),
         (0.0, DESK_CY + leg_d * 0.5 - 0.02, 0.48), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_FURN, parent=desk_root)

# Slim under-desk drawer on left
make_box("Desk_Drawer_Shell", (0.48, 0.46, 0.085),
         (-0.75, DESK_CY - 0.12, DESK_TOP - DESK_THICK - 0.043), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_FURN, parent=desk_root)
make_box("Desk_Drawer_Front", (0.45, 0.016, 0.068),
         (-0.75, DESK_CY - 0.352, DESK_TOP - DESK_THICK - 0.044), mat=MAT_WOOD_WALNUT_DARK, bevel=0.003, col=COL_FURN, parent=desk_root)
make_box("Desk_Drawer_Handle", (0.11, 0.012, 0.010),
         (-0.75, DESK_CY - 0.365, DESK_TOP - DESK_THICK - 0.044), mat=MAT_METAL_BRASS, bevel=0.002, col=COL_FURN, parent=desk_root)


# ---------------------------------------------------------------------------
# 5. CENTRAL SETUP (Desk mat, Keyboard, Mouse, Monitors, Arm, PC Case, Lamp)
# ---------------------------------------------------------------------------
# Desk mat
make_box("Desk_Mat", (0.94, 0.42, 0.004), (-0.16, 1.24, DESK_TOP + 0.002),
         mat=MAT_DESK_MAT, bevel=0.002, col=COL_TECH)
MAT_TOP = DESK_TOP + 0.004

# Compact 75% mechanical keyboard
kb_root = make_empty("Keyboard", loc=(-0.22, 1.20, MAT_TOP), rot=(math.radians(5.5), 0.0, 0.0), col=COL_TECH)
make_box("KB_Body", (0.326, 0.134, 0.020), (0, 0, 0.010), mat=MAT_METAL_GUN, bevel=0.0035, segments=2, col=COL_TECH, parent=kb_root)
rows = 5
cols = 15
kw, kd = 0.0175, 0.0175
step = 0.0204
start_x = -((cols - 1) * step) * 0.5
start_y = ((rows - 1) * step) * 0.5
for r in range(rows):
    for c in range(cols):
        if r == 4 and 4 <= c <= 9:
            if c == 4:
                make_box("KB_Spacebar", (step * 5.8, kd, 0.008),
                         (start_x + 6.5 * step, start_y - r * step, 0.024),
                         mat=MAT_KEYCAP, bevel=0.0018, segments=1, col=COL_TECH, parent=kb_root)
            continue
        is_esc = (r == 0 and c == 0)
        is_enter = (r == 2 and c == 14)
        is_mod = (c == 0 or c == 14 or r == 4)
        kmat = MAT_ACCENT if is_esc else (MAT_KEYCAP_MOD if is_mod else MAT_KEYCAP)
        make_box(f"Key_{r}_{c}", (kw, kd, 0.008),
                 (start_x + c * step, start_y - r * step, 0.024),
                 mat=kmat, bevel=0.0016, segments=1, col=COL_TECH, parent=kb_root)

# Wireless ergonomic mouse
mouse_root = make_empty("Mouse", loc=(0.14, 1.19, MAT_TOP), rot=(0, 0, math.radians(-8)), col=COL_TECH)
make_box("Mouse_Shell", (0.062, 0.114, 0.032), (0, 0, 0.016),
         mat=MAT_PLASTIC_DARK, bevel=0.014, segments=3, col=COL_TECH, parent=mouse_root, smooth=True)
make_box("Mouse_Wheel", (0.008, 0.022, 0.010), (0, 0.032, 0.032),
         mat=MAT_METAL_GUN, bevel=0.002, col=COL_TECH, parent=mouse_root)

# Monitor arm clamp on desk back edge
arm_root = make_empty("Monitor_Arm", col=COL_TECH)
make_box("Arm_Clamp", (0.095, 0.095, 0.030), (-0.42, 1.76, DESK_TOP + 0.015), mat=MAT_METAL_BLACK, bevel=0.004, col=COL_TECH, parent=arm_root)
make_cyl("Arm_Pole", radius=0.018, depth=0.44, verts=20, loc=(-0.42, 1.76, DESK_TOP + 0.23), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_TECH, parent=arm_root)
make_segment_rod("Arm_Main_Link", (-0.42, 1.76, DESK_TOP + 0.34), (-0.18, 1.60, 1.11), radius=0.015, mat=MAT_METAL_BLACK, col=COL_TECH, parent=arm_root)
make_segment_rod("Arm_Side_Link", (-0.42, 1.76, DESK_TOP + 0.38), (-0.77, 1.54, 1.14), radius=0.014, mat=MAT_METAL_BLACK, col=COL_TECH, parent=arm_root)

# Main Ultrawide Horizontal Monitor (Monitor_Main)
mon_main_root = make_empty("Monitor_Main", loc=(-0.16, 1.56, 1.12), rot=(math.radians(3.0), 0.0, 0.0), col=COL_TECH)
mw, mh, md, mbz = 0.80, 0.36, 0.024, 0.011
make_box("Monitor_Main_Body", (mw, md, mh), (0, 0, 0), mat=MAT_METAL_BLACK, bevel=0.004, segments=2, col=COL_TECH, parent=mon_main_root)
make_box("Monitor_Main_BackHub", (0.14, 0.020, 0.14), (0, md * 0.5 + 0.008, 0), mat=MAT_METAL_GUN, bevel=0.003, col=COL_TECH, parent=mon_main_root)
# Bottom chin LED dot
make_box("Monitor_Main_LED", (0.018, 0.003, 0.003), (mw * 0.5 - 0.05, -md * 0.5 - 0.001, -mh * 0.5 + 0.005),
         mat=MAT_PC_LED_COOL, bevel=0.0, col=COL_TECH, parent=mon_main_root)
make_uv_quad("Monitor_Main_Screen", mw - mbz * 2, mh - mbz * 2,
             loc=(0, -md * 0.5 - 0.0018, 0.002), mat=MAT_SCREEN_MAIN, col=COL_TECH, parent=mon_main_root)

# Secondary Vertical Monitor (Monitor_Side)
mon_side_root = make_empty("Monitor_Side", loc=(-0.76, 1.50, 1.15), rot=(math.radians(2.0), 0.0, math.radians(-26.0)), col=COL_TECH)
sw, sh, sd, sbz = 0.34, 0.54, 0.022, 0.010
make_box("Monitor_Side_Body", (sw, sd, sh), (0, 0, 0), mat=MAT_METAL_BLACK, bevel=0.004, segments=2, col=COL_TECH, parent=mon_side_root)
make_box("Monitor_Side_BackHub", (0.12, 0.018, 0.12), (0, sd * 0.5 + 0.008, 0), mat=MAT_METAL_GUN, bevel=0.003, col=COL_TECH, parent=mon_side_root)
make_uv_quad("Monitor_Side_Screen", sw - sbz * 2, sh - sbz * 2,
             loc=(0, -sd * 0.5 - 0.0018, 0.0), mat=MAT_SCREEN_SIDE, col=COL_TECH, parent=mon_side_root)


# ---------------------------------------------------------------------------
# PC CASE (Right side of desk, panoramic tempered glass showcase, spinning fans)
# ---------------------------------------------------------------------------
pc_root = make_empty("PC_Case", loc=(0.82, 1.38, DESK_TOP), col=COL_TECH)
pw, pd, ph = 0.24, 0.48, 0.45
foot_h = 0.018
base_z = foot_h

# 4 machined feet
for fx in (-pw * 0.38, pw * 0.38):
    for fy in (-pd * 0.38, pd * 0.38):
        make_cyl(f"PC_Foot_{fx:+.2f}_{fy:+.2f}", radius=0.018, depth=foot_h, verts=18,
                 loc=(fx, fy, foot_h * 0.5), mat=MAT_METAL_GUN, bevel=0.002, col=COL_TECH, parent=pc_root)

# Bottom, top, rear, and left (motherboard side) solid chassis panels
t = 0.018
make_box("PC_Bottom", (pw, pd, t), (0, 0, base_z + t * 0.5), mat=MAT_PC_CASE, bevel=0.004, col=COL_TECH, parent=pc_root)
make_box("PC_Top", (pw, pd, t), (0, 0, base_z + ph - t * 0.5), mat=MAT_PC_CASE, bevel=0.004, col=COL_TECH, parent=pc_root)
make_box("PC_Rear", (pw, t, ph), (0, pd * 0.5 - t * 0.5, base_z + ph * 0.5), mat=MAT_PC_CASE, bevel=0.004, col=COL_TECH, parent=pc_root)
make_box("PC_BackWall", (t, pd, ph), (-pw * 0.5 + t * 0.5, 0, base_z + ph * 0.5), mat=MAT_PC_CASE, bevel=0.004, col=COL_TECH, parent=pc_root)
# Slim corner frame post between front & side glass
make_box("PC_Corner_Post", (0.018, 0.018, ph - t * 2),
         (pw * 0.5 - 0.009, -pd * 0.5 + 0.009, base_z + ph * 0.5), mat=MAT_PC_CASE, bevel=0.002, col=COL_TECH, parent=pc_root)
make_box("PC_TopVent", (pw - 0.05, pd - 0.12, 0.004), (0, 0.02, base_z + ph + 0.001), mat=MAT_FELT, bevel=0.001, col=COL_TECH, parent=pc_root)
# Front top power button + subtle amber indicator
make_cyl("PC_Power_Btn", radius=0.008, depth=0.004, verts=16, loc=(0.06, -pd * 0.5 + 0.04, base_z + ph + 0.001), mat=MAT_PC_ALU, col=COL_TECH, parent=pc_root)
make_box("PC_Power_LED", (0.026, 0.004, 0.003), (0.02, -pd * 0.5 + 0.04, base_z + ph + 0.001), mat=MAT_PC_LED, bevel=0.0, col=COL_TECH, parent=pc_root)

# Subtle internal PSU shroud along bottom
make_box("PC_PSU_Shroud", (pw - 0.04, pd - 0.04, 0.095), (-0.005, 0, base_z + t + 0.0475), mat=MAT_PC_PCB, bevel=0.002, col=COL_TECH, parent=pc_root)
# Subtle warm internal LED accent strip along top inner edge
make_box("PC_LED_Bar_Top", (0.008, pd - 0.08, 0.006), (pw * 0.5 - 0.032, 0, base_z + ph - t - 0.006), mat=MAT_PC_LED, bevel=0.0, col=COL_TECH, parent=pc_root)

# Internal components visible through glass (front -Y and right +X)
# Motherboard + VRM heatsinks mounted on left inner wall (-X)
make_box("PC_Motherboard", (0.012, 0.27, 0.28), (-pw * 0.5 + 0.028, 0.06, base_z + 0.265), mat=MAT_PC_PCB, bevel=0.001, col=COL_TECH, parent=pc_root)
make_box("PC_VRM_Heatsink", (0.022, 0.045, 0.10), (-pw * 0.5 + 0.042, 0.16, base_z + 0.33), mat=MAT_PC_ALU, bevel=0.002, col=COL_TECH, parent=pc_root)
# Twin RAM sticks
for ry in (0.00, 0.018):
    make_box(f"PC_RAM_{ry:.3f}", (0.038, 0.007, 0.105), (-pw * 0.5 + 0.056, ry, base_z + 0.31), mat=MAT_PC_ALU, bevel=0.001, col=COL_TECH, parent=pc_root)
# CPU cooler block with subtle glowing warm ring
make_cyl("PC_CPU_Block", radius=0.034, depth=0.040, verts=28,
         loc=(-pw * 0.5 + 0.054, 0.085, base_z + 0.31), rot=(0, math.radians(90), 0), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_TECH, parent=pc_root)
make_cyl("PC_CPU_Ring", radius=0.024, depth=0.003, verts=28,
         loc=(-pw * 0.5 + 0.075, 0.085, base_z + 0.31), rot=(0, math.radians(90), 0), mat=MAT_PC_LED, col=COL_TECH, parent=pc_root)
# Minimalist horizontal GPU with brushed aluminum side & subtle thin warm LED bar
make_box("PC_GPU_Body", (0.118, 0.285, 0.048), (-0.018, 0.045, base_z + 0.195), mat=MAT_METAL_GUN, bevel=0.004, col=COL_TECH, parent=pc_root)
make_box("PC_GPU_LED", (0.003, 0.16, 0.005), (0.042, 0.02, base_z + 0.205), mat=MAT_PC_LED, bevel=0.0, col=COL_TECH, parent=pc_root)


def make_pc_fan(name, loc, axis="Y", radius=0.052, parent=None):
    """Builds a crisp spinning PC fan centered at its exact local pivot."""
    frame_name = f"{name}_Frame"
    # Outer ring/housing (static)
    rot_axis = (math.radians(90), 0, 0) if axis == "Y" else (0, math.radians(90), 0)
    make_cyl(frame_name, radius=radius + 0.007, depth=0.020, verts=28,
             loc=loc, rot=rot_axis, mat=MAT_PC_CASE, bevel=0.002, col=COL_TECH, parent=parent)

    # Spinning hub + 7 angled blades (object origin exactly at fan center!)
    bm = bmesh.new()
    # Central hub
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=18, radius1=0.016, radius2=0.016, depth=0.018)
    for b in range(7):
        ang = (2.0 * math.pi * b) / 7.0
        blade = bmesh.ops.create_cube(bm, size=1.0)
        b_verts = blade["verts"]
        bmesh.ops.scale(bm, vec=(radius - 0.012, 0.016, 0.003), verts=b_verts)
        bmesh.ops.rotate(bm, matrix=Matrix.Rotation(math.radians(28), 3, "X"), verts=b_verts)
        bmesh.ops.translate(bm, vec=((radius + 0.004) * 0.5, 0.0, 0.0), verts=b_verts)
        bmesh.ops.rotate(bm, matrix=Matrix.Rotation(ang, 3, "Z"), verts=b_verts)
    if axis == "Y":
        bmesh.ops.rotate(bm, matrix=Matrix.Rotation(math.radians(90), 3, "X"), verts=bm.verts)
    else:
        bmesh.ops.rotate(bm, matrix=Matrix.Rotation(math.radians(90), 3, "Y"), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh, True)
    fan_obj = bpy.data.objects.new(name, mesh)
    fan_obj.location = loc
    fan_obj.data.materials.append(MAT_PC_FAN_BLADE)
    return link_obj(fan_obj, COL_TECH, parent=parent)


# 2 visible front showcase fans (facing -Y) + 1 side intake fan (facing +X)
make_pc_fan("PC_Fan_1", (0.01, -pd * 0.5 + 0.036, base_z + 0.175), axis="Y", radius=0.056, parent=pc_root)
make_pc_fan("PC_Fan_2", (0.01, -pd * 0.5 + 0.036, base_z + 0.315), axis="Y", radius=0.056, parent=pc_root)
make_pc_fan("PC_Fan_3", (-pw * 0.5 + 0.044, -0.11, base_z + 0.29), axis="X", radius=0.048, parent=pc_root)

# Subtle tempered glass panels (castShadow = false in Three.js)
make_box("PC_Glass_Front", (pw - 0.022, 0.005, ph - t * 2 - 0.004),
         (0.0, -pd * 0.5 + 0.005, base_z + ph * 0.5), mat=MAT_PC_GLASS, bevel=0.0, col=COL_TECH, parent=pc_root)
make_box("PC_Glass_Side", (0.005, pd - 0.022, ph - t * 2 - 0.004),
         (pw * 0.5 - 0.005, 0.0, base_z + ph * 0.5), mat=MAT_PC_GLASS, bevel=0.0, col=COL_TECH, parent=pc_root)


# ---------------------------------------------------------------------------
# 6. ARTICULATED DESK LAMP (Right of main monitor, aiming left-front at keyboard)
# ---------------------------------------------------------------------------
lamp_root = make_empty("Desk_Lamp", loc=(0.50, 1.48, DESK_TOP), col=COL_PROPS)
make_cyl("Lamp_Base", radius=0.075, depth=0.018, verts=32, loc=(0, 0, 0.009), mat=MAT_METAL_BLACK, bevel=0.004, col=COL_PROPS, parent=lamp_root)
make_cyl("Lamp_Stem_Base", radius=0.014, depth=0.040, verts=18, loc=(0, 0, 0.032), mat=MAT_METAL_BRASS, bevel=0.002, col=COL_PROPS, parent=lamp_root)

p_base = (0.0, 0.0, 0.042)
p_elbow = (0.04, -0.01, 0.36)
p_head = (-0.22, -0.24, 0.52)
make_segment_rod("Lamp_Arm_Lower", p_base, p_elbow, radius=0.0085, mat=MAT_METAL_BLACK, col=COL_PROPS, parent=lamp_root)
make_cyl("Lamp_Joint_Elbow", radius=0.014, depth=0.022, verts=18, loc=p_elbow, rot=(math.radians(90), 0, math.radians(-40)), mat=MAT_METAL_BRASS, col=COL_PROPS, parent=lamp_root)
make_segment_rod("Lamp_Arm_Upper", p_elbow, p_head, radius=0.008, mat=MAT_METAL_BLACK, col=COL_PROPS, parent=lamp_root)
make_cyl("Lamp_Joint_Head", radius=0.013, depth=0.022, verts=18, loc=p_head, rot=(math.radians(90), 0, math.radians(-40)), mat=MAT_METAL_BRASS, col=COL_PROPS, parent=lamp_root)

# Conical shade aimed cleanly down toward keyboard center (-0.20, 1.20, 0.76) in world space
shade_world = Vector((0.50 + p_head[0], 1.48 + p_head[1], DESK_TOP + p_head[2]))
aim_target = Vector((-0.18, 1.20, 0.76))
aim_dir = (aim_target - shade_world).normalized()
# Shade local -Z points toward aim_dir
shade_quat = Vector((0, 0, -1)).rotation_difference(aim_dir)
shade_euler = shade_quat.to_euler()
shade_pivot = make_empty("Desk_Lamp_Shade_Pivot", loc=(p_head[0], p_head[1], p_head[2] - 0.01), rot=tuple(shade_euler), col=COL_PROPS, parent=lamp_root)
make_cyl("Lamp_Shade_Cap", radius=0.026, radius_top=0.020, depth=0.042, verts=28,
         loc=(0, 0, 0.012), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_PROPS, parent=shade_pivot)
make_cyl("Lamp_Shade_Cone", radius=0.088, radius_top=0.026, depth=0.115, verts=32,
         loc=(0, 0, -0.056), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_PROPS, parent=shade_pivot)
make_cyl("Lamp_Shade_Inner", radius=0.078, radius_top=0.022, depth=0.006, verts=28,
         loc=(0, 0, -0.108), mat=MAT_LAMP_INNER, col=COL_PROPS, parent=shade_pivot)
# Glowing bulb sphere
bm_bulb = bmesh.new()
bmesh.ops.create_uvsphere(bm_bulb, u_segments=20, v_segments=12, radius=0.026)
m_bulb = bpy.data.meshes.new("Desk_Lamp_Bulb")
bm_bulb.to_mesh(m_bulb)
bm_bulb.free()
set_smooth(m_bulb, True)
bulb_obj = bpy.data.objects.new("Desk_Lamp_Bulb", m_bulb)
bulb_obj.location = (0, 0, -0.088)
bulb_obj.data.materials.append(MAT_LAMP_BULB)
link_obj(bulb_obj, COL_PROPS, parent=shade_pivot)


# ---------------------------------------------------------------------------
# 7. DESK PROPS (Mug, Open Notebook + Pen, Small Desk Plant)
# ---------------------------------------------------------------------------
# Mug
mug_root = make_empty("Mug", loc=(0.40, 1.15, DESK_TOP), rot=(0, 0, math.radians(-30)), col=COL_PROPS)
make_cyl("Mug_Body", radius=0.039, radius_top=0.041, depth=0.092, verts=28,
         loc=(0, 0, 0.046), mat=MAT_CERAMIC_CREAM, bevel=0.004, col=COL_PROPS, parent=mug_root)
make_cyl("Mug_Coffee", radius=0.034, depth=0.006, verts=24,
         loc=(0, 0, 0.088), mat=MAT_COFFEE, col=COL_PROPS, parent=mug_root)
# Curved handle (partial torus arc via 4 segments)
handle_pts = [(0.039, 0, 0.072), (0.062, 0, 0.066), (0.066, 0, 0.042), (0.060, 0, 0.024), (0.038, 0, 0.020)]
for i in range(len(handle_pts) - 1):
    make_segment_rod(f"Mug_Handle_{i}", handle_pts[i], handle_pts[i + 1], radius=0.0055, verts=12,
                     mat=MAT_CERAMIC_CREAM, col=COL_PROPS, parent=mug_root)

# Open notebook + slim metal pen
nb_root = make_empty("Notebook", loc=(-0.74, 1.12, DESK_TOP), rot=(0, 0, math.radians(15)), col=COL_PROPS)
make_box("NB_Cover", (0.29, 0.21, 0.006), (0, 0, 0.003), mat=MAT_PLASTIC_DARK, bevel=0.002, col=COL_PROPS, parent=nb_root)
make_box("NB_Page_L", (0.135, 0.195, 0.010), (-0.070, 0, 0.010), rot=(0, math.radians(2.2), 0), mat=MAT_PAPER, bevel=0.002, col=COL_PROPS, parent=nb_root)
make_box("NB_Page_R", (0.135, 0.195, 0.010), (0.070, 0, 0.010), rot=(0, math.radians(-2.2), 0), mat=MAT_PAPER, bevel=0.002, col=COL_PROPS, parent=nb_root)
make_cyl("NB_Spine", radius=0.005, depth=0.198, verts=12, loc=(0, 0, 0.008), rot=(math.radians(90), 0, 0), mat=MAT_ACCENT, col=COL_PROPS, parent=nb_root)
# Pen
make_cyl("NB_Pen", radius=0.0042, depth=0.145, verts=14,
         loc=(0.068, 0.006, 0.020), rot=(math.radians(90), 0, math.radians(-26)), mat=MAT_METAL_BLACK, col=COL_PROPS, parent=nb_root)


def make_leaf(name, origin, yaw, pitch, length=0.12, width=0.065, mat=MAT_LEAF_A, parent=None):
    bm = bmesh.new()
    verts = [
        (0.0, 0.0, 0.0),
        (-width * 0.52, length * 0.35, 0.012),
        (0.0, length * 0.55, 0.018),
        (width * 0.52, length * 0.35, 0.012),
        (-width * 0.34, length * 0.78, 0.006),
        (width * 0.34, length * 0.78, 0.006),
        (0.0, length, -0.010),
    ]
    faces = [
        (0, 1, 2),
        (0, 2, 3),
        (1, 4, 2),
        (2, 5, 3),
        (2, 4, 6),
        (2, 6, 5),
    ]
    bm_v = [bm.verts.new(v) for v in verts]
    for f in faces:
        bm.faces.new([bm_v[i] for i in f])
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.004)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh, True)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = origin
    obj.rotation_euler = (pitch, 0.0, yaw)
    obj.data.materials.append(mat)
    return link_obj(obj, COL_PROPS, parent=parent)


# Desk potted plant (far left back corner of desk, catches cool window light)
plant_root = make_empty("Plant", loc=(-1.02, 1.60, DESK_TOP), col=COL_PROPS)
make_cyl("Plant_Pot", radius=0.062, radius_top=0.074, depth=0.135, verts=28,
         loc=(0, 0, 0.0675), mat=MAT_CERAMIC_CREAM, bevel=0.006, segments=2, col=COL_PROPS, parent=plant_root)
make_cyl("Plant_Soil", radius=0.066, depth=0.014, verts=24, loc=(0, 0, 0.125), mat=MAT_SOIL, col=COL_PROPS, parent=plant_root)
stem_configs = [
    ((0.0, 0.0, 0.12), (0.04, -0.04, 0.25), 0.11, 0.062, -0.6, 0.25),
    ((0.0, 0.0, 0.12), (-0.05, -0.02, 0.28), 0.12, 0.068, 1.1, 0.20),
    ((0.0, 0.0, 0.12), (0.02, 0.05, 0.29), 0.115, 0.060, 2.7, 0.18),
    ((0.0, 0.0, 0.12), (-0.03, 0.04, 0.23), 0.105, 0.058, 2.1, 0.32),
    ((0.0, 0.0, 0.12), (0.05, 0.02, 0.21), 0.095, 0.052, -1.3, 0.35),
    ((0.0, 0.0, 0.12), (0.0, -0.05, 0.20), 0.10, 0.056, 0.1, 0.38),
    ((0.0, 0.0, 0.12), (-0.01, 0.01, 0.34), 0.105, 0.060, 0.8, 0.10),
]
for idx, (s0, s1, ll, lw, yaw, pitch) in enumerate(stem_configs):
    make_segment_rod(f"Plant_Stem_{idx}", s0, s1, radius=0.004, verts=8, mat=MAT_STEM, col=COL_PROPS, parent=plant_root)
    make_leaf(f"Plant_Leaf_{idx}", s1, yaw, pitch, ll, lw, MAT_LEAF_A if idx % 2 == 0 else MAT_LEAF_B, parent=plant_root)

# Sculptural floor plant in far back-right corner (on floor Z = 0.0)
fp_root = make_empty("Floor_Plant", loc=(1.55, 1.48, 0.0), col=COL_PROPS)
# Low walnut cross-stand
make_cyl("FP_Stand_Ring", radius=0.175, depth=0.022, verts=28, loc=(0, 0, 0.14), mat=MAT_WOOD_WALNUT, bevel=0.003, col=COL_PROPS, parent=fp_root)
for a_deg in (0, 90, 180, 270):
    a = math.radians(a_deg)
    make_box(f"FP_Stand_Leg_{a_deg}", (0.024, 0.024, 0.20),
             (math.cos(a) * 0.155, math.sin(a) * 0.155, 0.10), mat=MAT_WOOD_WALNUT_DARK, bevel=0.003, col=COL_PROPS, parent=fp_root)
make_cyl("FP_Pot", radius=0.135, radius_top=0.162, depth=0.31, verts=32,
         loc=(0, 0, 0.29), mat=MAT_CERAMIC_TERRA, bevel=0.008, segments=2, col=COL_PROPS, parent=fp_root)
make_cyl("FP_Soil", radius=0.148, depth=0.020, verts=28, loc=(0, 0, 0.43), mat=MAT_SOIL, col=COL_PROPS, parent=fp_root)
make_segment_rod("FP_Trunk", (0, 0, 0.43), (0.02, -0.02, 0.88), radius=0.015, verts=12, mat=MAT_STEM, col=COL_PROPS, parent=fp_root)
fp_leaves = [
    ((0.01, 0.0, 0.56), (0.14, -0.10, 0.66), 0.26, 0.15, -0.9, 0.30),
    ((0.01, 0.0, 0.60), (-0.14, -0.08, 0.72), 0.24, 0.14, 1.0, 0.25),
    ((0.01, 0.0, 0.66), (0.12, 0.10, 0.80), 0.25, 0.14, -2.3, 0.22),
    ((0.01, 0.0, 0.70), (-0.12, 0.10, 0.84), 0.22, 0.13, 2.2, 0.28),
    ((0.02, -0.02, 0.78), (0.16, -0.04, 0.96), 0.27, 0.15, -1.4, 0.18),
    ((0.02, -0.02, 0.82), (-0.10, -0.14, 1.00), 0.25, 0.14, 0.6, 0.20),
    ((0.02, -0.02, 0.86), (0.04, 0.14, 1.06), 0.23, 0.13, -3.0, 0.15),
    ((0.02, -0.02, 0.88), (-0.02, -0.02, 1.12), 0.24, 0.14, 1.8, 0.08),
]
for idx, (s0, s1, ll, lw, yaw, pitch) in enumerate(fp_leaves):
    make_segment_rod(f"FP_Stem_{idx}", s0, s1, radius=0.006, verts=8, mat=MAT_STEM, col=COL_PROPS, parent=fp_root)
    make_leaf(f"FP_Leaf_{idx}", s1, yaw, pitch, ll, lw, MAT_LEAF_A if idx % 2 == 0 else MAT_LEAF_B, parent=fp_root)


# ---------------------------------------------------------------------------
# 8. ERGONOMIC OFFICE CHAIR (Slightly pivoted, resting on RUG_TOP = 0.012)
# ---------------------------------------------------------------------------
chair_root = make_empty("Chair", loc=(-0.10, 0.30, RUG_TOP), rot=(0, 0, math.radians(24.0)), col=COL_FURN)

# 5-star curved base with dual-wheel casters resting at local Z = 0.0
wheel_r = 0.026
hub_z = 0.095
make_cyl("Chair_Hub", radius=0.036, depth=0.058, verts=20, loc=(0, 0, hub_z), mat=MAT_METAL_BLACK, bevel=0.003, col=COL_FURN, parent=chair_root)
for i in range(5):
    ang = (2.0 * math.pi * i) / 5.0
    rx = math.cos(ang) * 0.29
    ry = math.sin(ang) * 0.29
    make_segment_rod(f"Chair_Spoke_{i}", (0, 0, hub_z + 0.005), (rx, ry, wheel_r + 0.028),
                     radius=0.015, verts=12, mat=MAT_METAL_GUN, col=COL_FURN, parent=chair_root)
    make_cyl(f"Chair_CasterPin_{i}", radius=0.009, depth=0.030, verts=10,
             loc=(rx, ry, wheel_r + 0.018), mat=MAT_METAL_BLACK, col=COL_FURN, parent=chair_root)
    make_cyl(f"Chair_Wheel_{i}", radius=wheel_r, depth=0.036, verts=18,
             loc=(rx, ry, wheel_r), rot=(math.radians(90), 0, ang), mat=MAT_PLASTIC_DARK, bevel=0.003, col=COL_FURN, parent=chair_root)

# Pneumatic piston & tilt mechanism
make_cyl("Chair_Piston", radius=0.024, depth=0.33, verts=20, loc=(0, 0, hub_z + 0.175), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_FURN, parent=chair_root)
make_box("Chair_TiltBox", (0.19, 0.21, 0.055), (0, -0.02, 0.43), mat=MAT_METAL_BLACK, bevel=0.006, col=COL_FURN, parent=chair_root)

# Seat cushion (contoured soft bevel, facing +Y toward the desk!)
make_box("Chair_Seat", (0.48, 0.46, 0.068), (0, 0.02, 0.485),
         rot=(math.radians(-2.0), 0, 0), mat=MAT_FABRIC_CHAIR, bevel=0.022, segments=3, col=COL_FURN, parent=chair_root, smooth=True)
make_box("Chair_Seat_Shell", (0.44, 0.42, 0.022), (0, 0.02, 0.448),
         mat=MAT_PLASTIC_DARK, bevel=0.008, segments=2, col=COL_FURN, parent=chair_root)

# Curved spine + ergonomic backrest (behind seat at -Y, gently reclined backward)
make_segment_rod("Chair_Spine_A", (0, -0.10, 0.43), (0, -0.24, 0.50), radius=0.019, mat=MAT_METAL_GUN, col=COL_FURN, parent=chair_root)
make_segment_rod("Chair_Spine_B", (0, -0.24, 0.50), (0, -0.30, 0.86), radius=0.016, mat=MAT_METAL_GUN, col=COL_FURN, parent=chair_root)
# Backrest perimeter frame & mesh core (positive X rot reclines top +Z toward -Y)
make_box("Chair_Back_Mesh", (0.44, 0.042, 0.52), (0, -0.245, 0.77),
         rot=(math.radians(8.5), 0, 0), mat=MAT_FABRIC_MESH, bevel=0.016, segments=3, col=COL_FURN, parent=chair_root, smooth=True)
# Subtle lumbar support pad on the rear spine
make_box("Chair_Lumbar", (0.34, 0.026, 0.068), (0, -0.270, 0.67),
         rot=(math.radians(8.5), 0, 0), mat=MAT_METAL_GUN, bevel=0.008, col=COL_FURN, parent=chair_root)
# Compact curved headrest seated neatly behind/above top edge of backrest
make_segment_rod("Chair_Head_Post", (0, -0.29, 0.99), (0, -0.31, 1.11), radius=0.011, mat=MAT_METAL_GUN, col=COL_FURN, parent=chair_root)
make_box("Chair_Headrest", (0.24, 0.048, 0.110), (0, -0.285, 1.125),
         rot=(math.radians(-6.0), 0, 0), mat=MAT_FABRIC_CHAIR, bevel=0.018, segments=3, col=COL_FURN, parent=chair_root, smooth=True)

# T-shaped armrests
for sx in (-0.275, 0.275):
    make_segment_rod(f"Chair_ArmBar_{sx:+.2f}", (sx * 0.70, 0.02, 0.44), (sx, 0.02, 0.49), radius=0.012, mat=MAT_METAL_GUN, col=COL_FURN, parent=chair_root)
    make_cyl(f"Chair_ArmPost_{sx:+.2f}", radius=0.013, depth=0.175, verts=14, loc=(sx, 0.02, 0.575), mat=MAT_METAL_BLACK, col=COL_FURN, parent=chair_root)
    make_box(f"Chair_ArmPad_{sx:+.2f}", (0.076, 0.245, 0.026), (sx, 0.03, 0.668), mat=MAT_PLASTIC_DARK, bevel=0.009, segments=2, col=COL_FURN, parent=chair_root, smooth=True)


# ---------------------------------------------------------------------------
# 9. LEFT WALL SHELF (Books, minimalist box, small lamp/object, game controller)
# ---------------------------------------------------------------------------
shelf_root = make_empty("Shelf", loc=(ROOM_X0, -1.06, 1.48), col=COL_PROPS)
sh_d, sh_w, sh_t = 0.24, 0.88, 0.030
make_box("Shelf_Plank", (sh_d, sh_w, sh_t), (sh_d * 0.5, 0, 0), mat=MAT_WOOD_WALNUT, bevel=0.004, segments=2, col=COL_PROPS, parent=shelf_root)
for by in (-0.30, 0.30):
    make_box(f"Shelf_BracketV_{by:+.2f}", (0.014, 0.022, 0.13), (0.007, by, -0.078), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_PROPS, parent=shelf_root)
    make_box(f"Shelf_BracketH_{by:+.2f}", (0.17, 0.022, 0.014), (0.085, by, -0.020), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_PROPS, parent=shelf_root)

SHELF_TOP = sh_t * 0.5

# Row of books of varied heights & subtle leans
book_specs = [
    (0.032, 0.16, 0.23, 0.0),
    (0.026, 0.15, 0.20, 0.0),
    (0.038, 0.17, 0.25, 0.0),
    (0.024, 0.145, 0.19, 0.0),
    (0.030, 0.16, 0.22, math.radians(-10)),
]
cur_y = -0.37
for i, (bt, bd, bh, lean) in enumerate(book_specs):
    extra_y = 0.025 if lean != 0.0 else 0.0
    make_box(f"Book_{i}", (bd, bt, bh),
             (0.115, cur_y + bt * 0.5 + extra_y, SHELF_TOP + bh * 0.5),
             rot=(lean, 0, 0), mat=BOOK_MATS[i % len(BOOK_MATS)], bevel=0.0025, col=COL_PROPS, parent=shelf_root)
    cur_y += bt + 0.008 + extra_y

# Minimalist lidded matte storage box
make_box("Shelf_Box", (0.145, 0.18, 0.10), (0.115, 0.04, SHELF_TOP + 0.05),
         mat=MAT_CERAMIC_CREAM, bevel=0.004, col=COL_PROPS, parent=shelf_root)
make_box("Shelf_Box_Lid", (0.152, 0.188, 0.020), (0.115, 0.04, SHELF_TOP + 0.105),
         mat=MAT_WOOD_WALNUT_DARK, bevel=0.003, col=COL_PROPS, parent=shelf_root)

# Small decorative ceramic candle / minimalist accent object on top of box
make_cyl("Shelf_Object", radius=0.030, depth=0.068, verts=22,
         loc=(0.115, 0.04, SHELF_TOP + 0.149), mat=MAT_CERAMIC_TERRA, bevel=0.004, col=COL_PROPS, parent=shelf_root)

# Sculpted minimal game controller resting on right side of shelf
ctrl = make_empty("Shelf_Controller", loc=(0.145, 0.28, SHELF_TOP), rot=(0, 0, math.radians(-108)), col=COL_PROPS, parent=shelf_root)
make_box("Ctrl_Body", (0.115, 0.066, 0.024), (0, 0, 0.016), mat=MAT_PLASTIC_DARK, bevel=0.009, segments=2, col=COL_PROPS, parent=ctrl, smooth=True)
make_box("Ctrl_Grip_L", (0.034, 0.062, 0.026), (-0.052, -0.026, 0.014), rot=(0, 0, math.radians(22)), mat=MAT_PLASTIC_DARK, bevel=0.010, segments=2, col=COL_PROPS, parent=ctrl, smooth=True)
make_box("Ctrl_Grip_R", (0.034, 0.062, 0.026), (0.052, -0.026, 0.014), rot=(0, 0, math.radians(-22)), mat=MAT_PLASTIC_DARK, bevel=0.010, segments=2, col=COL_PROPS, parent=ctrl, smooth=True)
for sx in (-0.024, 0.024):
    make_cyl(f"Ctrl_Stick_{sx:+.2f}", radius=0.010, depth=0.012, verts=16, loc=(sx, -0.004, 0.032), mat=MAT_METAL_GUN, bevel=0.002, col=COL_PROPS, parent=ctrl)
make_box("Ctrl_Accent", (0.032, 0.006, 0.003), (0, 0.024, 0.029), mat=MAT_ACCENT, bevel=0.0, col=COL_PROPS, parent=ctrl)

# Secondary compact high shelf behind window corner (quiet balance)
shelf2_root = make_empty("Shelf_BackLeft", loc=(ROOM_X0, 1.44, 1.56), col=COL_PROPS)
make_box("Shelf2_Plank", (0.22, 0.62, 0.028), (0.11, 0, 0), mat=MAT_WOOD_WALNUT, bevel=0.004, col=COL_PROPS, parent=shelf2_root)
for by in (-0.21, 0.21):
    make_box(f"Shelf2_Bracket_{by:+.2f}", (0.16, 0.020, 0.014), (0.08, by, -0.020), mat=MAT_METAL_BLACK, bevel=0.002, col=COL_PROPS, parent=shelf2_root)
make_box("Shelf2_BookA", (0.15, 0.032, 0.21), (0.11, -0.18, 0.014 + 0.105), mat=BOOK_MATS[5], bevel=0.002, col=COL_PROPS, parent=shelf2_root)
make_box("Shelf2_BookB", (0.145, 0.026, 0.185), (0.11, -0.142, 0.014 + 0.0925), mat=BOOK_MATS[1], bevel=0.002, col=COL_PROPS, parent=shelf2_root)
make_box("Shelf2_BookC", (0.16, 0.034, 0.23), (0.11, -0.104, 0.014 + 0.115), mat=BOOK_MATS[2], bevel=0.002, col=COL_PROPS, parent=shelf2_root)
make_cyl("Shelf2_Vase", radius=0.042, radius_top=0.028, depth=0.14, verts=24, loc=(0.11, 0.12, 0.014 + 0.070), mat=MAT_CERAMIC_CREAM, bevel=0.005, col=COL_PROPS, parent=shelf2_root)


# ---------------------------------------------------------------------------
# 10. EXPORT GLB (exclude lights/camera)
# ---------------------------------------------------------------------------
bpy.ops.object.select_all(action="DESELECT")
for obj in bpy.data.objects:
    if obj.type in ("MESH", "EMPTY"):
        obj.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=True,
    export_materials="EXPORT",
    export_texcoords=True,
    export_normals=True,
)
print(f"[EXPORT] Written GLB: {OUT_GLB} ({os.path.getsize(OUT_GLB):,} bytes)")


# ---------------------------------------------------------------------------
# 11. QUICK QA RENDER (qa/blender_check.png)
# ---------------------------------------------------------------------------
world = bpy.data.worlds.new("QA_World")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = hex_to_linear("#0B0D10")
bg.inputs["Strength"].default_value = 0.35

# Warm desk lamp spot
lamp_l_data = bpy.data.lights.new("QA_Lamp_Spot", type="SPOT")
lamp_l_data.energy = 110.0
lamp_l_data.color = hex_to_linear("#FFB86B")[:3]
lamp_l_data.spot_size = math.radians(76)
lamp_l_data.spot_blend = 0.55
lamp_l_data.shadow_soft_size = 0.08
lamp_l = bpy.data.objects.new("QA_Lamp_Spot", lamp_l_data)
lamp_l.location = (0.28, 1.24, 1.22)
direction = Vector((-0.18, 1.18, 0.74)) - lamp_l.location
lamp_l.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(lamp_l)

# Cool moonlight from left window
win_l_data = bpy.data.lights.new("QA_Window_Area", type="AREA")
win_l_data.energy = 115.0
win_l_data.color = hex_to_linear("#6BA4E8")[:3]
win_l_data.size = 1.2
win_l_data.size_y = 1.1
win_l = bpy.data.objects.new("QA_Window_Area", win_l_data)
win_l.location = (-2.65, 0.22, 1.68)
wdir = Vector((0.15, 0.55, 0.65)) - win_l.location
win_l.rotation_euler = wdir.to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(win_l)

# Subtle fill rim
fill_data = bpy.data.lights.new("QA_Fill", type="AREA")
fill_data.energy = 55.0
fill_data.color = hex_to_linear("#C9D6E8")[:3]
fill_data.size = 2.8
fill = bpy.data.objects.new("QA_Fill", fill_data)
fill.location = (3.4, -2.8, 3.2)
fdir = Vector((0, 0.4, 0.8)) - fill.location
fill.rotation_euler = fdir.to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(fill)

# Isometric-style camera (full diorama framing with margin)
cam_data = bpy.data.cameras.new("QA_Cam")
cam_data.lens = 50.0
cam = bpy.data.objects.new("QA_Cam", cam_data)
cam.location = (6.30, -5.85, 4.95)
cdir = Vector((-0.08, 0.16, 0.80)) - cam.location
cam.rotation_euler = cdir.to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(cam)
scene.camera = cam

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 24
scene.cycles.use_denoising = False
scene.render.resolution_x = 960
scene.render.resolution_y = 600
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
scene.render.filepath = OUT_QA

bpy.ops.render.render(write_still=True)
print(f"[QA] Rendered preview: {OUT_QA}")
