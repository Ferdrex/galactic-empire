class_name Sonido
extends Node
## Música de fondo y efectos.

const CARPETA := "res://assets/audio/"
const FUNDIDO := 1.2

var _musica := AudioStreamPlayer.new()
var _efecto := AudioStreamPlayer.new()
var _actual := ""
var _transicion: Tween


func _ready() -> void:
	_musica.bus = "musica"
	_efecto.bus = "efectos"
	add_child(_musica)
	add_child(_efecto)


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
