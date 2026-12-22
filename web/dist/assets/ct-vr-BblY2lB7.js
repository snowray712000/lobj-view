import{At as e,C as t,ar as n,ft as r,t as i}from"./OrbitControls-B-8JwqPm.js";import{r as a}from"./ct-mc-Bmfkjuv7.js";var o={bone:[[150,0,11567200],[300,.2,14731680],[700,.6,16773852],[1500,.8,16777215]],skin:[[-500,0,12615776],[-200,.3,14260856],[100,.45,15249552],[400,.8,16773852]],lung:[[-950,0,4219040],[-800,.012,6983888],[-550,.03,14721184],[-300,.06,15777968],[-150,0,15777968]],xray:[[-200,0,8405056],[20,.004,11554896],[150,.012,13135968],[250,.05,14731680],[600,.35,16773852]]},s=-1024,c=16e7;function l(e,t){let n=1;for(;Math.max(e.nx,e.ny)/n>t||e.nx/n*(e.ny/n)*e.nz>c;)n*=2;let r=Math.floor(e.nx/n),i=Math.floor(e.ny/n),a=Array.from({length:e.nz-1},(t,n)=>e.z[n+1]-e.z[n]).filter(e=>e>0);a.sort((e,t)=>e-t);let o=a.length?a[a.length>>1]:1,s=Math.min(t,Math.round(e.z[e.nz-1]/o)+1),l=s>1?e.z[e.nz-1]/(s-1):o,u=new Int16Array(r*i*s),d=t=>{if(n===1)return e.data.subarray(t*e.nx*e.ny,(t+1)*e.nx*e.ny);let a=new Int16Array(r*i);for(let o=0;o<i;o++)for(let i=0;i<r;i++){let s=0;for(let r=0;r<n;r++)for(let a=0;a<n;a++)s+=e.data[(t*e.ny+o*n+r)*e.nx+i*n+a];a[o*r+i]=Math.round(s/(n*n))}return a},f=0;for(let t=0;t<s;t++){let n=t*l;for(;f<e.nz-2&&e.z[f+1]<=n;)f++;let a=Math.min(f+1,e.nz-1),o=e.z[a]-e.z[f],s=o>0?Math.min(1,Math.max(0,(n-e.z[f])/o)):0,c=d(f),p=u.subarray(t*r*i,(t+1)*r*i);if(s<.001)p.set(c);else{let e=d(a);for(let t=0;t<p.length;t++)p[t]=Math.round(c[t]+(e[t]-c[t])*s)}}return{dims:[r,i,s],spacing:[e.sx*n,e.sy*n,l],data:u}}function u(e,t,n,r){let i=e.slice(),a=t*n,o=new Int32Array(a),c=new Int32Array(a),l=new Uint8Array(a),u=new Uint8Array(a);for(let e=0;e<r;e++){let n=i.subarray(e*a,(e+1)*a),r=(e,n,r)=>{let i=0,o=0;for(r(e),c[i++]=e;i;){let e=c[--i];o++;let s=e%t;for(let o of[s>0?e-1:-1,s<t-1?e+1:-1,e-t,e+t])o>=0&&o<a&&n(o)&&(r(o),c[i++]=o)}return o};o.fill(0);let d=0,f=0,p=0;for(let e=0;e<a;e++){if(o[e]||n[e]<=-300)continue;d++;let t=r(e,e=>!o[e]&&n[e]>-300,e=>o[e]=d);t>p&&([f,p]=[d,t])}u.fill(0);for(let e=0;e<a;e++){let n=e%t;(n===0||n===t-1||e<t||e>=a-t)&&!u[e]&&o[e]!==f&&r(e,e=>!u[e]&&o[e]!==f,e=>u[e]=1)}for(let e=0;e<a;e++)l[e]=f&&!u[e]?1:0;for(let e=0;e<2;e++){let e=l.slice();for(let n=0;n<a;n++){let r=n%t;!e[n]&&(r>0&&e[n-1]||r<t-1&&e[n+1]||e[n-t]||e[n+t])&&(l[n]=1)}}for(let e=0;e<a;e++)l[e]||(n[e]=s)}return i}var d=null;function f(e){if(!d){d=new Uint16Array(65536);for(let e=-32768;e<32768;e++)d[e&65535]=t.toHalfFloat(e)}let n=new Uint16Array(e.length);for(let t=0;t<e.length;t++)n[t]=d[e[t]&65535];return n}function p(e,t){let n=0;for(let r=0;r<4096;r++){let i=s+r;for(;n<e.length-2&&e[n+1][0]<=i;)n++;let[a,o,c]=e[n],[l,u,d]=e[n+1],f=Math.min(1,Math.max(0,(i-a)/(l-a)));for(let e=0;e<3;e++){let n=16-e*8;t[r*4+e]=Math.round((c>>n&255)*(1-f)+(d>>n&255)*f)}t[r*4+3]=Math.round((o+(u-o)*f)*255)}}var m=`
struct Params {
  inv: mat4x4f,                     // NDC → 貼圖座標（0–1）
  size: vec3f, step: f32,           // 體資料實際大小與取樣間距（mm）
  texel: vec3f, shift: f32,         // 1 / dims、轉移函數平移（HU）
  lo: vec3f, opacity: f32,          // 剖切後的範圍
  hi: vec3f, flags: u32,            // bit0 打光、bit1 MIP
}
@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var vol: texture_3d<f32>;
@group(0) @binding(2) var tf: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;

struct V { @builtin(position) pos: vec4f, @location(0) ndc: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;   // 蓋滿畫面的一個三角形
  return V(vec4f(p, 0.0, 1.0), p);
}

const BG = vec3f(0.063, 0.063, 0.078);

fn hu(p: vec3f) -> f32 { return textureSampleLevel(vol, smp, p, 0.0).r; }
fn transfer(v: f32) -> vec4f { return textureSampleLevel(tf, smp, vec2f((v - P.shift + 1024.5) / 4096.0, 0.5), 0.0); }
fn unproject(ndc: vec2f, z: f32) -> vec3f { let q = P.inv * vec4f(ndc, z, 1.0); return q.xyz / q.w; }

@fragment fn fs(in: V) -> @location(0) vec4f {
  let eye = unproject(in.ndc, -1.0);   // 相機矩陣是 three.js 的（NDC z 為 −1–1）
  let dir = normalize(unproject(in.ndc, 1.0) - eye);
  let inv = 1.0 / dir;
  let a = (P.lo - eye) * inv;
  let b = (P.hi - eye) * inv;
  let near = min(a, b);
  let far = max(a, b);
  var t = max(max(max(near.x, near.y), near.z), 0.0);
  let end = min(min(far.x, far.y), far.z);
  if (t >= end) { return vec4f(BG, 1.0); }
  let dt = P.step / length(dir * P.size);
  // 起點加雜訊，消除等距取樣的條紋
  t += dt * fract(sin(dot(in.pos.xy, vec2f(12.9898, 78.233))) * 43758.5453);

  if ((P.flags & 2u) != 0u) {
    var best = -1024.0;
    for (var i = 0; i < 4000 && t < end; i++) { best = max(best, hu(eye + dir * t)); t += dt; }
    let w = 1200.0 / P.opacity;
    return vec4f(vec3f(clamp((best - (300.0 + P.shift - w * 0.5)) / w, 0.0, 1.0)), 1.0);
  }

  let view = -normalize(dir * P.size);
  var acc = vec4f(0.0);
  for (var i = 0; i < 4000 && t < end && acc.a <= 0.98; i++) {
    let p = eye + dir * t;
    t += dt;
    var c = transfer(hu(p));
    if (c.a <= 0.0) { continue; }
    // 不透明度以每 mm 定義，依實際取樣間距換算
    let alpha = 1.0 - pow(1.0 - min(c.a * P.opacity, 0.999), P.step);
    if ((P.flags & 1u) != 0u) {
      let d = P.texel;
      let g = vec3f(
        hu(p + vec3f(d.x, 0.0, 0.0)) - hu(p - vec3f(d.x, 0.0, 0.0)),
        hu(p + vec3f(0.0, d.y, 0.0)) - hu(p - vec3f(0.0, d.y, 0.0)),
        hu(p + vec3f(0.0, 0.0, d.z)) - hu(p - vec3f(0.0, 0.0, d.z))) / (2.0 * d * P.size);
      let len = length(g);
      if (len > 1.0) {
        // 頭燈：兩面都打光
        let k = abs(dot(g / len, view));
        c = vec4f(c.rgb * (0.25 + 0.75 * k) + vec3f(0.18 * pow(k, 32.0)), c.a);
      }
    }
    acc += (1.0 - acc.a) * alpha * vec4f(c.rgb, 1.0);
  }
  return vec4f(acc.rgb + (1.0 - acc.a) * BG, 1.0);
}
`,h=`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
struct V { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return V(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}
@fragment fn fs(in: V) -> @location(0) vec4f { return textureSampleLevel(src, smp, in.uv, 0.0); }
`,g=16;async function _(t,s){let{device:c}=await a();c.lost.then(s);let d=document.createElement(`canvas`),_=d.getContext(`webgpu`),v=navigator.gpu.getPreferredCanvasFormat();_.configure({device:c,format:v,alphaMode:`opaque`}),t.append(d);let y=c.limits.maxTextureDimension3D,b=async e=>{let t=c.createShaderModule({code:e}),n=(await t.getCompilationInfo()).messages.filter(e=>e.type===`error`);if(n.length)throw Error(`WGSL ${n[0].lineNum}:${n[0].linePos} ${n[0].message}`);return c.createRenderPipelineAsync({layout:`auto`,vertex:{module:t},fragment:{module:t,targets:[{format:v}]}})},x=await b(m),S=await b(h),C=c.createSampler({magFilter:`linear`,minFilter:`linear`}),w=c.createBuffer({size:128,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),T=new Uint8Array(16384),E=c.createTexture({size:[4096,1],format:`rgba8unorm`,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST}),D=new e(30,1,1,1e4);D.up.set(0,0,1);let O=new r,k=new n(1,1,1),A=new n,j={preset:`bone`,mip:!1,shift:0,opacity:1,shade:!0,crop:[0,0,0]},M=1,N=null,P=null,F=null,I=null,L=0,R=!1,z=0;function B(e,t,n){return e&&e.width===t&&e.height===n?e:(e?.destroy(),c.createTexture({size:[t,n],format:v,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}))}function V(e){D.updateMatrixWorld();let t=new r().multiplyMatrices(D.projectionMatrix,D.matrixWorldInverse).multiply(O).invert(),n=new ArrayBuffer(128),i=new Float32Array(n);i.set(t.elements,0),i.set([k.x,k.y,k.z,e],16),i.set([A.x,A.y,A.z,j.shift],20),i.set([...j.crop,j.opacity],24),i.set([1,1,1],28),new Uint32Array(n)[31]=+!!j.shade|(j.mip?2:0),c.queue.writeBuffer(w,0,n)}function H(e,t,n,r,i,a){let o=e.beginRenderPass({colorAttachments:[{view:t,loadOp:i,storeOp:`store`}]});o.setPipeline(n),o.setBindGroup(0,r),a&&o.setScissorRect(0,a[0],a[2],a[1]),o.draw(3),o.end()}function U(e,t){let n=c.createBindGroup({layout:S.getBindGroupLayout(0),entries:[{binding:0,resource:t.createView()},{binding:1,resource:C}]});H(e,_.getCurrentTexture().createView(),S,n,`clear`)}function W(){if(R=!1,!P||!d.width||!d.height)return;F=B(F,Math.max(1,d.width>>1),Math.max(1,d.height>>1)),V(M*3);let e=c.createCommandEncoder();H(e,F.createView(),x,P,`clear`),U(e,F),c.queue.submit([e.finish()])}async function G(e){if(!P||!d.width||!d.height)return;I=B(I,d.width,d.height);let t=Math.ceil(I.height/g);for(let n=0;n<I.height;n+=t){if(e!==L)return;V(M);let r=c.createCommandEncoder();H(r,I.createView(),x,P,`load`,[n,Math.min(t,I.height-n),I.width]),c.queue.submit([r.finish()]),await c.queue.onSubmittedWorkDone().catch(()=>{})}if(e!==L)return;let n=c.createCommandEncoder();U(n,I),c.queue.submit([n.finish()])}function K(){let e=++L;clearTimeout(z),z=window.setTimeout(()=>void G(e),200),R||(R=!0,requestAnimationFrame(W))}let q=new i(D,d);q.addEventListener(`change`,K),new ResizeObserver(()=>{let e=Math.round(t.clientWidth*devicePixelRatio),n=Math.round(t.clientHeight*devicePixelRatio);e&&n&&(e!==d.width||n!==d.height)&&(d.width=e,d.height=n,D.aspect=e/n,D.updateProjectionMatrix(),L++,W(),K())}).observe(t);let J=null,Y=null,X=!1;function Z(){if(!J)return;X&&(Y??=u(J.data,...J.dims));let[e,t,n]=J.dims,r=c.createTexture({size:[e,t,n],dimension:`3d`,format:`r16float`,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});c.queue.writeTexture({texture:r},f(X?Y:J.data),{bytesPerRow:e*2,rowsPerImage:t},[e,t,n]),N?.destroy(),N=r,P=c.createBindGroup({layout:x.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:w}},{binding:1,resource:r.createView()},{binding:2,resource:E.createView()},{binding:3,resource:C}]})}function Q(){let e=new n(.5,.5,.5).applyMatrix4(O),t=k.length()/2/Math.sin(D.fov*Math.PI/360)*.85;q.target.copy(e),D.position.set(e.x,e.y-t,e.z),q.update(),K()}return{setVolume(e,t,r){J=l(e,y),Y=null,X=r,Z();let{dims:i,spacing:a}=J;k.set(i[0]*a[0],i[1]*a[1],i[2]*a[2]),A.set(1/i[0],1/i[1],1/i[2]),M=Math.max(.3,Math.min(...a)*.7);let o=(e,t)=>new n(e[0],e[1],e[2]).multiplyScalar(t),s=new n(...t.origin).add(o(t.u,-e.sx/2)).add(o(t.v,-e.sy/2)).add(o(t.w,-a[2]/2));return O.makeBasis(o(t.u,k.x),o(t.v,k.y),o(t.w,k.z)).setPosition(s),Q(),{dims:i}},setNoTable(e){e!==X&&(X=e,Z(),K())},set(e){j=e,p(o[e.preset],T),c.queue.writeTexture({texture:E},T,{bytesPerRow:T.length},[T.length/4,1]),K()},resetView:Q,clear(){L++,clearTimeout(z),J=Y=null,N?.destroy(),N=null,P=null;let e=c.createCommandEncoder();e.beginRenderPass({colorAttachments:[{view:_.getCurrentTexture().createView(),loadOp:`clear`,clearValue:[.063,.063,.078,1],storeOp:`store`}]}).end(),c.queue.submit([e.finish()])}}}export{_ as createVolumeView};