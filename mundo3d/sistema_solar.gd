class_name SistemaSolar
extends Node3D
## Vista 3D de un sistema: estrella, mundos y cámara orbital.
## Arrastrar gira la vista, la rueda acerca y un clic elige un mundo.

signal mundo_elegido(indice: int)

const SOMBREADOR_ESTRELLA := preload("res://mundo3d/estrella.gdshader")
const SOMBREADOR_ESPACIO := preload("res://mundo3d/espacio.gdshader")
const DISTANCIA_MINIMA := 5.0
const DISTANCIA_MAXIMA := 42.0
const DISTANCIA_INICIAL := 22.0
const DISTANCIA_MUNDO := 9.0
## Píxeles que puede moverse el ratón sin que un clic cuente como arrastre.
const TOLERANCIA_CLIC := 6.0

## Hacia dónde se aparta el sistema para dejar sitio a un panel.
const IZQUIERDA := 0.26
const DERECHA := -0.34
const HUECO_TUTORIAL := 0.16

var lado := 0.0
var con_nombres := true

var _tiempo := 0.0
var _mundos: Array[Mundo] = []
var _orbitas: Array[MeshInstance3D] = []
var _elegido := -1
var _id_sistema := ""
var _camara := Camera3D.new()
var _foco := Vector3.ZERO
var _giro := 0.0
var _altura := 0.42
var _distancia := DISTANCIA_INICIAL
var _distancia_objetivo := DISTANCIA_INICIAL
## Distancia desde la que se ve el sistema entero.
var _distancia_general := DISTANCIA_INICIAL
var _pulsado := false
var _recorrido := 0.0
var _estrella := MeshInstance3D.new()
var _corona := MeshInstance3D.new()
var _luz := OmniLight3D.new()


func _ready() -> void:
	var cielo := Sky.new()
	var material := ShaderMaterial.new()
	material.shader = SOMBREADOR_ESPACIO
	cielo.sky_material = material
	cielo.radiance_size = Sky.RADIANCE_SIZE_32
	var ambiente := Environment.new()
	ambiente.background_mode = Environment.BG_SKY
	ambiente.sky = cielo
	ambiente.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	ambiente.ambient_light_color = Color("8fa3c8")
	ambiente.ambient_light_energy = 0.12
	ambiente.glow_enabled = true
	ambiente.glow_hdr_threshold = 0.95
	ambiente.glow_intensity = 0.6
	var entorno := WorldEnvironment.new()
	entorno.environment = ambiente
	add_child(entorno)

	var forma := SphereMesh.new()
	forma.radius = 1.7
	forma.height = 3.4
	_estrella.mesh = forma
	var brillo := ShaderMaterial.new()
	brillo.shader = SOMBREADOR_ESTRELLA
	_estrella.material_override = brillo
	add_child(_estrella)
	var halo := QuadMesh.new()
	halo.size = Vector2(13.0, 13.0)
	_corona.mesh = halo
	add_child(_corona)
	_luz.omni_range = 60.0
	_luz.omni_attenuation = 0.6
	_luz.light_energy = 2.5
	add_child(_luz)
	_camara.fov = 48.0
	add_child(_camara)
	_actualizar_camara(1.0)


## Muestra el sistema. Si es el mismo de antes, conserva la cámara.
func mostrar(sistema: Dictionary, elegido: int) -> void:
	for nodo: Node in _mundos + _orbitas:
		nodo.queue_free()
	_mundos.clear()
	_orbitas.clear()
	var color := Color(Datos.textos.color_estrellas[sistema.tipo])
	(_estrella.material_override as ShaderMaterial).set_shader_parameter("color", color)
	_corona.material_override = _material_corona(color)
	_luz.light_color = color
	for i in sistema.planetas.size():
		var p: Dictionary = sistema.planetas[i]
		var tono := Color(Datos.textos.color_estados[p.estado]) if p.estado else Color("8a7a4a")
		var opacidad := 0.55 if i == elegido else 0.35 if p.estado else 0.18
		var orbita := Mundo.anillo(p.orbitRadius - 0.018, p.orbitRadius + 0.018, tono, opacidad)
		add_child(orbita)
		_orbitas.append(orbita)
		var mundo := Mundo.new()
		mundo.preparar(p)
		mundo.elegido = i == elegido
		mundo.mover(_tiempo)
		add_child(mundo)
		_mundos.append(mundo)
	var ultima: float = sistema.planetas.reduce(func(m: float, p: Dictionary) -> float: return maxf(m, p.orbitRadius), 0.0)
	_distancia_general = clampf(ultima * 1.9, DISTANCIA_INICIAL, DISTANCIA_MAXIMA)
	if sistema.id != _id_sistema:
		_id_sistema = sistema.id
		_foco = Vector3.ZERO
		_distancia_objetivo = _distancia_general
	elif elegido != _elegido:
		_distancia_objetivo = DISTANCIA_MUNDO if elegido >= 0 else _distancia_general
	_elegido = elegido


func _process(delta: float) -> void:
	_tiempo += delta
	for mundo in _mundos:
		mundo.mover(_tiempo)
	_estrella.rotation.y = _tiempo * 0.08
	_actualizar_camara(1.0 - exp(-delta * 4.0))
	_colocar_nombres()


func _unhandled_input(evento: InputEvent) -> void:
	if evento is InputEventMouseButton:
		match evento.button_index:
			MOUSE_BUTTON_WHEEL_UP:
				_acercar(0.9)
			MOUSE_BUTTON_WHEEL_DOWN:
				_acercar(1.1)
			MOUSE_BUTTON_LEFT:
				if evento.pressed:
					_recorrido = 0.0
				elif _pulsado and _recorrido < TOLERANCIA_CLIC:
					var i := mundo_en(evento.position)
					if i >= 0:
						mundo_elegido.emit(i)
				_pulsado = evento.pressed
	elif evento is InputEventMouseMotion and _pulsado:
		_recorrido += evento.relative.length()
		if _recorrido >= TOLERANCIA_CLIC:
			_giro -= evento.relative.x * 0.006
			_altura = clampf(_altura + evento.relative.y * 0.005, 0.12, 1.3)


## Mundo que hay bajo un punto de la pantalla, o -1.
func mundo_en(punto: Vector2) -> int:
	var origen := _camara.project_ray_origin(punto)
	var direccion := _camara.project_ray_normal(punto)
	var mejor := -1
	var menor := INF
	for i in _mundos.size():
		var hacia := _mundos[i].global_position - origen
		var avance := hacia.dot(direccion)
		if avance < 0.0 or avance > menor:
			continue
		# Margen extra para poder acertar a los mundos lejanos.
		if (hacia - direccion * avance).length() < _mundos[i].radio + avance * 0.012:
			mejor = i
			menor = avance
	return mejor


func posicion_en_pantalla(indice: int) -> Vector2:
	return _camara.unproject_position(_mundos[indice].global_position)


## Reparte los nombres para que no se pisen: primero los mundos más cercanos.
func _colocar_nombres() -> void:
	var orden := _mundos.duplicate()
	orden.sort_custom(func(a: Mundo, b: Mundo) -> bool:
		return _camara.position.distance_squared_to(a.position) < _camara.position.distance_squared_to(b.position))
	var ocupados: Array[Rect2] = []
	for mundo: Mundo in orden:
		mundo.nombre.visible = false
		if not con_nombres or _camara.is_position_behind(mundo.position):
			continue
		for arriba: bool in [mundo.nombre_arriba, not mundo.nombre_arriba]:
			mundo.nombre_arriba = arriba
			var sitio := mundo.sitio_nombre(_camara)
			if not ocupados.any(sitio.intersects):
				ocupados.append(sitio)
				mundo.nombre.visible = true
				break


func _acercar(factor: float) -> void:
	_distancia_objetivo = clampf(_distancia_objetivo * factor, DISTANCIA_MINIMA, DISTANCIA_MAXIMA)


func _actualizar_camara(suavidad: float) -> void:
	var objetivo := _mundos[_elegido].position if _elegido >= 0 and _elegido < _mundos.size() else Vector3.ZERO
	_foco = _foco.lerp(objetivo, suavidad)
	_distancia = lerpf(_distancia, _distancia_objetivo, suavidad)
	var direccion := Vector3(sin(_giro) * cos(_altura), sin(_altura), cos(_giro) * cos(_altura))
	_camara.position = _foco + direccion * _distancia
	_camara.look_at(_foco)
	# La barra de abajo es más alta que la de arriba.
	_camara.v_offset = -_distancia * 0.03
	_camara.h_offset = lerpf(_camara.h_offset, _distancia * lado, suavidad)


static func _material_corona(color: Color) -> StandardMaterial3D:
	var degradado := Gradient.new()
	degradado.offsets = PackedFloat32Array([0.0, 0.26, 0.45, 1.0])
	degradado.colors = PackedColorArray([Color(color, 0.7), Color(color, 0.5), Color(color, 0.13), Color(color, 0.0)])
	var textura := GradientTexture2D.new()
	textura.gradient = degradado
	textura.fill = GradientTexture2D.FILL_RADIAL
	textura.fill_from = Vector2(0.5, 0.5)
	textura.fill_to = Vector2(1.0, 0.5)
	textura.width = 256
	textura.height = 256
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	material.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	material.albedo_texture = textura
	return material
