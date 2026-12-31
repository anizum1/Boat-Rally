// Uniforms and GLSL shared by the water, terrain, props and post passes.
import * as THREE from 'three';
import { TEX } from 'game/textures.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0.8, 0.6) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(0.3, 0.4, 0.5) },
  uShadowMap: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowTexel: { value: 1 / 2048 },
  uFieldTex: { value: null }, uFieldBox: { value: new THREE.Vector4(0, 0, 1, 1) }, // minX, minZ, 1/w, 1/h
  uCanopy: { value: null }, uSnow: { value: 0 }, uFalls: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, // baked tree shade, snow on foliage, waterfall splash (x, z, radius, strength)
};
// Baked tree shade: x = sky blocked by the canopy, y = sun blocked where the live shadow map does not reach.
export const CANOPY_GLSL = /* glsl */`
uniform sampler2D uCanopy; uniform vec4 uFieldBox;
vec2 canopyAt(vec3 p, mat4 sm){ vec2 c=texture2D(uCanopy,(p.xz-uFieldBox.xy)*uFieldBox.zw).rg; vec4 s=sm*vec4(p,1.); vec2 e=abs(s.xy/s.w-.5); c.y*=smoothstep(.40,.49,max(e.x,e.y)); return c; }
`;

// Soft sun shadow for custom shaders (reads three's packed shadow map with a rotated Poisson disc).
export const SHADOW_GLSL = /* glsl */`
uniform sampler2D uShadowMap; uniform mat4 uShadowMat; uniform float uShadowTexel;
float upk(vec4 v){ return dot(v, vec4(0.99609375, 0.99609375/256., 0.99609375/65536., 1./16777216.)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
float sunShadow1(vec3 wp){ vec4 s=uShadowMat*vec4(wp,1.); vec3 c=s.xyz/s.w; if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.; return step(c.z-.0012, upk(texture2D(uShadowMap,c.xy))); }
float sunShadowSoft(vec3 wp, float rad, float rot){
  vec4 s=uShadowMat*vec4(wp,1.); vec3 c=s.xyz/s.w; if(c.x<.01||c.x>.99||c.y<.01||c.y>.99||c.z>1.) return 1.;
  float r=0., a=rot*6.2832; for(int i=0;i<9;i++){ float f=(float(i)+.5)/9.; a+=2.39996; vec2 o=vec2(cos(a),sin(a))*sqrt(f)*rad*uShadowTexel; r+=step(c.z-.0012, upk(texture2D(uShadowMap,c.xy+o))); } return r/9.; }
`;

// Percentage-closer soft shadows for every standard material: sharp at contact, wider with distance.
export function installSoftShadows(taps = 9) {
  let s = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (s.includes('pcssShadow')) return;
  s = s.replace('#ifdef USE_SHADOWMAP', `#ifdef USE_SHADOWMAP
  #define PCSS_N ${taps}
  float pcssShadow( sampler2D map, vec2 texel, vec3 c, float radius ) {
    float a = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))*6.2832, blk = 0., n = 0.;
    for (int i=0;i<PCSS_N;i++){ a += 2.39996; vec2 o = vec2(cos(a),sin(a))*sqrt((float(i)+.5)/float(PCSS_N))*8.*texel; float d = unpackRGBAToDepth(texture2D(map, c.xy+o)); if (d < c.z){ blk += d; n += 1.; } }
    if (n < 1.) return 1.; if (n > float(PCSS_N)-.5) return 0.;
    float pen = clamp((c.z - blk/n)*700., .8, 9.)*radius, r = 0.;
    for (int i=0;i<PCSS_N;i++){ a += 2.39996; vec2 o = vec2(cos(a),sin(a))*sqrt((float(i)+.5)/float(PCSS_N))*pen*texel; r += step(c.z, unpackRGBAToDepth(texture2D(map, c.xy+o))); }
    return r/float(PCSS_N);
  }`);
  s = s.replace('#if defined( SHADOWMAP_TYPE_PCF )', '#if defined( SHADOWMAP_TYPE_PCF )\n shadow = pcssShadow( shadowMap, vec2(1.)/shadowMapSize, shadowCoord.xyz, shadowRadius );\n#elif defined( SHADOWMAP_TYPE_OLD )');
  THREE.ShaderChunk.shadowmap_pars_fragment = s;
}

// patchProp extends a standard material with baked sun visibility per instance, wind sway and subsurface scattering.
// o: sss (strength), sssCol, wind (sway), uniforms, vertPars, vert, extraPars, color, rough, emissive, ao, key
// World-space triplanar lookup of a relief texture (normal.xy, height, cavity); returns height + cavity and bends wn.
export const TRI_GLSL = /* glsl */`
vec2 triRelief(sampler2D t, vec3 p, vec3 n, float str, inout vec3 wn){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec4 a=texture2D(t,p.zy),b=texture2D(t,p.xz),c=texture2D(t,p.xy);
  vec2 A=a.xy*2.-1.,B=b.xy*2.-1.,C=c.xy*2.-1.; wn+=str*(w.x*vec3(0.,A.y,A.x)+w.y*vec3(B.x,0.,B.y)+w.z*vec3(C.x,C.y,0.)); return a.ba*w.x+b.ba*w.y+c.ba*w.z; }`;

export function patchProp(mat, o = {}) {
  const sssCol = new THREE.Color(o.sssCol ?? '#ffffff');
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uSssCol = { value: sssCol }; sh.uniforms.uNoise = { value: TEX.noise }; for (const k of ['uCanopy', 'uFieldBox', 'uShadowMat', 'uSnow']) sh.uniforms[k] = U[k];
    if (o.uniforms) Object.assign(sh.uniforms, o.uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      #ifdef USE_INSTANCING
      attribute float aSun;
      #endif
      varying float vSun; varying vec3 vWP; varying vec3 vWNg; varying vec3 vOP; uniform float uTime; uniform vec2 uWind; ${o.vertPars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vOP = position; vec4 wp0 = vec4(transformed,1.); vec3 wn0 = objectNormal; vSun = 1.;
      #ifdef USE_INSTANCING
        wp0 = instanceMatrix*wp0; wn0 = mat3(instanceMatrix)*wn0; vSun = aSun;
      #endif
      ${o.wind ? `{ float ph = wp0.x*.11 + wp0.z*.13, k = max(0., transformed.y)*${o.wind.toFixed(4)}; float s = sin(uTime*1.5+ph)+.45*sin(uTime*3.7+ph*2.3+transformed.x*2.); transformed.xz += uWind*k*s*.5; transformed.y += .25*k*sin(uTime*2.9+transformed.x*3.+ph); }` : ''}
      vWP = (modelMatrix*wp0).xyz; vWNg = normalize(mat3(modelMatrix)*wn0); ${o.vert || ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying float vSun; varying vec3 vWP; varying vec3 vWNg; varying vec3 vOP; uniform vec3 uSssCol; uniform sampler2D uNoise; uniform float uTime; uniform float uSnow; uniform mat4 uShadowMat; ${CANOPY_GLSL} vec2 gCan; ${o.extraPars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n ${o.color ?? '{ float nz = texture2D(uNoise, vWP.xz*.09 + vWP.y*.07).r; diffuseColor.rgb *= .74 + .52*nz; }'}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n ${o.rough || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${o.normal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n ${o.emissive || ''}`)
      .replace('#include <lights_fragment_begin>', `gCan = canopyAt(vWP, uShadowMat); { float hi = ${o.key === 'terrain' ? '0.' : 'smoothstep(1., 10., vOP.y*CAN_H)'}; gCan *= vec2(1.-hi*.85, 1.-hi*.7); }\n`.replace('CAN_H', o.unit ? '0.+10.' : '1.') + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= vSun*(1.-gCan.y);'))
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      ${o.sss ? `#if NUM_DIR_LIGHTS > 0
      { vec3 L = directionalLights[0].direction, V = geometryViewDir; vec3 raw = directionalLights[0].color*vSun*(1.-gCan.y), lit = mix(raw*.3, directLight.color, .75);
        float back = pow(saturate(dot(V, -normalize(L + normal*.35))), 3.), wrap = saturate((dot(-normal, L)+.55)/1.55);
        reflectedLight.directDiffuse += lit*uSssCol*diffuseColor.rgb*(back*1.6 + wrap*.42)*${(o.sss * 0.55).toFixed(3)}; }
      #endif` : ''}
      reflectedLight.indirectDiffuse *= 1.-gCan.x*.62; reflectedLight.indirectSpecular *= 1.-gCan.x*.62;
      ${o.ao || ''}`);
  };
  mat.customProgramCacheKey = () => 'prop' + JSON.stringify([o.key, o.sss, o.wind, o.color, o.emissive]);
  return mat;
}
