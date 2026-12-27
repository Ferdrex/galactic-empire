shader_type spatial;
render_mode unshaded, cull_disabled;
// Luz de naves, soldados, lunas, rocas y suelos. Los materiales con luces de Godot tardan
// unos diez segundos en prepararse en algunas gráficas integradas, y detienen el juego
// mientras tanto; este, con las dos luces de la escena ya incluidas, tarda menos de uno.

uniform vec4 color : source_color = vec4(1.0);
uniform sampler2D textura_color : source_color, hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D textura_normal : hint_normal, filter_linear_mipmap, repeat_enable;
// Verde: aspereza. Azul: metal.
uniform sampler2D textura_superficie : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D textura_emision : source_color, hint_default_white, filter_linear_mipmap, repeat_enable;
uniform vec3 emision : source_color = vec3(0.0);
uniform float fuerza_emision = 1.0;
uniform float metal = 0.0;
uniform float aspereza = 1.0;
uniform float escala = 1.0;

// En un sistema, la luz principal es la estrella, en el origen; en un escenario viene de lejos.
uniform bool con_estrella = false;
uniform vec3 direccion_principal = vec3(0.0, 1.0, 0.0);
uniform vec3 luz_principal = vec3(1.0);
uniform vec3 direccion_contraluz = vec3(0.0, 1.0, 0.0);
uniform vec3 contraluz = vec3(0.0);
uniform vec3 ambiente = vec3(0.1);

varying vec3 lugar;

void vertex() {
	UV *= escala;
	lugar = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

vec3 iluminar(vec3 n, vec3 v, vec3 l, vec3 difuso, vec3 reflejo, float rugoso) {
	float nl = max(dot(n, l), 0.0);
	vec3 h = normalize(l + v);
	float nh = max(dot(n, h), 0.0);
	float a = rugoso * rugoso;
	float d = nh * nh * (a * a - 1.0) + 1.0;
	float brillo = a * a / max(d * d * (4.0 * max(dot(l, h), 0.1) * (a + 0.5)), 0.0001);
	return (difuso + reflejo * min(brillo, 12.0)) * nl;
}

void fragment() {
	vec3 base = color.rgb * texture(textura_color, UV).rgb;
	vec3 superficie = texture(textura_superficie, UV).rgb;
	float metalico = metal * superficie.b;
	float rugoso = clamp(aspereza * superficie.g, 0.08, 1.0);
	vec3 relieve = texture(textura_normal, UV).xyz * 2.0 - 1.0;
	relieve.z = sqrt(max(1.0 - dot(relieve.xy, relieve.xy), 0.0));
	vec3 normal = NORMAL * relieve.z;
	// Las mallas sin tangentes tampoco tienen relieve.
	if (dot(TANGENT, TANGENT) > 0.5) {
		normal += TANGENT * relieve.x + BINORMAL * relieve.y;
	}
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(normal, 0.0)).xyz);
	vec3 v = normalize(CAMERA_POSITION_WORLD - lugar);
	vec3 difuso = base * (1.0 - metalico);
	vec3 reflejo = mix(vec3(0.04), base, metalico);

	vec3 l = direccion_principal;
	vec3 fuerza = luz_principal;
	if (con_estrella) {
		float distancia = length(lugar);
		l = -lugar / max(distancia, 0.001);
		fuerza *= pow(max(distancia, 1.0), -0.6);
	}
	ALBEDO = iluminar(n, v, l, difuso, reflejo, rugoso) * fuerza
		+ iluminar(n, v, direccion_contraluz, difuso, reflejo, rugoso) * contraluz
		+ ambiente * (difuso + reflejo * 0.7)
		+ emision * texture(textura_emision, UV).rgb * fuerza_emision;
}
