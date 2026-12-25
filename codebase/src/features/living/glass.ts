/** The shields: thin globes, seen only at their rim and where their net runs. */
import * as THREE from 'three';
import type { Stage } from './stage';

export class Glass {
  readonly mesh: THREE.Mesh; private at = new THREE.InstancedBufferAttribute(new Float32Array(4 * 64), 4);
  constructor(stage: Stage) {
    const g = new THREE.InstancedBufferGeometry(), src = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2); g.index = src.index; g.setAttribute('position', src.attributes.position); this.at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iAt', this.at); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...stage.shared, ...stage.depth }, vertexShader: 'in vec4 iAt; out vec3 vP, vN, vL; void main(){ vN=position; vL=position; vP=iAt.xyz+position*iAt.w*vec3(1.0,0.82,1.0); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }', fragmentShader: 'precision highp float; in vec3 vP, vN, vL; layout(location=0) out vec4 o; uniform vec3 uEye; uniform float uTime, uNight; uniform sampler2D tDepth; uniform vec2 uSize; void main(){ float z=texture(tDepth,gl_FragCoord.xy/uSize).r; if(gl_FragCoord.z>z+0.0002) discard; float f=1.0-abs(dot(normalize(vN),normalize(uEye-vP))); vec2 h=vec2(atan(vL.z,vL.x)*4.0,asin(clamp(vL.y,-1.0,1.0))*6.4); h.x+=step(0.5,fract(h.y*0.5))*0.5; vec2 q=abs(fract(h)-0.5); float net=smoothstep(0.46,0.49,max(q.x,q.y)); float run=smoothstep(0.10,0.0,abs(fract(uTime*0.05)-vL.y)); vec3 c=mix(vec3(0.42,0.72,0.86),vec3(0.75,0.95,1.0),run); float a=0.05+0.55*pow(f,3.0)+net*0.13+run*0.18; a*=0.9; o=vec4(c*(0.75+0.5*uNight)*a,a*0.75); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; stage.smoke.push(this.mesh);
  }
  /** Where each stands and how far it reaches. */
  set(l: readonly (readonly [number, number, number, number])[]) { const n = Math.min(64, l.length); for (let i = 0; i < n; i++) this.at.array.set(l[i], i * 4); this.at.needsUpdate = true; (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n; this.mesh.visible = n > 0; }
}
