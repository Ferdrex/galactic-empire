class_name SistemaSolar
extends Node3D
## Vista 3D de un sistema: estrella, mundos y cámara orbital.
## Arrastrar gira la vista, la rueda acerca y un clic elige un mundo.

signal mundo_elegido(indice: int)

const SOMBREADOR_ESTRELLA := preload("res://mundo3d/estrella.gdshader")
const SOMBREADOR_CORONA := preload("res://mundo3d/corona.gdshader")
const SOMBREADOR_ESPACIO := preload("res://mundo3d/espacio.gdshader")
const NEBULOSA := preload("res://assets/texturas/nebulosa.png")
const DISTANCIA_MINIMA := 5.0
const DISTANCIA_MAXIMA := 42.0
const DISTANCIA_INICIAL := 22.0
const DISTANCIA_MUNDO := 9.0
const ANGULO_MUNDO := 0.75
const RADIO_ESTRELLA := 1.7
const TAMANO_CORONA := 15.0
const ASTEROIDES := 260
## Píxeles que puede moverse el ratón sin que un clic cuente como arrastre.
const TOLERANCIA_CLIC := 6.0

## Hacia dónde se aparta el sistema para dejar sitio a un panel.
const IZQUIERDA := 0.26
const DERECHA := -0.34
const HUECO_TUTORIAL := 0.16
## En un celular, más alargado, la ficha está a la derecha y los botones a la izquierda.
const CON_FICHA_MOVIL := 0.3
const SIN_FICHA_MOVIL := -0.1

var lado := 0.0
var con_nombres := true

var _tiempo := 0.0
var _mundos: Array[Mundo] = []
## Resumen de los datos con los que se hizo cada mundo.
var _huellas: Array[int] = []
var _orbitas: Array[MeshInstance3D] = []
var _elegido := -1
var _id_sistema := ""
var _camara := Camera3D.new()
var _foco := Vector3.ZERO
var _giro := 0.0
var _altura := 0.42
## Giro hacia el que va la cámara al elegir un mundo; NAN si manda el jugador.
var _giro_objetivo := NAN
var _distancia := DISTANCIA_INICIAL
var _distancia_objetivo := DISTANCIA_INICIAL
## Distancia desde la que se ve el sistema entero.
var _distancia_general := DISTANCIA_INICIAL
var _pulsado := false
var _recorrido := 0.0
## Dedos sobre la vista, con su posición.
var _dedos := {}
var _estrella := MeshInstance3D.new()
var _corona := MeshInstance3D.new()
var _color := Color.WHITE
var _iluminacion := Iluminacion.de_sistema()
var _piedra := StandardMaterial3D.new()
var _cinturon: MultiMeshInstance3D
var _temblor := 0.0
var _ambiente := Environment.new()


func _ready() -> void:
	var cielo := Sky.new()
	var material := ShaderMaterial.new()
	material.shader = SOMBREADOR_ESPACIO
	material.set_shader_parameter("nebulosa", NEBULOSA)
	cielo.sky_material = material
	cielo.radiance_size = Sky.RADIANCE_SIZE_32
	_ambiente.background_mode = Environment.BG_SKY
	_ambiente.sky = cielo
	_ambiente.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	_ambiente.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	_ambiente.glow_hdr_threshold = 0.95
	_ambiente.glow_intensity = 0.6
	var entorno := WorldEnvironment.new()
	entorno.environment = _ambiente
	add_child(entorno)

	var forma := SphereMesh.new()
	forma.radius = RADIO_ESTRELLA
	forma.height = RADIO_ESTRELLA * 2.0
	_estrella.mesh = forma
	var brillo := ShaderMaterial.new()
	brillo.shader = SOMBREADOR_ESTRELLA
	_estrella.material_override = brillo
	add_child(_estrella)
	var halo := QuadMesh.new()
	halo.size = Vector2.ONE * TAMANO_CORONA
	_corona.mesh = halo
	var resplandor := ShaderMaterial.new()
	resplandor.shader = SOMBREADOR_CORONA
	resplandor.set_shader_parameter("disco", RADIO_ESTRELLA * 2.0 / TAMANO_CORONA)
	_corona.material_override = resplandor
	# El sombreador la gira hacia la cámara: que no se descarte vista de canto.
	_corona.extra_cull_margin = TAMANO_CORONA
	add_child(_corona)
	_piedra.albedo_color = Color("8d8274")
	_piedra.roughness = 1.0
	_camara.fov = 48.0
	add_child(_camara)
	_actualizar_camara(1.0)


## Muestra el sistema. Si es el mismo de antes, conserva la cámara.
func mostrar(sistema: Dictionary, elegido: int) -> void:
	for orbita in _orbitas:
		orbita.queue_free()
	_orbitas.clear()
	# Los mundos que siguen igual se conservan: rehacerlos en cada orden detenía el juego.
	var anteriores := _mundos
	var huellas_anteriores := _huellas
	_mundos = []
	_huellas = []
	var color := Color(Datos.textos.color_estrellas[sistema.tipo])
	(_estrella.material_override as ShaderMaterial).set_shader_parameter("color", color)
	(_corona.material_override as ShaderMaterial).set_shader_parameter("color", color)
	_color = color
	_iluminacion.color_estrella(color)
	for i in sistema.planetas.size():
		var p: Dictionary = sistema.planetas[i]
		var tono := Color(Datos.textos.color_estados[p.estado]) if p.estado else Color("8a7a4a")
		var opacidad := 0.55 if i == elegido else 0.35 if p.estado else 0.18
		var orbita := Mundo.anillo(p.orbitRadius - 0.018, p.orbitRadius + 0.018, tono, opacidad)
		add_child(orbita)
		_orbitas.append(orbita)
		var huella := p.hash()
		var mundo: Mundo
		if sistema.id == _id_sistema and i < anteriores.size() and huellas_anteriores[i] == huella:
			mundo = anteriores[i]
			anteriores[i] = null
			mundo.datos = p
			mundo.show()
		else:
			mundo = Mundo.new()
			mundo.preparar(p)
			mundo.iluminar(color)
			_iluminacion.aplicar(mundo)
			add_child(mundo)
		mundo.elegido = i == elegido
		mundo.mover(_tiempo)
		_mundos.append(mundo)
		_huellas.append(huella)
	for mundo in anteriores:
		if mundo:
			mundo.queue_free()
	var ultima: float = sistema.planetas.reduce(func(m: float, p: Dictionary) -> float: return maxf(m, p.orbitRadius), 0.0)
	_distancia_general = clampf(ultima * 1.9, DISTANCIA_INICIAL, DISTANCIA_MAXIMA)
	if sistema.id != _id_sistema:
		_id_sistema = sistema.id
		_foco = Vector3.ZERO
		_distancia_objetivo = _distancia_general
		if not Ajustes.valores.menos_movimiento:
			# La cámara llega desde más lejos.
			_distancia = _distancia_general * 1.5
		_crear_cinturon(ultima + 2.6)
	elif elegido != _elegido:
		_distancia_objetivo = DISTANCIA_MUNDO if elegido >= 0 else _distancia_general
		if elegido >= 0:
			# De lado a la estrella: el mundo queda iluminado y nada lo tapa.
			var sitio := _mundos[elegido].position
			_giro_objetivo = atan2(-sitio.x, -sitio.z) + ANGULO_MUNDO
	_elegido = elegido


## Coloca un objeto donde la cámara lo ve, para que se dibuje durante la carga.
func enfocar_para_cargar(nodo: Node3D) -> void:
	nodo.position = _camara.position - _camara.basis.z * 8.0


func _process(delta: float) -> void:
	_tiempo += delta
	_ambiente.glow_enabled = not Ajustes.valores.graficos_ligeros
	for mundo in _mundos:
		mundo.mover(_tiempo)
	_estrella.rotation.y = _tiempo * 0.08
	if _cinturon:
		_cinturon.rotation.y = _tiempo * 0.012
	_temblor = maxf(_temblor - delta * 0.6, 0.0)
	_actualizar_camara(1.0 - exp(-delta * 4.0))
	_colocar_nombres()


## Un dedo que se levanta sobre un botón no llega a _unhandled_input.
func _input(evento: InputEvent) -> void:
	if evento is InputEventScreenTouch and not evento.pressed:
		_dedos.erase(evento.index)


func _unhandled_input(evento: InputEvent) -> void:
	if evento is InputEventScreenTouch or evento is InputEventScreenDrag:
		_tocar(evento)
	elif _dedos.size() > 1:
		# Con dos dedos se acerca la vista: el primero no debe girarla además.
		return
	elif evento is InputEventMouseButton:
		match evento.button_index:
			MOUSE_BUTTON_WHEEL_UP:
				_acercar(0.9)
			MOUSE_BUTTON_WHEEL_DOWN:
				_acercar(1.1)
			MOUSE_BUTTON_LEFT:
				if evento.pressed:
					_recorrido = 0.0
				elif _pulsado and _recorrido < _tolerancia():
					var i := mundo_en(evento.position)
					if i >= 0:
						mundo_elegido.emit(i)
				_pulsado = evento.pressed
	elif evento is InputEventMouseMotion and _pulsado:
		_recorrido += evento.relative.length()
		if _recorrido >= _tolerancia():
			_giro_objetivo = NAN
			_giro -= evento.relative.x * 0.006
			_altura = clampf(_altura + evento.relative.y * 0.005, 0.12, 1.3)


## Separar o juntar dos dedos acerca o aleja la vista.
func _tocar(evento: InputEvent) -> void:
	if evento is InputEventScreenTouch:
		if evento.pressed:
			_dedos[evento.index] = evento.position
			if _dedos.size() > 1:
				# Al levantar los dedos no se elige ningún mundo.
				_recorrido = INF
		return
	if evento.index not in _dedos:
		return
	var antes := _separacion()
	_dedos[evento.index] = evento.position
	var ahora := _separacion()
	if antes > 0.0 and ahora > 0.0:
		_acercar(antes / ahora)


func _separacion() -> float:
	if _dedos.size() != 2:
		return 0.0
	var puntos := _dedos.values()
	return (puntos[0] as Vector2).distance_to(puntos[1])


func _tolerancia() -> float:
	return Movil.TOLERANCIA if Movil.activo else TOLERANCIA_CLIC


## El mundo estalla. Quien llama decide cuándo mostrar el sistema de después.
func destruir(indice: int, desde := 0.0) -> Explosion:
	var explosion := Explosion.new(_mundos[indice], _color, desde)
	explosion.estallido.connect(func() -> void: _temblor = 1.0)
	add_child(explosion)
	return explosion


## Algunos sistemas tienen un cinturón de asteroides más allá del último mundo.
func _crear_cinturon(distancia: float) -> void:
	if _cinturon:
		_cinturon.queue_free()
		_cinturon = null
	var azar := RandomNumberGenerator.new()
	azar.seed = Rng.hash_texto(_id_sistema)
	if azar.randf() < 0.45:
		return
	_cinturon = MultiMeshInstance3D.new()
	_cinturon.multimesh = MultiMesh.new()
	_cinturon.multimesh.transform_format = MultiMesh.TRANSFORM_3D
	_cinturon.multimesh.mesh = Mundo.roca(_iluminacion.material(_piedra))
	_cinturon.multimesh.instance_count = ASTEROIDES
	for i in ASTEROIDES:
		var angulo := azar.randf() * TAU
		var lejos := distancia + azar.randfn(0.0, 0.55)
		var sitio := Vector3(cos(angulo) * lejos, azar.randfn(0.0, 0.16), sin(angulo) * lejos)
		var giro := Basis.from_euler(Vector3(azar.randf(), azar.randf(), azar.randf()) * TAU)
		var tamano := 0.03 + 0.09 * pow(azar.randf(), 3.0)
		_cinturon.multimesh.set_instance_transform(i, Transform3D(giro.scaled(Vector3.ONE * tamano), sitio))
	add_child(_cinturon)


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
		if (hacia - direccion * avance).length() < _mundos[i].radio + avance * (0.035 if Movil.activo else 0.012):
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
	if not is_nan(_giro_objetivo):
		_giro = lerp_angle(_giro, _giro_objetivo, suavidad * 0.7)
	var direccion := Vector3(sin(_giro) * cos(_altura), sin(_altura), cos(_giro) * cos(_altura))
	_camara.position = _foco + direccion * _distancia
	_camara.look_at(_foco)
	if _temblor > 0.0:
		_camara.position += Vector3(randfn(0, 1), randfn(0, 1), randfn(0, 1)) * _temblor * _temblor * 0.09
	# La barra de abajo es más alta que la de arriba.
	_camara.v_offset = -_distancia * 0.03
	_camara.h_offset = lerpf(_camara.h_offset, _distancia * lado, suavidad)
