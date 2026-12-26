shader_type spatial;
render_mode unshaded;
// Superficie de los mundos, adaptada de src/components/game/canvas/shaders.ts.
// La luz sale siempre de la estrella, situada en el origen.

#include "ruido.gdshaderinc"

const int OCEANICO = 0;
const int DESERTICO = 1;
const int HELADO = 2;
const int VOLCANICO = 3;
const int SELVATICO = 4;
const int GASEOSO = 5;
const int CRISTALINO = 6;

uniform int tipo = 0;
uniform vec3 colores[5] : source_color;
uniform float semilla = 0.0;
uniform bool habitado = false;
uniform bool aliado = false;
uniform bool invadido = false;
uniform bool destruido = false;

varying vec3 local;
varying vec3 normal_mundo;
varying vec3 lugar;

void vertex() {
	local = VERTEX;
	normal_mundo = normalize(MODEL_NORMAL_MATRIX * NORMAL);
	lugar = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec3 desfase = vec3(semilla * 3.1);
	vec3 p = local * 2.4;
	float h = nubes(p * (tipo == SELVATICO ? 3.4 : 1.0) + desfase);

	if (tipo == DESERTICO) {
		vec3 q = vec3(p.x * 0.35, p.y, p.z * 0.35);
		h = mix(h, sin(q.x * 7.0 + nubes(q * 1.4 + desfase) * 3.2) * 0.5 + 0.5, 0.55);
	} else if (tipo == GASEOSO) {
		vec3 q = p + vec3(TIME * 0.03, 0.0, 0.0) + desfase;
		float bandas = sin(local.y * 12.0 + nubes(q) * 4.0);
		float finas = sin(local.y * 27.0 - TIME * 0.07 + nubes(q * 1.8 + 5.0) * 3.0);
		h = mix(h, mix(bandas, finas, 0.35) * 0.5 + 0.5, 0.7);
	} else if (tipo == CRISTALINO) {
		h = floor(h * 7.0) / 7.0;
	}

	float corte = tipo == CRISTALINO ? 0.001 : 1.0;
	vec3 color = colores[0];
	color = mix(color, colores[1], smoothstep(0.28, 0.28 + 0.12 * corte, h));
	color = mix(color, colores[2], smoothstep(0.42, 0.42 + 0.13 * corte, h));
	color = mix(color, colores[3], smoothstep(0.58, 0.58 + 0.14 * corte, h));
	color = mix(color, colores[4], smoothstep(0.80, 0.80 + 0.12 * corte, h));

	if (tipo == HELADO || tipo == OCEANICO) {
		color = mix(color, vec3(0.85, 0.92, 1.0), smoothstep(0.72, 0.92, abs(local.y) + h * 0.12));
	}
	if (tipo == HELADO) {
		float grieta = abs(nubes(p * 4.2 + desfase) - 0.5);
		color = mix(color, vec3(0.3, 0.55, 0.8), smoothstep(0.035, 0.0, grieta) * 0.6);
	}

	vec3 n = normalize(normal_mundo);
	float luz = clamp(dot(n, normalize(-lugar)), 0.0, 1.0);
	float noche = 1.0 - smoothstep(0.0, 0.25, luz);
	vec3 brillo = vec3(0.0);

	if (habitado) {
		float ciudades = smoothstep(aliado ? 0.72 : 0.78, 0.95, ruido(local * 30.0 + desfase))
			* smoothstep(0.45, 0.6, nubes(local * 3.0 + desfase));
		brillo += vec3(1.0, 0.72, 0.32) * ciudades * noche * (aliado ? 0.95 : 0.7);
	}
	if (tipo == VOLCANICO) {
		float lava = smoothstep(0.045, 0.0, abs(nubes(p * 3.1 + desfase + vec3(TIME * 0.02, 0.0, 0.0)) - 0.5));
		brillo += vec3(1.0, 0.26, 0.03) * lava * 0.8;
	}
	if (invadido) {
		float cicatriz = smoothstep(0.6, 0.66, nubes(p * 2.0 + desfase + 31.0));
		color = mix(color, vec3(0.03, 0.02, 0.02), cicatriz * 0.8);
		brillo += vec3(1.0, 0.2, 0.03) * cicatriz * pow(sin(TIME * 1.3 + semilla) * 0.5 + 0.5, 3.0) * 0.3;
	}
	if (destruido) {
		color = mix(vec3(0.02), vec3(0.16, 0.03, 0.01), step(0.55, nubes(local * 8.0)));
		brillo = vec3(0.0);
	}

	float borde = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0);
	ALBEDO = color * (luz * 1.15 + 0.05) + color * borde * (0.08 + luz * 0.4) + brillo;
}
