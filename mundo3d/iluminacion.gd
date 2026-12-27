class_name Iluminacion
extends RefCounted
## Las luces de una escena, metidas en los materiales de lo que hay en ella.
## Ver iluminado.gdshader.

const SOMBREADOR := preload("res://mundo3d/iluminado.gdshader")
const AMBIENTE := Color("cfd8ee")
const LUZ_PRINCIPAL := Color("fff2da")
const DESDE := Vector3(3, 6, 5)
const DESDE_ATRAS := Vector3(-4, 3, -4)

var _luces := {}
## Del material original al que lleva las luces. Los iguales se comparten.
var _materiales := {}


static func de_sistema() -> Iluminacion:
	var luz := Iluminacion.new()
	luz._luces = {"con_estrella": true, "ambiente": _lineal(Color("8fa3c8"), 0.12)}
	return luz


static func de_escenario(contraluz: Color) -> Iluminacion:
	var luz := Iluminacion.new()
	luz._luces = {
		"direccion_principal": DESDE.normalized(),
		"luz_principal": _lineal(LUZ_PRINCIPAL, 1.5),
		"direccion_contraluz": DESDE_ATRAS.normalized(),
		"contraluz": _lineal(contraluz, 0.8),
		"ambiente": _lineal(AMBIENTE, 0.45),
	}
	return luz


func color_estrella(color: Color) -> void:
	_luces.luz_principal = _lineal(color, 2.5)
	for material: ShaderMaterial in _materiales.values():
		material.set_shader_parameter("luz_principal", _luces.luz_principal)


## Cambia los materiales con luces de un nodo y de todo lo que contiene.
func aplicar(nodo: Node) -> void:
	if nodo is MeshInstance3D and nodo.mesh:
		var malla := nodo as MeshInstance3D
		for i in malla.mesh.get_surface_count():
			var original := malla.get_active_material(i) as BaseMaterial3D
			if original and original.shading_mode != BaseMaterial3D.SHADING_MODE_UNSHADED:
				malla.set_surface_override_material(i, material(original))
	for hijo in nodo.get_children():
		aplicar(hijo)


func material(original: BaseMaterial3D) -> ShaderMaterial:
	if original in _materiales:
		return _materiales[original]
	var nuevo := ShaderMaterial.new()
	nuevo.shader = SOMBREADOR
	nuevo.set_shader_parameter("color", original.albedo_color)
	nuevo.set_shader_parameter("metal", original.metallic)
	nuevo.set_shader_parameter("aspereza", original.roughness)
	nuevo.set_shader_parameter("escala", original.uv1_scale.x)
	if original.albedo_texture:
		nuevo.set_shader_parameter("textura_color", original.albedo_texture)
	if original.normal_enabled and original.normal_texture:
		nuevo.set_shader_parameter("textura_normal", original.normal_texture)
	if original.roughness_texture:
		nuevo.set_shader_parameter("textura_superficie", original.roughness_texture)
	if original.emission_enabled:
		var tono := original.emission
		if original.emission_texture:
			nuevo.set_shader_parameter("textura_emision", original.emission_texture)
			# Con el operador de suma, un color negro deja ver la textura tal cual.
			if original.emission_operator == BaseMaterial3D.EMISSION_OP_ADD:
				tono = Color.WHITE
		nuevo.set_shader_parameter("emision", tono)
		nuevo.set_shader_parameter("fuerza_emision", original.emission_energy_multiplier)
	for clave: String in _luces:
		nuevo.set_shader_parameter(clave, _luces[clave])
	_materiales[original] = nuevo
	return nuevo


static func _lineal(color: Color, fuerza: float) -> Vector3:
	var c := color.srgb_to_linear()
	return Vector3(c.r, c.g, c.b) * fuerza
