shader_type canvas_item;
// Túnel de estrellas del salto hiperlumínico. «avance» va de 0 a 1.

uniform float avance = 0.0;

float azar(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void fragment() {
	vec2 p = UV - 0.5;
	p.x *= fwidth(UV.y) / fwidth(UV.x);
	float distancia = length(p);
	float angulo = atan(p.y, p.x) / TAU + 0.5;
	float velocidad = avance * avance * 5.0;
	vec3 luz = vec3(0.0);
	for (int i = 0; i < 3; i++) {
		float rayos = 90.0 + float(i) * 70.0;
		float rayo = floor(angulo * rayos);
		float suerte = azar(vec2(rayo, float(i)));
		// Cada rayo es una estrella que se acerca y se estira.
		float fase = fract(0.12 / max(distancia, 0.02) * 0.5 + suerte * 7.0 + velocidad * (0.6 + suerte));
		float estela = smoothstep(1.0 - 0.15 - avance * 0.6, 0.97, fase) * smoothstep(1.0, 0.95, fase);
		float ancho = smoothstep(0.5, 0.1, abs(fract(angulo * rayos) - 0.5));
		vec3 tono = mix(vec3(0.45, 0.75, 1.0), vec3(1.0, 0.88, 0.6), azar(vec2(rayo, 9.0 + float(i))));
		luz += tono * estela * ancho * mix(1.0, suerte, 0.6) * step(0.45, suerte) * smoothstep(0.02, 0.35, distancia);
	}
	float centro = smoothstep(0.5, 0.0, distancia) * smoothstep(0.35, 0.8, avance);
	// El centro queda oscuro para que se lea el rótulo.
	COLOR = vec4(COLOR.rgb + luz * 0.85 + vec3(0.12, 0.25, 0.38) * centro, COLOR.a);
}
