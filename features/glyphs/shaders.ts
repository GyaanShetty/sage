/**
 * Pictures made of characters, in three steps.
 *
 * SOURCE draws one shape small, as light and dark and nothing else. CELL then
 * looks at every square of it six times over and finds the character whose own
 * ink falls most like that, which is why an edge comes out as / \\ _ or | and
 * not only as a lighter or darker letter. SHOW sets the type.
 *
 * FLY is the change from one picture to the next: each character leaves its
 * square, turns over in the air and lands in one of the other picture's.
 */
const HEAD = "#version 300 es\nprecision highp float;\n";
const NOISE = `precision highp float;
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.07+3.1;a*=.5;}return s;}
`;

export const QUAD = `#version 300 es
in vec2 p;
out vec2 u;
void main() { u = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

/** Which number each shape goes by in there. The head has a program of its own. */
export const SHAPES = { mark: 0, horse: 1, dumbbell: 2, market: 3, cup: 4, rain: 5, eye: 6, photo: 7, word: 8, hourglass: 9 } as const;
export type Drawn = keyof typeof SHAPES;

const SOURCE = `in vec2 u;
out vec4 o;
uniform vec2 R,M,Z;
uniform float T,Fr,Lv;
uniform sampler2D A;
mat2 ro(float a){float c=cos(a),s=sin(a);
return mat2(c,-s,s,c);}
float bx(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;
return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cy(vec3 p,float r,float h,float e){vec2 d=vec2(length(p.xz)-r,abs(p.y)-h)+e;
return min(max(d.x,d.y),0.)+length(max(d,0.))-e;}
float sm(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);
return mix(b,a,h)-k*h*(1.-h);}
float cand(vec3 p){float d=9.;
float w=.235;
for(int i=-1;i<2;i++){float id=clamp(floor(p.x/w+.5)+float(i),-5.,5.);
float base=-.35+.075*(id+5.)+.16*sin(id*1.7)+.05*sin(T*.9+id*2.),hh=.07+.17*hs(vec2(id,3.));
vec3 q=p-vec3(id*w,base,0.);d=min(d,bx(q,vec3(.078,hh,.078),.012));d=min(d,bx(q-vec3(0.,.04,0.),vec3(.012,hh+.14,.012),.004));}return d;}
float mp(vec3 p){
 if(S==2){p.xy*=ro(.42);p.xz*=ro(.55+.35*sin(T*.6));
float d=cy(p.yxz,.085,.55,.02);
vec3 q=vec3(abs(p.x),p.yz);d=min(d,cy((q-vec3(.55,0,0)).yxz,.47,.075,.03));d=min(d,cy((q-vec3(.74,0,0)).yxz,.36,.07,.03));d=min(d,cy((q-vec3(.92,0,0)).yxz,.12,.09,.03));
return d;}
 if(S==3)return cand(p);
 if(S==4){p.y+=.12;
float d=max(cy(p-vec3(0,.0,0),.44+.06*p.y,.40,.05),-cy(p-vec3(0,.12,0),.38+.06*p.y,.42,.03));d=min(d,max(cy(p-vec3(0,.0,0),.40,.27,.02),-9.));
vec3 q=p-vec3(.52,.02,0);q.x*=.85;d=sm(d,max(length(vec2(length(q.xy)-.21,q.z))-.055,-(length(p.xz)-.41)),.03);d=min(d,cy(p+vec3(0,.46,0),.78-.5*max(0.,-p.y-.46),.035,.03));
return d;}
 if(S==5){float d=length(p-vec3(-.42,.22,0))-.30;d=sm(d,length(p-vec3(.02,.40,-.02))-.42,.1);d=sm(d,length(p-vec3(.46,.22,.02))-.32,.1);d=sm(d,bx(p-vec3(0,.10,0),vec3(.70,.17,.24),.17),.09);
return d;}
 vec2 e=p.xy/Z;
float t=texture(A,clamp(e*.5+.5,0.,1.)).r;
vec2 ou=max(abs(e)-1.,0.)*Z;
float d2=-t+length(ou);
vec2 w=vec2(d2,abs(p.z)-(S==8?.10:.13));
return (min(max(w.x,w.y),0.)+length(max(w,0.)))*.8-.012;}
void main(){vec2 p=(u-.5)*2.*vec2(R.x/R.y,1.);
float fit=min(1.,R.x/R.y*.86);p/=fit;
float l=0.;
vec2 m=(M-.5);
 if(S==1){vec2 q=vec2(p.x/2.+.5,p.y*1.5/2.+.5);q=vec2(p.x*.42+.5,p.y*.63+.47);
if(q.x>.02&&q.x<.98&&q.y>.10&&q.y<.98){float n=mod(Fr,15.);
float t=texture(A,vec2((n+q.x)/15.,q.y)).r;
float a=smoothstep(.60,.20,t);l=a*(.30+1.5*smoothstep(.02,.36,t));}
  float gy=(q.y-.085);l=max(l,step(abs(gy),.012)*(.32+.3*step(.6,fract(p.x*1.4+T*2.6))));}
 else if(S==6){float bl=smoothstep(.985,1.,sin(T*1.25-1.));
vec2 q=p*1.12;
float w=1.12;
float up=.60*(1.-pow(abs(q.x/w),2.1))*(1.-bl*.97)-.02,dn=-.46*(1.-pow(abs(q.x/w),2.4));
float ins=smoothstep(0.,.03,up-q.y)*smoothstep(0.,.03,q.y-dn)*step(abs(q.x),w);
vec2 c=clamp(m*vec2(.62,.34),-.26,.26);
vec2 e=q-c;
float r=length(e),a=atan(e.y,e.x);
float ir=smoothstep(.40,.37,r);
float fib=.42+.4*ns(vec2(a*9.,r*5.))+.25*ns(vec2(a*24.,2.));
float iris=fib*smoothstep(.12,.30,r)*(1.-.55*smoothstep(.30,.40,r))+.12;
float sc=.80-.42*length(q*vec2(.8,1.1));
float v=mix(sc,iris,ir);v*=smoothstep(.13,.155,r);v+=smoothstep(.075,.05,length(e-vec2(-.12,.13)));v*=.62+.38*smoothstep(0.,.22,up-q.y);l=v*ins;
  float lid=abs(q.y-up);l=max(l,smoothstep(.05,.01,lid)*step(abs(q.x),w)*.9);l=max(l,smoothstep(.03,.0,abs(q.y-dn))*step(abs(q.x),w)*.5);
float cr=.86*(1.-pow(abs(q.x/1.25),2.));l=max(l,smoothstep(.05,.0,abs(q.y-cr))*.55*step(abs(q.x),1.1));
float ls=fract(q.x*7.+q.y*q.x*2.);l=max(l,step(0.,q.y-up)*step(q.y-up,.16)*smoothstep(.16,.0,abs(ls-.5))*step(abs(q.x),1.05)*.75*(1.-bl));}
 else if(S==9){vec2 q=p*1.2;
float f=Lv<0.?1.-fract(T/24.):Lv,s=sqrt(clamp(f,0.,1.)),y=q.y,a=abs(y),H=.78,t=a/H;
float r=.05+.47*smoothstep(0.,.66,t)*(1.-.10*smoothstep(.8,1.,t)),nx=q.x/r,z=sqrt(max(0.,1.-nx*nx)),in1=step(abs(nx),1.)*step(a,H);
float top=H*.94*s,bot=-H*.94*s;
float heap=step(y,0.)*step(y,bot+.13*(1.-s)*(1.-abs(nx)*1.6));
float left=step(0.,y)*step(y,top-.09*s*z*z);
float sand=(heap+left)*in1*step(.002,y>0.?f:1.-f);
l=in1*(.085+.05*z)+in1*.34*smoothstep(.10,.0,abs(nx+.58-m.x*.5))*smoothstep(.16,.5,t);
l=mix(l,.44+.42*z+.26*(hs(floor(q*46.)+floor(T*3.)*.07)-.5),sand);
if(f>0.)l=max(l,step(abs(q.x),.022)*step(y,.06)*step(bot,y)*(.62+.38*step(.45,fract(y*9.+T*3.2))));
l=max(l,smoothstep(.045,.0,abs(abs(q.x)-r))*step(a,H)*.8);
float cap=step(H,a)*step(a,.94)*step(abs(q.x),.66);l=max(l,cap*(.50+.45*sqrt(max(0.,1.-pow(q.x/.66,2.)))-.25*step(a,H+.035)));
l=max(l,step(abs(abs(q.x)-.605),.026)*step(a,H)*.46);}
 else if(S==7){vec2 q=p*fit;
vec2 e=q/Z*.5+.5;
if(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.){l=dot(texture(A,e).rgb,vec3(.3,.59,.11));l*=.86+.3*smoothstep(-.2,1.,sin(q.x*1.7+q.y*.8-T*.55+m.x*3.));l*=smoothstep(0.,.05,e.x)*smoothstep(1.,.95,e.x)*smoothstep(0.,.05,e.y)*smoothstep(1.,.95,e.y);}}
 else{vec3 ro3=vec3(0,0,4.2),rd=normalize(vec3(p*.98,-4.));
float ya=S==0?sin(T*.7)*.62+m.x*.9:S==8?sin(T*.7)*.30+m.x*.7:S==3?-.5+.22*sin(T*.4)+m.x*.8:S==4?.35+.3*sin(T*.5)+m.x*1.2:S==5?.25*sin(T*.4)+m.x*.6:-.45+m.x;
float pi=S==4?.50:S==3?.16:S==2?.12:.0;pi-=m.y*.5;
float t=2.6;
bool h=false;
vec3 q;
for(int i=0;i<72;i++){q=ro3+rd*t;q.yz*=ro(-pi);q.xz*=ro(ya);
float d=mp(q);
if(d<.0025){h=true;break;}t+=d*.9;
if(t>6.2)break;}
  if(h){vec2 e=vec2(.004,0);
vec3 n=normalize(vec3(mp(q+e.xyy)-mp(q-e.xyy),mp(q+e.yxy)-mp(q-e.yxy),mp(q+e.yyx)-mp(q-e.yyx)));
vec3 L=normalize(vec3(-.55+m.x*1.6,.75+m.y,.7)),V=vec3(0,0,1),Lr=normalize(vec3(.9,.1,-.35));
mat2 a=ro(ya),b=ro(-pi);L.yz*=b;L.xz*=a;V.yz*=b;V.xz*=a;Lr.yz*=b;Lr.xz*=a;
float d=max(dot(n,L),0.);l=.10+.72*d+.6*pow(max(dot(n,normalize(L+V)),0.),30.)+.5*pow(1.-max(dot(n,V),0.),2.5)*max(dot(n,Lr)+.4,0.);
   if(S==3){float id=floor(q.x/.235+.5);l*=hs(vec2(id,8.))>.36?1.:.42;}if(S==4&&q.y>-.0&&length(q.xz)<.37&&n.y>.8)l=.16+.1*ns(q.xz*9.+T);
if(S==5)l=.18+l*.8;
if(S==0||S==8){float w=q.x*1.1+q.y*.9;
float b=sin(w*4.2-T*1.1+ya*5.);l=mix(l,mix(S==8?.52:.16,1.,smoothstep(-.35,.75,b)),.72*smoothstep(.6,.95,n.z));}if(S==2)l=l*.9+.25*smoothstep(.2,.9,sin(q.y*9.+q.z*6.+1.))*step(.8,abs(n.x));}
  if(S==4){vec2 s=p-vec2(0.,.42);
float y=s.y;
float x=s.x+.10*sin(y*5.-T*1.6)+.05*sin(y*11.-T*2.3);
float a=smoothstep(.0,.12,y)*smoothstep(.75,.25,y);l=max(l,a*.62*(smoothstep(.07,.0,abs(x-.13))+smoothstep(.07,.0,abs(x+.13))+.8*smoothstep(.05,.0,abs(x)))*(.55+.6*ns(vec2(x*6.,y*7.-T*2.))));}
  if(S==5&&!h){vec2 g=vec2(p.x*15.+p.y*2.4,p.y*1.6+T*2.4);
float c=hs(vec2(floor(g.x),2.));
float f=fract(g.y+c*7.);l=max(l,step(p.y,-.04)*step(abs(p.x+p.y*.16),.74)*step(.42,c)*smoothstep(.3,.0,abs(f-.5))*step(abs(fract(g.x)-.5),.26)*(.9-.3*(-p.y)));}
 }
 o=vec4(vec3(clamp(l,0.,1.)),1);}`;
/** One program a shape, so a page only waits for the ones it shows. */
export const source = (s: Drawn) => `${HEAD}const int S = ${SHAPES[s]};\n${NOISE}${SOURCE}`;

export const CELL = `${HEAD}${NOISE}in vec2 u;
out vec4 o;
uniform sampler2D L,G;
uniform vec2 N,Pt,Cs;
uniform float T,Am,No;
uniform vec4 Ri;
void main(){vec2 id=floor(u*N);
vec2 c=(id+.5)*Cs;
vec2 d=c-Pt;
float r=length(d),k=exp(-r*r/9000.);
vec2 of=d/(r+.01)*k*-34./Cs/N;
 vec2 rd=c-Ri.xy;
float rr=length(rd),wv=exp(-pow((rr-Ri.z)/34.,2.))*Ri.w;of-=rd/(rr+.01)*wv*26./Cs/N;of.x+=No*(hs(vec2(floor(id.y/2.),floor(T*18.)))-.5)*.16;
float v[6];
float mxv=0.,av=0.;
for(int i=0;i<6;i++){vec2 s=(id+vec2((float(i%2)+.5)/2.,(float(i/2)+.5)/3.))/N+of;v[i]=texture(L,s).r;mxv=max(mxv,v[i]);av+=v[i]/6.;}
 float sc=1./max(mxv,.05);
float con=mxv;con=clamp(con*1.12+.10*(hs(id*1.31)-.5)*smoothstep(.1,.4,con),0.,1.);
for(int i=0;i<6;i++)v[i]=clamp(pow(v[i]*sc,1.7)*con+.16*(hs(id+float(i)*7.3)-.5)*con,0.,1.);
 float best=9.;
int b=0;
for(int g=0;g<95;g++){vec4 x=texelFetch(G,ivec2(g,0),0),y=texelFetch(G,ivec2(g,1),0);
float e=0.;e+=(v[0]-x.x)*(v[0]-x.x)+(v[1]-x.y)*(v[1]-x.y)+(v[2]-x.z)*(v[2]-x.z)+(v[3]-x.w)*(v[3]-x.w)+(v[4]-y.x)*(v[4]-y.x)+(v[5]-y.y)*(v[5]-y.y);
if(e<best){best=e;b=g;}}
 float lum=mxv<.07?0.:.30+.70*smoothstep(.04,.72,av*.6+mxv*.4);
if(mxv<.07)b=0;
 if(lum==0.&&Am>0.){float n=fb(id*vec2(.05,.09)+vec2(T*.10,-T*.05));
float z=hs(id+floor(T*.7+hs(id)*9.));
if(n>.50&&z>.42){b=z>.93?11:z>.8?26:14;lum=.13+.12*(n-.5)*4.;}float kk=max(k,wv*.8);
if(kk>.35&&z>.3){b=int(z*94.);lum=.2+.35*kk;}}
 else if(max(k,wv)>.3&&hs(id+floor(T*14.))<max(k,wv)*.5)b=1+int(hs(id+floor(T*14.)+3.)*93.);
 o=vec4(float(b)/255.,lum,0,1);}`;

export const SHOW = `${HEAD}in vec2 u;
out vec4 o;
uniform sampler2D Ce, At;
uniform vec2 N;
uniform float Bad;
void main() {
  vec2 g = u * N, id = floor(g), f = fract(g);
  vec4 c = texelFetch(Ce, ivec2(id), 0);
  float b = floor(c.r * 255. + .5), a = texture(At, vec2((b + clamp(f.x, .02, .98)) / 95., f.y)).r;
  o = vec4(mix(vec3(.047, .047, .051), mix(vec3(.965, .95, .92), vec3(.898, .282, .302), Bad) * c.g, a), 1.);
}`;

export const FLY = `#version 300 es
in vec4 a;
in vec4 b;
in vec2 s;
uniform vec2 N;
uniform float K, T;
// How big a character is at each end. One is its own size; more is nearer to you.
uniform vec2 Near;
out vec2 f;
out float g, l;
float h(float x) { return fract(sin(x * 91.7) * 4375.5); }
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1), A = a.xy, B = b.xy;
  float w = clamp(K * 1.75 - s.x * .35 - .40 * (A.x / N.x * .6 + s.y * .4), 0., 1.);
  float k = w < .5 ? 4. * w * w * w : 1. - pow(-2. * w + 2., 3.) / 2., m = sin(3.14159 * k);
  float far = step(1.01, max(Near.x, Near.y));
  vec2 z = mix(A, B, k), d = B - A;
  z += (1. - far) * vec2(-d.y * .5, d.x * .5) * m * .42 * (s.x - .2) + m * vec2(sin(s.y * 40. + T * 2.), cos(s.x * 50. + T * 1.7)) * vec2(5., 3.);
  g = w <= 0. ? a.z : w >= 1. ? b.z : floor(1. + h(s.x * 77. + floor(T * 16. + s.y * 9.)) * 92.);
  l = mix(a.w, b.w, k) * (1. - .25 * m);
  f = q;
  float big = mix(Near.x, Near.y, k); big = 1. + (big - 1.) * s.x * s.x;
  gl_Position = vec4((z + .5 + (q - .5) * big) / N * 2. - 1., 0., 1.);
}`;

export const FLYF = `${HEAD}in vec2 f;
in float g, l;
uniform sampler2D At;
out vec4 o;
void main() { o = vec4(vec3(.965, .95, .92) * l * texture(At, vec2((floor(g + .5) + clamp(f.x, .02, .98)) / 95., f.y)).r, 1.); }`;

/** The marble head: a relief pushed out of the photograph, lit again from wherever the light is now. */
export const MARBLE = `#version 300 es
in vec2 p;
uniform sampler2D Z;
uniform vec2 R,A;
uniform float Sc;
out vec2 u;void main(){u=p;
vec3 q=vec3((p-vec2(.497,.53))*vec2(.764,1.)*2.,(texture(Z,p).r-.4)*.62);
float a=A.x,b=A.y;q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz;q.yz=mat2(cos(b),-sin(b),sin(b),cos(b))*q.yz;
float w=1.-q.z*.22;
gl_Position=vec4(q.x*Sc*R.y/R.x,q.y*Sc+w*.02,-q.z*.3*w,w);}`;
export const MARBLEF = `#version 300 es
precision highp float;
in vec2 u;
uniform sampler2D Z,I;
uniform vec3 L;
uniform float G;
out vec4 o;
float z(vec2 p){return texture(Z,p).r*.31;}
void main(){float m=texture(I,u).r;
if(m<.13)discard;
vec2 e=vec2(1.6/320.,1.6/419.);
vec3 n=normalize(vec3(-(z(u+vec2(e.x,0))-z(u-vec2(e.x,0)))/(2.*e.x*.764),-(z(u+vec2(0,e.y))-z(u-vec2(0,e.y)))/(2.*e.y),1.));
 vec3 l=normalize(L);
float s=1.,h=z(u);
for(int i=1;i<26;i++){float k=float(i)*.011;
vec2 q=u+l.xy*vec2(1./.764,1.)*k;
float b=z(q)-(h+l.z*k*1.05);s=min(s,1.-smoothstep(-.004,.05,b));}
 float d=max(dot(n,l),0.)*s,rim=pow(max(dot(n,normalize(vec3(-l.x*1.2,.5,.12))),0.),3.);
float al=mix(.75,1.,smoothstep(.3,.9,m))*(.65+.35*m);
vec3 v=vec3(0,0,1),hv=normalize(l+v);
float sp=pow(max(dot(n,hv),0.),24.)*.14*s;
 vec3 c=al*(vec3(1.,.93,.84)*d*1.25+vec3(.32,.36,.42)*rim*.55+vec3(.022,.023,.026))+sp;c*=smoothstep(.1,.32,u.y)*.92+.08;c=c/(1.+c*.22);
o=vec4(pow(c,vec3(.82))*G*smoothstep(.13,.3,m),1);}`;
