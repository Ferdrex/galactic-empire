class_name Explosion
extends Node3D
## El final de un mundo: se agrieta, estalla y deja fragmentos. Se borra sola.

signal estallido

const DURACION := 2.8
## Segundos de grietas antes del estallido.
const GRIETAS := 0.7
const FRAGMENTOS := 90

var _mundo: Mundo
var _tiempo := 0.0
var _estallo := false
var _destello := MeshInstance3D.new()
var _fuego := ShaderMaterial.new()
var _roca: ShaderMaterial
var _onda: MeshInstance3D
var _restos := MultiMeshInstance3D.new()
var _rumbos: Array[Vector3] = []
var _ejes: Array[Vector3] = []


func _init(mundo: Mundo, luz: Color, desde: float) -> void:
	_tiempo = desde
	_mundo = mundo
	var piedra := StandardMaterial3D.new()
	piedra.albedo_color = Color("7a6352")
	piedra.roughness = 0.95
	piedra.emission_enabled = true
	piedra.emission = Color(1.0, 0.3, 0.06)
	var iluminacion := Iluminacion.de_sistema()
	iluminacion.color_estrella(luz)
	_roca = iluminacion.material(piedra)


func _process(delta: float) -> void:
	_tiempo += delta
	if is_instance_valid(_mundo):
		position = _mundo.position
	if _tiempo < GRIETAS:
		if is_instance_valid(_mundo):
			_mundo.agrietar(_tiempo / GRIETAS)
		return
	if not _estallo:
		_estallar()
	var t := _tiempo - GRIETAS
	var avance := t / (DURACION - GRIETAS)
	if avance >= 1.0:
		queue_free()
		return
	var apagado := 1.0 - avance
	_fuego.set_shader_parameter("fuerza", 5.0 * exp(-t * 2.6))
	_roca.set_shader_parameter("fuerza_emision", 1.6 * exp(-t * 2.2))
	_onda.scale = Vector3.ONE * (0.5 + t * 4.5)
	(_onda.mesh as ArrayMesh).surface_get_material(0).albedo_color.a = 0.7 * apagado * apagado
	for i in FRAGMENTOS:
		var giro := Basis(_ejes[i], t * (2.0 + i % 5))
		var tamano := (0.05 + 0.13 * fmod(i * 0.37, 1.0)) * minf(1.0, apagado * 3.0)
		_restos.multimesh.set_instance_transform(i, Transform3D(giro.scaled(Vector3.ONE * tamano), _rumbos[i] * (0.4 + t * 1.5)))


func _estallar() -> void:
	_estallo = true
	estallido.emit()
	var radio := 1.0
	if is_instance_valid(_mundo):
		radio = _mundo.radio
		_mundo.hide()
	scale = Vector3.ONE * radio
	_fuego.shader = SistemaSolar.SOMBREADOR_CORONA
	_fuego.set_shader_parameter("color", Color(1.0, 0.55, 0.22))
	_fuego.set_shader_parameter("disco", 0.06)
	var cuadro := QuadMesh.new()
	cuadro.size = Vector2.ONE * 13.0
	cuadro.material = _fuego
	_destello.mesh = cuadro
	_destello.extra_cull_margin = 13.0
	add_child(_destello)
	_onda = Mundo.anillo(0.975, 1.0, Color(1.0, 0.72, 0.45), 0.7)
	_onda.rotation = Vector3(0.35, 0.0, 0.2)
	add_child(_onda)
	_restos.multimesh = MultiMesh.new()
	_restos.multimesh.transform_format = MultiMesh.TRANSFORM_3D
	_restos.multimesh.mesh = Mundo.roca(_roca)
	_restos.multimesh.instance_count = FRAGMENTOS
	for i in FRAGMENTOS:
		var rumbo := Vector3(randfn(0, 1), randfn(0, 0.6), randfn(0, 1)).normalized()
		_rumbos.append(rumbo * randf_range(0.35, 1.5))
		_ejes.append(Vector3(randf() - 0.5, randf() - 0.5, randf() + 0.1).normalized())
	add_child(_restos)
