import { PALETTES } from './wallpaper.js';

import { idleLoop } from './idle-loop.js';

export const STYLES = ['ribbons', 'silk', 'petals', 'aurora', 'neon', 'bubbles', 'dunes'];
export const wallStyle = () => localStorage.getItem('hamyar.wall') || 'ribbons';
export const setWallStyle = (id) => localStorage.setItem('hamyar.wall', id);

const FRAG = `precision highp float;uniform vec2 r,m;uniform float t;uniform int s;uniform vec3 a,b,c;
void main(){vec2 u=(gl_FragCoord.xy-.5*r)/r.y+m*.04;vec3 col;
if(s==0){col=mix(b,a,clamp(u.y+.55,0.,1.));for(int i=0;i<6;i++){float k=float(i);
 float y=.22-k*.15+.16*sin(u.x*2.1+k*.8+t*.16)+.05*sin(u.x*4.3-t*.11+k);float d=y-u.y;
 vec3 q=mix(mix(b,c,fract(k*.37)),a,k/7.);q*=.88+.22*exp(-d*9.);
 col*=1.-.22*exp(-abs(d)*22.)*step(d,0.);col=mix(col,q,smoothstep(-.0012,.0012,d));col+=.16*exp(-abs(d)*240.)*step(0.,d);}}
else if(s==1){vec2 p=u*1.3;for(int i=1;i<5;i++){float k=float(i);p.x+=.45/k*sin(k*1.7*p.y+t*.12+k);p.y+=.4/k*cos(k*1.5*p.x-t*.1);}
 float f=sin(p.x*2.+p.y*2.);col=mix(a,b,smoothstep(-.8,.8,f));col=mix(col,c,smoothstep(.1,1.,sin(p.y*2.6-p.x)));col+=.22*pow(1.-abs(f),7.);}
else if(s==3){col=a;for(int i=0;i<4;i++){float k=float(i);float y=u.y-.12*k+.15-.2*sin(u.x*1.7+t*.2+k*1.8);
 float ray=.6+.4*sin(u.x*23.+sin(u.x*7.+t*.3+k)*3.);col=mix(col,mix(b,c,k/3.)*1.4,clamp(exp(-abs(y)*(y>0.?5.:22.))*ray*.7,0.,1.));}}
else if(s==4){col=a;for(int i=0;i<7;i++){float k=float(i);float y=u.y-.3*sin(u.x*(1.4+k*.23)+t*.25+k)-(k-3.)*.05;
 col=mix(col,mix(b,c,fract(k*.29))*1.4,clamp(.004/(abs(y)+.003),0.,1.));}}
else if(s==5){col=mix(a,b,u.y+.5);for(int i=0;i<7;i++){float k=float(i);vec2 p=vec2(sin(t*.09+k*2.3)*.75,cos(t*.11+k*1.7)*.4);float e=.1+.04*mod(k,3.);float d=length(u-p)-e;
 vec3 q=mix(b,c,fract(k*.37))*(1.+.5*smoothstep(-e,0.,d));col=mix(col,q,.75*smoothstep(.004,-.004,d));col+=.35*exp(-abs(d)*190.);}}
else{vec2 p=u-vec2(0.,-.62);float g=atan(p.y,p.x),d=length(p);col=a*(1.-.25*d);
 for(int i=5;i>=0;i--){float k=float(i);float e=.3+k*.17+.09*abs(sin(g*(4.+mod(k,2.))+k*1.3+sin(t*.2+k)*.6));
 vec3 q=mix(b,c,fract(k*.41));q*=.65+.55*smoothstep(e-.3,e,d);
 col*=1.-.2*exp(-abs(d-e)*20.)*step(e,d);col=mix(col,q,smoothstep(.003,-.003,d-e));}}
col*=1.-.22*dot(u,u)*.6;
col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/90.;
gl_FragColor=vec4(col,1.);}`;

function syncChrome(top, low) {
  const text = top.match(/\w\w/g).reduce((sum, h) => sum + parseInt(h, 16), 0) > 420 ? '#111111' : '#ffffff';
  globalThis.browser?.theme?.update({
    colors: { frame: top, tab_background_text: text, toolbar: low, toolbar_text: text, tab_selected: low, tab_line: low, toolbar_field: top, toolbar_field_text: text, popup: top, popup_text: text },
  });
}

export function initOsWall() {
  const canvas = document.createElement('canvas');
  canvas.id = 'liquid';
  document.getElementById('bg').append(canvas);
  const gl = canvas.getContext('webgl', { powerPreference: 'low-power', antialias: false });
  let U = null;
  if (gl) {
    const program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'], [gl.FRAGMENT_SHADER, FRAG]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const cache = {};
      U = (name) => (cache[name] ??= gl.getUniformLocation(program, name));
    }
  }
  let mx = 0, my = 0, theme = '';
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = 0.5 - e.clientY / innerHeight; });
  const rgb = (hex) => hex.match(/\w\w/g).map((h) => parseInt(h, 16) / 255);

  idleLoop((time) => {
    const [top, low, far] = PALETTES[document.body.dataset.theme] || PALETTES.night;
    if (theme !== top) { theme = top; syncChrome(top, low); }
    const style = STYLES.indexOf(wallStyle());
    canvas.hidden = !U || style === STYLES.length - 1 || document.body.dataset.theme === 'custom';
    if (canvas.hidden) return;
    const w = Math.round(innerWidth * Math.min(devicePixelRatio, 1.6)), h = Math.round(innerHeight * Math.min(devicePixelRatio, 1.6));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    gl.uniform2f(U('r'), canvas.width, canvas.height);
    gl.uniform2f(U('m'), mx, my);
    gl.uniform1f(U('t'), time);
    gl.uniform1i(U('s'), style);
    [top, low, far].forEach((hex, i) => gl.uniform3fv(U('abc'[i]), rgb(hex)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  });
}
