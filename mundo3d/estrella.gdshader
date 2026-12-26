shader_type spatial;
render_mode unshaded;

#include "ruido.gdshaderinc"

uniform vec3 color : source_color;

varying vec3 local;

void vertex() {
	local = VERTEX;
}

void fragment() {
	float grande = ruido(local * 3.2 + vec3(TIME * 0.12, 0.0, TIME * 0.08));
	float fino = ruido(local * 7.0 - vec3(TIME * 0.2));
	float borde = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.4);
	ALBEDO = mix(color * (0.8 + grande * 0.5), vec3(1.0, 0.94, 0.8), fino * 0.4) * 1.25 + color * borde * 0.5;
}
