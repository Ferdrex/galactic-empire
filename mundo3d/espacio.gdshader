shader_type sky;
// Fondo de estrellas y nebulosa. La nebulosa la crea herramientas/texturas.py.

uniform vec3 tinte : source_color = vec3(0.10, 0.22, 0.26);
uniform sampler2D nebulosa : filter_linear, repeat_enable;

float azar3(vec3 p) {
	p = fract(p * 0.1031);
	p += dot(p, p.zyx + 31.32);
	return fract((p.x + p.y) * p.z);
}

float estrellas(vec3 direccion, float densidad, float umbral) {
	vec3 p = direccion * densidad;
	vec3 celda = floor(p);
	float a = azar3(celda + 7.3);
	vec3 centro = celda + 0.3 + 0.4 * vec3(azar3(celda + 1.1), azar3(celda + 2.7), azar3(celda + 5.9));
	return step(umbral, a) * smoothstep(0.16, 0.0, length(p - centro)) * (0.35 + 0.65 * azar3(celda + 9.4));
}

void sky() {
	vec2 sitio = vec2(atan(EYEDIR.x, -EYEDIR.z) / TAU + 0.5, acos(clamp(EYEDIR.y, -1.0, 1.0)) / PI);
	vec2 gas = textureLod(nebulosa, sitio, 0.0).rg;
	gas = gas * gas * (3.0 - 2.0 * gas);
	vec3 color = vec3(0.0025, 0.0025, 0.0055);
	color += tinte * gas.r * 0.35;
	color += vec3(0.30, 0.20, 0.07) * gas.g * 0.3;
	color += vec3(0.85, 0.9, 1.0) * estrellas(EYEDIR, 90.0, 0.965);
	color += vec3(1.0, 0.9, 0.75) * estrellas(EYEDIR, 45.0, 0.985);
	COLOR = color;
}
