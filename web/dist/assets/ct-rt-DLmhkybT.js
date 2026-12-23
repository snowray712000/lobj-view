import{t as e}from"./three.webgpu-DUVTV_Gy.js";import{At as t,In as n,St as r,U as i,V as a,Vn as o,c as s,et as c,k as l,l as u,mt as d,nt as f,p,pt as m,t as h,u as g}from"./OrbitControls-B-8JwqPm.js";import{a as _,r as v}from"./ct-mc-Bmfkjuv7.js";import{n as y,r as b}from"./ct-volume-gJyLmWWb.js";import{o as x}from"./i18n-F8opdzLG.js";function S(e,t){let n=e*Math.PI/180,r=t*Math.PI/180,i=[Math.sin(n),-Math.cos(n),0],a=[Math.cos(n),Math.sin(n),0],o=[0,0,1],s=(e,t)=>[e*a[0]+t*o[0],e*a[1]+t*o[1],e*a[2]+t*o[2]];return{toSource:i,x:s(Math.cos(r),Math.sin(r)),y:s(-Math.sin(r),Math.cos(r))}}function C(e,t){let n=t.length-1,[r,i]=e.jx.length===2?e.jx:[-200,200],[a,o]=e.jy.length===2?e.jy:[-200,200];if(n<1||e.mlc.length!==n*2)return[[r,a,i,o]];let s=[];for(let c=0;c<n;c++){let l=Math.max(e.mlc[c],r),u=Math.min(e.mlc[c+n],i),d=Math.max(t[c],a),f=Math.min(t[c+1],o);u>l&&f>d&&s.push([l,d,u,f])}return s}function w(e,t,n,r,i){let a=[e[t]-n[0],e[t+1]-n[1],e[t+2]-n[2]],o=e=>a[0]*e[0]+a[1]*e[1]+a[2]*e[2],s=r/(r-o(i.toSource));return[o(i.x)*s,o(i.y)*s]}function T(e){let t=e.cps[e.cps.length-1]?.w||1,n=e.cps.slice(1).map((n,r)=>{let i=e.cps[r],a=Math.abs((n.g-i.g+540)%360-180);return a>0?(n.w-i.w)/t*e.mu/a:0});return[...n,n[n.length-1]??0]}function E(e){let t=(e,t)=>e.cps.some(n=>t(n)!==t(e.cps[0])),n=e.beams.some(e=>t(e,e=>String(e.g))),r=e.beams.some(e=>e.type===`DYNAMIC`&&t(e,e=>e.mlc.join()));return n?r?`vmat`:`arc`:r?`imrt`:`static`}var D={tpr:.667,sourceSigma:2,pixel:2.5,n:256,depths:[.2,.7,1.5,4,8,14,22,32],stretch:[1,2,4],tableStep:.25,tableSize:161},O=(e,t)=>e.reduceRight((e,n)=>e*t+n,0),k={A1:[.0128018,-.0577391,.1790839,-.2467955,.1328192,-.0194684],A2:[16.7815028,-279.4672663,839.0016549,-978.4915013,470.5317337,-69.2485573],A3:[-.0889669,-.2587584,.7069203,-.3654033,.002976,-3786e-7],A4:[.0017089,-.016915,.051465,-.063953,.032449,-.0049121],A5:[.1431447,-.2134626,.5825546,-.2969273,-.0011436,2219e-7],B1:[-42.7607523,264.342472,-633.4540368,731.5311577,-402.5280374,82.4936551],B2:[.2428359,-2.5029336,7.6128101,-9.5273454,4.824984,-.7097852],B3:[-.091042,-.2621605,.7157244,-.3664126,93e-6,-232e-7],B4:[.0017284,-.0172146,.0522109,-.0643946,.0322177,-.0047015],B5:[-30.4609625,354.2866078,-1073.2952368,1315.2670101,-656.3702845,96.5983711],a1:[-.0065985,.0242136,-.0647001,.0265272,.0072169,-.0020479],a2:[-26.3337419,435.6865552,-1359.8342546,1724.6602381,-972.7565415,200.3468023],b1:[-80.7027159,668.1710175,-2173.2445309,3494.239349,-2784.4670834,881.227651],b2:[3.4685991,-41.2468479,124.9729952,-153.2610078,76.5242757,-11.2624113],b3:[-39.6550497,277.7202038,-777.0749505,1081.5724508,-747.1056558,204.5432666],b4:[.6514859,-4.7179961,13.6742202,-19.7521659,14.1873606,-4.0478845],b5:[.4695047,-3.6644336,10.0039321,-5.1195905,-7387e-7,236e-6]};function A(e,t=D.tpr){let n=e=>O(k[e],t),r=t=>n(`${t}1`)*(1-Math.exp(n(`${t}2`)*Math.hypot(e,n(`${t}5`))))*Math.exp(n(`${t}3`)*e+n(`${t}4`)*e*e),i=n(`a2`)+n(`a1`)*e,a=n(`b1`)*(1-Math.exp(n(`b2`)*Math.hypot(e,n(`b5`))))*Math.exp(n(`b3`)*e+n(`b4`)*e*e);return{A:r(`A`),a:i,B:r(`B`),b:a}}function j(e,t,n){let r=Math.sign(t)*Math.sign(n);if(!r)return 0;let[i,a]=[Math.abs(t),Math.abs(n)],o=t=>e.A*(1-Math.exp(-e.a*t))+e.B*(1-Math.exp(-e.b*t)),s=(e,t)=>{let n=Math.atan2(t,e),r=0;for(let t=0;t<16;t++)r+=o(e/Math.cos((t+.5)/16*n));return r*n/16};return r*(s(i,a)+s(a,i))}var M=(e,t,n=D.tpr)=>4*j(A(e,n),t/2,t/2);function N(e,t,n,r,i,a){for(let a=1,o=0;a<i;a++){let s=i>>1;for(;o&s;s>>=1)o^=s;if(o^=s,a<o){let i=n+a*r,s=n+o*r,c=e[i];e[i]=e[s],e[s]=c,c=t[i],t[i]=t[s],t[s]=c}}for(let o=2;o<=i;o<<=1){let s=a*2*Math.PI/o,c=Math.cos(s),l=Math.sin(s);for(let a=0;a<i;a+=o){let i=1,s=0;for(let u=0;u<o/2;u++){let d=n+(a+u)*r,f=d+o/2*r,p=e[f]*i-t[f]*s,m=e[f]*s+t[f]*i;e[f]=e[d]-p,t[f]=t[d]-m,e[d]+=p,t[d]+=m;let h=i*c-s*l;s=i*l+s*c,i=h}}}}function P(e,t,n,r){for(let i=0;i<n;i++)N(e,t,i*n,1,n,r);for(let i=0;i<n;i++)N(e,t,i,n,n,r)}function F(e=[1]){let{n:t,pixel:n,depths:r,sourceSigma:i,tableStep:a,tableSize:o}=D,s=n/10,c=e.flatMap(e=>r.map(r=>{let a=A(r),o=t/2,c=new Float64Array((o+2)*(o+2));for(let t=0;t<=o+1;t++)for(let n=0;n<=t;n++)c[t*(o+2)+n]=c[n*(o+2)+t]=j(a,(n-.5)*s/e,(t-.5)*s/e);let l=new Float64Array(t*t),u=new Float64Array(t*t),d=4*j(a,5,5);for(let e=0;e<t;e++){let n=Math.min(e,t-e);for(let r=0;r<t;r++){let i=Math.min(r,t-r),a=n*(o+2)+i;l[e*t+r]=(c[a+o+3]-c[a+o+2]-c[a+1]+c[a])/d}}P(l,u,t,-1);let f=2*Math.PI*i/(t*n);for(let e=0;e<t;e++)for(let n=0;n<t;n++){let r=Math.min(n,t-n),i=Math.min(e,t-e);l[e*t+n]*=Math.exp(-.5*f*f*(r*r+i*i))/(t*t)}return l})),l=M(1.5,10);return{k:c,table:Float32Array.from({length:o},(e,t)=>M(t*a,10)/l)}}function I(e,t,n,r){let{n:i}=D,a=Float64Array.from(t),o=new Float64Array(i*i);P(a,o,i,-1);let s=new Float64Array(i*i),c=new Float64Array(i*i),l=(i-n)/2;for(let t=0;t<e.k.length;t+=2){let[u,d]=[e.k[t],e.k[t+1]];for(let e=0;e<i*i;e++){let t=d?d[e]:0;s[e]=a[e]*u[e]-o[e]*t,c[e]=o[e]*u[e]+a[e]*t}P(s,c,i,1);for(let e=0;e<n;e++)for(let a=0;a<n;a++){let o=(e+l)*i+a+l;r[t*n*n+e*n+a]=s[o],d&&(r[(t+1)*n*n+e*n+a]=c[o])}}}var L={mu:.0041,dmax:15,surface:.35,refDistance:1015,mlcTransmission:.015,sigma:3,sigmaLung:8,scatter:.25,scatterDepth:80,scatterSigma:30,dlg:1.5,headScatter:.04,calibration:1.098};function R(e){let t=e.cps[e.cps.length-1]?.w||1;return e.cps.slice(1).map((n,r)=>({beam:e,from:e.cps[r],to:n,mu:(n.w-e.cps[r].w)/t*e.mu}))}var z=e=>Math.max(0,e<=0?1+e/1e3:1+e*6e-4);function B(e,t){let n=Math.max(1,Math.round(4/e.sx)),r=Math.floor(e.nx/n),i=Math.floor(e.ny/n),a=e.z[e.nz-1]/Math.max(1,e.nz-1)||1,o=e.nz,s=new Float32Array(r*i*o);for(let t=0;t<o;t++){let o=b(e.z,t*a)*e.nx*e.ny;for(let a=0;a<i;a++)for(let c=0;c<r;c++){let l=0;for(let t=0;t<n;t++)for(let r=0;r<n;r++)l+=z(e.data[o+(a*n+t)*e.nx+c*n+r]);s[t*r*i+a*r+c]=l/(n*n)}}let c=(n-1)/2,l=t.origin.map((n,r)=>n+t.u[r]*c*e.sx+t.v[r]*c*e.sy),u=(e,t)=>e.map(e=>e*t);return{data:s,grid:{nx:r,ny:i,nz:o,origin:l,x:u(t.u,n*e.sx),y:u(t.v,n*e.sy),z:u(t.w,a)}}}var V=2,ee=8,te=160;function ne(e,t){let{from:n,to:r,beam:i}=e,a=(e,t)=>e.map((e,n)=>(e+t[n])/2),o=n.jx.length===2?a(n.jx,r.jx):[-200,200],s=n.jy.length===2?a(n.jy,r.jy):[-200,200],c=a(n.mlc,r.mlc),l=i.leafBounds,u=l.length-1;if(u<1||c.length!==u*2)return{rects:[[o[0],o[1],s[0],s[1],1]],jx:o,jy:s};let d=[[o[0],o[1],s[0],s[1],L.mlcTransmission]];for(let e=0;e<u;e++){let n=[Math.max(c[e]-t/2,o[0]),Math.min(c[e+u]+t/2,o[1]),Math.max(l[e],s[0]),Math.min(l[e+1],s[1]),1-L.mlcTransmission];n[1]>n[0]&&n[3]>n[2]&&d.push(n)}return{rects:d,jx:o,jy:s}}function re(e,t,n,r,i=V){let a=new Float32Array(r*r),o=(e,t,r)=>{let a=-n+e*i;return Math.max(0,Math.min(r,a+i)-Math.max(t,a))/i},s=e=>Math.min(r-1,Math.max(0,Math.floor((e+n)/i)));for(let[t,n,i,c,l]of e)for(let e=s(i);e<=s(c);e++){let u=o(e,i,c)*l;if(u)for(let i=s(t);i<=s(n);i++)a[e*r+i]+=o(i,t,n)*u}if(!t)return a;let c=Math.ceil(3*t/i),l=Array.from({length:2*c+1},(e,n)=>Math.exp(-.5*((n-c)*i/t)**2)),u=l.reduce((e,t)=>e+t),d=(e,t,n)=>{let i=new Float32Array(r*r);for(let a=0;a<r;a++)for(let o=0;o<r;o++){let s=e[a*n+o*t];if(s)for(let e=Math.max(-c,-o);e<=Math.min(c,r-1-o);e++)i[a*n+(o+e)*t]+=s*l[e+c]/u}return i};return d(d(a,1,r),r,1)}function H(e){let t=Math.sign(e),n=Math.abs(e),r=1/(1+.3275911*n);return t*(1-((((1.061405429*r-1.453152027)*r+1.421413741)*r-.284496736)*r+.254829592)*r*Math.exp(-n*n))}function U(e,t,n,r,i){let a=1/(Math.SQRT2*n),o=new Float64Array(i),s=new Float64Array(i);for(let[n,c,l,u,d]of t){for(let e=0;e<i;e++){let t=-r+(e+.5)*ee;o[e]=.5*(H((t-n)*a)-H((t-c)*a)),s[e]=.5*(H((t-l)*a)-H((t-u)*a))}for(let t=0;t<i;t++)for(let n=0;n<i;n++)e[t*i+n]+=d*o[n]*s[t]}}function ie({data:e,grid:t}){let n=[t.nx,t.ny,t.nz],r=[1,t.nx,t.nx*t.ny],i=e;for(let e=0;e<3;e++){let a=[t.x,t.y,t.z][e],o=Math.max(1,Math.round(15/Math.hypot(a[0],a[1],a[2]))),s=new Float32Array(i.length);for(let t=0;t<i.length;t++){let a=Math.floor(t/r[e])%n[e],c=0,l=0;for(let s=Math.max(-o,-a);s<=Math.min(o,n[e]-1-a);s++,l++)c+=i[t+s*r[e]];s[t]=c/l}i=s}return i}var W=8,ae={},oe=`
struct Grid { n: vec3u, pad0: u32, origin: vec3f, pad1: f32, x: vec3f, pad2: f32, y: vec3f, pad3: f32, z: vec3f, pad4: f32 };
struct Params {
  dose: Grid,
  ct: Grid,
  iso: vec3f, sad: f32,
  toSource: vec3f, weight: f32,
  bx: vec3f, half: f32,
  by: vec3f, mapOffset: u32,
  mapSize: u32, pixel: f32, mu: f32, dmax: f32,
  surface: f32, refDistance: f32, scatter: f32, scatterDepth: f32,
  wideHalf: f32, widePixel: f32, wideSize: u32, reference: f32,
};
@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> rho: array<f32>;
@group(0) @binding(2) var<storage, read> maps: array<f32>;
@group(0) @binding(3) var<storage, read_write> dose: array<f32>;
@group(0) @binding(4) var<storage, read> smoothed: array<f32>;

// CT 密度格點的索引；超出範圍回傳 -1
fn cell(p: vec3f) -> i32 {
  let q = p - P.ct.origin;
  let i = vec3i(round(vec3f(dot(q, P.ct.x) / dot(P.ct.x, P.ct.x), dot(q, P.ct.y) / dot(P.ct.y, P.ct.y), dot(q, P.ct.z) / dot(P.ct.z, P.ct.z))));
  if (any(i < vec3i(0)) || any(i >= vec3i(P.ct.n))) { return -1; }
  return i32((u32(i.z) * P.ct.n.y + u32(i.y)) * P.ct.n.x + u32(i.x));
}

// 通量圖的雙線性取樣
fn sample(offset: u32, size: u32, half: f32, pixel: f32, uv: vec2f) -> f32 {
  let f = (uv + half) / pixel - 0.5;
  let b = vec2i(floor(f));
  let n = i32(size);
  if (any(b < vec2i(0)) || any(b >= vec2i(n - 1))) { return 0.0; }
  let t = f - vec2f(b);
  let at = offset + u32(b.y * n + b.x);
  return mix(mix(maps[at], maps[at + 1u], t.x), mix(maps[at + size], maps[at + size + 1u], t.x), t.y);
}

var<private> DEPTHS: array<f32, ${D.depths.length}> = array<f32, ${D.depths.length}>(${D.depths.map(e=>e.toFixed(2)).join(`, `)});

// Pencil beam 在這一點的值（相對 10×10 cm、dmax）；depth 是等效水深（mm）
fn pencil(uv: vec2f, depth: f32, around: f32) -> f32 {
  let z = depth / 10.0;
  var i = 0u;
  while (i < ${D.depths.length-2}u && DEPTHS[i + 1u] < z) { i++; }
  let t = clamp((z - DEPTHS[i]) / (DEPTHS[i + 1u] - DEPTHS[i]), 0.0, 1.0);
  let area = P.mapSize * P.mapSize;
  var ratio = 0.0;
  if (P.scatter < -1.5) {
    // 依周圍密度在三組橫向放大倍數之間內插
    let level = clamp(log2(1.0 / around), 0.0, 2.0);
    let low = u32(min(floor(level), 1.0));
    let a = P.mapOffset + (low * ${D.depths.length}u + i) * area;
    let b = a + ${D.depths.length}u * area;
    ratio = mix(
      mix(sample(a, P.mapSize, P.half, P.pixel, uv), sample(a + area, P.mapSize, P.half, P.pixel, uv), t),
      mix(sample(b, P.mapSize, P.half, P.pixel, uv), sample(b + area, P.mapSize, P.half, P.pixel, uv), t),
      level - f32(low));
  } else {
    ratio = mix(
      sample(P.mapOffset + i * area, P.mapSize, P.half, P.pixel, uv),
      sample(P.mapOffset + (i + 1u) * area, P.mapSize, P.half, P.pixel, uv),
      t);
  }
  // 中心軸深度曲線放在 maps 最前面
  let x = clamp(z / ${D.tableStep}, 0.0, ${D.tableSize-1.001});
  let n = u32(x);
  return mix(maps[n], maps[n + 1u], x - f32(n)) * max(ratio, 0.0);
}

// 往射源走，累加等效水深；走出 CT 範圍就停
fn waterDepth(p: vec3f, dir: vec3f) -> f32 {
  let step = 4.0;
  var depth = 0.0;
  for (var s = 0; s < 250; s++) {
    let at = cell(p + dir * ((f32(s) + 0.5) * step));
    if (at < 0) { break; }
    depth += rho[at] * step;
  }
  return depth;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u, @builtin(num_workgroups) groups: vec3u) {
  let index = id.y * (groups.x * 64u) + id.x;
  let n = P.dose.n;
  if (index >= n.x * n.y * n.z) { return; }
  let c = vec3f(f32(index % n.x), f32((index / n.x) % n.y), f32(index / (n.x * n.y)));
  let p = P.dose.origin + c.x * P.dose.x + c.y * P.dose.y + c.z * P.dose.z;
  let here = cell(p);
  if (here < 0 || rho[here] < 0.05) { return; }
  let d = p - P.iso;
  let k = P.sad / (P.sad - dot(d, P.toSource));
  let uv = vec2f(dot(d, P.bx), dot(d, P.by)) * k;
  let ray = P.iso + P.toSource * P.sad - p;
  let r = length(ray);
  let inv = P.refDistance / r;
  // scatter < 0 代表 pencil beam（-2 = 橫向依密度縮放）
  if (P.scatter < 0.0) {
    // 先用中段深度的圖排除離照野很遠的點，省下射線追蹤
    let area = P.mapSize * P.mapSize;
    var probe = sample(P.mapOffset + 4u * area, P.mapSize, P.half, P.pixel, uv);
    if (P.scatter < -1.5) { probe = max(probe, sample(P.mapOffset + ${2*D.depths.length+4}u * area, P.mapSize, P.half, P.pixel, uv)); }
    if (probe < 2e-3) { return; }
    dose[index] += P.weight * inv * inv * pencil(uv, waterDepth(p, ray / r), clamp(smoothed[here], 0.25, 1.0));
    return;
  }
  // 這一點周圍的密度：越低，半影和散射越寬
  let around = clamp(smoothed[here], 0.25, 1.0);
  let area = P.mapSize * P.mapSize;
  let narrow = mix(
    sample(P.mapOffset, P.mapSize, P.half, P.pixel, uv),
    sample(P.mapOffset + area, P.mapSize, P.half, P.pixel, uv),
    clamp((1.0 / around - 1.0) * 0.6, 0.0, 1.0));
  var wide = 0.0;
  if (P.scatter > 0.0) {
    let level = clamp(log2(1.0 / around), 0.0, 2.0);
    let low = u32(min(floor(level), 1.0));
    let first = P.mapOffset + 2u * area + low * P.wideSize * P.wideSize;
    wide = mix(
      sample(first, P.wideSize, P.wideHalf, P.widePixel, uv),
      sample(first + P.wideSize * P.wideSize, P.wideSize, P.wideHalf, P.widePixel, uv),
      level - f32(low));
  }
  if (narrow + P.scatter * wide < 2e-4) { return; }
  let depth = waterDepth(p, ray / r);
  var dd = exp(-P.mu * (depth - P.dmax));
  if (depth < P.dmax) {
    let t = 1.0 - depth / P.dmax;
    dd = 1.0 - (1.0 - P.surface) * t * t;
  }
  // 以 10×10 cm、水中的值為 1
  let share = P.scatter * (1.0 - exp(-depth / P.scatterDepth));
  let factor = ((1.0 - share) * narrow + share * wide) / (1.0 - share + share * P.reference);
  dose[index] += P.weight * factor * inv * inv * dd;
}
`,G=256;async function se(e,t,n,r,i,a,o){let s=Math.max(60,...r.flatMap(e=>[e.from,e.to].flatMap(e=>[...e.jx,...e.jy].map(Math.abs)))),c=i===`pencil`||i===`pencil-rho`,l=i===`pencil-rho`?D.stretch:[1],u=c?Math.min(D.n,2*Math.ceil((s+80)/D.pixel)):Math.ceil(2*Math.ceil(s+20)/V),d=c?D.pixel:V,f=c?u*d/2:Math.ceil(s+20),p=i===`scatter`,m=f+te,h=Math.ceil(2*m/ee),g=u*u,_=c?l.length*D.depths.length*g:2*g+3*h*h,v=c?D.tableSize:0,y=e=>c?e%W:e,b=H(50/(Math.SQRT2*L.scatterSigma))**2,x=n.nx*n.ny*n.nz,C=[],w=(t,n)=>{let r=e.createBuffer({size:t,usage:n});return C.push(r),r};try{e.pushErrorScope(`out-of-memory`),e.pushErrorScope(`validation`);let s=w(272,72),C=w(t.data.byteLength,136);e.queue.writeBuffer(C,0,t.data);let T=w((v+(c?Math.min(W,r.length):r.length)*_)*4,136);c&&(ae[i]??=F(l),e.queue.writeBuffer(T,0,ae[i].table));let E=r.map(({from:e,to:t})=>{let n=(e,t)=>e.length===2?(e[1]+t[1]-e[0]-t[0])/2:400,[r,a]=[n(e.jx,t.jx),n(e.jy,t.jy)];return i!==`basic`&&r+a>0?(2*r*a/(r+a)/100)**L.headScatter:1}),O=t=>{let{rects:n}=ne(r[t],i===`basic`?0:L.dlg),a=new Float32Array(_);if(c)I(ae[i],re(n,0,D.n*d/2,D.n,d),u,a);else if(a.set(re(n,L.sigma,f,u),0),p){a.set(re(n,L.sigmaLung,f,u),g);for(let e=0;e<3;e++){let t=2*g+e*h*h;U(a.subarray(t,t+h*h),n,L.scatterSigma*2**e,m,h)}}e.queue.writeBuffer(T,(v+y(t)*_)*4,a)};c||r.forEach((e,t)=>O(t));let k=w(t.data.byteLength,136);e.queue.writeBuffer(k,0,p||i===`pencil-rho`?ie(t):new Float32Array(t.data.length).fill(1));let A=w(x*4,132),j=w(x*4,9),M=e.createComputePipeline({layout:`auto`,compute:{module:e.createShaderModule({code:oe}),entryPoint:`main`}}),N=e.createBindGroup({layout:M.getBindGroupLayout(0),entries:[s,C,T,A,k].map((e,t)=>({binding:t,resource:{buffer:e}}))}),P=new ArrayBuffer(272),R=new Float32Array(P),z=new Uint32Array(P),B=(e,t)=>{z.set([t.nx,t.ny,t.nz],e),[t.origin,t.x,t.y,t.z].forEach((t,n)=>R.set(t,e+4+n*4))};B(0,n),B(20,t.grid);let V=Math.ceil(x/64);for(let[t,n]of r.entries()){if(c&&t%W===0)for(let e=t;e<Math.min(t+W,r.length);e++)O(e);let l=(e,t)=>e+((t-e+540)%360-180)/2,g=S(l(n.from.g,n.to.g),l(n.from.c,n.to.c));R.set([...n.beam.iso,n.beam.sad,...g.toSource,n.mu*E[t],...g.x,f,...g.y],40),z[55]=v+y(t)*_,z[56]=u,R.set([d,L.mu,L.dmax,L.surface,L.refDistance,i===`pencil-rho`?-2:c?-1:p?L.scatter:0,L.scatterDepth,m,ee],57),z[66]=h,R[67]=b,e.queue.writeBuffer(s,0,P);let x=e.createCommandEncoder(),C=x.beginComputePass();if(C.setPipeline(M),C.setBindGroup(0,N),C.dispatchWorkgroups(Math.min(V,G),Math.ceil(V/G)),C.end(),e.queue.submit([x.finish()]),t%8==7||t===r.length-1){if(await e.queue.onSubmittedWorkDone(),o())return null;a(t+1)}}let te=e.createCommandEncoder();te.copyBufferToBuffer(A,0,j,0,x*4),e.queue.submit([te.finish()]),await j.mapAsync(1);let H=new Float32Array(j.getMappedRange().slice(0)),se=await e.popErrorScope()??await e.popErrorScope();if(se)throw Error(se.message);return H}finally{C.forEach(e=>e.destroy())}}var K=[.05,.1,.15,.2,.3,.4,.5,.6,.8,1,1.5,2,3,4,5,6,8,10,15,20,30,40,50,60],ce=[[339,246,196,162,253,190,148,117,170,113,143,51.7,44.6,39.9,39.9,38.8,76.3,72.8,171,151,251,189,140,96.3],[824,641,524,440,700,533,417,333,488,324,410,149,123,110,109,108,210,201,471,423,703,533,392,270],[1060,863,723,618,1010,783,623,503,744,499,636,230,190,168,166,164,318,307,716,643,1070,809,593,403],[1160,957,813,705,1170,929,750,614,920,624,803,289,238,210,206,203,395,380,889,797,1330,1e3,729,491],[1190,981,835,729,1220,986,807,667,1010,693,905,325,268,235,230,226,441,425,994,893,1490,1120,807,535],[1190,963,818,715,1200,981,811,676,1030,717,939,339,282,246,241,237,462,446,1050,945,1570,1180,842,549],[1170,922,777,678,1140,936,779,652,1e3,700,919,333,282,248,242,238,466,450,1060,962,1600,1200,846,542],[1140,867,725,631,1060,871,725,607,939,657,860,311,272,242,237,233,456,445,1050,956,1600,1190,829,520],[1100,804,667,577,971,793,659,553,851,594,776,281,256,231,227,224,441,431,1030,937,1570,1160,800,492],[1050,737,605,522,874,710,587,491,752,522,679,247,238,217,216,213,422,414,992,910,1520,1120,763,460],[996,669,545,467,776,626,515,429,652,448,576,212,219,204,203,202,401,396,951,877,1470,1070,722,427],[931,601,486,414,683,546,447,368,557,377,479,180,201,190,191,190,379,375,910,841,1410,1020,679,393],[860,536,430,364,595,471,381,312,466,312,389,151,184,178,178,178,357,356,866,805,1350,966,637,362],[787,475,377,317,513,401,322,260,385,255,315,127,169,165,166,167,335,336,824,770,1290,915,596,332],[712,417,328,274,439,338,269,215,314,204,252,108,155,154,156,157,316,318,784,735,1230,866,556,304],[638,364,284,235,372,283,222,176,253,162,201,92.5,143,143,145,147,298,301,746,702,1170,817,518,278],[566,316,243,199,312,234,181,143,203,128,160,80,133,134,136,138,281,285,711,670,1110,771,482,254],[497,272,207,168,259,192,146,114,159,101,129,70,123,124,127,129,265,270,677,640,1060,728,448,232],[433,232,175,140,215,156,118,90.7,126,79,105,62.4,114,116,119,122,251,257,645,610,1010,686,417,213],[376,197,147,117,176,126,94.5,72,99.7,62.4,86.3,56.3,106,109,112,115,238,244,615,583,958,646,388,194],[326,167,122,96.2,143,101,75,56.7,78.6,50,72.6,51.6,99.5,102,106,109,226,232,586,556,911,608,361,178],[281,140,101,78.5,116,81.3,59.3,44.9,62.2,40.2,62.1,47.3,92.9,96.2,99.8,103,214,221,560,531,867,573,335,162],[236,117,83.3,64.2,93.3,64.7,47.3,35.8,49.6,32.8,53.8,43.6,87.2,91.1,94.4,97.7,204,211,534,507,823,539,311,149],[196,96.8,68.4,52.3,75,51.6,37.7,28.4,39.9,27.5,47.3,40.7,81.8,85.6,89,92.5,193,201,510,483,782,507,289,136],[165,79.9,55.6,42.2,60.3,41.3,30,22.8,32.8,23.2,42.5,38,77.2,80.9,84.6,88.1,184,191,487,461,742,476,269,125],[138,65.5,45.3,34.1,48.2,33,24,18.8,27.2,19.9,38.7,35.4,72.5,76.5,80.3,83.3,175,182,464,439,704,448,250,115],[116,53.7,36.7,27.4,38.8,26.7,19.6,15.4,22.9,17.5,35.5,33.1,68.3,72.2,75.8,79.1,166,174,441,418,667,420,232,105],[96.3,43.8,29.7,22.2,31.5,21.5,16.1,12.8,19.7,15.6,32.4,31,64.4,68.1,71.8,75.1,158,165,420,397,631,394,215,96.4],[80,35.6,24,17.9,25.3,17.5,13.4,10.8,17.1,13.8,29.9,29,60.5,64.2,67.8,70.9,149,157,399,376,596,369,199,88.3],[66.3,29.1,19.4,14.4,20.7,14.5,11.3,9.2,15.1,12.5,27.6,27.4,57,60.6,64,67.1,141,148,378,357,562,345,185,81.2],[54.9,23.6,15.7,11.8,17,12.1,9.61,8.05,13.4,11.4,25.8,25.7,53.7,57,60.3,63.2,134,140,358,337,528,323,171,74.1],[45.3,19.3,12.8,9.62,14,10.2,8.2,6.94,11.8,10.4,23.9,23.9,50.2,53.6,56.6,59.5,126,132,337,317,496,300,158,67.8],[37.4,15.7,10.5,7.93,11.8,8.68,7.15,6.05,10.4,9.48,22.2,22.2,47.1,50.2,53.3,55.9,118,124,317,298,463,279,146,61.8],[30.8,12.9,8.7,6.61,9.95,7.46,6.19,5.44,9.53,8.63,20.5,20.7,43.8,47,49.8,52.4,111,116,297,278,432,258,133,56.4],[25.4,10.6,7.21,5.51,8.36,6.44,5.42,4.8,8.56,7.91,18.9,19.3,40.7,43.6,46.4,48.7,103,109,276,259,401,238,122,51.2],[21,8.65,5.98,4.63,7.01,5.6,4.7,4.33,7.69,7.21,17.4,17.7,37.5,40.3,42.8,45.2,95.5,100,256,240,370,219,112,46.5],[17.3,7.12,4.96,3.92,6.1,4.88,4.23,3.86,7,6.54,15.9,16.3,34.5,37.2,39.6,41.5,88,92.6,236,221,339,200,101,41.7],[14.3,5.91,4.17,3.33,5.2,4.16,3.67,3.38,6.18,5.93,14.5,14.8,31.5,33.9,36.1,37.9,80.4,84.7,216,201,309,181,91.5,37.6],[11.8,4.88,3.47,2.77,4.45,3.64,3.27,2.99,5.61,5.27,12.9,13.4,28.5,30.8,32.7,34.5,72.9,76.8,195,182,279,163,82,33.4],[9.68,4.03,2.88,2.33,3.81,3.2,2.86,2.63,4.99,4.7,11.6,11.9,25.4,27.5,29.2,30.8,65.4,68.8,175,163,249,145,72.6,29.5],[7.91,3.33,2.4,2.01,3.22,2.74,2.46,2.28,4.32,4.12,10.2,10.5,22.5,24.3,25.7,27.2,57.7,60.8,155,144,220,127,63.4,25.6],[6.41,2.74,2.01,1.63,2.72,2.3,2.11,1.94,3.76,3.61,8.85,9.14,19.4,21,22.3,23.6,50.3,52.7,134,125,190,110,54.6,22],[5.11,2.18,1.63,1.31,2.26,1.91,1.74,1.62,3.09,3.04,7.48,7.74,16.5,17.8,18.9,19.9,42.5,44.6,114,106,161,92.8,45.8,18.5],[4,1.73,1.26,1.06,1.81,1.54,1.47,1.33,2.53,2.45,6.17,6.31,13.5,14.5,15.5,16.3,34.6,36.5,93.2,86.8,132,75.7,37.3,15],[2.98,1.3,.951,.809,1.38,1.15,1.14,1.08,1.98,1.89,4.78,4.89,10.5,11.2,12,12.7,27.1,28.3,72.6,67.4,102,58.6,28.9,11.6],[2.07,.911,.674,.568,.945,.806,.763,.729,1.39,1.33,3.38,3.51,7.47,8.12,8.64,9.11,19.3,20.3,51.9,48.1,73.1,41.9,20.6,8.23],[1.22,.532,.394,.346,.567,.489,.456,.453,.845,.803,2.05,2.13,4.5,4.85,5.19,5.47,11.6,12.3,31.1,29,43.8,25.1,12.3,4.91],[.404,.175,.132,.11,.197,.164,.166,.143,.288,.263,.682,.693,1.48,1.64,1.71,1.81,3.85,4.12,10.4,9.63,14.6,8.41,4.08,1.61]],q={polar:[15,30,45,60,90,120,150,180],azimuths:8,sector:10,tpr:D.tpr},le=ce.flat().reduce((e,t)=>e+t,0);function ue(){let e=0;return q.polar.map(t=>{let n=K.map(()=>0),r=0,i=0;ce.forEach((a,o)=>{let s=3.75*(o+1);if(s<=e||s>t)return;let c=a.reduce((e,t)=>e+t,0);r+=c,i+=c*(s-1.875),a.forEach((e,t)=>n[t]+=e/le)}),e=t;let a=n.map((e,t)=>n.slice(0,t+1).reduce((e,t)=>e+t,0)),o=a[a.length-1],s={a:1,b:.1,wa:o,wb:0,sse:1/0},c=e=>K.map(t=>1-Math.exp(-e*t));for(let e=0;e<=60;e++){let t=.3*100**(e/60),n=c(t);for(let e=0;e<=60;e++){let r=.02*50**(e/60);if(r>=t)continue;let i=c(r),o=0,l=0,u=0,d=0,f=0;for(let e=0;e<K.length;e++)o+=n[e]*n[e],l+=i[e]*i[e],u+=n[e]*i[e],d+=n[e]*a[e],f+=i[e]*a[e];let p=o*l-u*u,m=(d*l-f*u)/p,h=(f*o-d*u)/p;m<0&&([m,h]=[0,f/l]),h<0&&([m,h]=[d/o,0]);let g=a.reduce((e,t,r)=>e+(m*n[r]+h*i[r]-t)**2,0);g<s.sse&&(s={a:t,b:r,wa:m,wb:h,sse:g})}}let{a:l,b:u}=s,{wa:d,wb:f}=s,p=Math.max(...a.map((e,t)=>Math.abs(d*(1-Math.exp(-l*K[t]))+f*(1-Math.exp(-u*K[t]))-e)))/o;return{theta:i/r*(Math.PI/180),a:l,b:u,wa:d,wb:f,error:p}})}function de(e,t){let n=0;return ce.forEach((r,i)=>{let a=(3.75*(i+1)-1.875)*Math.PI/180;r.forEach((r,i)=>{let o=(K[i]+(i?K[i-1]:0))/2,s=t-o*Math.cos(a);if(s<0)return;let c=o*Math.sin(a),l=c<=5?1:Math.max(0,1-4*Math.acos(5/c)/Math.PI);n+=r*l*Math.exp(-e*s)})}),n/le}function J(e=q.tpr){let t=.01,n=.1;for(let r=0;r<40;r++){let r=(t+n)/2;de(r,20)/de(r,10)>e?t=r:n=r}return t}var fe=`
struct Grid { n: vec3u, pad0: u32, origin: vec3f, pad1: f32, x: vec3f, pad2: f32, y: vec3f, pad3: f32, z: vec3f, pad4: f32 };

struct Params {
  dose: Grid,
  ct: Grid,
  iso: vec3f, sad: f32,
  toSource: vec3f, weight: f32,
  bx: vec3f, half: f32,
  by: vec3f, mapOffset: u32,
  mapSize: u32, pixel: f32, mu: f32, refDistance: f32,
};
@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> rho: array<f32>;
@group(0) @binding(2) var<storage, read> maps: array<f32>;
@group(0) @binding(3) var<storage, read_write> terma: array<f32>;

fn cell(p: vec3f) -> i32 {
  let q = p - P.ct.origin;
  let i = vec3i(round(vec3f(dot(q, P.ct.x) / dot(P.ct.x, P.ct.x), dot(q, P.ct.y) / dot(P.ct.y, P.ct.y), dot(q, P.ct.z) / dot(P.ct.z, P.ct.z))));
  if (any(i < vec3i(0)) || any(i >= vec3i(P.ct.n))) { return -1; }
  return i32((u32(i.z) * P.ct.n.y + u32(i.y)) * P.ct.n.x + u32(i.x));
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u, @builtin(num_workgroups) groups: vec3u) {
  let index = id.y * (groups.x * 64u) + id.x;
  let n = P.dose.n;
  if (index >= n.x * n.y * n.z) { return; }
  let c = vec3f(f32(index % n.x), f32((index / n.x) % n.y), f32(index / (n.x * n.y)));
  let p = P.dose.origin + c.x * P.dose.x + c.y * P.dose.y + c.z * P.dose.z;
  let d = p - P.iso;
  let k = P.sad / (P.sad - dot(d, P.toSource));
  let f = (vec2f(dot(d, P.bx), dot(d, P.by)) * k + P.half) / P.pixel - 0.5;
  let b = vec2i(floor(f));
  let size = i32(P.mapSize);
  if (any(b < vec2i(0)) || any(b >= vec2i(size - 1))) { return; }
  let t = f - vec2f(b);
  let at = P.mapOffset + u32(b.y * size + b.x);
  let fluence = mix(mix(maps[at], maps[at + 1u], t.x), mix(maps[at + P.mapSize], maps[at + P.mapSize + 1u], t.x), t.y);
  if (fluence < 1e-4) { return; }
  let ray = P.iso + P.toSource * P.sad - p;
  let r = length(ray);
  let dir = ray / r;
  var depth = 0.0;
  for (var s = 0; s < 250; s++) {
    let a = cell(p + dir * ((f32(s) + 0.5) * 4.0));
    if (a < 0) { break; }
    depth += rho[a] * 4.0;
  }
  let inv = P.refDistance / r;
  terma[index] += P.weight * fluence * inv * inv * exp(-P.mu * depth / 10.0);
}
`,pe=`
struct Line {
  n: vec3u, axis: u32,       // 主軸
  count: vec2u, lo: vec2i,   // 另外兩軸的起點範圍
  slope: vec2f, step: f32, reverse: u32,
  a: f32, b: f32, wa: f32, wb: f32,
};
@group(0) @binding(0) var<uniform> L: Line;
@group(0) @binding(1) var<storage, read> density: array<f32>;
@group(0) @binding(2) var<storage, read> terma: array<f32>;
@group(0) @binding(3) var<storage, read_write> dose: array<f32>;

// 每個執行緒走一條線；同一個方向裡每個格點恰好被一條線走到
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= L.count.x || id.y >= L.count.y) { return; }
  let j = L.axis;
  let s = (L.axis + 1u) % 3u;
  let t = (L.axis + 2u) % 3u;
  let start = L.lo + vec2i(id.xy);
  let decay = vec2f(L.a, L.b);
  let share = vec2f(L.wa, L.wb);
  var carry = vec2f(0.0);
  for (var k = 0u; k < L.n[j]; k++) {
    let q = start + vec2i(floor(f32(k) * L.slope + 0.5));
    if (q.x < 0 || q.y < 0 || q.x >= i32(L.n[s]) || q.y >= i32(L.n[t])) { continue; }
    var c = vec3u(0u);
    c[j] = select(k, L.n[j] - 1u - k, L.reverse == 1u);
    c[s] = u32(q.x);
    c[t] = u32(q.y);
    let at = (c.z * L.n.y + c.y) * L.n.x + c.x;
    let x = decay * (density[at] * L.step);
    let e = exp(-x);
    let mean = select((1.0 - e) / x, 1.0 - 0.5 * x, x < vec2f(1e-3));
    let source = terma[at] * share;
    let out = source + (carry - source) * mean;
    dose[at] += out.x + out.y;
    carry = carry * e + source * (1.0 - e);
  }
}
`,me=e=>Math.hypot(e[0],e[1],e[2]),he=(...e)=>[0,1,2].map(t=>e.reduce((e,n)=>e+n[t],0)),Y=(e,t)=>e.map(e=>e*t);function ge(e,t,n){let r=[e.nx,e.ny,e.nz],i=[e.x,e.y,e.z].map(e=>(t[0]*e[0]+t[1]*e[1]+t[2]*e[2])/me(e)**2),a=[1,2].reduce((e,t)=>Math.abs(i[t])>Math.abs(i[e])?t:e,0),o=[(a+1)%3,(a+2)%3],s=o.map(e=>i[e]/Math.abs(i[a])),c=s.map(e=>[0,Math.floor((r[a]-1)*e+.5)]),l=c.map(e=>-Math.max(...e)),u=o.map((e,t)=>r[e]+Math.max(...c[t])-Math.min(...c[t])),d=new ArrayBuffer(64),f=new Uint32Array(d),p=new Int32Array(d),m=new Float32Array(d);return f.set([...r,a,u[0],u[1]]),p.set(l,6),m.set([s[0],s[1],1/Math.abs(i[a])/10],8),f[11]=+(i[a]<0),m.set([n.a,n.b,n.wa/q.azimuths,n.wb/q.azimuths],12),{data:d,groups:[Math.ceil(u[0]/8),Math.ceil(u[1]/8)]}}function _e(e,t){let n=new Float32Array(t.nx*t.ny*t.nz),r=e.grid,i=[r.x,r.y,r.z],a=[r.nx,r.ny,r.nz];for(let o=0,s=0;o<t.nz;o++)for(let c=0;c<t.ny;c++)for(let l=0;l<t.nx;l++,s++){let u=he(t.origin,Y(t.x,l),Y(t.y,c),Y(t.z,o),Y(r.origin,-1)),d=i.map(e=>Math.round((u[0]*e[0]+u[1]*e[1]+u[2]*e[2])/me(e)**2));d.every((e,t)=>e>=0&&e<a[t])&&(n[s]=e.data[(d[2]*r.ny+d[1])*r.nx+d[0]])}return n}async function ve(e,t,n,r,i,a,o){let s=[],c=(t,n)=>{let r=e.createBuffer({size:t,usage:n});return s.push(r),r};try{e.pushErrorScope(`out-of-memory`),e.pushErrorScope(`validation`);let s=n.nx*n.ny*n.nz,l=Math.max(60,...r.flatMap(e=>[e.from,e.to].flatMap(e=>[...e.jx,...e.jy].map(Math.abs)))),u=Math.ceil(2*(l+20)/2),d=u*2/2,f=c(t.data.byteLength,136);e.queue.writeBuffer(f,0,t.data);let p=c(s*4,136);e.queue.writeBuffer(p,0,_e(t,n));let m=c(s*4,136),h=c(s*4,132),g=c(s*4,9),_=(e,t)=>e+((t-e+540)%360-180)/2,v=new Map;for(let e of r){let t=(_(e.from.g,e.to.g)+360)%360,n=Math.floor(t/q.sector);v.set(n,[...v.get(n)??[],e])}let y=Math.max(...[...v.values()].map(e=>e.length)),b=c(y*u*u*4,136),x=Array.from({length:y},()=>c(240,72)),C=ue(),w=C.length*q.azimuths,T=Array.from({length:w},()=>c(64,72)),E=t=>e.createComputePipeline({layout:`auto`,compute:{module:e.createShaderModule({code:t}),entryPoint:`main`}}),O=E(fe),k=E(pe),A=(t,n)=>e.createBindGroup({layout:t.getBindGroupLayout(0),entries:n.map((e,t)=>({binding:t,resource:{buffer:e}}))}),j=x.map(e=>A(O,[e,f,b,m])),M=T.map(e=>A(k,[e,p,m,h])),N=Math.ceil(s/64),P=0;for(let[r,s]of v){s.forEach((r,a)=>{let{rects:o,jx:s,jy:c}=ne(r,L.dlg);e.queue.writeBuffer(b,a*u*u*4,re(o,D.sourceSigma,d,u,2));let[l,f]=[s[1]-s[0],c[1]-c[0]],p=l+f>0?(2*l*f/(l+f)/100)**L.headScatter:1,m=S(_(r.from.g,r.to.g),_(r.from.c,r.to.c)),h=new ArrayBuffer(240),g=new Float32Array(h),v=new Uint32Array(h);[n,t.grid].forEach((e,t)=>{v.set([e.nx,e.ny,e.nz],t*20),[e.origin,e.x,e.y,e.z].forEach((e,n)=>g.set(e,t*20+4+n*4))}),g.set([...r.beam.iso,r.beam.sad,...m.toSource,r.mu*p,...m.x,d,...m.y],40),v[55]=a*u*u,v[56]=u,g.set([2,i,L.refDistance],57),e.queue.writeBuffer(x[a],0,h)});let c=Y(S((r+.5)*q.sector,0).toSource,-1),l=[-c[1],c[0],0],f=[0,0,1],p=[];C.forEach((t,r)=>{for(let i=0;i<q.azimuths;i++){let a=(i+.5)/q.azimuths*2*Math.PI,o=ge(n,he(Y(c,Math.cos(t.theta)),Y(l,Math.sin(t.theta)*Math.cos(a)),Y(f,Math.sin(t.theta)*Math.sin(a))),t);e.queue.writeBuffer(T[r*q.azimuths+i],0,o.data),p.push(o.groups)}});let h=e.createCommandEncoder();h.clearBuffer(m);let g=h.beginComputePass();if(g.setPipeline(O),s.forEach((e,t)=>{g.setBindGroup(0,j[t]),g.dispatchWorkgroups(Math.min(N,256),Math.ceil(N/256))}),g.setPipeline(k),p.forEach(([e,t],n)=>{g.setBindGroup(0,M[n]),g.dispatchWorkgroups(e,t)}),g.end(),e.queue.submit([h.finish()]),await e.queue.onSubmittedWorkDone(),o())return null;a(P+=s.length)}let F=e.createCommandEncoder();F.copyBufferToBuffer(h,0,g,0,s*4),e.queue.submit([F.finish()]),await g.mapAsync(1);let I=new Float32Array(g.getMappedRange().slice(0)),R=await e.popErrorScope()??await e.popErrorScope();if(R)throw Error(R.message);return I}finally{s.forEach(e=>e.destroy())}}async function ye(e,t,n){let r={nx:61,ny:61,nz:61,origin:[-150,0,-150],x:[5,0,0],y:[0,5,0],z:[0,0,5]},i={grid:r,data:new Float32Array(226981).fill(1)},a={g:0,c:0,t:0,w:0,jx:[-50,50],jy:[-50,50],mlc:[]},o=await ve(e,i,r,[{beam:{number:0,name:``,machine:``,model:``,manufacturer:``,type:``,radiation:``,energy:null,doseRate:null,rotation:``,iso:[0,0,0],sad:1e3,fluence:``,leafBounds:[],mu:1,gy:0,cps:[a,a]},from:a,to:a,mu:1}],t,()=>{},()=>!1);return n.map(e=>{let t=e/5,n=Math.floor(t),r=e=>o[(1830+e)*61+30];return r(n)+(r(n+1)-r(n))*(t-n)})}async function be(e,t,n,r,i,a){let o=J(),[s]=await ye(e,o,[L.dmax]),c=await ve(e,t,n,r,o,i,a);if(!c)return null;let l=_e(t,n);for(let e=0;e<c.length;e++)c[e]=l[e]<.05?0:c[e]/s;return c}var X={e0:.86,emin:.1,emax:6,photonCut:.05,electronCut:.1,batches:20,phantomHistories:8e6},xe=[[1.022,0],[2,4e-4],[3,.0012],[4,.002],[5,.0028],[6,.0035]],Se=[[.1,4.115],[.2,2.793],[.5,2.034],[1,1.849],[2,1.824],[3,1.846],[4,1.87],[5,1.892],[6,1.911]],Ce=[[.1,.0032],[.5,.0075],[1,.0128],[2,.029],[4,.073],[6,.12]],we=(e,t)=>`fn ${e}(e: f32) -> f32 {
${t.slice(1).map(([e,n],r)=>`  if (e < ${e.toFixed(4)}) { return mix(${t[r][1].toFixed(6)}, ${n.toFixed(6)}, clamp((e - ${t[r][0].toFixed(4)}) / ${(e-t[r][0]).toFixed(4)}, 0.0, 1.0)); }`).join(`
`)}
  return ${t[t.length-1][1].toFixed(6)};
}`,Te=16384,Ee=`
struct Params {
  doseX: vec4f, doseY: vec4f, doseZ: vec4f,   // 劑量格點索引 = (dot(q, xyz) + w)
  cx: vec4f, cy: vec4f, cz: vec4f,            // 病人座標 → CT 局部座標（mm，原點在第一格的角）
  ctN: vec3u, histories: u32,
  spacing: vec3f, rhoMax: f32,
  doseN: vec3u, rects: u32,
  seed: u32, total: f32, sigma: f32, pad: f32,
};
struct Rect { box: vec4f, cdf: f32, seg: u32, pad0: u32, pad1: u32 };
struct Seg { iso: vec3f, g: f32, dg: f32, c: f32, sad: f32, pad: f32 };
struct Particle { p: vec3f, e: f32, d: vec3f, kind: u32 };   // 0 光子、1 電子、2 正子

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> rho: array<f32>;
@group(0) @binding(2) var<storage, read> rects: array<Rect>;
@group(0) @binding(3) var<storage, read> segs: array<Seg>;
@group(0) @binding(4) var<storage, read_write> score: array<atomic<u32>>;

const ME = 0.510999;
const PI = 3.14159265;

var<private> state: u32;
fn rand() -> f32 {
  state = state * 747796405u + 2891336453u;
  let w = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return f32(((w >> 22u) ^ w) >> 8u) * (1.0 / 16777216.0);
}
fn hash(x: u32) -> u32 {
  var h = x * 747796405u + 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return (h >> 22u) ^ h;
}

${we(`pairMu`,xe)}
${we(`stopping`,Se)}
${we(`radiative`,Ce)}

// Klein–Nishina 總截面（每電子，10⁻²⁴ cm²）
fn kleinNishina(e: f32) -> f32 {
  let k = e / ME;
  let a = 1.0 + 2.0 * k;
  let l = log(a);
  return 0.499 * ((1.0 + k) / (k * k) * (2.0 * (1.0 + k) / a - l / k) + l / (2.0 * k) - (1.0 + 3.0 * k) / (a * a));
}

fn inside(p: vec3f) -> bool {
  return all(p >= vec3f(0.0)) && all(p < vec3f(P.ctN) * P.spacing);
}
fn density(p: vec3f) -> f32 {
  let i = min(vec3u(p / P.spacing), P.ctN - 1u);
  return rho[(i.z * P.ctN.y + i.y) * P.ctN.x + i.x];
}

// 沉積 mev 在 p；記 keV / 密度（正比於劑量）
fn deposit(p: vec3f, mev: f32) {
  if (!inside(p)) { return; }
  let r = density(p);
  if (r < 0.05) { return; }
  let q = vec3f(dot(P.doseX.xyz, p) + P.doseX.w, dot(P.doseY.xyz, p) + P.doseY.w, dot(P.doseZ.xyz, p) + P.doseZ.w);
  let i = vec3i(floor(q + 0.5));
  if (any(i < vec3i(0)) || any(i >= vec3i(P.doseN))) { return; }
  let at = (u32(i.z) * P.doseN.y + u32(i.y)) * P.doseN.x + u32(i.x);
  atomicAdd(&score[at], u32(mev * 1000.0 / r + rand()));
}

// 把方向 d 偏轉 θ（cos）、方位角 φ
fn turn(d: vec3f, cosT: f32, phi: f32) -> vec3f {
  let sinT = sqrt(max(0.0, 1.0 - cosT * cosT));
  let helper = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), abs(d.z) < 0.9);
  let a = normalize(cross(helper, d));
  let b = cross(d, a);
  return normalize(d * cosT + (a * cos(phi) + b * sin(phi)) * sinT);
}

// 抽一顆射源光子；沒打到 CT 範圍回傳能量 0
fn source() -> Particle {
  var none: Particle;
  let pick = rand() * P.total;
  var lo = 0u;
  var hi = P.rects - 1u;
  while (lo < hi) {
    let mid = (lo + hi) / 2u;
    if (rects[mid].cdf <= pick) { lo = mid + 1u; } else { hi = mid; }
  }
  let rect = rects[lo];
  let seg = segs[rect.seg];
  let g = seg.g + rand() * seg.dg;
  let toSource = vec3f(sin(g), -cos(g), 0.0);
  let gx = vec3f(cos(g), sin(g), 0.0);
  let gy = vec3f(0.0, 0.0, 1.0);
  let bx = gx * cos(seg.c) + gy * sin(seg.c);
  let by = gy * cos(seg.c) - gx * sin(seg.c);
  // 射源大小造成的半影
  let r = P.sigma * sqrt(-2.0 * log(1.0 - rand()));
  let a = 2.0 * PI * rand();
  let uv = mix(rect.box.xz, rect.box.yw, vec2f(rand(), rand())) + r * vec2f(cos(a), sin(a));
  let src = seg.iso + toSource * seg.sad;
  let dir = normalize(seg.iso + bx * uv.x + by * uv.y - src);
  // 能譜 E·exp(−E/E0)
  var e = 0.0;
  for (var t = 0; t < 16; t++) {
    e = -${X.e0} * log((1.0 - rand()) * (1.0 - rand()));
    if (e >= ${X.emin} && e <= ${X.emax}.0) { break; }
  }
  e = clamp(e, ${X.emin}, ${X.emax}.0);
  // 換到 CT 局部座標，走到外框
  let p = vec3f(dot(P.cx.xyz, src) + P.cx.w, dot(P.cy.xyz, src) + P.cy.w, dot(P.cz.xyz, src) + P.cz.w);
  let d = vec3f(dot(P.cx.xyz, dir), dot(P.cy.xyz, dir), dot(P.cz.xyz, dir));
  let inv = 1.0 / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9));
  let t0 = -p * inv;
  let t1 = (vec3f(P.ctN) * P.spacing - p) * inv;
  let near = min(t0, t1);
  let far = max(t0, t1);
  let enter = max(max(near.x, near.y), max(near.z, 0.0));
  if (enter >= min(far.x, min(far.y, far.z))) { return none; }
  return Particle(p + d * (enter + 1e-3), e, d, 0u);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  state = hash(id.x + hash(P.seed));
  var stack: array<Particle, 8>;
  for (var h = 0u; h < P.histories; h++) {
    var top = 0u;
    var cur = source();
    for (var step = 0; step < 4000; step++) {
      var dead = cur.e <= 0.0;
      if (!dead && cur.kind == 0u) {
        // 光子：衰減係數（cm²/g）
        let compton = 0.3343 * kleinNishina(cur.e);
        var pair = 0.0;
        if (cur.e > 1.022) { pair = pairMu(cur.e); }
        let photo = 0.0028 * pow(0.1 / cur.e, 3.0);
        let mu = compton + pair + photo;
        cur.p += cur.d * (-log(1.0 - rand()) / (mu * P.rhoMax) * 10.0);
        if (!inside(cur.p)) {
          dead = true;
        } else if (rand() * P.rhoMax < density(cur.p)) {
          let which = rand() * mu;
          if (which < compton) {
            let k = cur.e / ME;
            let e0 = 1.0 / (1.0 + 2.0 * k);
            let a1 = -log(e0);
            let a2 = 0.5 * (1.0 - e0 * e0);
            var eps = 1.0;
            var oneMinus = 0.0;
            for (var t = 0; t < 32; t++) {
              if (rand() * (a1 + a2) < a1) { eps = exp(-a1 * rand()); } else { eps = sqrt(e0 * e0 + (1.0 - e0 * e0) * rand()); }
              oneMinus = (1.0 - eps) / (k * eps);
              let sin2 = oneMinus * (2.0 - oneMinus);
              if (rand() <= 1.0 - eps * sin2 / (1.0 + eps * eps)) { break; }
            }
            let out = cur.e * eps;
            let scattered = turn(cur.d, clamp(1.0 - oneMinus, -1.0, 1.0), 2.0 * PI * rand());
            let kinetic = cur.e - out;
            // 電子方向由動量守恆決定
            let momentum = cur.d * cur.e - scattered * out;
            var alive = out >= ${X.photonCut};
            if (!alive) { deposit(cur.p, out); }
            if (kinetic < ${X.electronCut}) {
              deposit(cur.p, kinetic);
              cur.e = out;
              cur.d = scattered;
              dead = !alive;
            } else {
              // 先追電子，散射光子放進堆疊
              if (alive && top < 8u) { stack[top] = Particle(cur.p, out, scattered, 0u); top++; }
              cur = Particle(cur.p, kinetic, normalize(momentum), 1u);
            }
          } else if (which < compton + pair) {
            let kinetic = cur.e - 2.0 * ME;
            let share = rand();
            if (top < 8u) {
              stack[top] = Particle(cur.p, kinetic * (1.0 - share), turn(cur.d, cos(ME / cur.e), 2.0 * PI * rand()), 2u);
              top++;
            }
            cur = Particle(cur.p, kinetic * share, turn(cur.d, cos(ME / cur.e), 2.0 * PI * rand()), 1u);
          } else {
            cur.kind = 1u;
          }
        }
      } else if (!dead) {
        var stop = cur.e < ${X.electronCut};
        if (stop) {
          deposit(cur.p, max(cur.e, 0.0));
        } else {
          let r = max(density(cur.p), 0.001);
          // 步長：約 0.1 g/cm²（水中 1 mm），低密度最多 5 mm
          let ds = min(1.0 / r, 5.0);
          var thickness = r * ds / 10.0;                 // g/cm²
          let collision = stopping(cur.e);
          let total = collision + radiative(cur.e);
          var loss = total * thickness;
          var length = ds;
          if (cur.e - loss < ${X.electronCut}) {
            let part = (cur.e - ${X.electronCut}) / loss;
            loss *= part;
            thickness *= part;
            length *= part;
          }
          let hinge = rand();
          cur.p += cur.d * (length * hinge);
          deposit(cur.p, loss * collision / total);
          cur.e -= loss;
          let pv = cur.e * (cur.e + 2.0 * ME) / (cur.e + ME);
          let theta0 = 13.6 / pv * sqrt(thickness / 36.08);
          let theta = min(theta0 * sqrt(-2.0 * log(1.0 - rand())), PI);
          cur.d = turn(cur.d, cos(theta), 2.0 * PI * rand());
          cur.p += cur.d * (length * (1.0 - hinge));
          if (!inside(cur.p)) {
            dead = true;
          } else if (cur.e <= ${X.electronCut} + 1e-4) {
            stop = true;
            deposit(cur.p, cur.e);
          }
        }
        if (stop) {
          dead = true;
          // 正子停下後湮滅：兩顆反向的 511 keV 光子
          if (cur.kind == 2u) {
            let dir = turn(vec3f(0.0, 0.0, 1.0), 2.0 * rand() - 1.0, 2.0 * PI * rand());
            if (top < 8u) { stack[top] = Particle(cur.p, ME, -dir, 0u); top++; }
            cur = Particle(cur.p, ME, dir, 0u);
            dead = false;
          }
        }
      }
      if (dead) {
        if (top == 0u) { break; }
        top--;
        cur = stack[top];
      }
    }
  }
}
`,De=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2],Oe=e=>Math.hypot(e[0],e[1],e[2]),ke=Math.PI/180;async function Ae(e,t,n,r,i,a,o){let s=[],c=new Float32Array(r.length*8),l=0;if(r.forEach((e,t)=>{let{rects:n,jx:r,jy:i}=ne(e,L.dlg),[a,o]=[r[1]-r[0],i[1]-i[0]],u=a+o>0?(2*a*o/(a+o)/100)**L.headScatter:1;for(let[r,i,a,o,c]of n){let n=e.mu*u*c*Math.max(0,i-r)*Math.max(0,o-a);n<=0||(l+=n,s.push({box:[r,i,a,o],cdf:l,seg:t}))}let d=(e,t)=>(t-e+540)%360-180;c.set([...e.beam.iso,e.from.g*ke,d(e.from.g,e.to.g)*ke,(e.from.c+d(e.from.c,e.to.c)/2)*ke,e.beam.sad,0],t*8)}),!s.length)throw Error(`empty aperture`);let u=new ArrayBuffer(s.length*32);s.forEach((e,t)=>{new Float32Array(u,t*32,5).set([...e.box,e.cdf]),new Uint32Array(u,t*32+20,1)[0]=e.seg});let d=t.grid,f=[d.x,d.y,d.z].map(Oe),p=[d.x,d.y,d.z].map((e,t)=>e.map(e=>e/f[t])),m=d.origin.map((e,t)=>e-(d.x[t]+d.y[t]+d.z[t])/2),h=p.map(e=>[...e,-De(e,m)]),g=[n.x,n.y,n.z].map(e=>{let t=e.map(t=>t/De(e,e));return[...p.map(e=>De(t,e)),De(t,m)-De(t,n.origin)]}),_=n.nx*n.ny*n.nz,v=[],y=(t,n)=>{let r=e.createBuffer({size:t,usage:n});return v.push(r),r};try{e.pushErrorScope(`out-of-memory`),e.pushErrorScope(`validation`);let r=y(160,72),p=y(t.data.byteLength,136);e.queue.writeBuffer(p,0,t.data);let m=y(u.byteLength,136);e.queue.writeBuffer(m,0,u);let v=y(c.byteLength,136);e.queue.writeBuffer(v,0,c);let b=y(_*4,140),x=y(_*4,9),S=e.createComputePipeline({layout:`auto`,compute:{module:e.createShaderModule({code:Ee}),entryPoint:`main`}}),C=e.createBindGroup({layout:S.getBindGroupLayout(0),entries:[r,p,m,v,b].map((e,t)=>({binding:t,resource:{buffer:e}}))}),w=.001;for(let e of t.data)w=Math.max(w,e);let T=i/X.batches,E=Math.max(1,Math.min(8,Math.round(T/Te))),O=Math.max(1,Math.round(T/(Te*E))),k=X.batches*O*Te*E,A=new ArrayBuffer(160),j=new Float32Array(A),M=new Uint32Array(A);g.forEach((e,t)=>j.set(e,t*4)),h.forEach((e,t)=>j.set(e,12+t*4)),M.set([d.nx,d.ny,d.nz,E],24),j.set([...f,w],28),M.set([n.nx,n.ny,n.nz,s.length],32),j.set([l,D.sourceSigma],37);let N=new Float64Array(_),P=new Float64Array(_),F=1;for(let t=0;t<X.batches;t++){for(let n=0;n<O;n++){M[36]=F++,e.queue.writeBuffer(r,0,A);let i=e.createCommandEncoder();n===0&&i.clearBuffer(b);let s=i.beginComputePass();if(s.setPipeline(S),s.setBindGroup(0,C),s.dispatchWorkgroups(Te/64),s.end(),n===O-1&&i.copyBufferToBuffer(b,0,x,0,_*4),e.queue.submit([i.finish()]),n%4==3||n===O-1){if(await e.queue.onSubmittedWorkDone(),o())return null;a((t*O+n+1)/(X.batches*O))}}await x.mapAsync(1);let n=new Uint32Array(x.getMappedRange());for(let e=0;e<_;e++)N[e]+=n[e],P[e]+=n[e]*n[e];x.unmap()}let I=await e.popErrorScope()??await e.popErrorScope();if(I)throw Error(I.message);let L=Oe(n.x)*Oe(n.y)*Oe(n.z),R=l/k/L,z=new Float32Array(_),B=new Float32Array(_);for(let e=0;e<_;e++){let t=N[e]/X.batches,n=Math.max(0,P[e]/X.batches-t*t)/(X.batches-1);z[e]=N[e]*R,B[e]=Math.sqrt(n)*X.batches*R}return{mean:z,sigma:B,histories:k}}finally{v.forEach(e=>e.destroy())}}async function je(e,t,n=100,r=X.phantomHistories){let i={grid:{nx:100,ny:75,nz:100,origin:[-198,2,-198],x:[4,0,0],y:[0,4,0],z:[0,0,4]},data:new Float32Array(75e4).fill(1)},a={nx:3,ny:120,nz:3,origin:[-10,1.25,-10],x:[10,0,0],y:[0,2.5,0],z:[0,0,10]},o=n/2,s={g:0,c:0,t:0,w:0,jx:[-o,o],jy:[-o,o],mlc:[]},c=await Ae(e,i,a,[{beam:{number:0,name:``,machine:``,model:``,manufacturer:``,type:``,radiation:``,energy:null,doseRate:null,rotation:``,iso:[0,0,0],sad:1e3,fluence:``,leafBounds:[],mu:1,gy:0,cps:[s,s]},from:s,to:s,mu:1}],r,()=>{},()=>!1),l=e=>{let t=0;for(let n=0;n<3;n++)for(let r=0;r<3;r++)t+=c.mean[(n*120+e)*3+r];return t/9};return t.map(e=>{let t=Math.min(118.999,Math.max(0,(e-1.25)/2.5)),n=Math.floor(t);return l(n)+(l(n+1)-l(n))*(t-n)})}var Me=null;async function Ne(e,t,n,r,i,a,o){Me??=je(e,[12.5,15,17.5]).then(e=>(e[0]+e[1]+e[2])/3),Me.catch(()=>Me=null);let s=await Me;if(o())return null;let c=await Ae(e,t,n,r,i,a,o);if(!c)return null;for(let e=0;e<c.mean.length;e++)c.mean[e]/=s,c.sigma[e]/=s;return c}var Z=e=>document.getElementById(e),Pe=2,Fe={c:-300,w:1400},Q=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2];function Ie(e,t){let n=[t[0]-e.origin[0],t[1]-e.origin[1],t[2]-e.origin[2]];return[Q(n,e.x)/Q(e.x,e.x),Q(n,e.y)/Q(e.y,e.y),Q(n,e.z)/Q(e.z,e.z)]}var Le=(e,t,n,r)=>e.origin.map((i,a)=>i+e.x[a]*t+e.y[a]*n+e.z[a]*r);function Re(e){let t=e=>Math.floor((e-1)/2)+1,n=e=>e.map(e=>e*2);return{nx:t(e.nx),ny:t(e.ny),nz:t(e.nz),origin:e.origin,x:n(e.x),y:n(e.y),z:n(e.z)}}var ze=e=>({nx:61,ny:61,nz:61,origin:e.map(e=>e-150),x:[5,0,0],y:[0,5,0],z:[0,0,5]});function Be(e,t,n){let r=Ie(e,n),i=[e.nx,e.ny,e.nz];if(r.some((e,t)=>e<-.5||e>i[t]-.5))return null;let a=r.map((e,t)=>Math.min(i[t]-2,Math.max(0,Math.floor(e)))),o=r.map((e,t)=>Math.min(1,Math.max(0,e-a[t]))),s=0;for(let n=0;n<8;n++){let r=[n&1,n>>1&1,n>>2],i=r.reduce((e,t,n)=>e*(t?o[n]:1-o[n]),1);s+=i*t[((a[2]+r[2])*e.ny+a[1]+r[1])*e.nx+a[0]+r[0]]}return s}function Ve(e){let t=t=>Math.round(255*Math.min(1,Math.max(0,1.5-Math.abs(4*e-t))));return[t(3),t(2),t(1)]}function He(e,t){let n=document.createElement(`canvas`);n.className=`slice`,n.hidden=!0,e.append(n);let r=null,i=null,a=0,o=()=>Z(`ct-dose-show`).value,s=()=>Number(Z(`ct-dose-axis`).value),c=e=>{Z(`ct-dose-status`).textContent=e};function l(e){let t=Le(e,0,0,0),n=Le(e,e.nx-1,e.ny-1,e.nz-1);return[t.map((e,t)=>Math.min(e,n[t])),t.map((e,t)=>Math.max(e,n[t]))]}function u(){let t=i,a=!!t&&Z(`ct-dose-on`).checked;if(n.hidden=!a,e.classList.toggle(`slicing`,a),!t||!r||!a||!e.clientWidth)return;let{ct:c,frame:u}=r,d=s(),[f,p]=l(t.grid),[m,h,g]=d===2?[0,1,1]:d===1?[0,2,-1]:[1,2,-1],_=Z(`ct-dose-slice`),v=f[d]+Number(_.value)/Number(_.max)*(p[d]-f[d]),y=Math.floor((p[m]-f[m])/Pe)+1,S=Math.floor((p[h]-f[h])/Pe)+1,C=new ImageData(y,S),w=t.ref?o():`calc`,T=[0,0,0];T[d]=v;for(let e=0;e<S;e++){T[h]=g>0?f[h]+e*Pe:p[h]-e*Pe;for(let n=0;n<y;n++){T[m]=f[m]+n*Pe;let r=[T[0]-u.origin[0],T[1]-u.origin[1],T[2]-u.origin[2]],i=Math.round(Q(r,u.u)/c.sx),a=Math.round(Q(r,u.v)/c.sy),o=Q(r,u.w),s=-1e3;i>=0&&i<c.nx&&a>=0&&a<c.ny&&o>-2&&o<c.z[c.nz-1]+2&&(s=c.data[(b(c.z,o)*c.ny+a)*c.nx+i]);let l=Math.min(255,Math.max(0,((s-Fe.c)/Fe.w+.5)*255)),d=[l,l,l],p=[0,0,0],h=0;if(w===`diff`){let e=Be(t.grid,t.calc,T),n=Be(t.grid,t.ref,T);if(e!==null&&n!==null){let r=(e-n)/t.full;p=r>0?[255,40,30]:[30,110,255],h=Math.abs(r)<.03?0:Math.min(.75,Math.abs(r)/.2*.75)}}else{let e=Be(t.grid,w===`ref`?t.ref:t.calc,T);e!==null&&e>.1*t.full&&(p=Ve(Math.min(1,e/t.full/1.1)),h=.45)}d=d.map((e,t)=>e*(1-h)+p[t]*h),C.data.set([...d,255],(e*y+n)*4)}}let E=document.createElement(`canvas`);E.width=y,E.height=S,E.getContext(`2d`).putImageData(C,0,0);let D=devicePixelRatio;n.width=Math.round(e.clientWidth*D),n.height=Math.round(e.clientHeight*D);let O=n.getContext(`2d`);O.fillStyle=`#101014`,O.fillRect(0,0,n.width,n.height);let k=Math.min(n.width/y,(n.height-60*D)/S),A=(n.width-y*k)/2,j=40*D;O.drawImage(E,A,j,y*k,S*k);let M=r.plan.beams[0].iso,N=A+((M[m]-f[m])/Pe+.5)*k,P=j+((g>0?M[h]-f[h]:p[h]-M[h])/Pe+.5)*k;O.strokeStyle=`#fff`,O.lineWidth=D,O.beginPath(),O.moveTo(N-8*D,P),O.lineTo(N+8*D,P),O.moveTo(N,P-8*D),O.lineTo(N,P+8*D),O.stroke(),O.fillStyle=`#fff`,O.font=`${12*D}px sans-serif`;let F=e=>t.kind===`plan`?`${(e/100).toFixed(1)} Gy`:`${e.toFixed(2)} cGy`,I=w===`diff`?x().ctDoseLegendDiff(F(.2*t.full)):x().ctDoseLegend(w===`ref`?`RTDOSE`:x().ctDoseMine,F(.1*t.full),F(t.full));if(O.fillText(I,8*D,32*D),w!==`diff`)for(let e=0;e<100;e++)O.fillStyle=`rgb(${Ve(e/100)})`,O.fillRect(8*D+e*1.5*D,n.height-14*D,1.6*D,8*D)}function d(){if(!i||!r)return;let e=s(),[t,n]=l(i.grid),a=Z(`ct-dose-slice`);a.value=String(Math.round((r.plan.beams[0].iso[e]-t[e])/(n[e]-t[e])*Number(a.max)))}function f(e,t){let n=e.ref,r=[],i=0,a=0,o=0;for(let r=0;r<n.length;r++)n[r]>=.95*t&&e.density[r]>=.05&&(i++,a+=e.calc[r],o+=n[r]);if(!i||!a)return``;r.push(x().ctDoseHigh((a/i/100).toFixed(1),(o/i/100).toFixed(1),(e=>`${e>=0?`+`:``}${e.toFixed(1)}%`)((a/o-1)*100)));let s=o/a,c=(r,i)=>{let a=0,o=0,s=0;for(let c=0;c<n.length;c++){if(n[c]<.5*t||e.density[c]<.05||!i(e.density[c]))continue;let l=Math.abs(e.calc[c]*r-n[c])/t;a++,o+=l,l<=.05&&s++}return a?x().ctDoseStat((o/a*100).toFixed(1),(s/a*100).toFixed(0)):`—`};return r.push(x().ctDoseRegion),r.push(`${x().ctDoseAll}：${c(1,()=>!0)}`),r.push(`${x().ctDoseLung}：${c(1,e=>e<.6)}`),r.push(`${x().ctDoseTissue}：${c(1,e=>e>=.6)}`),r.push(x().ctDoseScaled(s.toFixed(3))),r.push(`${x().ctDoseAll}：${c(s,()=>!0)}`),r.join(`
`)}async function p(e){let n=r;if(!n)return;let o=++a,s=e=>{for(let t of[`ct-dose-cp`,`ct-dose-plan`])Z(t).disabled=e};s(!0);try{let{device:r,software:s,adapter:l}=await v(),p=n.ref?Re(n.ref.grid):ze(n.plan.beams[0].iso),m=B(n.ct,n.frame),h=t(),g=Z(`ct-dose-model`).value,_=n.plan.beams.flatMap(R),y=x().ctDoseWhole;if(e===`cp`){let e=n.plan.beams[h.beam],t=R(e),r=Math.min(h.cp,t.length-1);_=[t[r]],y=x().ctDoseSeg(e.name||String(e.number),r+1,t[r].from.g.toFixed(0),t[r].to.g.toFixed(0),t[r].mu.toFixed(2))}let b=performance.now();c(x().ctDoseRunning(0,_.length));let S=e=>c(x().ctDoseRunning(e,_.length)),C=()=>o!==a,w=null,T=0,E;if(g===`mc`){c(x().ctDoseMcPrepare);let e=await Ne(r,m,p,_,Number(Z(`ct-dose-n`).value),e=>c(x().ctDoseMcRunning((e*100).toFixed(0))),C);E=e?.mean??null,w=e?.sigma??null,T=e?.histories??0}else E=g===`ccc`?await be(r,m,p,_,S,C):await se(r,m,p,_,g,S,C);if(!E||o!==a)return;let O=g===`scatter`&&Z(`ct-dose-cal`).checked,k=(e===`plan`?n.plan.fractions??1:1)*(O?L.calibration:1);for(let e=0;e<E.length;e++)E[e]*=k;let A=``;if(w){let e=0,t=0,n=0;for(let t of E)e=Math.max(e,t);for(let r=0;r<E.length;r++)E[r]<.5*e||(t++,n+=w[r]*k);A=x().ctDoseMcNoise(T.toExponential(1),(n/Math.max(1,t)/e*100).toFixed(1))}let j=new Float32Array(E.length),M=n.ref&&e===`plan`?new Float32Array(E.length):null,N=m.grid,P=0;for(let e=0,t=0;e<p.nz;e++)for(let r=0;r<p.ny;r++)for(let i=0;i<p.nx;i++,t++){let[a,o,s]=Ie(N,Le(p,i,r,e)).map(Math.round);a>=0&&a<N.nx&&o>=0&&o<N.ny&&s>=0&&s<N.nz&&(j[t]=m.data[(s*N.ny+o)*N.nx+a]),M&&(M[t]=n.ref.data[(2*e*n.ref.grid.ny+2*r)*n.ref.grid.nx+2*i]),P=Math.max(P,E[t])}let F=n.plan.prescription?n.plan.prescription*100:P;i={kind:e,grid:p,calc:E,ref:M,density:j,full:e===`plan`?F:P,label:y};let I=Z(`ct-dose-show`);for(let e of I.options)e.disabled=e.value!==`calc`&&!M;M||(I.value=`calc`),Z(`ct-dose-view`).hidden=!1,Z(`ct-dose-on`).checked=!0,d(),c([y,{basic:()=>x().ctDoseBasic,scatter:()=>x().ctDoseScatter,pencil:()=>x().ctDosePencil(String(D.tpr)),"pencil-rho":()=>x().ctDosePencilRho(String(D.tpr)),ccc:()=>x().ctDoseCcc(String(q.tpr),J().toFixed(4)),mc:()=>x().ctDoseMc(String(X.e0))}[g](),A,O?x().ctDoseCalOn(String(L.calibration)):``,`GPU: ${l} · ${((performance.now()-b)/1e3).toFixed(1)} s`,s?x().ctIsoSoftware:``,e===`cp`?x().ctDoseMax(P.toFixed(2)):M?f(i,F):``,x().ctDoseWarn].filter(Boolean).join(`
`)),u()}catch(e){o===a&&c(e instanceof Error?e.message:String(e))}finally{o===a&&s(!1)}}Z(`ct-dose-cp`).addEventListener(`click`,()=>void p(`cp`)),Z(`ct-dose-plan`).addEventListener(`click`,()=>void p(`plan`)),Z(`ct-dose-model`).addEventListener(`change`,()=>{Z(`ct-dose-cal`).parentElement.hidden=Z(`ct-dose-model`).value!==`scatter`,Z(`ct-dose-n`).parentElement.hidden=Z(`ct-dose-model`).value!==`mc`}),Z(`ct-dose-axis`).addEventListener(`change`,()=>{d(),u()});for(let e of[`ct-dose-show`,`ct-dose-on`])Z(e).addEventListener(`change`,u);return Z(`ct-dose-slice`).addEventListener(`input`,u),new ResizeObserver(u).observe(e),{set(e){a++,r=e,i=null,c(``),Z(`ct-dose-view`).hidden=!0,Z(`ct-dose-cp`).disabled=!e,Z(`ct-dose-plan`).disabled=!e,u()}}}var Ue=450,We=280,Ge=[[.95,16726832,.75],[.8,16763904,.35],[.5,689407,.2]],$=e=>document.getElementById(e);async function Ke(b){let{device:D}=await v(),O=new e({antialias:!0,device:D});await O.init(),O.setPixelRatio(devicePixelRatio),O.setClearColor(1052692);let k=O.domElement,A=document.createElement(`canvas`);A.className=`bev`;let j=document.createElement(`div`);j.className=`rt-note`,b.append(k);let M=He(b,()=>({beam:ie,cp:W}));b.append(A,j);let N=new n,P=new t(32,1,1,2e4);P.up.set(0,-1,0);let F=new l(16777215,1.5);F.position.set(.3,.5,1),P.add(F),N.add(P,new i(16777215,3355460,1.4));let I=new h(P,k),L=()=>({transparent:!0,depthWrite:!1,side:2}),R=(e,t)=>new m(new g,new r({color:e,opacity:t,roughness:.7,...L()})),z=R(13215114,.16),B=Ge.map(([,e,t])=>R(e,t)),V=new m(new g,new d({color:16772744,opacity:.09,...L()})),ee=new f(new g,new c({color:16772744})),te=new f(new g,new c({vertexColors:!0})),ne=new m(new s(70,70,40),new r({color:9342611})),re=new m(new o(5),new d({color:16777215,depthTest:!1,transparent:!0})),H=new a;H.add(V,ee,te,ne,re),N.add(z,...B,H);let U=null,ie=0,W=0,ae=!1,oe=new Float32Array,G=[],se=0,K=0,ce=0,q=!1,le=``,ue=0,de=``,J=e=>{de=e,$(`ct-rt-status`).textContent=e},fe=()=>{q&&b.clientWidth&&O.render(N,P)};I.addEventListener(`change`,fe);function pe(){let{clientWidth:e,clientHeight:t}=b;e&&t&&(O.setSize(e,t,!1),P.aspect=e/t,P.updateProjectionMatrix(),ve(),ye(),fe())}new ResizeObserver(pe).observe(b);function me(e,t,n){e.geometry.dispose();let r=new g;r.setAttribute(`position`,new u(t instanceof Float32Array?t:new Float32Array(t),3)),n?.index&&r.setIndex(new u(n.index,1)),n?.colors&&r.setAttribute(`color`,new u(new Float32Array(n.colors),3)),e.geometry=r,e.visible=t.length>0}function he(e,t){me(e,t?.indices.length?t.positions:[],{index:t?.indices.length?t.indices:void 0}),e.visible&&e.geometry.computeVertexNormals()}let Y=()=>U?.beams[ie]??null;function ge(){let e=Y();if(!e)return;let t=Math.max(...G,1e-9),n=[],r=[],i=new p;for(let a=0;a+1<e.cps.length;a++){i.setHSL(.62*(1-G[a]/t),.9,.55);for(let t of[e.cps[a].g,e.cps[a+1].g]){let{toSource:a}=S(t,0);n.push(e.iso[0]+a[0]*Ue,e.iso[1]+a[1]*Ue,e.iso[2]),r.push(i.r,i.g,i.b)}}me(te,n,{colors:r})}function _e(){let e=Y();if(!e||!G.length)return;let t=e.cps[W],n=S(t.g,t.c),r=n.toSource.map((t,n)=>e.iso[n]+t*e.sad),i=[],a=[];for(let[o,s,c,l]of C(t,e.leafBounds)){let t=[[o,s],[c,s],[c,l],[o,l]].map(([t,r])=>e.iso.map((e,i)=>e+n.x[i]*t+n.y[i]*r)),u=(e,t)=>e.map((e,n)=>r[n]+(e-r[n])*t),d=t.map(t=>u(t,1-Ue/e.sad)),f=t.map(t=>u(t,1+We/e.sad));for(let e=0;e<4;e++){let n=(e+1)%4;i.push(...d[e],...d[n],...f[n],...d[e],...f[n],...f[e]),a.push(...t[e],...t[n])}}me(V,i),me(ee,a),ne.position.set(e.iso[0]+n.toSource[0]*Ue,e.iso[1]+n.toSource[1]*Ue,e.iso[2]),ne.lookAt(e.iso[0],e.iso[1],e.iso[2]),re.position.set(e.iso[0],e.iso[1],e.iso[2]),$(`ct-rt-cp`).value=String(W);let o=e.cps[e.cps.length-1].w||1;$(`ct-rt-now`).textContent=x().ctRtNow(t.g.toFixed(0),t.c.toFixed(0),(t.w/o*e.mu).toFixed(1),e.mu.toFixed(1),G[W].toFixed(2)),ve(),ye(),fe()}function ve(){let e=Y(),t=Math.round(A.clientWidth*devicePixelRatio);if(!e||!t)return;A.width=A.height=t;let n=A.getContext(`2d`),r=e.cps[W],i=Math.max(50,...e.cps.flatMap(e=>[...e.jx,...e.jy].map(Math.abs)))+15,a=t/(2*i),o=e=>t/2+e*a,s=e=>t/2-e*a;n.fillStyle=`#48484a`,n.fillRect(0,0,t,t),n.fillStyle=`#000`;let c=C(r,e.leafBounds);for(let[e,t,r,i]of c)n.fillRect(o(e),s(i),(r-e)*a+.6,(i-t)*a+.6);n.strokeStyle=`#8e8e93`,n.lineWidth=1;for(let r of e.leafBounds)Math.abs(r)>i||(n.beginPath(),n.moveTo(0,s(r)),n.lineTo(t,s(r)),n.globalAlpha=.25,n.stroke(),n.globalAlpha=1);let l=S(r.g,r.c);n.fillStyle=`rgba(255,59,48,0.45)`;let u=Math.max(1,Math.floor(oe.length/3/6e3))*3;for(let t=0;t<oe.length;t+=u){let[r,i]=w(oe,t,e.iso,e.sad,l);n.fillRect(o(r)-1,s(i)-1,2.5,2.5)}r.jx.length===2&&r.jy.length===2&&(n.strokeStyle=`#30d158`,n.lineWidth=2,n.strokeRect(o(r.jx[0]),s(r.jy[1]),(r.jx[1]-r.jx[0])*a,(r.jy[1]-r.jy[0])*a)),n.strokeStyle=`#ffee88`;for(let[e,t,r,i]of c){n.beginPath();for(let a of[e,r])n.moveTo(o(a),s(t)),n.lineTo(o(a),s(i));n.stroke()}n.fillStyle=`#fff`,n.font=`${12*devicePixelRatio}px sans-serif`,n.fillText(`BEV · ${x().ctRtBev}`,6*devicePixelRatio,14*devicePixelRatio)}function ye(){let e=$(`ct-rt-chart`),t=Math.round(e.clientWidth*devicePixelRatio),n=Math.round(e.clientHeight*devicePixelRatio);if(!Y()||!t||!n)return;e.width=t,e.height=n;let r=e.getContext(`2d`),i=Math.max(...G,1e-9);G.forEach((e,a)=>{r.fillStyle=a<=W?`#0a84ff`:`#8e8e9366`,r.fillRect(a/G.length*t,n-e/i*n,Math.max(1,t/G.length),e/i*n)})}function be(){if(!U)return;let e=U.beams[0],t={vmat:`VMAT`,arc:x().ctRtArc,imrt:`IMRT`,static:x().ctRtStatic}[E(U)],n=U.beams.reduce((e,t)=>e+t.gy,0),r=[[x().ctRtMachine,`${e.manufacturer} ${e.machine}`.trim()],[x().ctRtTech,`${t} · ${x().ctRtBeams(U.beams.length)}`],[x().ctRtEnergy,[e.energy===null?``:`${e.energy} MV`,e.fluence,e.doseRate?`${e.doseRate} MU/min`:``].filter(Boolean).join(` · `)],[x().ctRtDose,`${U.prescription??`?`} Gy / ${U.fractions??`?`} fx（${n.toFixed(2)} Gy/fx）`],[`MU`,`${U.beams.reduce((e,t)=>e+t.mu,0).toFixed(1)} /fx`],[x().ctRtPlan,[U.label,U.approval].filter(Boolean).join(` · `)]];$(`ct-rt-info`).replaceChildren(...r.map(([e,t])=>{let n=document.createElement(`tr`);return n.insertCell().textContent=e,n.insertCell().textContent=t,n}))}function X(e){ie=e,W=0;let t=Y();t&&(G=T(t),$(`ct-rt-cp`).max=String(t.cps.length-1),ge(),_e())}function xe(e){if(ae=e,$(`ct-rt-play`).textContent=e?`⏸`:`▶`,cancelAnimationFrame(se),K=0,!e)return;let t=e=>{let n=Y();if(!n||!q)return xe(!1);ce+=K?(e-K)/1e3*Number($(`ct-rt-speed`).value):0,K=e;let r=Math.floor(ce);if(r){if(ce-=r,W+r<n.cps.length)W+=r;else{let e=(ie+1)%U.beams.length;X(e),$(`ct-rt-beam`).value=String(e)}_e()}se=requestAnimationFrame(t)};se=requestAnimationFrame(t)}$(`ct-rt-play`).addEventListener(`click`,()=>xe(!ae)),$(`ct-rt-cp`).addEventListener(`input`,()=>{xe(!1),W=Number($(`ct-rt-cp`).value),_e()}),$(`ct-rt-beam`).addEventListener(`change`,()=>X(Number($(`ct-rt-beam`).value)));let Se=[[`ct-rt-body`,z],[`ct-rt-d95`,B[0]],[`ct-rt-d80`,B[1]],[`ct-rt-d50`,B[2]]],Ce=()=>{for(let[e,t]of Se)t.visible=$(e).checked&&!!t.geometry.getAttribute(`position`)?.count;fe()};for(let[e]of Se)$(e).addEventListener(`change`,Ce);function we(){xe(!1),ue++,U=null,M.set(null),le=``,oe=new Float32Array;for(let e of[z,...B])he(e,null);H.visible=!1,A.hidden=!0,j.textContent=``,J(``),$(`ct-rt-info`).replaceChildren(),$(`ct-rt-controls`).hidden=!0,fe()}async function Te(e){let t=`${e.path}|${e.frameUid}`;if(le===t)return J(de),fe();we(),le=t;let n=ue;J(x().ctRtLoading);try{let t=await fetch(`/api/ct-rt?path=${encodeURIComponent(e.path)}&frame=${encodeURIComponent(e.frameUid)}`);if(!t.ok)throw Error(await t.text());let r=await t.json();if(n!==ue)return;if(!r.plan?.beams.length||r.plan.beams.some(e=>!e.cps.length||e.iso.length!==3))return J(x().ctRtNone);let i=r.plan,a=await _(e.ct,-300,{step:2,largest:!0,frame:e.frame});if(n!==ue)return;he(z,a),U=i;let o=null;if(r.dose){let e=r.dose,t=await fetch(`/api/ct-dose?path=${encodeURIComponent(e.file)}`);if(!t.ok)throw Error(await t.text());let i=y(e.cols,e.rows,e.spacing,e.offsets,null);i.data.set(new Int16Array(await t.arrayBuffer()));let[a,s]=[e.orientation.slice(0,3),e.orientation.slice(3,6)],c=Math.sign(e.offsets[e.offsets.length-1]-e.offsets[0]),l=[a[1]*s[2]-a[2]*s[1],a[2]*s[0]-a[0]*s[2],a[0]*s[1]-a[1]*s[0]].map(e=>e*c),u=e.offsets[1]-e.offsets[0];o={data:i.data,grid:{nx:e.cols,ny:e.rows,nz:e.offsets.length,origin:e.origin,x:a.map(t=>t*e.spacing[1]),y:s.map(t=>t*e.spacing[0]),z:l.map(e=>e*Math.abs(u))}};let d=(U.prescription??i.data.reduce((e,t)=>Math.max(e,t),0)/100)*100;for(let[t,[r]]of Ge.entries()){let o=await _(i,Math.round(d*r),{step:1,largest:!1,frame:{origin:e.origin,u:a,v:s,w:l}});if(n!==ue)return;he(B[t],o),t===0&&(oe=o.positions)}}Ce(),M.set({plan:U,ct:e.ct,frame:e.frame,ref:o});let s=U.beams[0];I.target.set(s.iso[0],s.iso[1],s.iso[2]);let c=1900*Math.max(1,1/P.aspect);P.position.set(s.iso[0]+.33*c,s.iso[1]-.33*c,s.iso[2]-.88*c),I.update(),H.visible=!0,A.hidden=!1,$(`ct-rt-controls`).hidden=!1,$(`ct-rt-beam`).replaceChildren(...U.beams.map((e,t)=>new Option(`${e.name||e.number}（${e.rotation===`CW`?`CW`:e.rotation===`CC`?`CCW`:``} ${e.mu.toFixed(0)} MU）`,String(t)))),be(),X(0);let l=[U.position!==`HFS`||U.beams.some(e=>e.cps.some(e=>e.t!==0))?x().ctRtOnlyHfs:``,r.dose?``:x().ctRtNoDose,r.plans>1?x().ctRtMany(r.plans,U.file):``].filter(Boolean);J(l.join(`
`)),j.textContent=x().ctRtNote}catch(e){if(n!==ue)return;le=``,U=null;let t=e instanceof Error?e.message:String(e);J(t===`no-webgpu`?x().ctIsoNoGpu:t)}}return{load:Te,reset:we,setShown(e){q=e,e?pe():xe(!1)},relabel(){U&&(be(),_e(),j.textContent=x().ctRtNote)}}}export{Ke as createRtView};