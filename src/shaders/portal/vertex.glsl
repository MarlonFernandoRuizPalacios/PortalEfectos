uniform float uTime;
uniform float uDistortAmp;   // 0.0–0.08 recomendado

varying vec2 vUv;
varying float vRadius;

void main() {
    vUv = uv;
    vRadius = distance(uv, vec2(0.5));

    // Distorsión sutil de vértices (opcional)
    vec3 pos = position;
    float wobble =
        sin((pos.x + pos.y) * 4.0 + uTime * 2.0) * 0.02 +
        cos((pos.y + pos.z) * 3.0 - uTime * 1.5) * 0.02;
    pos += normal * wobble * uDistortAmp;

    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos, 1.0);
}
