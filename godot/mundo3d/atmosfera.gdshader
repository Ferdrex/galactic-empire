shader_type spatial;
render_mode unshaded, blend_add, cull_front, depth_draw_never;
// Halo de un mundo. Se dibuja la cara interior de una esfera algo mayor.

uniform vec3 color : source_color;

varying vec3 lugar;
varying vec3 normal_mundo;

void vertex() {
	lugar = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	normal_mundo = normalize(MODEL_NORMAL_MATRIX * NORMAL);
}

void fragment() {
	float frente = abs(dot(NORMAL, VIEW));
	float luz = clamp(dot(normalize(normal_mundo), normalize(-lugar)) + 0.35, 0.0, 1.0);
	ALBEDO = color * smoothstep(0.0, 0.55, frente) * (0.15 + luz * 0.85);
	ALPHA = 0.6;
}
