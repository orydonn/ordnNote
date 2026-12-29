"""Render the interactive desk scene from scratch with Blender, in background mode."""
import bpy as b, math, random, os
from mathutils import Vector
from math import pi,cos,sin
from bpy_extras.object_utils import world_to_camera_view
b.ops.wm.read_factory_settings(use_empty=True)
sc=b.context.scene
random.seed(123)
sc.render.engine="CYCLES"
sc.cycles.samples=10
sc.cycles.use_denoising=True
sc.cycles.max_bounces=5
sc.render.resolution_x=sc.render.resolution_y=1320
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.film_transparent=True
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.world=b.data.worlds.new("Sky")
sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.94,.97,1,1)
sc.world.node_tree.nodes.get('Background').inputs[1].default_value=.6
mats={}
def mat(color):
 if color not in mats:
  m=b.data.materials.new(color); m.use_nodes=True
  bs=m.node_tree.nodes.get('Principled BSDF')
  bs.inputs['Base Color'].default_value=tuple((int(color[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
  bs.inputs['Roughness'].default_value=.54
  mats[color]=m
 return mats[color]
def finish(o,col,bev=0,rot=None):
 o.data.materials.append(mat(col))
 if rot:o.rotation_euler=rot
 if bev:
  mod=o.modifiers.new("Round edges",'BEVEL');mod.width=bev;mod.segments=5
  norm=o.modifiers.new('Smooth','WEIGHTED_NORMAL')
  for f in o.data.polygons:f.use_smooth=True
 return o
def box(loc,size,col,bev=.025,rot=None):
 b.ops.mesh.primitive_cube_add(size=1,location=loc)
 o=b.context.object;o.dimensions=size
 b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 return finish(o,col,bev,rot)
def cyl(loc,r,h,col,rot=None,bev=.018,top=None):
 b.ops.mesh.primitive_cone_add(vertices=48,radius1=r,radius2=r if top is None else top,depth=h,location=loc)
 return finish(b.context.object,col,bev,rot)
def ball(loc,r,col,rot=None):
 b.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=14,radius=1,location=loc)
 o=b.context.object;o.scale=r if type(r)==tuple else (r,r,r)
 for f in o.data.polygons:f.use_smooth=True
 return finish(o,col,0,rot)
def rod(a,z,r,col):
 a=Vector(a);z=Vector(z)
 return cyl((a+z)/2,r,(z-a).length,col,(z-a).to_track_quat('Z','Y').to_euler(),0)
cream='ffedcd'; peach='ffc080'; blue='1544b2'; ink='242831'; yellow='ffb408'; red='fa4d1f'; white='fffcf0'; wood='ae5d33'; leaf='298565'
# Plinth, oak flooring, two plaster walls and a deeply recessed window
box((0,0,-.17),(6.55,5.75,.39),'e39358',.13)
for i in range(14):box((0,-2.61+i*.4,.031),(6.4,.396,.075),random.choice(['eaa467','ffbb7a','f6b579','f7b371']),.009)
box((-3.14,0,2.01),(.20,5.69,4.14),cream,.045)
for x,w in [(-1.865,2.55),(2.62,1.18)]:box((x,2.73,2.01),(w,.20,4.14),'f7c581',.025)
for z,h in [(.6,1.23),(3.85,.46)]:box((.715,2.73,z),(2.63,.20,h),'f7c581',.013)
box((.72,2.84,2.385),(2.68,.04,2.48),'cde5fb')
bs=mat('cde5fb').node_tree.nodes.get('Principled BSDF')
bs.inputs['Emission Color'].default_value=(.52,.83,1,1);bs.inputs['Emission Strength'].default_value=1.6
box((.72,2.53,1.2),(2.94,.49,.135),white)
for x in [-.61,.71,2.04]:box((x,2.64,2.43),(.105,.18,2.47),white)
for z in [2.4,3.61]:box((.715,2.64,z),(2.74,.19,.09),white)
for i in range(6):box((.72,2.45,3.63-.1*i),(2.88,.18,.047),cream,.012,(.34,0,0))
for x in (-.27,1.72):rod((x,2.36,3.65),(x,2.36,3),.015,wood)
# Print on the side wall
box((-2.99,-1.34,2.63),(.12,1.63,2.05),wood,.035)
box((-2.917,-1.34,2.63),(.03,1.52,1.94),white,.006)
box((-2.896,-1.34,2.63),(.02,1.20,1.61),blue,.002)
cyl((-2.88,-1.36,2.86),.44,.026,yellow,(0,pi/2,0),0)
for i in range(6):
 box((-2.849,-1.34,2.51-i*.11),(.02,1.19,.045),cream,.001)
# Wall shelf with records
box((-2.765,1.18,2.78),(.58,2.05,.11),wood)
for j in range(9):
 h=random.uniform(.4,.78)
 box((-2.73,.36+j*.12,2.84+h/2),(.36,.105,h),random.choice([blue,red,white,yellow,leaf]),.012)
box((-2.74,1.79,3.07),(.39,.55,.49),cream,.065)
cyl((-2.53,1.79,3.07),.19,.05,ink,(0,pi/2,0),.01)
cyl((-2.49,1.79,3.07),.084,.05,blue,(0,pi/2,0),.01)
# Wool rug
box((.62,-.52,.094),(3.44,3.17,.06),'fdf1cf',.028)
for i in range(11):box((-1.0+i*.323,-.52,.128),(.154,3.14,.014),blue,.005)
# Tangerine two-seat sofa
for x in [-2.56,-1.52]:
 for y in [-2.22,-.23]:cyl((x,y,.19),.089,.28,wood)
box((-2.08,-1.16,.5),(1.6,2.85,.5),'cf3817',.18)
box((-2.77,-1.16,.98),(.47,2.88,1.39),red,.19)
for y in (-1.77,-.56):
 box((-1.99,y,.79),(1.30,1.19,.36),'ff6927',.149)
 box((-2.45,y,1.25),(.42,1.16,.88),'fb551d',.18,(0,-.23,0))
for y in (-2.47,.15):box((-2.06,y,.83),(1.65,.36,.91),red,.162)
for y,col,angle in [(-2.01,yellow,-.22),(-.32,cream,.22)]:box((-2.12,y,1.28),(.33,.64,.65),col,.155,(angle,-.3,0))
# Worktop with desk drawers
box((.42,1.79,1.32),(3.6,1.2,.15),wood,.052)
for x in (-1.15,1.99):
 for y in (1.31,2.21):rod((x,y,.08),(x,y,1.27),.052,ink)
box((1.57,1.86,.68),(.84,.9,1.11),blue,.05)
for z in (.35,.69,1.03):
 box((1.57,1.39,z),(.79,.07,.29),'2e64c5',.025)
 box((1.57,1.34,z+.03),(.24,.056,.055),cream)
# Beige workstation and tiny screen detail
box((0,1.97,1.59),(1.13,.64,.37),'ece0c2',.042)
box((0,1.962,2.08),(1.15,.77,.89),'fff6d8',.122)
box((0,1.558,2.09),(.978,.11,.696),ink,.054)
box((0,1.487,2.1),(.89,.043,.61),'3067b4',.021)
box((-.02,1.46,2.1),(.67,.02,.4),'fff6d8',.009)
box((-.02,1.443,2.25),(.66,.014,.053),red,.005)
for i in range(3):box((-.135,1.44,2.14-.077*i),(.30+.09*i,.014,.017),ink,.004)
box((.217,1.635,1.532),(.38,.05,.046),ink,.008)
box((-.03,1.282,1.46),(1.12,.42,.09),cream,.034)
for i in range(10):
 for j in range(3): box((-.49+i*.102,1.167+.106*j,1.52),(.087,.087,.032),white if i<9 else red,.012)
ball((.752,1.444,1.445),(.119,.165,.062),white)
# Adjustable brass lamp
cyl((-1.04,1.66,1.46),.22,.11,yellow)
rod((-1.04,1.66,1.47),(-1.26,1.82,2.01),.035,yellow)
rod((-1.26,1.82,2.01),(-.96,1.68,2.37),.037,yellow)
cyl((-.95,1.69,2.35),.238,.274,yellow,(0,-.4,0),.022,.119)
# Side lamp
cyl((-2.33,.79,.124),.30,.11,wood)
rod((-2.33,.79,.16),(-2.33,.79,2.22),.04,wood)
cyl((-2.33,.79,2.13),.44,.54,'ffb21f',None,.024,.285)
def plant(x,y,z,S):
 cyl((x,y,z+.285*S),.29*S,.57*S,'fff3d4',None,.022,.38*S)
 cyl((x,y,z+.565*S),.325*S,.036*S,wood)
 for i in range(14):
  a=i*2.39;r=(.28+.32*random.random())*S
  p=(x+r*cos(a),y+r*sin(a),z+S*(1.12+i*.071))
  rod((x,y,z+.56*S),p,.015*S,leaf)
  ball(p,(.17*S,.072*S,.39*S),random.choice(['21814a','0c614b','4a9d38','7cac38']),(0,.68+random.random()*.76,a))
plant(2.62,1.19,.08,1.12)
plant(1.71,1.85,1.4,.42)
# Vintage round coffee table and papers
for a in [0,2.09,4.18]:rod((.27+.54*cos(a),-.91+.54*sin(a),.12),(.27+.36*cos(a),-.91+.36*sin(a),.75),.068,wood)
cyl((.27,-.91,.775),.927,.146,cream,None,.058)
for z,c,ang in [(.89,blue,-.25),(.981,yellow,.078)]:box((.14,-1.18,z),(.71,.478,.077),c,.012,(0,0,ang))
cyl((.61,-.636,.99),.142,.257,red)
cyl((.61,-.636,1.124),.115,.015,'4d2619',None,.006)
b.ops.mesh.primitive_torus_add(major_radius=.087,minor_radius=.025,location=(.748,-.636,1.012),rotation=(pi/2,0,0))
finish(b.context.object,red)
# Blue record cabinet, golden turntable and LP
box((2.61,-1.67,.536),(.893,1.72,.929),wood,.055)
for y in (-2.085,-1.25):
 box((3.059,y,.53),(.02,.713,.691),ink,.004)
 for j in range(7):
  h=random.uniform(.45,.66)
  box((3.085,y-.299+j*.10,.19+h/2),(.046,.079,h),random.choice([red,blue,cream,yellow,leaf]),.012)
box((2.61,-1.76,1.08),(.81,1.24,.136),yellow,.044)
cyl((2.599,-1.88,1.174),.353,.057,ink)
cyl((2.599,-1.88,1.207),.128,.015,red,None,.005)
rod((2.296,-1.32,1.22),(2.48,-1.76,1.24),.029,white)
# Camera and studio lighting
b.ops.object.camera_add(location=(8.6,-12.1,10.45));cam=b.context.object;sc.camera=cam
cam.rotation_euler=(Vector((0,0,1.71))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=9.76
for pt,energy,size,color in [((3.1,-3.3,9.0),1030,4.2,(1,.85,.67)),((-2,-5,6),420,4,(1,.90,.8)),((1,2.14,3.5),100,1.9,(1,.94,.76))]:
 b.ops.object.light_add(type='AREA',location=pt)
 lamp=b.context.object;lamp.data.energy=energy;lamp.data.shape='DISK';lamp.data.size=size;lamp.data.color=color
 lamp.rotation_euler=(Vector((0,0,.4))-lamp.location).to_track_quat('-Z','Y').to_euler()
b.context.view_layer.update()
for pt in [(0,1.56,2.15),(-2.11,-1.2,1.37),(.15,-1.18,.97),(2.55,-1.9,1.21),(2.52,1.22,1.7),(-2.8,-1.34,2.52)]:
 p=world_to_camera_view(sc,cam,Vector(pt));print("MARKER",round(p.x*660),round((1-p.y)*660))
os.makedirs('.out',exist_ok=True)
sc.render.filepath=os.path.abspath('.out/room.png')
b.ops.render.render(write_still=True)
