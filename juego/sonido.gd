class_name Sonido
extends Node
## Música de fondo, efectos y sonidos de la interfaz.

const CARPETA := "res://assets/audio/"
const FUNDIDO := 1.2
const INTERFAZ := ["pasar", "pulsar", "abrir", "aviso", "error", "logro", "turno", "suceso"]

## El que está en la escena. Los botones suenan sin conocer el juego.
static var _activo: Sonido

var _musica := AudioStreamPlayer.new()
var _efecto := AudioStreamPlayer.new()
var _actual := ""
var _transicion: Tween
var _toques := {}


func _ready() -> void:
	_musica.bus = "musica"
	_efecto.bus = "efectos"
	add_child(_musica)
	add_child(_efecto)
	for nombre: String in INTERFAZ:
		var toque := AudioStreamPlayer.new()
		toque.stream = load(CARPETA + "interfaz/%s.ogg" % nombre)
		toque.bus = "efectos"
		toque.max_polyphony = 3
		add_child(toque)
		_toques[nombre] = toque
	_activo = self


func _exit_tree() -> void:
	if _activo == self:
		_activo = null


## Un sonido corto de la interfaz, de los de la lista INTERFAZ.
static func tocar(nombre: String) -> void:
	if _activo:
		(_activo._toques[nombre] as AudioStreamPlayer).play()


## Cambia de tema con un fundido. Si ya suena, no hace nada.
func musica(nombre: String) -> void:
	if nombre == _actual:
		return
	_actual = nombre
	if _transicion:
		_transicion.kill()
	_transicion = create_tween()
	if _musica.playing:
		_transicion.tween_property(_musica, "volume_db", -40.0, FUNDIDO)
	_transicion.tween_callback(func() -> void:
		_musica.stream = load(CARPETA + nombre + ".mp3")
		_musica.volume_db = 0.0
		_musica.play())


func efecto(nombre: String) -> void:
	_efecto.stream = load(CARPETA + nombre + ".ogg")
	_efecto.play()


func pausar_musica(pausada: bool) -> void:
	_musica.stream_paused = pausada
