!function(e){"use strict";class t extends Error{}const n=e=>{throw new t(e)};let o=null;function s(e){if(!o){o=new Uint32Array(256);for(let e=0;e<256;e++){let t=e;for(let e=0;e<8;e++)t=1&t?3988292384^t>>>1:t>>>1
;o[e]=t>>>0}}let t=4294967295;for(let n=0;n<e.length;n++)t=o[255&(t^e[n])]^t>>>8;return(4294967295^t)>>>0}function r(e){if("SlimmableContainer"===e.architecture){
const t=((e.config||{}).submodels||[]).slice().sort(((e,t)=>e.max_value-t.max_value));return t.length||n("This .nam has no sub-models (broken SlimmableContainer)."),t[0].model}return e}function a(e){const t=[]
;"WaveNet"!==e.architecture&&t.push(`architecture ${e.architecture} (only WaveNet A2)`);const o=e.config||{},s=o.layers||[];1!==s.length&&t.push(`${s.length} layer arrays (only 1)`),
null!=o.head&&t.push("global head (only the array head_rechannel)"),o.condition_dsp&&t.push("condition_dsp"),t.length&&n("Model not supported: "+t.join("; ")+".");const r=s[0]
;Array.isArray(r.kernel_sizes)&&Array.isArray(r.dilations)&&r.kernel_sizes.length===r.dilations.length&&r.kernel_sizes.length&&null!=r.channels&&r.activation&&Array.isArray(e.weights)||n("Model not supported: the file is missing fields (kernel_sizes, dilations, channels, activation or weights).")
;const a=r.kernel_sizes.length,l=(e,t,n)=>e&&null!=e[t]?e[t]:n;1===l(r,"input_size",1)&&1===l(r,"condition_size",1)||t.push("input/condition size != 1"),l(r.head1x1,"active",!1)&&t.push("head1x1 active"),
l(r.layer1x1,"active",!1)&&1===l(r.layer1x1,"groups",1)||t.push("layer1x1 inactive or grouped"),l(r,"bottleneck",r.channels)!==r.channels&&t.push("bottleneck != channels")
;for(const e of["groups_input","groups_input_mixin"])1!==l(r,e,1)&&t.push(e+" != 1");for(const e of Object.keys(r))e.endsWith("_film")&&r[e]&&"object"==typeof r[e]&&r[e].active&&t.push("FiLM active: "+e)
;const i=e=>Array.isArray(e)?e:[e];i(l(r,"gating_mode","none")).some((e=>"none"!==e&&null!=e))&&t.push("gating"),i(l(r,"secondary_activation",null)).some((e=>null!=e))&&t.push("secondary_activation")
;const c=Array.isArray(r.activation)?r.activation:new Array(a).fill(r.activation)
;c.some((e=>!e||"LeakyReLU"!==e.type))&&t.push("activations that are not LeakyReLU: "+[...new Set(c.map((e=>e&&e.type||"?")))].sort().join(",")),1!==l(r.head,"out_channels",1)&&t.push("head with more than 1 output"),
t.length&&n("Model not supported: "+t.join("; ")+"."),3!==r.channels&&n(`This network has ${r.channels} channels; the pedal engine runs the 3-channel A2-Lite network.`);const h=l(r.head,"kernel_size",0)
;h>=1&&h<=64||n("Model not supported: head kernel size "+h+".")
;for(let e=0;e<a;e++)r.kernel_sizes[e]>=1&&r.kernel_sizes[e]<=15&&r.dilations[e]>=1&&r.dilations[e]<=65535||n("Model not supported: kernel/dilation out of range in layer "+(e+1)+".")}function l(e){
const t=e.config,o=t.layers[0],s=o.channels,r=o.kernel_sizes.length,a=o.head.kernel_size,l=!1!==o.head.bias,i=Float64Array.from(Float32Array.from(e.weights))
;for(let e=0;e<i.length;e++)Number.isFinite(i[e])||n("The weights contain NaN or infinite values.");let c=s;for(let e=0;e<r;e++)c+=s*s*o.kernel_sizes[e]+s+s+s*s+s;c+=s*a+(l?1:0)+1,
i.length!==c&&n(`Unexpected number of weights: the file has ${i.length}, an A2-Lite network with these settings needs ${c}.`);let h=0;const u=e=>{const t=i.slice(h,h+e);return h+=e,t},f={C:s,hk:a,layers:[],
headScale:null!=t.head_scale?+t.head_scale:1};f.rech=u(s);const d=Array.isArray(o.activation)?o.activation:new Array(r).fill(o.activation);for(let e=0;e<r;e++){const t=o.kernel_sizes[e],n={K:t,dil:o.dilations[e],
slope:null!=d[e].negative_slope?+d[e].negative_slope:.01};n.convW=u(s*s*t),n.convB=u(s),n.mixW=u(s),n.l1W=u(s*s),n.l1B=u(s),f.layers.push(n)}return f.hW=u(s*a),f.hB=l?u(1)[0]:0,f}const i=e=>{let t=1
;for(const n of e.layers)t+=(n.K-1)*n.dil;return t+e.hk-1};function c(e,t,n){const o=e.C;if(3!==o)throw new Error("internal: measure() is specialised for 3 channels");const s=i(e)-1,r=s+t.length,a=new Float64Array(r)
;a.set(t,s);let l=[],c=r;const h={rech:0,z:[],x3:[],head:0,out:0};for(let t=0;t<o;t++){const n=new Float64Array(r),o=e.rech[t];let s=0;for(let e=0;e<r;e++){const t=o*a[e];n[e]=t;const r=t<0?-t:t;r>s&&(s=r)}l.push(n),
s>h.rech&&(h.rech=s)}let u=null;const f=e.layers.length;for(let t=0;t<f;t++){
const o=e.layers[t],s=o.K,i=o.dil,d=c-i*(s-1),g=c-d,p=o.slope,m=[new Float64Array(d),new Float64Array(d),new Float64Array(d)],y=[new Float64Array(d),new Float64Array(d),new Float64Array(d)],w=l[0],b=l[1],_=l[2];let F=0
;for(let e=0;e<3;e++){const t=m[e],n=y[e],l=o.mixW[e];t.fill(o.convB[e]);for(let n=0;n<s;n++){const r=n*i,a=o.convW[3*e*s+n],l=o.convW[(3*e+1)*s+n],c=o.convW[(3*e+2)*s+n]
;for(let e=0;e<d;e++)t[e]+=a*w[r+e]+l*b[r+e]+c*_[r+e]}const c=r-d;let h=0;for(let e=0;e<d;e++){const o=t[e]+l*a[c+e];t[e]=o,n[e]=o>=0?o:p*o;const s=o<0?-o:o;s>h&&(h=s)}h>F&&(F=h)}h.z.push(F);const A=[];let v=0
;const M=y[0],k=y[1],x=y[2];for(let e=0;e<3;e++){const t=new Float64Array(d),n=l[e],s=o.l1B[e],r=o.l1W[3*e],a=o.l1W[3*e+1],i=o.l1W[3*e+2];let c=0;for(let e=0;e<d;e++){const o=n[g+e]+(r*M[e]+a*k[e]+i*x[e]+s);t[e]=o
;const l=o<0?-o:o;l>c&&(c=l)}A.push(t),c>v&&(v=c)}if(h.x3.push(v),l=A,null!==u)for(let e=0;e<3;e++){const t=u[e],n=y[e],o=t.length-d;for(let e=0;e<d;e++)n[e]+=t[o+e]}u=y,c=d,n&&n((t+1)/f)}let d=0;for(let e=0;e<3;e++){
const t=u[e];for(let e=0;e<t.length;e++){const n=t[e]<0?-t[e]:t[e];n>d&&(d=n)}}h.head=d;const g=e.hk,p=c-g+1,m=u[0],y=u[1],w=u[2];let b=0;for(let t=0;t<p;t++){let n=e.hB
;for(let o=0;o<g;o++)n+=e.hW[o]*m[t+o]+e.hW[g+o]*y[t+o]+e.hW[2*g+o]*w[t+o];n*=e.headScale;const o=n<0?-n:n;o>b&&(b=o)}return h.out=b,h}function h(e){const t={rech:0,head:0,out:0,z:[],x3:[]}
;for(const n of["rech","head","out"])t[n]=Math.max(...e.map((e=>e[n])));for(let n=0;n<e[0].z.length;n++)t.z.push(Math.max(...e.map((e=>e.z[n])))),t.x3.push(Math.max(...e.map((e=>e.x3[n]))));return t}function u(e,t){
const n=Math.floor(t*e),o=new Float64Array(n),s=(n-1)/e,r=e/2/20,a=Math.log(r);for(let t=0;t<n;t++){const n=t/e;o[t]=Math.sin(2*Math.PI*20*(Math.pow(r,n/s)-1)*s/a)}return o}function f(e){let t=e>>>0;const n=()=>{
t=t+1831565813>>>0;let e=t;return e=Math.imul(e^e>>>15,1|e),e^=e+Math.imul(e^e>>>7,61|e),((e^e>>>14)>>>0)/4294967296};return{u:n,g:()=>Math.sqrt(-2*Math.log(1-n()))*Math.cos(2*Math.PI*n())}}function d(e,t,n,o,s){
const r=Math.max(2,Math.round(e/t)),a=new Float64Array(r),l=new Float64Array(n);for(let e=0;e<r;e++)a[e]=2*o.u()-1;let i=0;for(let e=0;e<n;e++){const t=a[i],n=a[(i+1)%r];l[e]=t,a[i]=.5*s*(t+n),i=(i+1)%r}return l}
function g(e,t,n,o,s,r){const a=Math.floor(n*e),l=new Float64Array(a);t.forEach(((t,n)=>{const o=Math.floor(.012*n*e),i=d(e,t,a-o,s,r);for(let e=0;e<i.length;e++)l[o+e]+=i[e]}));let i=0
;for(let e=0;e<a;e++)i=Math.max(i,Math.abs(l[e]));for(let e=0;e<a;e++)l[e]*=o/i;return l}function p(e){const t=f(12345),n=[];n.push(u(e,2));const o=new Float64Array(Math.floor(2*e))
;for(let e=0;e<o.length;e++)o[e]=Math.max(-1,Math.min(1,.5*t.g()));n.push(o);return n.push(g(e,[82.41,123.47,164.81,207.65,246.94,329.63],2,.99,t,.9985)),n.push(g(e,[110,164.81,220,277.18,329.63,440],1.5,.99,t,.9985)),
n.push(g(e,[73.42,110,146.83,220,293.66,369.99],1.5,.99,t,.9985)),n}const m=Math.log2;function y(e,t){if(e<=0)return t-1;return t-1-(Math.floor(m(e))+1)}function w(e){const t=Math.floor(e),n=e-t
;return n<.5?t:n>.5?t+1:t%2==0?t:t+1}function b(e,t,n){const o=Math.pow(2,t),s=new Array(e.length);if(64===n){const t=9223372036854775807n,n=-9223372036854775808n;for(let r=0;r<e.length;r++){let a=BigInt(w(e[r]*o))
;a>t&&(a=t),a<n&&(a=n),s[r]=a}}else{const t=Math.pow(2,n-1);for(let n=0;n<e.length;n++){let r=w(e[n]*o);r>t-1&&(r=t-1),r<-t&&(r=-t),s[n]=r}}return s}function _(e,t,n){let o=y((e=>{let t=0;for(let n=0;n<e.length;n++){
const o=e[n]<0?-e[n]:e[n];o>t&&(t=o)}return t})(e),t);return null!=n&&o>n&&(o=n),[o,b(e,o,t)]}function F(e,t,n,o,s,r){const a={wbits:o,abits:n,fs:0|s,C:e.C,head_K:e.hk,name:r,Fin:y(1,n),Fx3_0:y(2*t.rech,n),
Fh:y(2*t.head,n),Fout:y(2*t.out,n)};[a.rech_F,a.rech_W]=_(e.rech,o,a.Fx3_0-a.Fin+31),a.layers=[];let l=a.Fx3_0;for(let s=0;s<e.layers.length;s++){
const r=e.layers[s],i=y(2*t.z[s],n),c=y(2*t.x3[s],n),[h,u]=_(r.convW,o,i-l+31),[f,d]=_(r.mixW,o,i-a.Fin+31),[g,p]=_(r.l1W,o,c-i+31);a.layers.push({K:r.K,dil:r.dil,Fz:i,Fx3:c,lmul:Math.round(r.slope*(1<<24)),cF:h,cW:u,
cB:b(r.convB,h+l,64),mF:f,mW:d,lF:g,lW:p,lB:b(r.l1B,g+i,64)}),l=c}a.Fh=Math.min(a.Fh,Math.min(...a.layers.map((e=>e.Fz)))-1);const i=Float64Array.from(e.hW,(t=>t*e.headScale)),c=e.hB*e.headScale
;return[a.hF,a.hW]=_(i,o,a.Fout-a.Fh+31),a.hB=b([c],a.hF+a.Fh,64)[0],a}function A(e){const t=e.C,n=e.head_K,o=e.layers.length;let r=37+2*t+4+1+2*t*n+8;for(const n of e.layers)r+=10+2*t*t*n.K+8*t+1+2*t+1+2*t*t+8*t
;const a=new ArrayBuffer(r),l=new DataView(a),i=new Uint8Array(a);let c=0;const h=e=>{l.setInt8(c,e),c+=1},u=e=>{l.setUint8(c,e),c+=1},f=e=>{l.setUint16(c,e,!0),c+=2},d=e=>{for(const t of e)l.setInt16(c,t,!0),c+=2
},g=e=>{for(const t of e)l.setBigInt64(c,t,!0),c+=8};for(let e=0;e<4;e++)u("A2L1".charCodeAt(e));f(1),u(e.wbits),u(e.abits),l.setUint32(c,e.fs,!0),c+=4,f(o),u(t),u(n),h(e.Fin),h(e.Fx3_0),h(e.Fh),h(e.Fout)
;const p=(new TextEncoder).encode(e.name).slice(0,16);i.set(p,c),c+=16,h(e.rech_F),d(e.rech_W);for(const t of e.layers)u(t.K),f(t.dil),h(t.Fz),h(t.Fx3),l.setInt32(c,t.lmul,!0),c+=4,h(t.cF),d(t.cW),g(t.cB),h(t.mF),
d(t.mW),h(t.lF),d(t.lW),g(t.lB);if(h(e.hF),d(e.hW),g([e.hB]),l.setUint32(c,s(i.subarray(0,c)),!0),c+=4,c!==r)throw new Error("internal: blob size "+c+" != "+r);return i}function v(e){
const t=new DataView(e.buffer,e.byteOffset,e.byteLength),o=e.length;o<44&&n("internal: blob too short."),s(e.subarray(0,o-4))!==t.getUint32(o-4,!0)&&n("internal: CRC mismatch.");let r=6
;const a=t.getUint8(r++),l=t.getUint8(r++);r+=4;const i=t.getUint16(r,!0);r+=2;const c=t.getUint8(r++),h=t.getUint8(r++),u=t.getInt8(r++),f=t.getInt8(r++),d=t.getInt8(r++),g=t.getInt8(r++);r+=16;const p=(e,t)=>{
(e<-62||e>62)&&n(`This model needs a shift of ${e} bits in ${t} (the engine allows +-62): its weights/levels are too extreme for the pedal.`)};(16!==a||16!==l&&32!==l||!c||c>16||!h||h>64||!i)&&n("internal: bad header.")
;const m=t.getInt8(r);r+=1+2*c,p(m+u-f,"the input rechannel");let y=f;for(let e=0;e<i;e++){const o=t.getUint8(r),s=t.getInt8(r+3),a=t.getInt8(r+4);r+=9;const l=t.getInt8(r);r+=1+2*c*c*o+8*c;const i=t.getInt8(r);r+=1+2*c
;const h=t.getInt8(r);r+=1+2*c*c+8*c;const f=" (layer "+(e+1)+")";p(l+y-s,"conv"+f),p(i+u-s,"mixer"+f),p(h+s-a,"1x1"+f),p(y-a,"residual"+f),p(s-d,"head sum"+f),
(l+y-s>31||l+y-s<0)&&n("This model needs a conv shift of "+(l+y-s)+" bits"+f+" (the engine allows 0..31)."),y=a}const w=t.getInt8(r);r+=1+2*c*h+8;const b=w+d-g
;return(b>31||b<0)&&n("This model needs an output shift of "+b+" bits (the engine allows 0..31)."),r+4!==o&&n("internal: blob layout mismatch."),!0}function M(e,t){const o=(t=t||{}).onProgress||(()=>{}),s=Date.now()
;let u;try{u=JSON.parse(e)}catch(e){n("This file is not valid JSON, so it is not a .nam capture.")}
u&&"object"==typeof u&&null!=u.architecture&&null!=u.config||n('This does not look like a NAM capture (no "architecture"/"config").');const f=function(e){const t=e.architecture,n=e.config||{}
;if("WaveNet"===t&&Array.isArray(n.layers)&&2===n.layers.length)return n.layers.map((e=>e.channels)).join("/"),"This capture is NAM A1: download it again from TONE3000, it now comes in A2."
;return"LSTM"===t?"This capture is NAM LSTM: download its A2 version from TONE3000.":"ConvNet"===t||"Linear"===t||"Sequential"===t?`This is a NAM "${t}" model. The pedal only runs NAM A2 (WaveNet) captures.`:null}(u)
;f&&n(f);const d=r(u);a(d);const g=d.sample_rate||u.sample_rate||48e3;48e3!==g&&n(`This capture is ${g} Hz; the pedal runs at 48 kHz. Download the 48 kHz version.`),o(.02,"Reading the network")
;const m=l(d),y=m.C,w=m.layers.length;let b=y;for(const e of m.layers)b+=e.convW.length+e.mixW.length+e.l1W.length;b+=m.hW.length;const _=t.signals||p(g);let M=0;for(const e of _)M+=e.length;let k=0;const x=[]
;for(const e of _){const t=k;x.push(c(m,e,(n=>o(.05+.85*(t+n*e.length)/M,"Calibrating levels")))),k+=e.length}const W=h(x),z=null!=t.guard?t.guard:t.signals?1:1.5;if(1!==z){for(const e of["rech","head","out"])W[e]*=z
;W.z=W.z.map((e=>e*z)),W.x3=W.x3.map((e=>e*z))}o(.92,"Quantizing");const S=u.metadata||{},T=null!=t.name?t.name:"string"==typeof S.name&&S.name?S.name:"NAM",B=F(m,W,32,16,g,T);o(.96,"Packing");const N=A(B);return v(N),
o(1,"Done"),{blob:N,name:T,ranges:W,stats:{layers:w,channels:y,macs:b,headK:m.hk,receptiveField:i(m),sampleRate:g,bytes:N.length,calibSamples:M,calibPeak:Math.max(W.out,0),ms:Date.now()-s,headScale:m.headScale,meta:{
name:S.name,modeledBy:S.modeled_by,gear:S.gear_model||S.gear_make,tone:S.tone_type,gearType:"string"==typeof S.gear_type?S.gear_type:null,
inputLevelDbu:"number"==typeof S.input_level_dbu&&isFinite(S.input_level_dbu)?S.input_level_dbu:null}}}}const k="undefined"!=typeof document&&document.currentScript&&document.currentScript.src||"nam2chip.js";const x={
convert:M,convertAsync:function(e,t){return t=t||{},new Promise(((n,o)=>{const s=()=>{setTimeout((()=>{try{n(M(e,{name:t.name,onProgress:t.onProgress}))}catch(e){o(e)}}),30)};let r=null;try{r=new Worker(k)}catch(e){
return void s()}r.onmessage=e=>{const s=e.data;if("p"===s.t)t.onProgress&&t.onProgress(s.f,s.s);else if("ok"===s.t)r.terminate(),n(s.r);else{r.terminate();const e=new Error(s.msg);e.user=s.user,o(e)}},r.onerror=()=>{
r.terminate(),s()},r.postMessage({text:e,name:t.name})}))},crc32:s,embeddedSignals:p,sweepSignal:u,rng:f,pluck:d,strum:g,measure:c,buildEngine:l,checkSupported:a,pickSubmodel:r,mergeRanges:h,build:F,pack:A,
validateBlob:v,fbits:y,NamError:t};"undefined"!=typeof module&&module.exports?module.exports=x:e.Nam2Chip=x,
"undefined"!=typeof WorkerGlobalScope&&"undefined"!=typeof self&&self instanceof WorkerGlobalScope&&(self.onmessage=e=>{try{const t=M(e.data.text,{name:e.data.name,onProgress:(e,t)=>self.postMessage({t:"p",f:e,s:t})})
;self.postMessage({t:"ok",r:t},[t.blob.buffer])}catch(e){self.postMessage({t:"err",msg:e.message,user:e instanceof t})}})}("undefined"!=typeof self?self:globalThis);