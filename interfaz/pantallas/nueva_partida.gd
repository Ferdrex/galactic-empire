class_name PantallaNuevaPartida
extends Ventana

var _dificultad := "equilibrado"
var _codigo := LineEdit.new()
var _opciones := {}


func _construir() -> void:
	encabezar("Nueva partida", "Ranura %d" % juego.ranura)
	for id: String in Datos.reglas.dificultades:
		var dificultad: Dictionary = Datos.reglas.dificultades[id]
		_opciones[id] = boton(dificultad.nombre, _elegir.bind(id), Estilo.DORADO, dificultad.blurb)
	_elegir(_dificultad)
	parrafo("Código del universo", Estilo.CIAN)
	_codigo.placeholder_text = "Vacío = universo nuevo"
	_codigo.max_length = 40
	_codigo.custom_minimum_size.y = 42
	agregar(_codigo)
	nota("El mismo código crea siempre la misma galaxia.")
	boton("Despertar el Imperio", func() -> void: juego.empezar(_dificultad, _codigo.text), Estilo.CIAN)


func _elegir(id: String) -> void:
	_dificultad = id
	for otra: String in _opciones:
		(_opciones[otra] as Boton).modulate = Color.WHITE if otra == id else Color(1, 1, 1, 0.5)
