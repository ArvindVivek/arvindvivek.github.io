// Shared shader code. The sky and the black hole use the same stars, so the bent light lines up with the sky around it.
export const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 hash3(vec3 p) { return vec3(hash(p), hash(p + 31.7), hash(p + 71.3)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + 1.), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
`;

export const STARS = /* glsl */ `
vec3 starLayer(vec3 d, float cells, float keep, float size) {
  vec3 id = floor(d * cells), h = hash3(id);
  if (h.x > keep) return vec3(0.);
  vec3 c = normalize((id + .5 + (hash3(id + 5.) - .5) * .5) / cells);
  float r = length(d - c) / size, b = pow(h.y, 6.) * 5. + .16;
  return mix(vec3(.55, .72, 1.), vec3(1., .86, .66), step(.86, h.z)) * b * exp(-r * r);
}
vec3 stars(vec3 d) { return starLayer(d, 34., .10, .00085) * 1.6 + starLayer(d, 78., .07, .00058) * .8; }
`;
