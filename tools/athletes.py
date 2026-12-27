"""Build the four Coconut Cove skins with Blender 5.3 in background mode.
Coordinates in metres, Z up, -Y forward, the origin between the shoes.
"""
from math import sin, cos, pi
from pathlib import Path
import sys
import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from poses import animate

OUTPUT = HERE.parent / 'public' / 'models'
OUTPUT.mkdir(parents=True, exist_ok=True)
WHITE, NAVY = 'fff8ed', '19233e'
CAST = [('Rafi','2461d8','be7345','211b25',1.00),
        ('Bruno','8544d4','975038','261725',1.18),
        ('Zara','139957','99502c','392127',.94),
        ('Maya','ffc21d','d88b55','231726',.92)]


def skeleton():
    arm = bpy.data.armatures.new('Cove')
    obj = bpy.data.objects.new('Athlete', arm)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, parent, x, z, end):
        b = arm.edit_bones.new(name)
        b.head, b.tail = (x, 0, z), (x, 0, end)
        if parent:
            b.parent = arm.edit_bones[parent]

    bone('Hip', None, 0, .92, 1.04)
    bone('Spine', 'Hip', 0, 1.04, 1.48)
    bone('Head', 'Spine', 0, 1.48, 1.79)
    bone('Eyes', 'Head', 0, 1.648, 1.668)
    bone('Brows', 'Head', 0, 1.686, 1.704)
    bone('Smile', 'Head', 0, 1.576, 1.59)
    for s, side in [(1,'L'),(-1,'R')]:
        bone('Upper'+side, 'Spine', .255*s, 1.38, 1.085)
        bone('Elbow'+side, 'Upper'+side, .255*s, 1.085, .835)
        bone('Hand'+side, 'Elbow'+side, .255*s, .835, .68)
        bone('Thigh'+side, 'Hip', .115*s, .92, .52)
        bone('Knee'+side, 'Thigh'+side, .115*s, .52, .11)
        bone('Foot'+side, 'Knee'+side, .115*s, .11, .03)
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


class Skin:
    def __init__(self):
        self.vertices, self.faces, self.weights, self.colors = [], [], [], []

    def loft(self, bone, color, rings, count=12, wave=None):
        # Elliptical profile rings. A callable assigns smooth weights across a joint.
        start = len(self.vertices)
        for j, (z,x,y,w,d) in enumerate(rings):
            for i in range(count):
                a = 2*pi*i/count
                h = z + (wave(a,z) if wave else 0)
                self.vertices.append((x+w*sin(a), y-d*cos(a), h))
                self.weights.append(bone(h) if callable(bone) else {bone: 1})
                self.colors.append(color(z) if callable(color) else color)
                if j:
                    u = start + (j-1)*count + i
                    v = u+1 if i<count-1 else u+1-count
                    self.faces.append((u,v,v+count,u+count))
        top = len(self.vertices)-count
        self.faces += [tuple(reversed(range(start,start+count))), tuple(range(top,top+count))]

    def oval(self, bone, color, x,y,z, w,d,h, count=10, tilt=0):
        rings = []
        for i in range(7):
            a = (i/6-.5)*3.05
            rings.append((z+h*sin(a), x+tilt*sin(a), y, w*cos(a), d*cos(a)))
        self.loft(bone, color, rings, count)

    def bind(self, name, rig):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = rig
        obj.modifiers.new('Skin','ARMATURE').object = rig
        groups = {b.name:obj.vertex_groups.new(name=b.name) for b in rig.data.bones}
        colors = mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
        palette = {c: tuple(v / 255 for v in bytes.fromhex(c))+(1,) for c in set(self.colors)}
        for i, influences in enumerate(self.weights):
            colors.data[i].color_srgb = palette[self.colors[i]]
            for key, weight in influences.items():
                if weight>0:
                    groups[key].add([i],weight,'REPLACE')
        for face in mesh.polygons:
            face.use_smooth = len(face.vertices)==4
        mat = bpy.data.materials.new('Court fabric')
        mat.use_nodes = True
        tree = mat.node_tree
        col = tree.nodes.new('ShaderNodeVertexColor')
        col.layer_name = 'Tint'
        shader = tree.nodes.get('Principled BSDF')
        shader.inputs['Roughness'].default_value = .78
        tree.links.new(col.outputs[0],shader.inputs['Base Color'])
        obj.data.materials.append(mat)


def joint(a,b,height,spread=.05):
    def weights(z):
        t=max(0,min(1,.5+(z-height)/(2*spread)))
        return {a:t,b:1-t}
    return weights


def build(name,shirt,skin,hair,width):
    body = Skin()
    oval, loft = body.oval,body.loft
    torso = joint('Spine','Hip',1.04,.09)
    wave = {'Rafi':lambda a:.044*sin(2*a),'Bruno':lambda a:.05*abs(sin(a)),
            'Zara':lambda a:.076*sin(a),'Maya':lambda a:-.067*sin(a)}[name]
    def detail(a,z):
        if z>=1.436:
            return -.065*max(0,cos(a))**6
        return wave(a) if 1.22<=z<=1.26 else 0
    loft(torso, lambda z:WHITE if 1.224<=z<=1.252 or z>1.436 else shirt,
         [(z,0,0,r*width,d*width) for z,r,d in [
          (.894,.242,.17),(.92,.237,.164),(.97,.199,.14),(1,.202,.145),
          (1.045,.188,.126),(1.13,.19,.136),(1.223,.212,.146),(1.224,.212,.146),
          (1.252,.219,.15),(1.253,.219,.15),(1.36,.247,.135),(1.436,.14,.108),
          (1.437,.14,.108),(1.465,.087,.084)]],32,detail)
    oval('Spine',skin,0,0,1.48,.086,.085,.127)
    loft('Hip',NAVY,[(.745,0,0,.176*width,.101*width),(.795,0,0,.22*width,.138*width),
                     (.89,0,0,.223*width,.145*width),(.92,0,0,.21*width,.136*width)],20)
    # Ribbon piping, inset arm seams and a small stitched chest crest.
    oval('Spine',WHITE,.108*width,-.121*width,1.323,.022,.009,.024,12)
    oval('Spine',shirt,.108*width,-.128*width,1.323,.014,.006,.016,12)
    for s,side in [(1,'L'),(-1,'R')]:
        leg,knee,foot='Thigh'+side,'Knee'+side,'Foot'+side
        arm,lower,hand='Upper'+side,'Elbow'+side,'Hand'+side
        x=.115*s
        loft(joint(leg,knee,.52,.07),skin,[(z,x,y,r*width,d*width) for z,y,r,d in [
            (.126,0,.041,.053),(.23,0,.048,.059),(.356,.018,.071,.081),
            (.43,.015,.07,.077),(.49,0,.059,.065),(.52,-.008,.064,.067),
            (.56,0,.067,.075),(.67,0,.089,.09),(.79,0,.095,.103)]])
        loft(joint('Hip',leg,.9,.054),NAVY,[(z,x,0,w*width,d*width) for z,w,d in [
            (.627,.108,.118),(.66,.107,.12),(.74,.105,.122),(.835,.11,.13),(.909,.078,.09)]])
        loft(leg,shirt,[(.635,x,0,.11*width,.12*width),(.655,x,0,.11*width,.122*width)])
        oval(leg,WHITE,x+s*.104*width,0,.754,.009,.017,.12,8)
        loft(knee,WHITE,[(.085,x,0,.047,.056),(.17,x,0,.052,.061),(.186,x,0,.053,.062)])
        loft(foot,WHITE,[(.003,x,-.05,.075,.144),(.034,x,-.05,.084,.151),(.054,x,-.05,.083,.147)])
        loft(foot,shirt,[(.043,x,-.05,.081,.148),(.077,x,-.05,.081,.146),
                         (.115,x,-.012,.068,.102),(.133,x,0,.057,.076)])
        for i in range(3):
            oval(foot,WHITE,x,-.088-.021*i,.119-.008*i,.048,.006,.006,8)
        a=.255*s
        loft(joint(arm,lower,1.085,.053),skin,[(z,a,0,w*width,d*width) for z,w,d in [
           (.829,.035,.043),(.9,.043,.05),(1,.061,.062),(1.058,.051,.056),
           (1.087,.052,.055),(1.12,.056,.062),(1.21,.068,.078),(1.32,.071,.078)]])
        oval(arm,shirt,a,0,1.335,.09*width,.102*width,.126,14)
        loft(arm,shirt,[(1.22,a,0,.086*width,.092*width),(1.328,a,0,.09*width,.104*width)])
        loft(arm,WHITE,[(1.222,a,0,.087*width,.094*width),(1.245,a,0,.089*width,.096*width)])
        loft(lower,shirt,[(.85,a,0,.047*width,.05*width),(.913,a,0,.051*width,.056*width)])
        oval(hand,skin,a,0,.796,.039,.053,.067)
        for f in range(4):
            oval(hand,skin,a,-.035+.023*f,.73-abs(f-1)*-.006,.017,.012,.051,7,.012*s)
        oval(hand,skin,a-.027*s,-.048,.784,.017,.021,.048,8,.014*s)
        loft(lower,WHITE,[(.86,a,0,.05*width,.053*width),(.868,a,0,.051*width,.054*width)])
        loft(arm,shirt,[(1.227,a,0,.091*width,.097*width),(1.232,a,0,.091*width,.097*width)])
        for j in range(3):
            oval(arm,WHITE,a+s*(.046+.013*j)*width,0,1.406-.009*j,.012,.055,.008,8)
    # Face profiles, raised brows, layered hair and distinct silhouettes.
    w = {'Rafi':1,'Bruno':1.08,'Maya':.94,'Zara':.97}[name]
    loft('Head',skin,[(z,0,y,r*w,d) for z,y,r,d in [
        (1.509,-.053,.036,.062),(1.518,-.038,.069,.088),(1.542,-.025,.103,.109),
        (1.574,-.006,.121,.134),(1.617,-.002,.136,.143),(1.651,0,.134,.14),
        (1.69,0,.136,.145),(1.738,.004,.132,.138),(1.772,.01,.126,.126),
        (1.804,.01,.082,.11)]],32)
    iris={'Rafi':'643418','Zara':'6b4122','Maya':'532915','Bruno':'382222'}[name]
    locks={'Rafi':'342933','Zara':'512b27','Maya':'34212b','Bruno':'382228'}[name]
    for s in (-1,1):
        oval('Head',skin,.129*s*w,0,1.622,.029,.025,.047)
        oval('Head','874433',.136*s*w,-.016,1.62,.015,.011,.028)
        oval('Eyes',hair,.052*s,-.129,1.651,.033,.015,.021,16)
        oval('Eyes','fffdf6',.052*s,-.132,1.647,.032,.015,.020,16)
        oval('Eyes',iris,.049*s,-.144,1.648,.016,.007,.018,16)
        oval('Eyes','150e17',.049*s,-.149,1.649,.009,.004,.012,12)
        oval('Eyes',WHITE,.049*s+.004,-.153,1.655,.004,.002,.004,8)
        brow=.009 if name in ('Rafi','Bruno') else .006
        oval('Brows',hair,.047*s,-.138,1.686,.032,.008,brow,14,.016*s)
        oval('Brows',hair,.077*s,-.122,1.685,.016,.008,.005,12,-.012*s)
        oval('Head',hair,.115*s,.025,1.694,.037,.083,.079)
    oval('Head',skin,0,-.139,1.637,.015*w,.018,.038,16)
    oval('Head',skin,0,-.151,1.612,.023*w,.023,.016,16)
    for s in [-1,1]:
        oval('Head',skin,s*.016,-.148,1.608,.011,.016,.009,10)
        oval('Head','703321',s*.014,-.163,1.604,.005,.004,.003,8)
    oval('Smile','72332b',0,-.14,1.576,.042,.007,.011,16)
    oval('Smile','fff6dc',0,-.146,1.58,.034,.003,.005,16)
    for s in [-1,1]:
        oval('Smile','673027',s*.036,-.136,1.581,.009,.006,.005,10,.012*s)
    oval('Head',hair,0,.06,1.709,.149*w,.129,.135,16)
    oval('Head',hair,0,.012,1.774,.156*w,.167,.094,18)
    if name=='Bruno':
        loft('Head',hair,[(1.483,0,-.043,.079,.081),(1.526,0,-.029,.133,.112),
                           (1.573,0,-.005,.14,.135)],16)
        for s in (-1,1):
            oval('Head',hair,s*.033,-.134,1.594,.036,.015,.011,12,-.011*s)
        for j in range(15):
            a=(j-7)*.161
            oval('Head',locks if j%3==0 else hair,.113*sin(a),-.122*cos(a)-.02,
                 1.539+.026*abs(sin(a)),.018,.011,.031,8)
            oval('Head',hair,.117*sin(a),-.109*cos(a),1.805,.039,.032,.052,10,.019)
    elif name=='Maya':
        oval('Head',shirt,0,.169,1.775,.062,.07,.063)
        oval('Head',hair,0,.248,1.701,.075,.08,.142,12)
        oval('Head',hair,0,.28,1.562,.06,.045,.112,12,.022)
        for j in range(9):
            oval('Head',locks if j%3==0 else hair,(j-4)*.032,-.109+.005*(j-4)**2,
                 1.747+.012*cos(j),.031,.036,.088,10,.049)
        for s in (-1,1):
            oval('Head','ffce54',s*.13,-.024,1.593,.011,.009,.011)
    else:
        count=21 if name=='Zara' else 14
        for i in range(count):
            angle=i*2*pi/count
            oval('Head',locks if i%4==0 else hair,.129*sin(angle),.01-.125*cos(angle),
                 1.808+.023*sin(5*angle),.052,.058,.064,10,.028*sin(i*1.8))
            if name=='Zara':
                oval('Head',hair,.148*sin(angle),.03-.137*cos(angle),
                     1.74+.028*cos(angle),.048,.051,.052,9)
                oval('Head',locks,.16*sin(angle),.026-.16*cos(angle),
                     1.745+.028*cos(angle),.028,.028,.032,8)
        for j in range(7):
            oval('Head',locks if j%3==1 else hair,(j-3)*.036,-.124+.005*(j-3)**2,
                 1.819+.014*sin(j*4),.04,.04,.069,10,.036)
    if name=='Rafi':
        loft('Head',shirt,[(1.708,0,0,.157,.166),(1.746,0,0,.164,.17),(1.772,0,0,.168,.171)],24)
        oval('Head',shirt,-.153,.049,1.726,.032,.035,.04)
        oval('Head',shirt,-.194,.05,1.692,.024,.016,.077,9,.05)
        oval('Head',shirt,-.19,.08,1.747,.021,.02,.05,9,-.059)
        loft('Head','5d99ff',[(1.717,0,0,.161,.169),(1.723,0,0,.163,.171)],24)
    return body

for athlete in CAST:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps=30
    rig = skeleton()
    build(*athlete).bind(athlete[0],rig)
    animate(rig)
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT / (athlete[0]+'.glb')),
        export_format='GLB', export_animation_mode='ACTIONS',
        export_anim_single_armature=True, export_vertex_color='ACTIVE',
        export_optimize_animation_keep_anim_armature=False,export_morph=False,
        export_anim_slide_to_zero=True,export_frame_range=False, export_yup=True)
