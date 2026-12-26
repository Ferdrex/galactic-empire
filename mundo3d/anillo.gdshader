shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;
// Aro de polvo y hielo de un mundo, con la sombra que este le hace.

#include "ruido.gdshaderinc"

uniform vec3 color : source_color;
uniform float interior = 1.45;
uniform float exterior = 2.1;
uniform float semilla = 0.0;

varying float distancia;
varying vec3 lugar;
varying vec3 centro;
varying float radio;

void vertex() {
	distancia = length(VERTEX.xz);
	lugar = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	centro = MODEL_MATRIX[3].xyz;
	radio = length(MODEL_MATRIX[0].xyz);
}

void fragment() {
	float r = (distancia - interior) / (exterior - interior);
	float bandas = ruido(vec3(r * 34.0, semilla, 0.0)) * 0.6 + ruido(vec3(r * 9.0, semilla, 5.0)) * 0.7;
	float hueco = smoothstep(0.0, 0.03, abs(r - 0.64));
	float borde = smoothstep(0.0, 0.08, r) * smoothstep(1.0, 0.9, r);
	// La estrella está en el origen: hay sombra si el mundo queda en medio.
	vec3 rayo = normalize(-lugar);
	vec3 hacia = centro - lugar;
	float avance = dot(hacia, rayo);
	float sombra = smoothstep(radio * 0.96, radio * 1.04, length(hacia - rayo * avance));
	sombra = avance > 0.0 ? sombra : 1.0;
	ALBEDO = color * (0.55 + bandas * 0.6) * (0.06 + 0.94 * sombra);
	ALPHA = clamp(bandas * bandas, 0.0, 1.0) * hueco * borde * 0.75;
}
