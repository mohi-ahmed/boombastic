"""In-place actions. Frame nine is the throw contact. World travel belongs to the game."""
from math import radians, sin, cos, pi
import bpy
from mathutils import Euler, Vector

CLIPS={'Idle':60,'Run':16,'StrafeLeft':16,'StrafeRight':16,'Hold':30,
       'ThrowLow':17,'ThrowHigh':17,'Jump':24,'Dive':5,'GetUp':10,
       'Collect':30,'Hit':9,'RadishBlock':12,'Victory':36,'Defeat':36}


def pose(name,t):
    phase = 2*pi*t
    pulse = sin(phase)
    reach = sin(pi*t)
    low = 0
    forward = 0
    angles={'Spine':(4+pulse*1.6,0,0),'Head':(-4,0,pulse*4)}
    for side,s in [('R',-1),('L',1)]:
        upper, elbow, hand = 'Upper'+side, 'Elbow'+side, 'Hand'+side
        leg, knee, foot = 'Thigh'+side, 'Knee'+side, 'Foot'+side
        angles[upper]=(6,-s*13,0)
        angles[elbow]=(-17,0,0)
        angles[leg]=(-6,-s*5,0)
        angles[knee]=(10,0,0)
        angles[foot]=(-4,0,0)
        if name in ('Run','StrafeLeft','StrafeRight'):
            lateral={'Run':0,'StrafeLeft':1,'StrafeRight':-1}[name]
            low = .063*pulse*pulse-.043
            swing = s*pulse
            angles['Hip']=(0,3*pulse,5*pulse)
            angles['Spine']=(13+2*cos(phase*2),6*lateral,8*pulse)
            angles['Head']=(-10,-2*pulse,-11*pulse)
            angles[leg]=(-17+(7 if lateral else 37)*swing-8*max(0,-s*cos(phase)),
                         -s*9+21*lateral*swing,0)
            angles[knee]=(28-8*swing+64*max(0,-s*cos(phase)),0,0)
            angles[foot]=(-11-17*swing-10*s*cos(phase),0,0)
            angles[upper]=(22-48*swing,-s*14,4*pulse)
            angles[elbow]=(-72+14*s*cos(phase),0,0)
            angles[hand]=(-7*swing,0,0)
        elif name in ('Hold','ThrowLow','ThrowHigh'):
            angles[upper]=(-43,-s*6,-s*12)
            angles[elbow]=(-71,0,-s*10)
            angles[hand]=(0,s*9,-s*24)
            angles['Spine']=(5+pulse*2,0,0)
            if name!='Hold':
                # Wind back, pitch into release, then follow through.
                high=name=='ThrowHigh'
                wind=sin(pi*min(t*17/9,1))**2
                pitch=min(1,max(0,(t*17-5)/4))
                pitch=pitch*pitch*(3-2*pitch)
                out=cos(pi*.5*max(0,t*17-9)/8)
                throw=pitch*out
                follow=sin(pi*max(0,t*17-9)/8)
                angles['Spine']=(4+throw*(12 if high else 42),12*wind,-26*wind+25*throw)
                angles['Head']=(-14*throw,-6*wind,26*wind-20*throw)
                low=-.185*throw if not high else -.035*throw
                angles[leg]=(-12+14*s*wind-46*throw*(not high),-s*10,0)
                angles[knee]=(19+62*throw*(not high),0,0)
                angles[foot]=(-7-26*throw*(not high),0,0)
                if s<0:
                    angles[upper]=(-43+(165 if high else 96)*wind-(51 if high else 9)*throw-16*follow,
                                   9+54*wind-22*follow,-8*throw-28*follow)
                    angles[elbow]=(-71+57*throw-15*wind,0,0)
                    angles[hand]=(18*wind-29*follow,-10,-14*throw)
                else:
                    angles[upper]=(-43-32*wind+80*throw,-18,0)
        elif name=='Jump':
            gather=max(0,1-abs(t-.925)*10)
            angles['Spine']=(6+13*gather,3*reach,0)
            angles[leg]=(-6-(63+s*9)*reach-28*gather,-s*(5+6*reach),0)
            angles[knee]=(10+86*reach+49*gather,0,0)
            angles[foot]=(-4-23*reach-21*gather,0,0)
            angles[upper]=(14*s*reach,-s*(13+104*reach),0)
            angles[elbow]=(-17-23*reach,0,0)
            low=-.06*gather
        elif name in ('Dive','GetUp'):
            amount=t*t*(3-2*t) if name=='Dive' else 1-t*t*(3-2*t)
            low=-.725*amount
            forward=.01*amount
            angles['Hip']=(90*amount,0,0)
            angles['Spine']=(0,0,0)
            angles['Head']=(-16*amount,0,0)
            angles[upper]=(-151*amount,-s*14,0)
            angles[elbow]=(-20*amount-44*reach,0,0)
            angles[leg]=(0,-s*8,0)
            angles[knee]=(6*amount+32*reach,0,0)
        elif name in ('Collect','RadishBlock'):
            c=min(1,t*5) if name=='Collect' else reach
            low=-.32*c
            angles['Spine']=(49*c,0,0)
            angles[leg]=(-62*c,-s*15,0)
            angles[knee]=(108*c,0,0)
            angles[foot]=(-45*c,0,0)
            angles[upper]=(-72*c,-s*21,0)
            if name=='RadishBlock':
                angles['Hip']=(0,0,176*c)
        elif name=='Hit':
            angles['Spine']=(-28*reach,0,22*reach)
            angles['Head']=(-21*reach,0,0)
            angles[upper]=(17,-s*(14+52*reach),0)
        elif name=='Victory':
            angles[upper]=(0,-s*(134+18*pulse),0)
            angles[elbow]=(-25,0,0)
            angles['Spine']=(-8,8*pulse,0)
        elif name=='Defeat':
            angles['Spine']=(24+pulse*4,0,0)
            angles['Head']=(27,0,0)
            angles[upper]=(-16,-10*s,0)
    return angles,Vector((0,forward,low))


def animate(rig):
    data = rig.animation_data_create()
    axes = {b.name:b.matrix_local.to_quaternion() for b in rig.data.bones}
    for name,count in CLIPS.items():
        action = bpy.data.actions.new(name)
        data.action = action
        action.use_fake_user=True
        for f in range(count+1):
            angles,offset=pose(name,f/count)
            hip = rig.pose.bones['Hip']
            hip.location=axes['Hip'].inverted() @ offset
            hip.keyframe_insert('location',frame=f)
            eyes=rig.pose.bones['Eyes']
            blink=max(0,1-abs(f-46)/2) if name=='Idle' else 0
            eyes.scale=(1,.08 if name=='Hit' else 1-.95*blink,1)
            eyes.keyframe_insert('scale',frame=f)
            eyebrows=rig.pose.bones['Brows']
            eyebrows.location=(0,{'Victory':.008,'Hit':.006,'Hold':-.005,
                                 'Defeat':-.006,'ThrowHigh':-.007,'ThrowLow':-.007}.get(name,0),0)
            eyebrows.keyframe_insert('location',frame=f)
            lips=rig.pose.bones['Smile']
            lips.scale=(1.15,1.48,1) if name=='Victory' else (.76,.38,1) if name in ('Defeat','Hit','Run','ThrowHigh','ThrowLow') else (1,1,1)
            lips.keyframe_insert('scale',frame=f)
            for b in rig.pose.bones:
                q=axes[b.name]
                rot=Euler(tuple(map(radians,angles.get(b.name,(0,0,0))))).to_quaternion()
                b.rotation_quaternion=q.inverted() @ rot @ q
                b.keyframe_insert('rotation_quaternion',frame=f)
        data.action=None
    bpy.context.scene.frame_set(0)
