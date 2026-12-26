shader_type spatial;
render_mode unshaded;
// Superficie de una estrella: granos, filamentos y manchas, más oscura hacia el borde.

#include "ruido.gdshaderinc"

uniform vec3 color : source_color;

varying vec3 local;

void vertex() {
	local = VERTEX;
}

void fragment() {
	vec3 deriva = vec3(TIME * 0.05, TIME * 0.02, -TIME * 0.04);
	float torcido = nubes(local * 1.6 + deriva);
	float granos = nubes(local * 5.0 + torcido * 2.4 - deriva);
	float filamentos = 1.0 - abs(nubes(local * 2.6 + torcido * 1.8 + deriva) * 2.0 - 1.0);
	float manchas = smoothstep(0.66, 0.78, nubes(local * 1.9 + 11.0 + deriva * 0.3));
	float frente = clamp(dot(NORMAL, VIEW), 0.0, 1.0);

	vec3 caliente = mix(color, vec3(1.0, 0.97, 0.9), 0.55);
	vec3 frio = color * color * 0.55;
	float calor = clamp(granos * 0.9 + pow(filamentos, 6.0) * 0.45 - manchas * 0.55, 0.0, 1.0);
	vec3 superficie = mix(frio, caliente, smoothstep(0.18, 0.85, calor));
	// Oscurecimiento del limbo, con un borde encendido que se funde con la corona.
	superficie *= mix(0.62, 1.12, pow(frente, 0.55));
	ALBEDO = superficie + color * pow(1.0 - frente, 3.0) * 0.55;
}
