shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled;
// Corona de una estrella: un halo con rayos que se mueven despacio. Mira siempre a la cámara.

#include "ruido.gdshaderinc"

uniform vec3 color : source_color;
// Radio de la estrella dentro del cuadro, de 0 a 1.
uniform float disco = 0.26;
uniform float fuerza = 1.0;

void vertex() {
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]);
}

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float distancia = length(p);
	vec2 rumbo = p / max(distancia, 0.001);
	float rayos = ruido(vec3(rumbo * 3.0, TIME * 0.06)) * 0.6 + ruido(vec3(rumbo * 9.0, TIME * 0.1 + 7.0)) * 0.4;
	float fuera = max(distancia - disco, 0.0) / (1.0 - disco);
	float halo = exp(-fuera * 9.0) * 0.55 + exp(-fuera * (3.2 + rayos * 5.0)) * 0.28 * (0.4 + rayos);
	ALBEDO = mix(color, vec3(1.0), 0.35 * exp(-fuera * 14.0)) * halo * smoothstep(1.0, 0.7, distancia) * fuerza;
}
