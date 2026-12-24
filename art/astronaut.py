# The astronaut in art/. Renders are mirrored afterward (sharp .flop()): avatar.png is "void", helmet.png is "icon".
# Blender -b -P art/astronaut.py -- <pixels> <samples> void,icon   writes s-<shot>.png next to this file.
import bpy, math, sys, random
from mathutils import Vector as V, noise, Euler
D=__file__.rsplit("/",1)[0]+"/"
res,spp,want=int(sys.argv[-3]),int(sys.argv[-2]),sys.argv[-1].split(",")
pi=math.pi
def lin(h): return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 if int(h[i:i+2],16)>10 else int(h[i:i+2],16)/255/12.92 for i in (0,2,4))
def fresh():
    global sc
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
    sc.render.engine="CYCLES"; sc.cycles.samples=spp; sc.cycles.use_denoising=True
    p=bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type="METAL"; p.get_devices()
    for d in p.devices: d.use=d.type=="METAL"
    sc.cycles.device="GPU"; sc.render.resolution_x=sc.render.resolution_y=res
    sc.view_settings.view_transform="Standard"
def mat(n,c,r=.4,m=0,coat=0,bump=0,bs=40,em=0,ior=1.5):
    M=bpy.data.materials.new(n); M.use_nodes=True; N=M.node_tree.nodes; L=M.node_tree.links; b=N["Principled BSDF"]; i=b.inputs
    i["Base Color"].default_value=(*c,1); i["Roughness"].default_value=r; i["Metallic"].default_value=m; i["Coat Weight"].default_value=coat; i["Coat Roughness"].default_value=.04; i["Coat IOR"].default_value=ior
    if em: i["Emission Color"].default_value=(*c,1); i["Emission Strength"].default_value=em
    if bump:
        t=N.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value=bs; t.inputs["Detail"].default_value=6; q=N.new("ShaderNodeBump"); q.inputs["Strength"].default_value=bump; q.inputs["Distance"].default_value=.02
        tc=N.new("ShaderNodeTexCoord"); L.new(tc.outputs["Object"],t.inputs["Vector"]); L.new(t.outputs[0],q.inputs["Height"]); L.new(q.outputs[0],i["Normal"])
    return M
def mats():
    global W,F,G,B,BM,K,LA,Y
    W=mat("shell",(.78,.80,.85),.30,0,1); F=mat("fabric",(.74,.76,.81),.62,0,0,.12,7)
    G=mat("gold",(1,.50,.035),.03,1,.30,ior=1.9); B=mat("blue",(0,.075,.80),.42); B.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value=.22; BM=mat("bluemetal",(0,.16,1),.2,1,0)
    K=mat("rubber",(.006,.008,.016),.38); LA=mat("lamp",(.8,.92,1),.2,0,1,em=2.2); Y=mat("goldtrim",(1,.55,.10),.2,1)
def add(o,m,par=None):
    o.data.materials.append(m)
    if o.type=="MESH":
        for f in o.data.polygons: f.use_smooth=True
    if par: o.parent=par
    return o
def link(name,data):
    o=bpy.data.objects.new(name,data); sc.collection.objects.link(o); return o
def ball(p,r,m,par=None,s=(1,1,1),seg=64):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=seg//2,radius=r,location=p); o=bpy.context.object; o.scale=s; return add(o,m,par)
def tube(pts,w,m,par=None,closed=False):
    c=bpy.data.curves.new("t","CURVE"); c.dimensions="3D"; c.bevel_depth=w; c.bevel_resolution=8; c.use_fill_caps=True
    s=c.splines.new("POLY"); s.points.add(len(pts)-1)
    for q,p in zip(s.points,pts): q.co=(*p,1)
    s.use_smooth=True; s.use_cyclic_u=closed; return add(link("t",c),m,par)
def box(p,size,m,par=None,b=.08,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p,rotation=rot); o=bpy.context.object; o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    q=o.modifiers.new("b","BEVEL"); q.width=b; q.segments=8; return add(o,m,par)
def disc(p,d,r,h,m,par=None,b=.02):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,location=p,vertices=96); o=bpy.context.object; o.rotation_euler=V(d).to_track_quat("Z","Y").to_euler()
    q=o.modifiers.new("b","BEVEL"); q.width=b; q.segments=5; q.limit_method="ANGLE"; return add(o,m,par)
def ring(p,d,R,w,m,par=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=w,major_segments=96,minor_segments=24,location=p); o=bpy.context.object; o.rotation_euler=V(d).to_track_quat("Z","Y").to_euler(); return add(o,m,par)
sp=lambda v:math.copysign(abs(v)**.74,v)
AX,AZ,CZ=.77,.60,-.04
def surf(x,z,off): y=-math.sqrt(max(0,1-x*x-z*z)); k=1+off; return (x*k,y*k,z*k)
def patch(fn,nu,nv,m,par,wrap):
    vs=[fn(i/nu,j/nv) for i in range(nu+1) for j in range(nv if wrap else nv+1)]; n=nv if wrap else nv+1; fs=[]
    for i in range(nu):
        for j in range(nv): a=i*n+j; b=i*n+(j+1)%n; fs.append((a,b,b+n,a+n))
    me=bpy.data.meshes.new("p"); me.from_pydata(vs,[],fs); return add(link("p",me),m,par)
def head(tilt):
    H=link("H",None); H.location=(0,0,.98); H.rotation_euler=Euler(tilt); H.scale=(1.06,1,.98)
    ball((0,0,0),1,W,H,seg=160)
    patch(lambda u,v:surf(AX*u*sp(math.cos(2*pi*v)),CZ+AZ*u*sp(math.sin(2*pi*v)),.0+.115*(1-u**2.4)),48,160,G,H,True)
    R=lambda k,off:[surf(AX*k*sp(math.cos(2*pi*j/240)),CZ+AZ*k*sp(math.sin(2*pi*j/240)),off) for j in range(240)]
    tube(R(1.0,.012),.034,K,H,True); tube(R(1.065,.022),.030,BM,H,True); tube(R(1.155,.012),.066,W,H,True)
    for s in (-1,1):
        disc((s*.985,.08,-.04),(s,0,0),.30,.16,W,H,.05); disc((s*1.07,.08,-.04),(s,0,0),.225,.10,B,H,.035)
    return H
def cap(a,b,r1,r2):
    a,b=V(a),V(b); L=[]
    for i in range(7): t=i/6; bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=r1+(r2-r1)*t,location=a.lerp(b,t)); L.append(bpy.context.object)
    return L
def body(arms,legs):
    P=[]
    P+=cap((0,0,-.20),(0,0,-.52),.30,.29); P+=cap((-.20,0,-.16),(.20,0,-.16),.19,.19)
    for s,(e,w,h) in arms.items(): sh=(s*.31,0,-.17); P+=cap(sh,e,.165,.145)+cap(e,w,.145,.125)
    for s,(k,a) in legs.items(): P+=cap((s*.15,0,-.60),k,.185,.165)+cap(k,a,.165,.155)
    bpy.ops.object.select_all(action="DESELECT")
    for o in P: o.select_set(True)
    bpy.context.view_layer.objects.active=P[0]; bpy.ops.object.join(); o=bpy.context.object; bpy.ops.object.transform_apply()
    q=o.modifiers.new("r","REMESH"); q.mode="VOXEL"; q.voxel_size=.014; q.use_smooth_shade=True
    q=o.modifiers.new("s","SMOOTH"); q.iterations=14; q.factor=.6
    t=bpy.data.textures.new("folds","CLOUDS"); t.noise_scale=.30; q=o.modifiers.new("d","DISPLACE"); q.texture=t; q.strength=.03; q.mid_level=.5; add(o,F)
    for s,(e,w,h) in arms.items():
        e,w,h=V(e),V(w),V(h); d=(w-e).normalized(); sh=V((s*.31,0,-.17)); u=(e-sh).normalized()
        ring(w,d,.118,.034,BM)
        f=(h-w).normalized(); c=w+f*.13; ball(c,.125,B,s=(1,.86,1.05)); side=f.cross(V((0,-1,0))).normalized()
        ball(c+f*.075,.118,B,s=(1,.84,1))
        a=c-side*s*.07; b=c-side*s*.165+f*.075
        if arms[s][2][2]<w.z: a=c+side*-s*.07; b=a+V((0,-.09,-.04))
        tube([a.lerp(b,i/4) for i in range(5)],.042,B); ball(b,.042,B,seg=24)
    for s,(k,a) in legs.items():
        k,a=V(k),V(a); d=(a-k).normalized(); ring(a,d,.158,.034,BM)
        z=-d; o=box(a+d*.09+V((0,-.055,0)),(.31,.42,.22),B,b=.10); o.rotation_euler=(math.atan2(d.y,-d.z),0,math.atan2(d.x,-d.z)*0+s*.12)
    ring((0,0,.02),(0,0,1),.36,.05,BM); ring((0,0,-.05),(0,0,1),.35,.05,W)
    box((0,.36,-.26),(.86,.34,.80),W,b=.10)
    ball((.12,-.315,-.30),.034,mat('dot',(1,.50,.04),.25,em=1.6),s=(1,.5,1),seg=32)
def earth(p,r,glossy,strength):
    o=ball(p,r,mat("e",(0,0,0),.5),seg=128); M=o.data.materials[0]; N=M.node_tree.nodes; L=M.node_tree.links; b=N["Principled BSDF"]
    tc=N.new("ShaderNodeTexCoord")
    def nz(s,d,r0,r1,dist=0):
        t=N.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value=s; t.inputs["Detail"].default_value=d; t.inputs["Distortion"].default_value=dist; L.new(tc.outputs["Object"],t.inputs["Vector"]); k=N.new("ShaderNodeMapRange"); k.inputs[1].default_value=r0; k.inputs[2].default_value=r1; L.new(t.outputs[0],k.inputs[0]); return k.outputs[0]
    def mix(f,a,c):
        m=N.new("ShaderNodeMixRGB"); L.new(f,m.inputs[0]); 
        if isinstance(a,tuple): m.inputs[1].default_value=(*a,1)
        else: L.new(a,m.inputs[1])
        m.inputs[2].default_value=(*c,1); return m.outputs[0]
    k=1/r; oc,la,cl,at=((.02,.42,8.5),(.08,.75,1.2),(.80,1.75,10),(.30,1.3,11)) if glossy else ((.006,.07,.50),(.07,.22,.10),(.75,.86,1),(.16,.50,1)); col=mix(nz(1.6*k,9,.53,.57),oc,la); col=mix(nz(3.2*k,12,.53,.74,1.2),col,cl)
    lw=N.new("ShaderNodeLayerWeight"); lw.inputs[0].default_value=.22; p2=N.new("ShaderNodeMath"); p2.operation="POWER"; p2.inputs[1].default_value=2.2; L.new(lw.outputs["Facing"],p2.inputs[0]); col=mix(p2.outputs[0],col,at)
    L.new(col,b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value=strength
    if glossy: o.visible_camera=o.visible_diffuse=o.visible_shadow=False
    else: o.visible_glossy=False
    return o
def moon(z):
    n=260; S=16; random.seed(4); cr=[(random.uniform(-6,6),random.uniform(-2.4,10),random.uniform(.12,.8)) for _ in range(90)]; cr=[c for c in cr if math.hypot(c[0],c[1])>c[2]+.7]
    def h(x,y):
        v=.10*noise.fractal(V((x*.6,y*.6,0)),1,2,6)+.02*noise.noise(V((x*5,y*5,3)))
        for a,b,r in cr:
            d=math.hypot(x-a,y-b)/r
            if d<1.5: v+=r*(.28*(d*d-1) if d<1 else 0)+r*.10*math.exp(-((d-1)/.16)**2)
        return v*min(1,max(.12,(math.hypot(x,y)-.3)/1.2))
    P=lambda u,v:((v-.5)*S,-4+u*S,z+h((v-.5)*S,-4+u*S)); patch(P,n,n,mat("moon",(.20,.23,.33),.95,0,0,.6,14),None,False)
def world(inner,outer,stars,amb):
    w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; N=w.node_tree.nodes; L=w.node_tree.links; out=N["World Output"]; amb_=N["Background"]; amb_.inputs[0].default_value=(.16,.30,.85,1); amb_.inputs[1].default_value=amb
    tc=N.new("ShaderNodeTexCoord"); lp=N.new("ShaderNodeLightPath")
    # what mirrors see: gold sky fading to a dark horizon
    sx=N.new("ShaderNodeSeparateXYZ"); mr=N.new("ShaderNodeMapRange"); mr.inputs[1].default_value=-1; rp=N.new("ShaderNodeValToRGB"); g=N.new("ShaderNodeBackground"); e=rp.color_ramp.elements
    e[0].position=.18; e[0].color=(.006,.006,.02,1); e[1].position=.95; e[1].color=(.92,.86,.76,1)
    for p,c in ((.36,(.035,.012,.012,1)),(.52,(.34,.24,.19,1)),(.70,(1.0,.95,.85,1))): q=e.new(p); q.color=c
    L.new(tc.outputs["Generated"],sx.inputs[0]); L.new(sx.outputs[2],mr.inputs[0]); L.new(mr.outputs[0],rp.inputs[0]); L.new(rp.outputs[0],g.inputs[0])
    m0=N.new("ShaderNodeMixShader"); L.new(lp.outputs["Is Glossy Ray"],m0.inputs[0]); L.new(amb_.outputs[0],m0.inputs[1]); L.new(g.outputs[0],m0.inputs[2])
    # what the camera sees: a lit center falling off to deep blue, plus stars
    d=N.new("ShaderNodeVectorMath"); d.operation="DISTANCE"; d.inputs[1].default_value=(.5,.56,0); L.new(tc.outputs["Window"],d.inputs[0]); r2=N.new("ShaderNodeValToRGB"); r2.color_ramp.interpolation="EASE"; e=r2.color_ramp.elements; e[0].color=(*inner,1); e[0].position=.05; e[1].color=(*outer,1); e[1].position=.60; L.new(d.outputs["Value"],r2.inputs[0]); c=N.new("ShaderNodeBackground"); L.new(r2.outputs[0],c.inputs[0]); last=c.outputs[0]
    if stars:
        for sc_,th in ((60,.030),(26,.024)):
            v=N.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value=sc_; L.new(tc.outputs["Generated"],v.inputs["Vector"]); k=N.new("ShaderNodeMapRange"); k.inputs[1].default_value=th; k.inputs[2].default_value=0; L.new(v.outputs["Distance"],k.inputs[0]); s=N.new("ShaderNodeEmission"); s.inputs[0].default_value=(.8,.9,1,1); mm=N.new("ShaderNodeMath"); mm.operation="MULTIPLY"; mm.inputs[1].default_value=stars; L.new(k.outputs[0],mm.inputs[0]); L.new(mm.outputs[0],s.inputs[1]); a=N.new("ShaderNodeAddShader"); L.new(last,a.inputs[0]); L.new(s.outputs[0],a.inputs[1]); last=a.outputs[0]
    m1=N.new("ShaderNodeMixShader"); L.new(lp.outputs["Is Camera Ray"],m1.inputs[0]); L.new(m0.outputs[0],m1.inputs[1]); L.new(last,m1.inputs[2]); L.new(m1.outputs[0],out.inputs[0])
def light(p,size,e,c=(1,1,1),see=False,at=(0,0,.6),shape="DISK"):
    l=bpy.data.lights.new("a","AREA"); l.energy=e; l.size=size; l.color=c; l.shape=shape; o=link("a",l); o.location=p; o.rotation_euler=(V(at)-V(p)).to_track_quat("-Z","Y").to_euler(); o.visible_glossy=see; o.visible_camera=False
def cam(p,at,lens,roll=0):
    c=bpy.data.cameras.new("c"); c.lens=lens; o=link("c",c); o.location=p; q=(V(at)-V(p)).to_track_quat("-Z","Y"); o.rotation_euler=q.to_euler(); o.rotation_euler.rotate_axis("Z",roll); sc.camera=o
STAND={-1:((-.54,-.04,-.42),(-.57,-.20,-.66),(-.55,-.28,-.86)),1:((.54,-.04,-.42),(.57,-.20,-.66),(.55,-.28,-.86))}
HIPS={-1:((-.68,.02,-.40),(-.45,-.22,-.58),(-.28,-.30,-.62)),1:((.68,.02,-.40),(.45,-.22,-.58),(.28,-.30,-.62))}
WAVE={-1:STAND[-1],1:((.70,-.12,-.24),(.98,-.26,-.02),(1.10,-.32,.20))}
DRIFT={-1:((-.68,-.14,-.20),(-.92,-.36,-.10),(-1.05,-.48,.02)),1:((.68,-.10,-.32),(.90,-.32,-.42),(1.06,-.44,-.44))}
LEGS={-1:((-.19,0,-.86),(-.21,0,-1.06)),1:((.19,0,-.86),(.21,0,-1.06))}
FLOATL={-1:((-.22,-.22,-.84),(-.25,-.10,-1.08)),1:((.22,-.10,-.90),(.27,.14,-1.08))}
KEY=(1,.93,.84); RIM=(.25,.50,1)
def rig(k=1,r=1):
    light((-4.2,-3.0,4.4),1.35,270*k,KEY,True); light((3.4,2.4,2.4),1.8,800*r,RIM); light((-3.6,2.8,.4),1.6,420*r,(.30,.58,1)); light((3.4,-3.4,-.4),3,7*k,(.40,.58,1)); light((0,-3,-3),2.5,6*k,(1,.65,.30))
R="0A3CFF"
def limb(p,r):
    # a black planet, only its edge catching the light
    o=ball(p,r,mat("pl",(0,0,0),1),seg=256); M=o.data.materials[0]; N=M.node_tree.nodes; L=M.node_tree.links; b=N["Principled BSDF"].inputs; b["Specular IOR Level"].default_value=0
    w=N.new("ShaderNodeLayerWeight"); w.inputs[0].default_value=.5; q=N.new("ShaderNodeMath"); q.operation="POWER"; q.inputs[1].default_value=9; L.new(w.outputs["Facing"],q.inputs[0]); L.new(q.outputs[0],b["Emission Strength"]); b["Emission Color"].default_value=(.03,.20,1,1); o.visible_glossy=False
def one(inner,outer,stars,extra=None,lens=50):
    head((-.10,.10,-.18)); body(DRIFT,FLOATL); world(lin(inner),lin(outer),stars,.05); rig(1,1.0); cam((2.2,-8.2,-.5),(0,0,.42),lens,.24)
    if extra: extra()
SHOTS={
 "icon":lambda:(head((-.06,.08,-.14)),world(lin("0A2A9E"),lin("030B3A"),0,.08),rig(1.15,1),cam((1.5,-8.4,.6),(0,0,.96),104)),
 "void":lambda:one("030E48","00010A",4,None,62),
 "glow":lambda:one("0A2A9E","010318",3),
 "edge":lambda:one("05155A","010315",4,lambda:limb((-9,20,-13.5),13)),
}
for s in want:
    fresh(); mats(); SHOTS[s](); sc.render.filepath=D+f"s-{s}.png"; bpy.ops.render.render(write_still=True)
