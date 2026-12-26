extends Node3D
## Visor provisional de recursos. En la fase 3 lo reemplaza el menú del juego.

const CARPETAS_MODELOS: Array[String] = ["res://assets/models/ships", "res://assets/models/troops"]
const CARPETA_AUDIO := "res://assets/audio"
const VIDEO := "res://assets/video/cinematica-batalla.ogv"
const DORADO := Color("d4b45a")

var _modelos: Array[String] = []
var _pistas: Array[String] = []
var _i_modelo := 0
var _i_anim := 0
var _i_pista := 0
var _animador: AnimationPlayer
var _soporte := Node3D.new()
var _camara := Camera3D.new()
var _musica := AudioStreamPlayer.new()
var _video := VideoStreamPlayer.new()
var _titulo := Label.new()
var _detalle := Label.new()


func _ready() -> void:
	for carpeta in CARPETAS_MODELOS:
		_modelos.append_array(listar(carpeta, ["glb"]))
	_pistas = listar(CARPETA_AUDIO, ["mp3", "ogg"])
	_crear_escena()
	_crear_interfaz()
	_mostrar_modelo(0)


## ResourceLoader.list_directory también funciona en el juego exportado.
static func listar(carpeta: String, extensiones: Array[String]) -> Array[String]:
	var rutas: Array[String] = []
	for archivo in ResourceLoader.list_directory(carpeta):
		if archivo.get_extension() in extensiones:
			rutas.append(carpeta.path_join(archivo))
	rutas.sort()
	return rutas


func _crear_escena() -> void:
	var ambiente := Environment.new()
	ambiente.background_mode = Environment.BG_COLOR
	ambiente.background_color = Color("07070d")
	ambiente.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	ambiente.ambient_light_color = Color("8fa3c8")
	ambiente.ambient_light_energy = 0.6
	ambiente.tonemap_mode = Environment.TONE_MAPPER_ACES
	ambiente.glow_enabled = true
	var mundo := WorldEnvironment.new()
	mundo.environment = ambiente
	add_child(mundo)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-35, 40, 0)
	sol.light_energy = 1.6
	add_child(sol)
	add_child(_soporte)
	add_child(_camara)
	add_child(_musica)


func _crear_interfaz() -> void:
	var capa := CanvasLayer.new()
	add_child(capa)
	var fuente: Font = load("res://assets/fonts/Cinzel.ttf")
	_titulo.position = Vector2(32, 24)
	_titulo.add_theme_font_override("font", fuente)
	_titulo.add_theme_font_size_override("font_size", 30)
	_titulo.add_theme_color_override("font_color", DORADO)
	capa.add_child(_titulo)
	_detalle.position = Vector2(32, 72)
	capa.add_child(_detalle)
	var ayuda := Label.new()
	ayuda.text = "Flechas: modelo   ·   Espacio: animación   ·   M: música y efectos   ·   S: silencio   ·   V: cinemática"
	ayuda.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE, 32)
	ayuda.grow_vertical = Control.GROW_DIRECTION_BEGIN
	capa.add_child(ayuda)
	_video.set_anchors_preset(Control.PRESET_FULL_RECT)
	_video.expand = true
	_video.stream = load(VIDEO)
	_video.finished.connect(_video.hide)
	_video.hide()
	capa.add_child(_video)


func _process(delta: float) -> void:
	_soporte.rotate_y(delta * 0.4)


func _unhandled_key_input(evento: InputEvent) -> void:
	if not evento.is_pressed() or evento.is_echo():
		return
	if _video.visible:
		_video.stop()
		_video.hide()
		return
	match (evento as InputEventKey).keycode:
		KEY_RIGHT:
			_mostrar_modelo(_i_modelo + 1)
		KEY_LEFT:
			_mostrar_modelo(_i_modelo - 1)
		KEY_SPACE:
			_animar(_i_anim + 1)
		KEY_M:
			_musica.stream = load(_pistas[_i_pista])
			_musica.play()
			_i_pista = (_i_pista + 1) % _pistas.size()
			_actualizar_texto()
		KEY_S:
			_musica.stop()
			_actualizar_texto()
		KEY_V:
			_musica.stop()
			_video.show()
			_video.play()
			_actualizar_texto()


func _mostrar_modelo(indice: int) -> void:
	_i_modelo = posmod(indice, _modelos.size())
	for hijo in _soporte.get_children():
		_soporte.remove_child(hijo)
		hijo.queue_free()
	_soporte.rotation = Vector3.ZERO
	var modelo: Node3D = (load(_modelos[_i_modelo]) as PackedScene).instantiate()
	_soporte.add_child(modelo)
	_encuadrar(modelo)
	var animadores := modelo.find_children("*", "AnimationPlayer", true, false)
	_animador = animadores[0] if not animadores.is_empty() else null
	_animar(0)


func _animar(indice: int) -> void:
	if _animador:
		var nombres := _animador.get_animation_list()
		_i_anim = posmod(indice, nombres.size())
		_animador.stop()
		_animador.play(nombres[_i_anim])
	_actualizar_texto()


func _encuadrar(modelo: Node3D) -> void:
	var caja := AABB()
	var primera := true
	for malla: MeshInstance3D in modelo.find_children("*", "MeshInstance3D", true, false):
		var c := malla.global_transform * malla.get_aabb()
		caja = c if primera else caja.merge(c)
		primera = false
	var centro := caja.get_center()
	modelo.position -= centro
	var radio := maxf(caja.size.length() * 0.5, 0.01)
	_camara.position = Vector3(0.0, 0.35, 1.0).normalized() * radio * 2.2
	_camara.near = radio * 0.01
	_camara.look_at(Vector3.ZERO)


func _actualizar_texto() -> void:
	_titulo.text = _modelos[_i_modelo].get_file().get_basename()
	var anim: String = _animador.current_animation if _animador else "sin animación"
	var pista := (_musica.stream.resource_path as String).get_file() if _musica.playing else "en silencio"
	_detalle.text = "Modelo %d de %d   ·   Animación: %s   ·   Audio: %s" % [_i_modelo + 1, _modelos.size(), anim, pista]
