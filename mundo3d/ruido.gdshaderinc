// Ruido de valor compartido por mundos y estrellas. La tabla la crea herramientas/texturas.py.

global uniform sampler3D tabla_ruido : filter_linear, repeat_enable;

// La tarjeta gráfica mezcla los ocho vecinos en una sola lectura de la textura.
float ruido(vec3 x) {
	vec3 i = floor(x);
	vec3 f = x - i;
	f = f * f * (3.0 - 2.0 * f);
	return textureLod(tabla_ruido, (i + f + 0.5) / 64.0, 0.0).r;
}

float nubes(vec3 p) {
	float v = 0.0;
	float a = 0.5;
	for (int i = 0; i < 5; i++) {
		v += a * ruido(p);
		p *= 2.03;
		a *= 0.5;
	}
	return v;
}
