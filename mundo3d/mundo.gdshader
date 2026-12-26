shader_type spatial;
render_mode unshaded;
// Superficie de los mundos según su tipo y su estado.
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
uniform float fractura = 0.0;
uniform vec3 luz_estrella : source_color = vec3(1.0);

// Nubes, brillo del agua o del hielo y altura del relieve de cada tipo.
const float NUBLADO[7] = float[](0.95, 0.25, 0.45, 0.0, 0.7, 0.0, 0.0);
const float PULIDO[7] = float[](1.0, 0.0, 0.35, 0.0, 0.0, 0.0, 0.8);
const float RELIEVE[7] = float[](0.10, 0.14, 0.12, 0.20, 0.12, 0.0, 0.0);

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
	vec3 hacia_estrella = normalize(-lugar);
	vec3 hacia_camara = normalize(CAMERA_POSITION_WORLD - lugar);
	float agua = tipo == OCEANICO ? 1.0 - smoothstep(0.50, 0.56, h) : 1.0;

	// Relieve: inclina la normal según cómo cambia la altura entre píxeles vecinos.
	vec3 dx = dFdx(lugar);
	vec3 dy = dFdy(lugar);
	vec3 ex = cross(dy, n);
	vec3 ey = cross(n, dx);
	float area = dot(dx, ex);
	float altura = RELIEVE[tipo] * (tipo == OCEANICO ? 1.0 - agua : 1.0);
	vec3 pendiente = sign(area) * (dFdx(h) * ex + dFdy(h) * ey) * altura * 2.6;
	vec3 rugosa = normalize(max(abs(area), 1e-9) * n - pendiente);
	rugosa = normalize(mix(n, rugosa, 0.75));

	float sol = dot(n, hacia_estrella);
	float luz = clamp(dot(rugosa, hacia_estrella), 0.0, 1.0) * smoothstep(-0.05, 0.15, sol);
	float noche = 1.0 - smoothstep(0.0, 0.25, sol);

	float nublado = NUBLADO[tipo] * (destruido ? 0.0 : 1.0);
	float capa = 0.0;
	if (nublado > 0.0) {
		vec3 q = local * vec3(2.2, 3.4, 2.2) + desfase + vec3(TIME * 0.012, 0.0, TIME * 0.008);
		capa = smoothstep(0.50, 0.74, nubes(q + nubes(q * 1.3) * 0.9)) * nublado;
		color = mix(color, vec3(0.92, 0.94, 0.97), capa);
		luz = mix(luz, clamp(sol, 0.0, 1.0), capa);
	}
	// Al amanecer y al anochecer la luz atraviesa más aire y enrojece.
	vec3 tono_luz = mix(vec3(1.0), luz_estrella, 0.3);
	if (tipo != CRISTALINO && !destruido) {
		tono_luz *= mix(vec3(1.0, 0.5, 0.28), vec3(1.0), smoothstep(0.0, 0.32, sol));
	}
	float reflejo = pow(clamp(dot(n, normalize(hacia_estrella + hacia_camara)), 0.0, 1.0), 70.0)
		* PULIDO[tipo] * agua * (1.0 - capa) * (destruido ? 0.0 : 1.0) * smoothstep(0.0, 0.1, sol);
	vec3 brillo = vec3(0.0);

	if (habitado) {
		float ciudades = smoothstep(aliado ? 0.72 : 0.78, 0.95, ruido(local * 30.0 + desfase))
			* smoothstep(0.45, 0.6, nubes(local * 3.0 + desfase));
		brillo += vec3(1.0, 0.72, 0.32) * ciudades * noche * (1.0 - capa * 0.7) * (aliado ? 0.95 : 0.7);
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
	if (fractura > 0.0) {
		float red = abs(nubes(local * 3.4 + desfase + 60.0) - 0.5);
		float grieta = smoothstep(0.10 * fractura, 0.0, red);
		brillo += mix(vec3(1.0, 0.3, 0.04), vec3(1.0, 0.85, 0.5), fractura) * (grieta * 1.6 + fractura * fractura * 0.5);
	}
	ALBEDO = color * tono_luz * (luz * 1.2 + vec3(0.045, 0.055, 0.08)) + color * borde * (0.05 + luz * 0.4)
		+ luz_estrella * reflejo * 0.9 + brillo;
}
