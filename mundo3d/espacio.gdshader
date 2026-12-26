shader_type sky;
// Fondo de estrellas y nebulosa. No usa TIME para que se calcule una sola vez.

#include "ruido.gdshaderinc"

uniform vec3 tinte : source_color = vec3(0.10, 0.22, 0.26);

float estrellas(vec3 direccion, float densidad, float umbral) {
	vec3 p = direccion * densidad;
	vec3 celda = floor(p);
	float a = azar3(celda + 7.3);
	vec3 centro = celda + 0.3 + 0.4 * vec3(azar3(celda + 1.1), azar3(celda + 2.7), azar3(celda + 5.9));
	return step(umbral, a) * smoothstep(0.16, 0.0, length(p - centro)) * (0.35 + 0.65 * azar3(celda + 9.4));
}

void sky() {
	float n = nubes(EYEDIR * 2.4);
	vec3 color = vec3(0.0025, 0.0025, 0.0055);
	color += tinte * smoothstep(0.42, 0.85, n) * 0.35;
	color += vec3(0.30, 0.20, 0.07) * smoothstep(0.52, 0.9, nubes(EYEDIR * 1.7 + 4.0)) * 0.3;
	color += vec3(0.85, 0.9, 1.0) * estrellas(EYEDIR, 90.0, 0.965);
	color += vec3(1.0, 0.9, 0.75) * estrellas(EYEDIR, 45.0, 0.985);
	COLOR = color;
}
