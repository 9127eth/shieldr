"""Build SHIELDR's hangar. Run with Blender in background mode from the project root."""
from pathlib import Path
from math import cos, sin, pi, tau
import bpy

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.filepaths.file_preview_type = 'NONE'

# Hulls point along +X with their decks facing +Z. Each model batches into one
# mesh. The alpha channel marks self-lit panels for the game shader.
carbon, steel, silver, ceramic = '18233a', '546681', 'aebfd7', 'f0f6ff'
copper, orange, glass = 'dd8043', 'ff5826', '076ca4'
ice, amber, plasma = '86faff*', 'ffac43*', '20c5ff*'
lime, red, purple, teal = '67ed3e', 'ff2d38', 'b54aff', '00eecd'
vertices, faces, colors = [], [], []


def part(loops, paint, capped=True):
    start = len(vertices)
    n = len(loops[0])
    for loop in loops:
        vertices.extend(loop)
        colors.extend([paint] * n)
    if capped:
        faces.append(tuple(range(start + n - 1, start - 1, -1)))
    for k in range(len(loops) - 1):
        for i in range(n):
            a, b = start + n*k + i, start + n*k + (i+1) % n
            faces.append((a, b, b+n, a+n))
    if capped:
        faces.append(tuple(range(len(vertices) - n, len(vertices))))


def hull(paint, stations, y=0, z=0, cut=.32):
    # Stations (x, half-span, half-height[, elevation]) loft a chamfered fuselage.
    profile = [(1,1-cut), (1-cut,1), (cut-1,1), (-1,1-cut),
               (-1,cut-1), (cut-1,-1), (1-cut,-1), (1,cut-1)]
    part([[(s[0], y+a*s[1], z+b*s[2]+(s[3] if len(s)>3 else 0))
           for a,b in profile] for s in stations], paint)


def panel(paint, outline, z, h, bevel=.07, side=1):
    cx, cy = (sum(q)/len(outline) for q in zip(*outline))
    area = sum(x*v-y*u for (x,y),(u,v) in zip(outline, outline[1:]+outline[:1]))
    if side*area < 0:
        outline = outline[::-1]
    part([[(cx+(x-cx)*s, side*(cy+(y-cy)*s), z+dz) for x,y in outline]
          for s,dz in [(1-bevel,-h), (1,h*.35), (1-bevel,h)]], paint)


def tile(paint, x,y,z, w,d,h, angle=0):
    panel(paint, [(x+a*cos(angle)-b*sin(angle),y+a*sin(angle)+b*cos(angle))
                  for a,b in [(-w,-d),(w,-d),(w,d),(-w,d)]],z,h)


def disk(paint, x,y,z, r,h, n=10):
    panel(paint, [(x+r*cos(i*tau/n),y+r*sin(i*tau/n)) for i in range(n)], z,h,.17)


def arc(paint, r, width, z, h, a, b, steps):
    part([[(rad*cos(t),rad*sin(t),e) for rad,e in
           [(r+width,z-h),(r-width,z-h),(r-width,z+h),(r+width,z+h)]]
          for t in (a+(b-a)*i/steps for i in range(steps+1))],paint)


def engine(y, r, light=ice, x=-1, z=0):
    for dx, width, paint in [(0,.72,light),(.035,.92,carbon),(.13,1,steel),(.19,1.02,light),(.24,1.08,carbon)]:
        hull(paint,[(x+dx*r,width*r,width*r),(x+(dx+.33)*r,width*r*1.04,width*r*1.04)],y,z,.58)


def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    attr = mesh.color_attributes.new(name="Paint", type='BYTE_COLOR', domain='POINT')
    for p,col in zip(attr.data, colors):
        p.color_srgb = (*[int(col[i:i+2],16)/255 for i in (0,2,4)], .15 if col.endswith('*') else 1.)
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    vertices.clear()
    faces.clear()
    colors.clear()


# Guardian interceptor. Swept ceramic wings, layered heat shields, two vector
# nozzles, armoured canopy and navigation lights. This ship flies on the title screen.
hull(carbon,[(-.98,.21,.09),(-.58,.32,.14),(.19,.23,.13),(1.08,.018,.024)])
hull(ceramic,[(-.72,.16,.105),(-.1,.23,.155),(.44,.15,.112),(1.12,.024,.022,.01)])
hull(orange,[(.77,.095,.079),(.88,.073,.062)],z=.004)
hull(steel,[(.06,.156,.04,.146),(.25,.123,.055,.145),(.64,.062,.021,.082)],cut=.6)
hull(glass,[(-.19,.11,.02,.16),(.09,.145,.108,.166),(.22,.126,.092,.164),(.59,.056,.023,.102)],cut=.64)
hull(ice,[(.14,.003,.007),(.44,.005,.004,-.091)],-.048,.267)
hull(silver,[(-.72,.09,.035),(-.45,.135,.075),(-.14,.12,.058),(.025,.082,.028)],z=.153)
for i in range(6):
    tile(carbon,-.64+i*.052,0,.22,.013,.074,.012)
for s in [-1,1]:
    panel(steel,[(-.84,.22),(.38,.16),(-.83,1.05),(-1.03,1.08),(-.83,.51)],-.045,.053,side=s)
    panel(ceramic,[(-.68,.22),(.25,.2),(-.78,.987),(-.96,1.02),(-.74,.55)],.009,.038,side=s)
    panel(orange,[(-.81,.73),(-.443,.73),(-.65,.895),(-.9,.895)],.046,.009,side=s)
    panel(carbon,[(-.72,.34),(-.04,.39),(-.55,.7),(-.82,.69)],.042,.01,side=s)
    panel(silver,[(-.67,.37),(-.14,.4),(-.56,.65),(-.77,.65)],.055,.015,side=s)
    for i in range(3):
        tile(steel,-.545-.04*i,.46*s,.075,.01,.08,.006,.39*s)
    hull(carbon,[(-1.02,.034,.055),(-.81,.041,.058),(-.43,.012,.012)],1.015*s)
    hull(orange,[(-1.03,.035,.055),(-.9,.045,.063)],1.015*s)
    tile(ice,-.92,1.022*s,.065,.066,.012,.005)
    hull(carbon,[(-.94,.167,.155),(-.58,.181,.175),(.21,.093,.084),(.54,.012,.01)],.297*s)
    hull(ceramic,[(-.74,.164,.16),(-.42,.178,.193),(.02,.13,.129),(.36,.056,.032)],.297*s,.015)
    hull(orange,[(-.66,.176,.183),(-.53,.184,.197)],.297*s,.015)
    hull(steel,[(-.94,.142,.145),(-.77,.159,.17)],.297*s)
    engine(s*.297,.165,ice,-1.045)
    # Vertical fins and radiator stripes
    hull(ceramic,[(-.95,.019,.026,.408),(-.79,.028,.118,.336),(-.58,.035,.067,.24),(-.34,.04,.012,.21)],.32*s)
    hull(orange,[(-.985,.017,.015,.456),(-.78,.031,.031,.444),(-.75,.025,.018,.414)],.32*s)
    for i in range(4):
        tile(carbon,-.28+i*.06,.315*s,.19-i*.009,.018,.069,.009)
    hull(orange,[(.32,.025,.037),(.98,.008,.007,-.045)],s*.105,.048)
    tile(ice,-.71,s*.14,.126,.08,.018,.012)
    tile(amber,-.73,s*.48,.065,.05,.018,.009)
finish('guardian')

# Each hostile is readable at gameplay scale from outline, armor and core color.
for small in [False, True]:
    paint = '36ffb2' if small else lime
    for s in [-1,1]:
        panel(paint,[(-.88,.24),(.9,.04),(-.96,.92),(-.53,.36)],0,.12,.17,s)
        panel('bbff59*',[(-.51,.54),(.66,.09),(-.9,.91)],.126,.01,side=s)
        if not small:
            hull(silver,[(-.91,.095,.12),(-.58,.114,.15),(.07,.021,.019)],.47*s)
    hull(carbon,[(-.96,.25,.18),(-.33,.36,.29),(1,.028,.034)])
    hull(paint,[(-.77,.18,.11),(.08,.245,.22),(.96,.04,.034)],z=.1)
    disk('daff85*',-.25,0,.315,.17,.046)
    engine(0,.23,'92ff54*')
    finish('miniDrone' if small else 'drone')

hull(ceramic,[(-.9,.35,.32),(.42,.38,.36),(.73,.26,.24)])
hull(orange,[(.24,.401,.38),(.54,.38,.36),(1,.025,.025)])
hull(carbon,[(-.82,.37,.35),(-.54,.38,.36)])
for s in [-1,1]:
    panel(red,[(-.93,.2),(.3,.26),(-.62,.69),(-.96,.69)],0,.14,side=s)
    tile(amber,-.66,.48*s,.155,.17,.042,.023)
tile(orange,-.18,0,.35,.27,.11,.06)
engine(0,.32,amber,-1.05)
finish('rocket')

for s in [-1,1]:
    panel(purple,[(-.95,0),(.01,.98),(.91,.3),(-.05,.37)],0,.18,.13,s)
    hull(ceramic,[(-.3,.13,.18),(.18,.14,.19),(.92,.042,.049)],.46*s)
    tile('ff90ff*',.18,.455*s,.201,.28,.06,.02)
disk(carbon,-.11,0,0,.55,.29,8)
disk('ff50ff*',-.11,0,.31,.36,.071,8)
disk('fff2ff*',-.11,0,.4,.19,.04)
finish('shooter')

disk(steel,0,0,0,.72,.17,6)
for i in range(3):
    a = tau*i/3
    tile('baff29',.59*cos(a),.59*sin(a),0,.37,.42,.32,a)
    tile('ddff65*',.64*cos(a),.64*sin(a),.33,.18,.12,.024,a)
disk(carbon,0,0,.26,.38,.14,6)
disk('76ff64*',0,0,.42,.236,.04,6)
finish('splitter')

for i in range(8):
    a = tau*i/8
    arc(teal,.829,.134,0,.14,a+.05,a+.718,2)
    arc(ice,.818,.054,.16,.025,a+.09,a+.68,2)
disk(glass,0,0,0,.62,.31,8)
disk(plasma,0,0,.32,.495,.12,8)
hull(ice,[(-.89,.07,.07),(.19,.16,.096),(1.04,.018,.02)],z=.43)
finish('phaser')

hull(steel,[(-.92,.52,.24),(-.29,.62,.27),(1,.06,.057)])
for s in [-1,1]:
    hull(red,[(-.93,.18,.17),(-.62,.31,.32),(-.12,.32,.34),(.41,.12,.15)],s*.485)
    panel('ff6043',[(-.61,.63),(-.42,.878),(1.06,.078),(.38,.08)],.19,.17,.1,s)
    for i in range(3):
        tile('ff6734*',-.69+.21*i,.5*s,.37,.049,.185,.04,-s*.48)
    engine(s*.46,.226,'ff5236*')
hull(carbon,[(-.87,.204,.21),(-.08,.22,.32),(1.12,.043,.079)],z=.15)
hull('ff3030*',[(-.52,.087,.059),(-.08,.105,.068),(.77,.02,.011,-.186)],z=.465)
finish('shieldBreaker')

hull(steel,[(-.9,.44,.24),(-.17,.89,.27),(.28,.82,.22),(1,.109,.08)])
for s in [-1,1]:
    hull('ff8519',[(-.91,.228,.266),(-.38,.296,.29),(.31,.328,.36),(.86,.078,.117)],s*.478)
    hull(ceramic,[(-.61,.127,.115),(.25,.24,.22),(.51,.129,.119)],s*.479,.212)
    hull(carbon,[(-.56,.111,.102),(.19,.19,.15),(.39,.11,.066)],s*.479,.31)
    for i in range(6):
        tile(amber,-.47+i*.13,.47*s,.456,.026,.085,.029)
    hull(copper,[(-.37,.091,.13),(.04,.139,.171),(.39,.021,.046)],.854*s)
    engine(.454*s,.246,amber,-1.03)
hull(carbon,[(-.97,.176,.16),(.42,.196,.32),(.98,.035,.036)])
for i in range(6):
    tile(amber,-.78+i*.248,0,.211+i*.026,.085,.112,.04)
disk(orange,.25,0,.32,.295,.16,8)
disk('ffd347*',.25,0,.49,.182,.058,8)
finish('carrier')

for s in [-1,1]:
    panel(teal,[(-.75,0),(-.31,.72),(.4,1.05),(.87,.83),(.11,.48),(.21,.08)],0,.25,.15,s)
    hull(silver,[(-.22,.086,.108),(.35,.153,.18),(.94,.03,.03)],.736*s,.137)
    tile(ice,.28,.734*s,.323,.29,.048,.031)
    engine(s*.28,.13,ice,-.73)
disk(carbon,-.198,0,.1,.49,.27,8)
disk(teal,-.198,0,.37,.36,.1)
disk(ice,-.198,0,.465,.22,.086)
finish('siege')

hull(steel,[(-.73,.44,.44),(-.5,.8,.8),(.18,.87,.87),(.76,.48,.48)])
hull(ice,[(-.48,.84,.841),(-.14,.879,.879)])
for s in [-1,1]:
    tile(ceramic,.21,s*.789,0,.49,.154,.42)
    tile(orange,.12,s*.803,.446,.241,.11,.05)
disk(ice,.22,0,.827,.372,.127)
finish('emitter')

# Physical tokens replace the three floating pickups. Queue glyphs stay in the HUD.
for name,paint in [('duration','6fff85'),('width','58aaff'),('itemOrb','fbad46')]:
    disk(carbon,0,0,0,.855,.18,12)
    arc(paint,.835,.083,0,.195,0,tau,24)
    arc(paint+'*',.698,.021,.19,.013,0,tau,32)
    for i in range(4):
        a = i*tau/4
        tile(silver,.88*cos(a),.88*sin(a),0,.117,.156,.197,a)
    if name=='duration':
        for s in [-1,1]:
            tile(paint+'*',0,s*.449,.238,.346,.049,.031)
            panel('dcffef*',[(-.32,s*.338),(.32,s*.338),(0,-s*.069)],.22,.042)
    if name=='width':
        for s in [-1,1]:
            panel(ice,[(s*.164,.299),(s*.57,0),(s*.164,-.299)],.224,.031)
        tile(ice,0,0,.22,.284,.076,.058)
    if name=='itemOrb':
        start = len(vertices)
        arc('fff5aa*',.222,.084,.242,.04,-1.47,pi,15) # move the hook above its dot
        for j in range(start,len(vertices)):
            x,y,z = vertices[j]
            vertices[j] = x,y+.208,z
        tile('fff5aa*',0,-.051,.242,.082,.111,.04)
        disk('fff5aa*',0,-.364,.249,.101,.035)
    finish(name)

dest = root / 'public/assets/orbital'
dest.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(dest / 'fleet.glb'), export_yup=False,
    export_materials='NONE',export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
    export_animations=False, export_texcoords=False)

# Lay out a convenient editable source file with vertex paint visible on open.
for i, obj in enumerate(bpy.context.scene.objects):
    obj.location = ((i%5-2)*3.25, (1-i//5)*3.25, 0)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.region_3d.view_distance = 17
            view.overlay.show_floor = False
bpy.ops.wm.save_as_mainfile(filepath=str(root / 'scripts/blender/hangar.blend'),compress=True)
