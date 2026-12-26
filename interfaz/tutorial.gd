class_name Tutorial
extends PanelContainer
## Guía de la primera partida: cada paso se cumple haciendo lo que pide.
## El avance se guarda con la partida, en jugador.tutorial.

const ANCHO := 330.0
## Acciones que sirven para el paso de ampliar el Imperio.
const TRATOS := ["congeniar", "colonizar", "civilizar", "comerciar", "invadir", "controlar", "anexar"]

var _juego: Juego
var _contenido := Estilo.columna(8)


func _init(dueno: Juego) -> void:
	_juego = dueno
	add_theme_stylebox_override("panel", Estilo.caja(Color(Estilo.SUPERFICIE, 0.94), Color(Estilo.CIAN, 0.6), 14, 0))
	custom_minimum_size.x = ANCHO
	# Con un ancho fijo, el alto de los textos se conoce antes de dibujarlos.
	_contenido.custom_minimum_size.x = ANCHO - 36
	position = Vector2(16, Barra.ALTO_SUPERIOR + 14)
	add_child(Estilo.margen(_contenido, 18, 14))
	hide()


func empezar() -> void:
	_juego.partida.jugador.tutorial = {"paso": 0, "hechos": []}


## Algo que ha hecho el jugador: una acción, una pantalla abierta o un turno.
func hecho(que: String) -> void:
	var avance: Variant = _avance()
	if avance == null:
		return
	# Quien ya trata con un mundo no necesita que le enseñen a estudiarlo.
	var logrado := ["estudiar", "mundo"] if que in TRATOS else [que]
	avance.hechos.append_array(logrado.filter(func(cosa: String) -> bool: return cosa not in avance.hechos))
	while Datos.textos.tutorial[avance.paso].espera in avance.hechos:
		avance.paso += 1
	actualizar()


func actualizar() -> void:
	var avance: Variant = _avance()
	visible = avance != null
	if avance == null:
		return
	for hijo in _contenido.get_children():
		_contenido.remove_child(hijo)
		hijo.queue_free()
	var pasos: Array = Datos.textos.tutorial
	var paso: Dictionary = pasos[avance.paso]
	_contenido.add_child(Estilo.etiqueta("Tutorial · %d de %d" % [avance.paso + 1, pasos.size()], Estilo.APAGADO, 13))
	_contenido.add_child(Estilo.titulo(paso.titulo, Estilo.CIAN, 17))
	var texto := Estilo.etiqueta(paso.texto, Estilo.TEXTO, 14)
	texto.custom_minimum_size.x = ANCHO - 36
	_contenido.add_child(texto)
	var ultimo: bool = avance.paso == pasos.size() - 1
	var boton := Boton.new("Terminar el tutorial" if ultimo else "Saltar el tutorial", _terminar, Estilo.CIAN if ultimo else Estilo.APAGADO)
	_contenido.add_child(boton)
	reset_size.call_deferred()


func _avance() -> Variant:
	# Las partidas guardadas antes del tutorial no tienen esta clave.
	return _juego.partida.jugador.get("tutorial") if _juego.partida else null


func _terminar() -> void:
	_juego.partida.jugador.tutorial = null
	Ajustes.cambiar("tutorial", false)
	_juego.guardar()
	hide()
