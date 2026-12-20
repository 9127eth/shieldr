// The orbital pass works in display colors. Paint arrives in linear RGB from glTF.
export const surfaceVertex = `
  varying vec3 N;
  varying vec2 coords;
  void main() {
    coords = uv;
    N = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

export const planetFragment = `
  uniform sampler2D atlas;
  uniform bool fallen;
  uniform float time;
  varying vec3 N;
  varying vec2 coords;
  void main() {
    vec3 n = normalize(N), sun = normalize(vec3(-.78,.58,.13));
    vec3 data = texture2D(atlas, coords).rgb;
    float land = smoothstep(.487,.51,data.r);
    float clouds = texture2D(atlas,coords+vec2(time*.002,0.)).g;
    vec3 ocean = mix(vec3(.024,.145,.395), vec3(.04,.81,.93), pow(min(1.,data.r*2.),5.));
    vec3 ground = mix(vec3(.074,.37,.34),vec3(.41,.65,.58),smoothstep(.5,.86,data.r));
    ground = mix(ground,vec3(.77,.89,.98),smoothstep(.82,1.,data.r));
    vec3 day = mix(ocean,ground,land);
    float facing = dot(sun,n);
    float light = smoothstep(-.21,.61,facing);
    float glint = pow(max(dot(n, normalize(sun+vec3(0,0,1))),0.),32.);
    day += glint * (1.-land) * vec3(.93,.73,.5);
    day = mix(day,vec3(.91,.98,1.),clouds*.94);
    vec3 night = vec3(.009,.027,.109) + day*vec3(.07,.1,.2);
    night += vec3(2.4,1.3,.38)*data.b*(1.-.8*clouds);
    vec3 color = mix(night,day*(.74+.45*max(0.,facing)),light);
    float rim = clamp(1.-n.z,0.,1.);
    vec3 air = mix(vec3(.22,.33,.92),vec3(.21,.86,1.),light);
    color += air*(pow(rim,3.)*.88+pow(rim,1.3)*.19) + pow(rim,10.)*.66;
    color += vec3(.85,.5,.25)*pow(max(0.,dot(n,sun)),16.);
    if (fallen) {
      float ash = dot(color,vec3(.3,.5,.2));
      color = vec3(1.21,.42,.34)*ash + vec3(.86,.19,.017)*smoothstep(.72,.84,data.r);
    }
    gl_FragColor = vec4(color,1.);
  }`;

export const paintVertex = `
  varying vec3 N;
  varying vec4 paint;
  void main() {
    paint = color;
    N = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`;

export const paintFragment = `
  varying vec3 N;
  varying vec4 paint;
  uniform float opacity;
  void main() {
    vec3 albedo = pow(paint.rgb,vec3(.4545));
    vec3 n = normalize(N);
    vec3 key = normalize(vec3(-.71,.83,.72));
    float sun = max(dot(n,key),0.);
    float bounce = max(dot(n,normalize(vec3(.3,-.92,.15))),0.);
    float gloss = pow(max(dot(n,normalize(key+vec3(0,0,1))),0.),32.);
    vec3 color = albedo*(vec3(.31,.37,.52) + sun*vec3(.92,.84,.75) + bounce*vec3(.07,.31,.51));
    color += gloss*vec3(.52,.57,.65) + vec3(.13,.26,.37)*pow(1.-abs(n.z),3.);
    if (paint.a < .5) color = albedo*1.3+vec3(.06);
    gl_FragColor = vec4(color, opacity);
  }`;

export const planeVertex = `
  varying vec2 point;
  void main() {
    point = uv*2.-1.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`;

export const haloFragment = `
  varying vec2 point;
  void main() {
    float dist = max(0.,length(point)*1.66-1.);
    float strength = .62*exp(-dist*25.) + .22*exp(-dist*5.);
    gl_FragColor = vec4(mix(vec3(.29,.24,1.),vec3(.08,.7,1.),.5+point.y*.74),
                        strength*smoothstep(0.,.28,.65-dist));
  }`;

export const flareFragment = `
  varying vec2 point;
  uniform vec3 tint;
  void main(){
    float r = length(point);
    float streak = exp(-abs(point.y)*128.) * max(0.,1.-abs(point.x));
    vec3 rgb = tint*(.42*exp(-r*5.)+1.32*exp(-r*21.)+.62*streak);
    gl_FragColor = vec4(rgb+exp(-r*33.),max(0.,1.-r*r));
  }`;

export const trailFragment = `
  varying vec2 point;
  uniform vec3 tint;
  uniform float time;
  uniform float opacity;
  void main(){
    float s = (1.-point.x)*.5;
    float d = abs(point.y);
    float fuel = (1.-s)*(.92+.08*cos(s*19.+time*38.));
    float trail = exp(-d*6.)*fuel + .66*exp(-d*d*4.-5.*s);
    float core = exp(-d*15.-s*4.);
    gl_FragColor = vec4(tint*trail*1.55+core*1.45,opacity*fuel);
  }`;

// A row of luminous hex cells between the physical emitter heads.
export const fieldFragment = `
  varying vec2 point;
  uniform float time;
  uniform float span;
  uniform float opacity;
  uniform vec3 tint;
  float hex(vec2 p){
    p = abs(p);
    return max(p.y, dot(p,vec2(.866025,.5)));
  }
  void main(){
    vec2 p = vec2(point.x*span,point.y)*2.8;
    vec2 cell = vec2(1.732,1.);
    vec2 a = mod(p,cell)-cell*.5;
    vec2 b = mod(p+.5*cell,cell)-.5*cell;
    float web = smoothstep(.37,.49,hex(dot(a,a)<dot(b,b)?a:b));
    float y = abs(point.y);
    float band = 1.-smoothstep(.26,.32,y);
    float ripple = .4+.6*pow(.5+.5*cos(point.x*8.-time*5.),6.);
    float v = band*(.28+web*.54+ripple*.3)+.8*exp(-abs(y-.31)*48.)+.43*exp(-y*3.);
    gl_FragColor = vec4(v*tint+vec3(1.,1.,1.)*(.68*exp(-abs(y-.31)*48.)+.52*ripple*band),opacity);
  }`;

export const shockFragment = `
  varying vec2 point;
  uniform vec3 tint;
  uniform float age;
  void main(){
    float d = length(point);
    float radius = .94*(1.-pow(1.-age,3.));
    float band = exp(-abs(d-radius)*(92.-60.*age));
    float flash = exp(-d*5.-age*7.);
    float rays = cos(atan(point.y,point.x)*15.+d*3.);
    float sparks = pow(max(0.,rays),32.)*exp(-abs(d-age)*9.);
    gl_FragColor = vec4((band+sparks+flash*4.)*tint+vec3(flash*3.+band*.28),1.-age);
  }`;
