// Skin: UV-space composer (tone, follicles, brows, tattoos) and the real-time skin material
import { THREE } from './core.js';
import { HEAD, SKIN_V, LIGHT, FOG } from './glsl.js';
export const HAIRFN = /*glsl*/ `
uniform vec4 uHair;   // top length m, fade start height m, fade end height m, density
uniform vec4 uBeard;  // length m, density, moustache, cheek line shift
uniform vec4 uBrow;   // density, thickness, arch, slit
uniform vec4 uHairS;  // rows (cornrows), curl, comb lean, comb direction
float lut(float x,const float X[14],const float Y[14]){ for(int i=0;i<13;i++) if(x<X[i+1]) return mix(Y[i],Y[i+1],sat((x-X[i])/(X[i+1]-X[i]))); return Y[13]; }
float azim(vec3 p){ return degrees(atan(abs(p.x),p.z-.028+.0)); }
float hairH(vec3 p){ const float X[14]=float[14](0.,18.,34.,45.,52.,57.,61.,65.,69.5,75.,89.,97.,113.,180.); const float Y[14]=float[14](1.6330,1.6345,1.6350,1.6280,1.6130,1.5950,1.5700,1.5510,1.5475,1.5800,1.5810,1.5530,1.5220,1.5060); return p.y-lut(azim(p),X,Y); }
vec2 beardB(vec3 p){ float a=azim(p); const float X[14]=float[14](0.,8.,14.,20.,26.,32.,40.,48.,56.,64.,70.,76.,82.,90.); const float U[14]=float[14](1.5215,1.5225,1.5230,1.5205,1.5150,1.5110,1.5105,1.5140,1.5200,1.5300,1.5430,1.5600,1.5600,1.40); const float L[14]=float[14](1.443,1.443,1.444,1.445,1.447,1.450,1.454,1.460,1.468,1.480,1.493,1.508,1.53,1.55); return vec2(lut(a,X,U)+uBeard.w*smoothstep(26.,40.,a)*smoothstep(76.,60.,a),lut(a,X,L)); }
// density 0..1 of scalp hair, beard, brow at a rest-space point
uniform float uOut;
vec3 hairDen(vec3 p,vec3 n,float lip,float ear){
  float j=(vnoise(p*420.)-.5)*.004+(vnoise(p*150.)-.5)*.005; float h=hairH(p)+j; float s=smoothstep(-.0035,.0095,h+j*1.1)*(1.-ear)*mix(.30,1.,smoothstep(.001,.026,h));
  // barber's fade: density climbs with height above the middle of the ear, down to shaved stubble
  float fy=p.y-1.548+(vnoise(p*70.)-.5)*.004; float fd=mix(smoothstep(uHair.y-.006,uHair.z+.006,fy),1.,step(uHair.z,uHair.y)); if(uOut<.5)fd=max(fd,mix(smoothstep(uHair.y-.022,uHair.z-.010,fy),1.,step(uHair.z,uHair.y))); /* painted stubble climbs ahead of the hair itself */ s*=uHair.w*mix(.13,1.,fd);
  if(uHairS.x>.5){ // cornrows: partings, hair pulled flat, and a raised plait down the middle of each row
    float r=length(vec2(p.x,p.y-1.545)),w=r*3.14159/uHairS.x,f=fract(atan(p.x,p.y-1.545)*uHairS.x/3.14159)-.5; float dc=abs(f)*w,dp=(.5-abs(f))*w; float arc=atan(p.z+.01,p.y-1.545)*.105; float wb=min(.0074,w*.36);
    float ch=abs(fract(arc*92.+dc/wb*.55+(f>0.?.5:0.))-.5)*2.; float pl=sqrt(max(1.-sq(dc/wb),0.))*(.52+.48*smoothstep(0.,.55,ch)); float up=fd*smoothstep(.0,.016,h); // Fine hair between raised rows with a narrow, irregular part.
    float part=smoothstep(.00035,.0027,dp+.25*j);
    float braid=pow(max(pl,.0),.68)*up;
    s*=part*mix(.48,1.,braid); s=max(s,0.); }
  vec2 b=beardB(p); float bj=(vnoise(p*260.+5.)-.5)*.007+(vnoise(p*90.)-.5)*.006; float bd=smoothstep(.0060,-.0230,p.y-b.x+bj*1.25)*smoothstep(-.004,.024,p.y-b.y+bj)*smoothstep(.018,.034,p.z)*(1.-ear)*(1.-lip)*(1.-smoothstep(.0625,.0655,abs(p.x))*smoothstep(1.498,1.505,p.y)*smoothstep(.046,.037,p.z)); float ax=abs(p.x); 
  bd*=mix(.54,1.,smoothstep(.0,.018,b.x-p.y+.009*vnoise(p*165.))); bd*=1.-.85*smoothstep(.0065,.003,length(vec2(max(ax-.012,0.),(p.y-1.4985)*1.2)))*1.; bd*=mix(1.,.55,smoothstep(.018,.008,ax)*smoothstep(1.515,1.52,p.y)*0.);
  float must=smoothstep(1.512,1.515,p.y)*smoothstep(.040,.030,ax); bd*=mix(1.,uBeard.z*mix(1.,.62,smoothstep(.0045,.001,ax))*mix(.72,1.,smoothstep(1.5265,1.519,p.y)),must); 
  // brow: arc above the eye
  float u=(ax-.0125)/.042; float yc=1.5862+uBrow.z*.004+.0072*sin(sat(u*.95)*2.35)-.004*u*u; float th=(.0046*(1.-.66*smoothstep(.35,1.,u)))*uBrow.y; float bw=(vnoise(p*vec3(900.,300.,300.))-.5)*.0022; yc-=.0033*(1.-sat(u))+.0009*sin(p.x*95.); th*=1.38; yc+=.0038; float br=smoothstep(th,th*.10,abs(p.y-yc+bw+j*.25))*smoothstep(-.06,.16,u)*smoothstep(1.05,.70,u)*step(.05,p.z); br*=1.-uBrow.w*smoothstep(.0016,.0008,abs(u-.70+(p.y-yc)*8.)*.04)*step(0.,p.x);
  return vec3(s,bd*uBeard.y,min(br*1.25,1.)*uBrow.x); }
`;
export const COMPOSE_V = /*glsl*/ `
in vec3 position,normal; in vec2 uv; out vec2 vUv; out vec3 vR,vRn; void main(){vUv=uv;vR=position;vRn=normal;gl_Position=vec4(uv*2.-1.,0.,1.);}`;
export const COMPOSE_F =
  HEAD +
  HAIRFN +
  /*glsl*/ `
in vec2 vUv; in vec3 vR,vRn; out vec4 o; uniform sampler2D tA,tB,tMask,tNorm,tTat; uniform float uMix,uIsHead; uniform vec4 uTone; uniform vec3 uTint,uHairC,uLipC,uSeamF,uSeamB; uniform vec4 uAge; // tone: gamma, gain, redness, mottling
uniform vec4 uTatC[6],uTatX[6],uTatY[6],uTatR[6]; uniform int uTatN; uniform float uTatInk,uTatPx;
float strand(vec3 p,float f){ return vnoise(p*f); }
void main(){
  vec3 a=toLin(texture(tA,vUv).rgb),b=toLin(texture(tB,vUv).rgb),c=mix(a,b,uMix); vec4 mk=texture(tMask,vUv),nm=texture(tNorm,vUv); vec3 p=vR,n=normalize(vRn);
  float ear=uIsHead*step(vUv.y,.1665)*step(vUv.x,.2735);
  float lip=uIsHead*mk.b;
  if(uOut>.5){ vec3 d=uIsHead>.5?hairDen(p,n,lip,ear):vec3(0); o=vec4(d,1.); return; }
  { float sd=p.y-1.37-(.06-p.z)*.62; float sw=uIsHead>.5?-.5*smoothstep(.075,0.,sd)*smoothstep(.10,.07,p.z):.5*smoothstep(-.15,0.,sd); c*=pow(mix(uSeamB,uSeamF,smoothstep(-.015,.040,p.z)),vec3(sw)); }  // even out the neck seam
  c=pow(c,vec3(uTone.x))*uTone.y*uTint; float L=dot(c,vec3(.3,.6,.1));
  // pigment mottling, capillary redness, freckles
  float m1=fbm(p*38.)-.47,m2=fbm(p*140.+9.)-.47,m3=vnoise(p*900.)-.5; c*=1.+uTone.w*(m1*.38+m2*.26+m3*.10); c=mix(c,c*vec3(1.10,.94,.93),sat(.5+m2*3.)*.35);
  float red=0.; if(uIsHead>.5){ float ax=abs(p.x); red+=.55*exp(-(sq((ax-.045)/.020)+sq((p.y-1.545)/.018)))*step(.04,p.z); red+=.6*exp(-(sq(p.x/.016)+sq((p.y-1.548)/.012)))*step(.1,p.z); red+=.55*ear; red+=.18*smoothstep(1.47,1.45,p.y);
    float eyeD=length(vec3(ax-.033,(p.y-1.568)*1.25,(p.z-.121)*.6)); c*=mix(vec3(1),vec3(.80,.72,.74),smoothstep(.026,.013,eyeD)*uAge.x); }
  else { float kn=exp(-(sq((p.y-.45)/.05)))*step(.02,p.z); red+=.35*kn; float el=exp(-(sq((p.y-1.085)/.035)+sq((abs(p.x)-.30)/.06)))*step(p.z,.0); red+=.35*el; red+=.12*smoothstep(1.28,1.40,p.y)*step(0.,p.z); }
  c=mix(c,c*vec3(1.16,.80,.78),red*uTone.z); c*=mix(.80,1.03,nm.b);                     // cavity dirt
  c=mix(c,c*vec3(1.05,.80,.74)*uLipC,lip);
  // Rest-space colour detail baked once, including faint folds, whisker
  // shadow and variations in capillary density. No screen-space swimming.
  float grain = vnoise(p*1850.+12.)-.5;
  c *= 1.+grain*.145 + .072*m3;
  if(uIsHead>.5 && p.z>.06 && ear<.5) {
    float ax=abs(p.x), cheek=exp(-sq((ax-.042)/.023)-sq((p.y-1.541)/.018));
    float under=exp(-sq((ax-.032)/.019)-sq((p.y-1.554-.11*ax)/.005));
    float fold=exp(-sq((ax-.023+.54*(p.y-1.528)+.001*m2)/.0023)-sq((p.y-1.517)/.019));
    float brow=exp(-sq((ax-.006-.19*(p.y-1.590)+.001*m2)/.0017)-sq((p.y-1.590)/.012));
    float ridge=sin(1260.*(p.y+.57*p.x*p.x+.00045*m1)+.32*sin(p.x*180.));
    float forehead=exp(-sq((p.y-1.611)/.010)-sq(p.x/.042));
    float fleck=smoothstep(.71,.88,vnoise(p*520.+18.))*(.6+m1)*cheek;
    c*=vec3(1.+.035*cheek,1.-.070*cheek,1.-.061*cheek);
    c*=1.-.22*under-.17*fold-.24*brow-.045*forehead*ridge-.45*fleck;
    c*=1.-.20*exp(-sq((p.y-1.492)/.003)-sq(ax/.021));
  }
  // Warm mid-face, cooler orbital hollows, folds and broken pigmentation.
  // These live in the texture atlas, so movement and LOD changes do not slide them.
  if(uIsHead>.5 && p.z>.054 && ear<.5){
    float ax=abs(p.x);
    float socket=exp(-sq((ax-.032)/.022)-sq((p.y-1.575)/.012));
    float bag=exp(-sq((p.y-1.559-.15*(ax-.033)-9.*sq(ax-.032)+.001*m2)/.0021)-sq((ax-.034)/.016));
    float groove=exp(-sq((ax-.005-.13*(p.y-1.595)+.0012*m2)/.0019)-sq((p.y-1.593)/.014));
    float temple=exp(-sq((ax-.053)/.012)-sq((p.y-1.571)/.008));
    float creases=sin(1290.*(p.y-.19*ax+.0007*m1+4.*sq(ax-.042)));
    float nose=exp(-sq((ax-.014)/.006)-sq((p.y-1.539)/.009));
    float mouth=exp(-sq((ax-.024)/.004)-sq((p.y-1.509)/.005));
    float ridge=exp(-sq((p.y-1.590-.09*ax)/.007)-sq((ax-.033)/.024));
    c*=1.+.10*ridge-.34*socket-.23*bag-.22*groove-.12*temple*(1.+creases)-.30*nose-.32*mouth;
    c*=mix(vec3(1.),vec3(.84,.71,.76),socket);
    float tintNoise=vnoise(p*vec3(215.,149.,226.)+4.);
    float sun=exp(-sq((p.y-1.552)/.017))*(.40+.6*tintNoise);
    float pigment=smoothstep(.725,.89,vnoise(p*410.+15.))*.54+smoothstep(.73,.91,vnoise(p*815.))*.29;
    c*=1.-sun*pigment*vec3(.76,.96,1.);
    c*=mix(vec3(1.),vec3(1.08,.84,.82),sun*(.3+.8*tintNoise));
    c*=1.-lip*(.09+.22*abs(sin(p.x*1780.+m2*2.2)));
  } else if(uIsHead<.5){
    float ax=abs(p.x);
    float shoulder=exp(-sq((p.y-1.295)/.113))*smoothstep(.09,.215,ax);
    float collar=exp(-sq((p.y-1.317-.11*ax)/.026))*smoothstep(.025,.075,p.z);
    float speck=smoothstep(.74,.93,vnoise(p*385.));
    c*=1.+shoulder*(.34*m2-.42*speck)-.105*collar;
  }
  // moles
  { vec3 q=p*vec3(26.),i=floor(q); vec3 h=hash33(i+3.7); float d=length(fract(q)-(.25+.5*h)); if(hash13(i+1.3)>.90) c*=mix(vec3(1),vec3(.42,.30,.26),smoothstep(.055,.025,d)*step(.8,uTone.w+.4)); }
  // tattoos: planar decals in rest space
  for(int i=0;i<6;i++){ if(i>=uTatN)break; vec3 d=p-uTatC[i].xyz,ex=uTatX[i].xyz,ey=uTatY[i].xyz,ez=cross(ex,ey); vec2 q; float f,w=uTatX[i].w;
    if(uTatC[i].w<0.){ float a=dot(d,ey); q=vec2(fract((atan(dot(d,ex),dot(d,ez))/6.2831853+.5)*2.),a/uTatY[i].w+.5); f=step(length(d-ey*a),-uTatC[i].w); w=.17; }   // wraps round a limb, twice per turn
    else { q=vec2(dot(d,ex)/w,dot(d,ey)/uTatY[i].w)+.5; f=smoothstep(.05,.35,dot(n,ez))*smoothstep(uTatC[i].w,uTatC[i].w*.8,abs(dot(d,ez))); }
    if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.&&f>0.){ vec4 r=uTatR[i]; float k=textureLod(tTat,r.xy+q*r.zw,max(log2(2048.*r.z/(w*uTatPx))-.35,0.)).r; k*=.86+.28*(vnoise(p*600.)-.5)*2.; c=mix(c,c*.10+vec3(.006,.009,.012),sat(k)*f*uTatInk); } }
  // hair: follicle dots + short strands painted into the skin
  float cov=0.; if(uIsHead>.5){ vec3 d=hairDen(p,n,lip,ear); 
    float cell=vnoise(p*2600.),cell2=vnoise(p*1500.+3.); float fol=smoothstep(.36,.72,mix(cell,cell2,.45));
    float sc=(uHairS.x>.5?sat(d.x*2.45):pow(d.x,.58))*mix(.62,.98,sat(uHair.x*160.)); float scA=sat(sc*(.40+.95*fol)); float bA=sat(d.y*(.20+.95*fol)*mix(.75,1.,sat(uBeard.x*300.)));
    float ax=abs(p.x); vec2 bd=normalize(vec2(1.,.55-ax*14.)); vec2 bp=vec2(dot(vec2(ax,p.y),bd),dot(vec2(ax,p.y),vec2(-bd.y,bd.x))); float st=vnoise2(vec2(bp.x*420.,bp.y*2900.)); float st2=vnoise2(vec2(bp.x*260.+7.,bp.y*1700.)); float brA=sat(d.z*(smoothstep(.34,.70,st)*.62+smoothstep(.45,.75,st2)*.35+.12));
    vec3 hc=uHairC*(.75+.5*cell2); c=mix(c,mix(c*vec3(.60,.58,.62),hc,.80),scA); c=mix(c,mix(c*vec3(.62,.60,.64),hc,.72),bA*.92); float roots=smoothstep(.025,.66,d.z)*.71;
    c=mix(c,hc*.48,sat(brA+roots*(1.-brA)));
    // Short, tilted whiskers break up the smooth edge of the beard.
    float direction=sign(p.x)*(.18+.52*smoothstep(.018,.07,ax));
    vec2 stubble=vec2(p.x+direction*(p.y-1.50),p.y);
    float tips=smoothstep(.50,.81,vnoise2(stubble*vec2(1410.,670.)+m2));
    c*=1.-.44*tips*sat(d.y*1.7);
     cov=max(max(scA,bA),brA); }
  o=vec4(clamp(c,0.,1.),1.); vec2 g=vec2(0); }`;
export const FILL_F =
  HEAD +
  /*glsl*/ `in vec2 vUv; out vec4 o; uniform sampler2D tIn; void main(){ vec4 c=textureLod(tIn,vUv,0.); if(c.a<.99){ for(int i=1;i<9;i++){ vec4 d=textureLod(tIn,vUv,float(i)); if(d.a>.02){c=vec4(d.rgb/d.a,1.);break;} } } o=vec4(c.rgb,1.);}`;
export const FSQ_V = /*glsl*/ `in vec3 position; out vec2 vUv; void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;

export const BODY_V = /*glsl*/ `
precision highp float; precision highp int; precision highp sampler2D;
in vec3 position,normal,tangent; in vec2 uv; in vec4 aSki,aSkw,aCor; 
#ifdef FACE
in vec2 aLid; uniform sampler2D tMorph; uniform vec4 uMo[8]; uniform vec4 uBlink; uniform vec3 uEyeC;  // per morph: index, weight
#endif
uniform mat4 viewMatrix,projectionMatrix; uniform vec4 uCaps[36]; uniform int uCapN,uCapSelf; uniform float uFlex; uniform vec2 uPec;
out vec2 vUv; out vec3 vP,vN,vT,vR,vRn; out vec3 vOcc; uniform vec3 cameraPosition,uRimD;
${SKIN_V}
// analytic occlusion of the upward hemisphere / a direction by a capsule
float capOcc(vec3 p,vec3 n,vec3 a,vec3 b,float r){ vec3 ba=b-a,pa=p-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); vec3 d=pa-h*ba; float l=length(d); float o=-dot(n,d)*r*r/(l*l*l+1e-5); return clamp(o,0.,1.); }
// soft occlusion of a ray by a capsule the vertex does not belong to
float capRay(vec3 p,vec3 d,vec3 a,vec3 b,float r){ vec3 v=b-a,w=p-a; float C=dot(v,v),h=clamp(dot(w,v)/C,0.,1.); if(length(w-v*h)<r*1.16)return 0.; float B=dot(d,v),D=dot(d,w),E=dot(v,w),t=clamp((E-B*D)/max(C-B*B,1e-5),0.,1.),s=max(0.,dot(a+v*t-p,d)); t=clamp(dot(p+d*s-a,v)/C,0.,1.); float l=length(p+d*s-a-v*t); return s>.001?1.-smoothstep(r*.70,r*1.45,l):0.; }
void main(){
  vec3 p=position,n=normal,t=tangent; vR=p; vRn=n;
#ifdef FACE
  for(int i=0;i<8;i++){ float w=uMo[i].y; if(w!=0.){ int id=gl_VertexID,k=int(uMo[i].x)*34; ivec2 c=ivec2(id%1024,k+(id/1024)*2); p+=texelFetch(tMorph,c,0).xyz*w; n+=texelFetch(tMorph,c+ivec2(0,1),0).xyz*w; } }
  n=normalize(n);
  if(aLid.x!=0.||aLid.y!=0.){ float s=p.x>0.?1.:-1.,w=s>0.?uBlink.x:uBlink.y; if(aLid.x>0.)w=max(w,0.); vec3 c=vec3(uEyeC.x*s,uEyeC.yz),v=p-c; float a=aLid.x*w,co=cos(a),si=sin(a); v=vec3(v.x,v.y*co+v.z*si,v.z*co-v.y*si); n=vec3(n.x,n.y*co+n.z*si,n.z*co-n.y*si); v*=1.+aLid.y*w/max(length(v),1e-4); p=c+v; }
#endif
#ifndef FACE
  for(int i=0;i<2;i++){ float a=uPec[i]; if(a>.01){ vec3 q=(p-vec3(i==0?.104:-.104,1.232,.100))/vec3(.066,.064,.070); float g=exp(-dot(q,q)); p.z-=a*.034*g; p.y+=a*.012*g; n=normalize(n-a*.034*2.*g*q/vec3(.066,.064,.070)*n.z); } }  // chest flattens as the arm crosses the body
#endif
  skinCor(p,n,t,vP,vN,vT); vUv=uv;
  float oc=1.,ok=1.,or=1.; vec3 Rv=reflect(normalize(vP-cameraPosition),vN); for(int i=0;i<18;i++){ if(i>=uCapN)break; vec4 A=uCaps[i*2],B=uCaps[i*2+1]; if(B.w>0.){ float o=capOcc(vP,vN,A.xyz,B.xyz,A.w); oc*=1.-o*B.w; ok*=1.-capRay(vP,Rv,A.xyz,B.xyz,A.w)*B.w; or*=1.-capRay(vP,uRimD,A.xyz,B.xyz,A.w)*B.w; } } vOcc=vec3(oc,ok,or);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const BODY_DV = BODY_V.replace(/float oc=1[^\n]*\n/, '\n').replace(
  'out vec2 vUv; out vec3 vP,vN,vT,vR,vRn; out vec3 vOcc;',
  'vec2 vUv; vec3 vP,vN,vT,vR,vRn; vec3 vOcc;',
);
export const SKIN_F =
  HEAD +
  LIGHT +
  FOG +
  /*glsl*/ `
in vec2 vUv; in vec3 vP,vN,vT,vR,vRn,vOcc; out vec4 o; uniform vec3 cameraPosition;
uniform sampler2D tNorm,tMask,tAlb,tDyn,tMicro,tBead,tHair; uniform vec4 uTile; uniform vec4 uWet; uniform vec4 uSk; uniform float uIsHead,uTime,uFade; // wet: sweat 0..1, oil, bead amount, flush ; sk: normal gain, micro gain, spec gain, sss gain
void main(){
  vec4 nm=texture(tNorm,vUv),mk=texture(tMask,vUv),al=texture(tAlb,vUv),dy=texture(tDyn,vUv); vec3 Ng=normalize(vN),V=normalize(cameraPosition-vP); float cre=1.; if(!gl_FrontFacing){Ng=-Ng;cre=.28;} vec3 px=dFdx(vP),py=dFdy(vP); float kc=(dot(dFdx(vN),px)+dot(dFdy(vN),py))/max(dot(px,px)+dot(py,py),1e-9); float fold=1.-.86*smoothstep(7.,34.,-kc); 
  vec3 T=normalize(vT-Ng*dot(Ng,vT)),B=cross(Ng,T); vec2 d=(nm.xy*2.-1.)*uSk.x; 
  vec2 mu=vUv*uTile.x; vec3 m1=texture(tMicro,mu).rgb; float dist=length(cameraPosition-vP); float mf=uSk.y*sat(1.6-dist*.28); vec2 mic=(m1.xy*2.-1.)*mf;
  // Preserve larger pores and folds after the finest grain has mipmapped away.
  vec3 pore=texture(tMicro,mu*.36+vec2(.271,.034)).rgb;
  float textureGain=mix(.64,1.,uIsHead)*sat(1.55-dist*.19);
  mic+=(pore.xy*2.-1.)*.48*textureGain;
  vec3 nS=normalize(T*(d.x+mic.x)+B*(d.y+mic.y)+Ng*sqrt(max(1.-dot(d,d),.05)));
  vec3 nB=normalize(mix(Ng,nS,.80)),nG=normalize(mix(Ng,nS,.55)),nR=normalize(mix(Ng,nS,.30));
  vec3 alb=al.rgb; float cav=nm.b,thin=mk.r,oil=mk.g; float blood=sat(dy.b*1.25);
  // flush + damage
  alb=mix(alb,alb*vec3(1.12,.84,.82),uWet.w*.55); { float rd=.66*(1.-exp(-1.7*sat(dy.r)))*(.70+.60*vnoise(vec3(vUv*90.,3.))); alb=mix(alb,min(alb*vec3(1.22,.56,.55)+vec3(.012,.0,.002),vec3(1)),sat(rd)); } alb=mix(alb,alb*vec3(.60,.36,.52)+vec3(.010,.001,.010),sat(dy.g)*.85); 
  // Smaller wet regions gather along the temples, brow and shoulders.
  float flow=texture(tMicro,mu*.075+vec2(.13,.37)).b;
  float zone=uIsHead>.5 ? exp(-sq((vR.y-1.597)/.036)) : exp(-sq((vR.y-1.31)/.08));
  float filmMask=sat(.18+oil*.45+zone*.34+(flow-.5)*.88+(pore.z-.5)*.43);
  alb*=1.+(pore.z-.50)*.155*textureGain;
  alb*=1.-.115*uWet.x*filmMask; // wet skin darkens slightly
  { float film=sat(dy.b*2.4),thick=smoothstep(.40,.88,dy.b); alb=mix(alb,alb*vec3(.80,.15,.12)+vec3(.026,.0008,.0006),film*.88); alb=mix(alb,vec3(.135,.0050,.0042),thick*.96); } // thin blood tints the skin, thick blood covers it
  float nv=max(dot(nS,V),.03); float ao=cav*vOcc.x*cre*mix(1.,fold,.45); 
  // light 1: key + light 2: opposite spot (both shadowed), subsurface via per-channel normals and wrapped falloff
  float sa=shKey(vP,Ng)*cre,sb=shFil(vP,Ng)*cre; vec3 w=mix(vec3(.10,.07,.055),vec3(.23,.11,.06),smoothstep(.03,.30,dot(alb,vec3(.3,.6,.1))))*uSk.w*(1.-blood*.7); /* melanin keeps light from spreading, so dark skin gets less of the red bleed */ vec3 iw=1./((1.+w)*(1.+w));
  vec3 da=sat(vec3(dot(nR,uKeyD),dot(nG,uKeyD),dot(nB,uKeyD))+w)*iw,db=sat(vec3(dot(nR,uFilD),dot(nG,uFilD),dot(nB,uFilD))+w)*iw,dc=sat(vec3(dot(nR,uRimD),dot(nG,uRimD),dot(nB,uRimD))+w)*iw;
  vec3 sA=vec3(pow(sa,.80),pow(sa,.95),sa),sB=vec3(pow(sb,.80),pow(sb,.95),sb); float lc=mix(1.,cav,.45);
  vec3 E=(uKeyC*da*sA+uFilC*db*sB)*lc+uRimC*dc*ao*vOcc.z;
  vec3 aoc=pow(vec3(ao),1.-sat(alb)*.55*vec3(1.,.7,.6)); vec3 up=vec3(nR.y,nG.y,nB.y)*.5+.5; E+=(mix(uAmbB,uAmbT,up*up)+floorBounce(vP,nG,1.))*aoc;
  vec3 col=alb/PI*E;
  // light bleeding through ears / nostrils
  float th=sat((thin-.42)*1.9); if(th>0.){ vec3 tc=vec3(1.,.22,.08)*th*th; col+=alb*tc*(uKeyC*pow(sat(dot(V,-normalize(uKeyD+Ng*.25))),2.)*.35+uRimC*sat(dot(-Ng,uRimD)*.6+.4)*.16+uFilC*sat(dot(-Ng,uFilD)*.6+.4)*.10*sb); }
  // specular: broad skin lobe + oily film, sharpened by sweat; beads refract their own highlights
  float wet=sat(uWet.x*(.22+1.1*filmMask)+dy.a*.6); float hairy=0.; if(uIsHead>.5){ vec3 hd=texture(tHair,vUv).rgb; hairy=sat(max(hd.r*2.6,max(hd.g*.7,hd.b*.8))); } float r1=mix(.67,.48,oil)-.075*wet+(m1.z-.5)*.14;
  float r2=mix(.47,.20,sat(filmMask*.66+wet*.69))+.08*(pore.z-.5);
  r2=mix(r2,.34,mk.b*uIsHead); r1=mix(r1,.30,blood);r2=mix(r2,.12,blood);
  r1=aaRough(nS,r1);r2=aaRough(nS,r2); float so=specAO(nv,ao,r1*r1)*mix(.35,1.,cav*cav); vec3 R=reflect(-V,nS); vec3 sp=vec3(0); float a1=r1*r1,a2=r2*r2; float film=mix(.16,.34,oil)+.55*wet; film=mix(film,1.2,blood);
  vec2 b1=envBRDF(nv,r1),b2=envBRDF(nv,r2); float f0=.028; vec3 e1=rigRad(vP,R,a1),e2=rigRad(vP,R,a2); sp+=(e1*(f0*b1.x+b1.y)*.85+e2*(.024*b2.x+b2.y)*film)*mix(.10,1.,vOcc.y);
  for(int i=0;i<3;i++){ vec3 L=i==0?uKeyD:i==1?uFilD:uRimD,c=i==0?uKeyC*sa:i==1?uFilC*sb:uRimC*ao*vOcc.z; vec3 H=normalize(L+V); float nl=sat(dot(nS,L)),nh=sat(dot(nS,H)),vh=sat(dot(V,H)); float f=F_s1(f0,vh); sp+=c*nl*f*(D_ggx(nh,a1)*V_sm(nl,nv,a1)*.85+D_ggx(nh,a2)*V_sm(nl,nv,a2)*film); }
  // sweat beads
  float bd=(uWet.z+.085)*(.32+.82*filmMask)*(1.-hairy)*sat(1.7-dist*.24); if(bd>.01){ vec2 bu=vUv*uTile.y; vec4 b=texture(tBead,bu),bb=texture(tBead,bu*.53+.37); if(b.z<.02)b=bb; float on=smoothstep(1.-bd,1.-bd+.10,b.z); if(on>0.){ vec2 bn=(b.xy*2.-1.)*.92; vec3 N2=normalize(T*bn.x+B*bn.y+Ng*max(.25,sqrt(max(1.-dot(bn,bn),0.)))); vec3 R2=reflect(-V,N2); float nv2=max(dot(N2,V),.05); float F=F_s1(.024,nv2); vec3 s=rigRad(vP,R2,.006)*F*mix(.2,1.,vOcc.y); vec3 H=normalize(uKeyD+V); s+=uKeyC*sa*F_s1(.024,sat(dot(V,H)))*D_ggx(sat(dot(N2,H)),.02)*V_sm(sat(dot(N2,uKeyD)),nv2,.02)*sat(dot(N2,uKeyD))*.5; vec3 inn=col*(.90+.30*sat(dot(N2,-uKeyD)*.6+.5)); col=mix(col,inn,on*.8); sp=mix(sp,s*1.1+sp*.35,on*.8); } }
  // Preserve midtone contrast in the planes facing away from the key.
  float shade=sat(.50+.50*dot(nG,uKeyD))*mix(.52,1.,sa);
  col*=mix(vec3(.76,.79,.85),vec3(1.04,1.02,.99),shade);
  // Hot ring lights reflect off the sweat film, while dry skin diffuses them.
  float gloss=mix(.59,1.14,filmMask)*(1.-hairy*.90);
  col+=sp*so*uSk.z*fold*gloss;
  float amber=pow(1.-sat(dot(nR,uKeyD)),3.)*sat(.36+dot(nR,uKeyD))*sa;
  col+=alb*vec3(.054,.014,.008)*uKeyC*amber*ao;
  col*=mix(.84,1.,vOcc.x);
  float edge=pow(1.-nv,3.)*sat(dot(Ng,uRimD)+.16);
  col+=vec3(.048,.058,.074)*uRimC*edge*ao*vOcc.z*(.6+wet);
  // peach fuzz at grazing angles
  col+=alb/PI*pow(1.-nv,4.5)*.55*(uKeyC*sa*sat(dot(Ng,uKeyD)+.35)+uRimC*sat(dot(Ng,uRimD)+.35)*ao)*(1.-wet*.6);
  o=vec4(haze(col,vP,cameraPosition),1.); }`;
export const DEPTH_F = `precision mediump float; out vec4 o; void main(){o=vec4(1);}`;
