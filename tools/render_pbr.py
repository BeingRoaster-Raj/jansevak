"""Run python tools/render_pbr.py [all|street|icons|medals] with bpy 5.
Add --stats-only to verify mesh sharing without rendering any files.
"""
import argparse
import pathlib
from functools import lru_cache
from math import pi, sin, cos

import bpy
import numpy as np
from mathutils import Vector

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("mode", nargs="?", choices=["all","street","icons","medals"], default="all")
parser.add_argument("--stats-only", action="store_true")
parser.add_argument("--no-shadow-map", action="store_true")
parser.add_argument("--output", type=pathlib.Path)
args = parser.parse_args()
mode = args.mode
out = args.output or pathlib.Path(__file__).resolve().parents[1] / "src/assets/pbr"
out = out.resolve()
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.cycles.samples = 12
s.cycles.max_bounces = 5
s.cycles.use_denoising = True
s.render.film_transparent = True
s.render.resolution_percentage = 100
s.render.image_settings.file_format = 'WEBP'
s.render.image_settings.color_mode = 'RGBA'
s.render.image_settings.quality = 93
s.view_settings.view_transform = 'AgX'
s.view_settings.look = 'AgX - Medium High Contrast'
s.world = bpy.data.worlds.new("Sky")
s.world.color = (.49,.58,.72)
bpy.ops.object.camera_add()
s.camera = bpy.context.object
s.camera.data.type = 'ORTHO'
def aim(obj, target=(0,0,0)):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

for xyz, power, size, tint in [
    ((-4,-5,8),920,5,(1,.90,.78)), ((5,-2,4),410,3,(.75,.91,1)),
    ((1,4,6),1100,4,(1,.96,.83)), ((-6,1,1),210,2,(.68,.86,1))]:
    bpy.ops.object.light_add(type='AREA', location=xyz)
    lamp = bpy.context.object
    lamp.data.energy, lamp.data.size, lamp.data.color = power, size, tint
    aim(lamp)

def mat(name, hexcode, metal=0, rough=.36, coat=.12, *, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = tuple((int(hexcode[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Coat Weight'].default_value = coat
    if emission:
        bs.inputs['Emission Color'].default_value = bs.inputs['Base Color'].default_value
        bs.inputs['Emission Strength'].default_value = emission
    return m

teal = mat('Teal enamel','008974',.19,.22,.46)
jade = mat('Jade enamel','0bbda4',.22,.26)
gold = mat('Polished brass','ffb535',.88,.22)
bronze = mat('Copper','e78748',.86,.29)
silver = mat('Brushed nickel','cbdbe9',.92,.28)
navy = mat('Ink alloy','163953',.56,.32)
blue = mat('Azure glaze','1686df',.22,.18,.6)
red = mat('Vermilion enamel','ee4922',.19,.25)
cream = mat('Ivory ceramic','fff3dd')
white = mat('Porcelain','fafbff',.03,.29)
rubber = mat('Rubber','17232f',0,.8)
asphalt = mat('Asphalt','475863',.02,.87,0)
glass = mat('Blue windows','236183',.52,.13,.55)
orange = mat('Marigold','ffae0b',.18,.31)
mint = mat('Mint stucco','77d9c0',0,.68)
leaf = mat('Leaves','52a96b',0,.52)
lime = mat('Spring leaves','9bd048',0,.48)
wood = mat('Cedar','854224',0,.71)
street_led = mat('Amber street LED','ffb340',rough=.24,emission=9)
headlight = mat('Headlight lens','ffe6ad',rough=.16,emission=12)
lit_window = mat('Warm interior','ffbb63',rough=.15,coat=.55,emission=2.4)
beacon = mat('Location beacon','46ffdb',rough=.2,emission=3.5)

# Cache only geometry. Each placement gets its own transform and material slot.
# Bake modifiers once so Cycles can share the evaluated mesh as well.
@lru_cache(maxsize=None)
def geometry(kind, dimensions, bevel=0):
    if kind == "box":
        bpy.ops.mesh.primitive_cube_add(size=1)
        for v in bpy.context.object.data.vertices:
            v.co = tuple(a*b for a,b in zip(v.co, dimensions))
    elif kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=1)
    elif kind == "cylinder":
        base, top, height = dimensions
        bpy.ops.mesh.primitive_cone_add(vertices=72, radius1=base, radius2=top, depth=height)
    elif kind == "ring":
        radius, thickness = dimensions
        bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=thickness,
                                        major_segments=72, minor_segments=16)
    else:
        raise ValueError(kind)
    source = bpy.context.object
    if bevel:
        edges = source.modifiers.new("Rounded edges", "BEVEL")
        edges.width = bevel
        edges.segments = 4
        edges.harden_normals = True
        source.modifiers.new("Normals", "WEIGHTED_NORMAL")
        bpy.ops.object.convert(target="MESH")
    mesh = source.data
    if kind in ("sphere", "ring"):
        for face in mesh.polygons:
            face.use_smooth = True
    mesh.name = "Shared " + kind
    mesh.materials.append(None)
    bpy.data.objects.remove(source, do_unlink=True)
    return mesh


def instance(mesh, location, material, front=False):
    obj = bpy.data.objects.new(mesh.name, mesh)
    s.collection.objects.link(obj)
    obj.location = location
    if front:
        obj.rotation_euler.x = pi/2
    slot = obj.material_slots[0]
    slot.link = "OBJECT"
    slot.material = material
    return obj


def box(x,y,z,w,d,h,m,b=.05):
    return instance(geometry("box", (w,d,h), b), (x,y,z), m)


def ball(x,y,z,r,m,scale=(1,1,1)):
    obj = instance(geometry("sphere", ()), (x,y,z), m)
    obj.scale = tuple(r*factor for factor in scale)
    return obj


def cyl(x,y,z,r,h,m,b=.025,front=False,top=None):
    mesh = geometry("cylinder", (r, r if top is None else top, h), b)
    return instance(mesh, (x,y,z), m, front)


def ring(x,y,z,r,t,m,front=True):
    return instance(geometry("ring", (r,t)), (x,y,z), m, front)


def shape(points,x,y,z,m,depth=.06,b=.025):
    curve=bpy.data.curves.new('Emblem','CURVE')
    curve.dimensions='2D'
    curve.fill_mode='BOTH'
    curve.extrude=depth
    curve.bevel_depth=b
    curve.bevel_resolution=4
    spline=curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for pt,(u,v) in zip(spline.points,points): pt.co=(u,v,0,1)
    spline.use_cyclic_u=True
    obj=bpy.data.objects.new('Emblem',curve)
    s.collection.objects.link(obj)
    obj.location=(x,y,z)
    obj.rotation_euler.x=pi/2
    curve.materials.append(m)
    return obj

def star(x,y,z,r,m):
    shape([(sin(i*pi/5)*r*(.52 if i%2 else 1),cos(i*pi/5)*r*(.52 if i%2 else 1)) for i in range(10)],x,y,z,m,.08*r,.083*r)

def pin(x,y,z,r):
    pts=[(r*cos(t),r*(.58+sin(t))) for t in [-.57+i*(pi+1.14)/72 for i in range(73)]]
    shape(pts+[(0,-1.32*r)],x,y,z,teal,.19*r,.105*r)
    cyl(x,y-.32*r,z+.58*r,.53*r,.12*r,white,.035*r,True)
    ring(x,y-.31*r,z+.58*r,.56*r,.025*r,beacon)

def shadow_receiver(target, span, w, h, street):
    """Bake an orthographic shadow map onto a transparent receiver behind the art."""
    graph = bpy.context.evaluated_depsgraph_get()
    camera = s.camera.matrix_world.to_3x3()
    right, up, view = camera.col
    center = Vector(target)
    scale = span / max(w, h)
    width, height = scale*w, scale*h

    # Street shadows fall on horizontal ground. Small objects sit above a
    # camera-facing studio backdrop with the light slightly above and left.
    if street:
        normal = Vector((0, 0, 1))
        light = Vector((-.29, -.24, 1)).normalized()
        offset = -.85
    else:
        normal = view
        light = (view - .07*right + .13*up).normalized()
        offset = min(view.dot(obj.matrix_world @ Vector(corner))
                     for obj in s.objects if obj.type in {"MESH", "CURVE"}
                     for corner in obj.bound_box) - .04

    lx = up.cross(light).normalized()
    ly = light.cross(lx)
    size = 320 if street else 128
    pitch = span*1.4/size
    origin = center + light*span
    depth = np.full((size, size), np.inf, dtype=np.float32)
    # Raster samples of first-hit depth from the light, reusing Blender's
    # evaluated scene so bevels, curves and linked instances cast shadows.
    for j in range(size):
        row = origin + ly*((j+.5-size/2)*pitch)
        for i in range(size):
            start = row + lx*((i+.5-size/2)*pitch)
            hit, point, *_ = s.ray_cast(graph, start, -light, distance=2*span)
            if hit:
                depth[j,i] = (start-point).dot(light)

    # Reconstruct receiver positions from the camera rays and project into
    # light space. Filter depth comparisons, never the raw depths.
    u = (np.arange(w, dtype=np.float32)+.5)/w - .5
    v = (np.arange(h, dtype=np.float32)+.5)/h - .5
    world = (np.array(center) + u[None,:,None]*width*np.array(right)
             + v[:,None,None]*height*np.array(up))
    t = (offset - world @ np.array(normal))/normal.dot(view)
    relative = world + t[:,:,None]*np.array(view) - np.array(origin)
    x = (relative @ np.array(lx))/pitch + size/2 - .5
    y = (relative @ np.array(ly))/pitch + size/2 - .5
    z = -(relative @ np.array(light))
    # At each texel account for the receiver plane's slope to prevent acne.
    dx = (np.arange(size)+.5-size/2)*pitch
    plane = (normal.dot(origin)-offset + normal.dot(lx)*dx[None,:]
             + normal.dot(ly)*dx[:,None])/normal.dot(light)
    mask = (depth + .18*pitch < plane).astype(np.float32)
    assert mask.any(), "Empty shadow map"
    radius = 6 if street else 5
    kernel = np.exp(-.5*(np.arange(-radius,radius+1)/(radius*.5))**2)
    kernel /= kernel.sum()
    for axis in (0,1):
        mask = np.apply_along_axis(lambda line: np.convolve(line, kernel, 'same'), axis, mask)
    # Bilinear reconstruction avoids visible texel steps on enlarged assets.
    sx, sy = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - sx, y - sy
    inside = (sx>=0)&(sx<size-1)&(sy>=0)&(sy<size-1)&(z>0)
    sx, sy = sx.clip(0,size-2), sy.clip(0,size-2)
    shadow = inside * (
        (1-fy)*((1-fx)*mask[sy,sx] + fx*mask[sy,sx+1])
        + fy*((1-fx)*mask[sy+1,sx] + fx*mask[sy+1,sx+1])
    )
    edge = np.maximum(np.abs(u)[None,:],np.abs(v)[:,None])
    fade = np.clip((.495-edge)/.067,0,1)
    shadow *= fade**2 * (3 - 2*fade)
    rgba = np.ones((h,w,4), dtype=np.float32)
    rgba[:,:,:3] = shadow[:,:,None]*(.22 if street else .24)
    image = bpy.data.images.new("Filtered shadow", width=w, height=h, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(rgba.ravel())
    image.update()

    # Camera-only compositing plane leaves the PBR materials and light paths intact.
    bpy.ops.mesh.primitive_plane_add(size=1, location=center-view*span)
    obj = bpy.context.object
    obj.rotation_euler = s.camera.rotation_euler
    obj.scale = (width,height,1)
    obj.visible_diffuse = obj.visible_glossy = obj.visible_shadow = False
    obj.visible_transmission = obj.visible_volume_scatter = False
    material = bpy.data.materials.new("Contact shadow")
    material.use_nodes = True
    obj.data.materials.append(material)
    nodes = material.node_tree.nodes
    link = material.node_tree.links.new
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    mix = nodes.new("ShaderNodeMixShader")
    ink = nodes.new("ShaderNodeEmission")
    ink.inputs[0].default_value = (.008,.031,.039,1)
    link(tex.outputs["Color"],mix.inputs[0])
    link(nodes.new("ShaderNodeBsdfTransparent").outputs[0],mix.inputs[1])
    link(ink.outputs[0],mix.inputs[2])
    link(mix.outputs[0],nodes.get("Material Output").inputs["Surface"])
    return image, material


def render(name,span=2.65,target=(0,0,0),direction=(2,-8,3),w=224,h=224):
    s.camera.location=Vector(target)+Vector(direction)*2
    aim(s.camera,target)
    s.camera.data.ortho_scale=span
    s.render.resolution_x,s.render.resolution_y=w,h
    s.render.filepath=str(out/(name+'.webp'))
    meshes = [obj.data for obj in s.objects if obj.type == "MESH"]
    unique = len(set(meshes))
    print(f"{name}: {len(meshes)} placements, {unique} unique meshes", flush=True)
    if args.stats_only:
        assert unique < len(meshes) or name not in ("neighbourhood", "bin", "chat")
        if name.startswith("medal-"):
            assert len(meshes) - unique >= 23
        if name == "neighbourhood":
            assert unique * 2 < len(meshes)
    else:
        if not args.no_shadow_map:
            image, material = shadow_receiver(target, span, w, h, name == "neighbourhood")
        bpy.ops.render.render(write_still=True)
        if not args.no_shadow_map:
            bpy.data.materials.remove(material, do_unlink=True)
            bpy.data.images.remove(image, do_unlink=True)
    for obj in list(s.objects):
        if obj.type in {'MESH','CURVE'}: bpy.data.objects.remove(obj,do_unlink=True)

# A low softbox is reflected by the polished fronts of the small icons.
bpy.ops.object.light_add(type='AREA', location=(-2,-6,-1.75))
softbox=bpy.context.object
softbox.data.energy=195
softbox.data.size=3.4
aim(softbox)

def lamp(x,y,z,k):
    cyl(x,y,z+.95*k,.08*k,1.9*k,navy)
    cyl(x,y,z+.2*k,.18*k,.4*k,teal,top=.12*k)
    box(x+.33*k,y,z+1.91*k,.82*k,.15*k,.15*k,navy)
    box(x+.74*k,y,z+1.9*k,.72*k,.44*k,.19*k,teal)
    box(x+.74*k,y,z+1.79*k,.61*k,.38*k,.15*k,street_led)

def bin_model(x,y,z,k):
    box(x,y,z+.8*k,1.25*k,1.1*k,1.48*k,teal,.13*k)
    for i in [-1,0,1]:
        box(x+i*.31*k,y-.55*k,z+.8*k,.11*k,.07*k,.92*k,jade,.03*k)
    box(x,y,z+1.6*k,1.48*k,1.28*k,.22*k,jade,.08*k)
    box(x,y,z+1.76*k,.58*k,.28*k,.16*k,teal,.05*k)
    for i in [-1,1]: cyl(x+i*.5*k,y-.38*k,z+.14*k,.15*k,.15*k,rubber,.02*k,True)

if mode in ('icons','all'):
    pin(0,0,-.08,.81)
    render('pin',2.72,direction=(1,-10,1))
    bin_model(0,0,-.9,1)
    render('bin',2.52)
    box(0,0,-.86,1.65,1.65,.2,rubber,.08)
    for i,m in enumerate([red,white,red,white,red]):
        cyl(0,0,-.6+i*.36,.61-i*.1,.36,m,.007,top=.51-i*.1)
    render('cone',2.78,direction=(3,-9,3))
    pts=[(.76*cos(t),.76*sin(t)-.29) for t in [.56-i*(pi+1.12)/80 for i in range(81)]]
    shape(pts+[(0,1.11)],0,0,0,blue,.04,.12)
    ball(-.36,-.145,-.51,.17,white,(.58,.25,1.3)).rotation_euler.y=-.62
    render('water',2.88,direction=(2,-10,1))
    lamp(-.43,0,-1,1)
    render('light',2.48,direction=(-3,-9,2))
    cyl(0,0,0,1,.31,navy)
    ring(0,0,.15,.92,.075,silver,False)
    for i in range(-2,3):
        box(i*.30,0,.17,.14,1.67-abs(i)*.22,.08,silver,.035)
    render('drain',2.35,direction=(3,-7,9))
    box(0,0,.12,2.04,.52,1.34,teal,.25)
    shape([(-.66,-.89),(-.67,-.41),(-.09,-.41)],0,0,0,teal,.09,.055)
    for x in [-.49,0,.49]: ball(x,-.26,.12,.135,beacon)
    # Keep the softbox reflection off the face behind the glowing dots.
    softbox.hide_render=True
    render('chat',2.49)
    softbox.hide_render=False
    star(0,0,-.06,1.07,gold)
    render('star',2.65,direction=(2,-9,2))
    box(0,0,0,1.57,.26,2.05,teal,.11)
    box(0,-.15,0,1.32,.07,1.76,cream,.03)
    box(0,-.22,.88,.83,.16,.35,gold,.07)
    for i in range(3):
        box(-.43,-.21,.39-i*.43,.2,.04,.19,jade,.02)
        box(.19,-.21,.39-i*.43,.62,.04,.1,navy,.018)
    render('report',2.55,direction=(-3,-9,2))
    ring(0,0,.44,.52,.136,silver)
    box(0,0,-.33,1.65,.75,1.35,teal,.2)
    cyl(0,-.39,-.21,.19,.065,gold,.01,True)
    box(0,-.39,-.43,.17,.07,.37,gold,.025)
    render('lock',2.56)

if mode in ('medals','all'):
    for i,(name,metal) in enumerate(zip(['flag','pin','compass','star','shield','cup'],[bronze,silver,gold,bronze,silver,gold])):
        enamel=[teal,blue,red,navy,teal,navy][i]
        for side in [-1,1]:
            shape([(side*x,z) for x,z in [(.03,-.4),(.41,-1.25),(.64,-.96),(.91,-1.03),(.66,-.27)]],0,.08,0,enamel,.04,.02)
        cyl(0,0,.18,.94,.25,metal,.055,True)
        cyl(0,-.14,.18,.81,.06,enamel,.015,True)
        ring(0,-.17,.18,.835,.049,metal)
        ring(0,-.18,.18,.687,.017,metal)
        for j in range(24):
            a=j*pi/12
            ball(.752*cos(a),-.17,.18+.752*sin(a),.023,metal)
        y=-.22
        if i==0:
            box(-.26,y,.15,.09,.11,.94,metal,.03)
            shape([(-.23,.58),(.42,.52),(.26,.34),(.39,.14),(-.23,.19)],0,y,0,metal,.051)
        if i==1:
            ring(0,y,.33,.24,.1,metal)
            shape([(-.26,.14),(.26,.14),(0,-.3)],0,y,0,metal)
        if i==2:
            ring(0,y,.18,.44,.045,metal)
            shape([(.25,.45),(.1,.07),(-.25,-.09),(-.1,.27)],0,y,0,metal)
        if i==3: star(0,y,.18,.52,metal)
        if i==4:
            shape([(-.38,.47),(0,.64),(.38,.47),(.29,-.02),(0,-.26),(-.29,-.02)],0,y,0,metal)
            star(0,-.32,.25,.2,enamel)
        if i==5:
            for x in [-.3,.3]: ring(x,y,.37,.155,.05,metal)
            cyl(0,y,.37,.125,.42,metal,top=.34)
            cyl(0,y,.04,.065,.34,metal)
            cyl(0,y,-.16,.245,.12,metal,top=.14)
        render('medal-'+name,2.55,(0,0,-.04),(1.6,-10,1.55),224,252)

def house(x,y,w,h,wall,trim):
    box(x,y,h/2,w,1.8,h,wall,.075)
    box(x,y,h,w+.22,2,.18,cream,.05)
    box(x,y,h+.12,w+.07,1.87,.13,trim,.04)
    levels=round(h/1.15)
    for level in range(levels):
        z=(level+.5)*h/levels
        for j in [-1,1]:
            xx=x+j*w*.24
            if level==0 and j==1:
                box(xx,y-.93,.47,.55,.11,.94,navy)
                ball(xx-.15,y-1,.5,.04,gold)
            else:
                box(xx,y-.91,z,.62,.1,.66,white)
                illuminated = level == levels-1 and j == (1 if x < -1 else -1)
                box(xx,y-.98,z,.52,.06,.56,lit_window if illuminated else glass)
                box(xx,y-1.02,z,.035,.03,.55,cream)
                box(xx,y-1.04,z+.34,.74,.34,.09,trim)
        for j in [-1,1]:
            box(x+w*.5,y+j*.39,z,.06,.45,.6,glass)
        if level: box(x,y,z-h/(2*levels),w+.09,1.88,.09,cream)
    if levels>=2:
        cyl(x+.36,y+.2,h+.45,.35,.58,navy)
        for dz in [.22,.45,.71]: ring(x+.36,y+.2,h+dz,.35,.024,glass,False)
        cyl(x+.36,y+.2,h+.78,.24,.1,navy)

def tree(x,y,k):
    cyl(x,y,.75*k,.104*k,1.55*k,wood,top=.075*k)
    for dx,dy,z,r,m in [(-.26,0,1.48,.47,leaf),(.25,.06,1.6,.52,teal),(0,-.04,2,.53,lime)]:
        ball(x+dx*k,y+dy*k,z*k,r*k,m,(1,1,1.2))

def auto(x,y):
    box(x,y,.39,1.62,.86,.53,teal,.15)
    box(x,y,.83,1.5,.82,.61,glass,.16)
    box(x,y,1.13,1.52,.92,.22,orange,.1)
    for j in [-1,1]:
        box(x-.13,y+j*.41,.79,.12,.05,.53,orange)
        box(x-.53,y+j*.42,.77,.37,.06,.44,orange)
        for i in [-1,1]:
            cyl(x+.51*i,y+.43*j,.22,.21,.14,rubber,.025,True)
            cyl(x+.51*i,y+.51*j,.22,.104,.03,silver,.01,True)
        ball(x+.81,y+j*.25,.49,.095,headlight)
    box(x+.8,y,.28,.11,.81,.1,silver)

if mode in ('all','street'):
    bpy.data.objects.remove(softbox,do_unlink=True)
    box(0,0,-.46,8.9,6.35,.73,teal,.32)
    box(0,0,-.21,8.82,6.27,.36,mint,.16)
    box(0,-1.37,-.06,8.75,2.92,.14,asphalt,.07)
    box(0,1.49,.02,8.76,3.12,.25,cream,.12)
    for j in range(-5,6):
        box(j*.77,-1.39,.024,.44,.075,.022,cream,.008)
    for j in range(-10,11):
        box(j*.412,-.115,.088,.4,.21,.18,orange if j%2 else navy,.025)
    for j in range(6):
        box(2.47,-.49-.35*j,.035,.95,.176,.021,white,.01)
    house(-2.45,1.75,2.04,2.4,mint,teal)
    house(-.21,1.76,1.91,3.49,cream,red)
    house(1.93,1.74,1.87,2.26,orange,teal)
    for x,y,k in [(-3.92,1,1.25),(-1.29,.48,.76),(3.65,1.85,1.33),(3.69,.25,.85),(-3.9,-2.78,.91),(3.84,-2.8,.7)]:
        tree(x,y,k)
    for x in [-3.3,1.03,3.24]: lamp(x,.15,.14,.98)
    for x in [-2.7,-2.08]: bin_model(x,.24,.14,.34)
    auto(-2.15,-2.06)
    for r,m in [(.74,teal),(.57,beacon),(.43,jade)]:
        cyl(.68,-1.17,.081-r*.06,r,.018,m,.004)
    pin(.68,-1.17,1.75,.98)
    for x,y,z in [(-3.48,2.2,3.64),(2.96,2.36,3.75)]:
        for dx,dz,r in [(-.4,0,.28),(0,.14,.43),(.42,0,.27)]:
            ball(x+dx,y,z+dz,r,white)
    s.cycles.samples = 24
    render('neighbourhood',11.5,(0,0,1.41),(4,-10,5.45),1280,960)
