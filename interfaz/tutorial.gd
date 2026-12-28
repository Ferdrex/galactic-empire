class_name Tutorial
extends PanelContainer
## Guía de la primera partida: cada paso se cumple haciendo lo que pide.
## El avance se guarda con la partida, en jugador.tutorial.

const ANCHO := 330.0
const ANCHO_MOVIL := 440.0
## Acciones que sirven para el paso de ampliar el Imperio.
const TRATOS := ["congeniar", "colonizar", "civilizar", "comerciar", "invadir", "controlar", "anexar"]

var _juego: Juego
var _contenido := Estilo.columna(2 if Movil.activo else 8)
var _ancho := ANCHO


func _init(dueno: Juego) -> void:
	_juego = dueno
	add_theme_stylebox_override("panel", Estilo.caja(Color(Estilo.SUPERFICIE, 0.94), Color(Estilo.CIAN, 0.6), 14, 0))
	custom_minimum_size.x = ANCHO
	# Con un ancho fijo, el alto de los textos se conoce antes de dibujarlos.
	_contenido.custom_minimum_size.x = ANCHO - 36
	position = Vector2(16, Barra.ALTO_SUPERIOR + 14)
	add_child(Estilo.margen(_contenido, 18, 6 if Movil.activo else 14))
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
	if Movil.activo:
		_actualizar_movil(paso, avance.paso, pasos.size())
		return
	_contenido.add_child(Estilo.etiqueta("Tutorial · %d de %d" % [avance.paso + 1, pasos.size()], Estilo.APAGADO, 13))
	_contenido.add_child(Estilo.titulo(paso.titulo, Estilo.CIAN, 17))
	var texto := Estilo.etiqueta(paso.texto, Estilo.TEXTO, 14)
	texto.custom_minimum_size.x = ANCHO - 36
	_contenido.add_child(texto)
	var ultimo: bool = avance.paso == pasos.size() - 1
	var boton := Boton.new("Terminar el tutorial" if ultimo else "Saltar el tutorial", _terminar, Estilo.CIAN if ultimo else Estilo.APAGADO)
	_contenido.add_child(boton)
	reset_size.call_deferred()


## En el celular es una franja bajo las cifras, entre la columna de botones y la ficha.
func _actualizar_movil(paso: Dictionary, numero: int, total: int) -> void:
	var lado := Movil.margen(self)
	position.x = lado + Barra.ANCHO_COLUMNA + 18.0
	_ancho = minf(ANCHO_MOVIL, get_viewport_rect().size.x - position.x - maxf(_juego.ancho_lateral(), lado) - 10.0)
	custom_minimum_size.x = _ancho
	_contenido.custom_minimum_size.x = _ancho - 36
	var fila := Estilo.fila(10)
	var titulos := Estilo.columna(0)
	titulos.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	titulos.alignment = BoxContainer.ALIGNMENT_CENTER
	titulos.add_child(Estilo.etiqueta("Tutorial · %d de %d" % [numero + 1, total], Estilo.APAGADO, 12, false))
	var titulo := Estilo.titulo(paso.titulo, Estilo.CIAN, 15)
	titulo.autowrap_mode = TextServer.AUTOWRAP_OFF
	titulo.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	titulos.add_child(titulo)
	fila.add_child(titulos)
	var ultimo := numero == total - 1
	var boton := Boton.new("Terminar" if ultimo else "Saltar", _terminar, Estilo.CIAN if ultimo else Estilo.APAGADO)
	boton.custom_minimum_size.x = 92
	boton.size_flags_horizontal = Control.SIZE_SHRINK_END
	fila.add_child(boton)
	_contenido.add_child(fila)
	var texto := Estilo.etiqueta(paso.get("texto_movil", paso.texto), Estilo.TEXTO, 14)
	texto.custom_minimum_size.x = _ancho - 44
	# Con poco sitio, el texto se desplaza en vez de tapar los botones de abajo.
	var lista := ScrollContainer.new()
	lista.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	lista.add_child(texto)
	_contenido.add_child(lista)
	var libre := get_viewport_rect().size.y - position.y - Barra.ALTO_INFERIOR_MOVIL - 64.0
	lista.custom_minimum_size.y = minf(texto.get_combined_minimum_size().y, libre)
	reset_size.call_deferred()


func _avance() -> Variant:
	# Las partidas guardadas antes del tutorial no tienen esta clave.
	return _juego.partida.jugador.get("tutorial") if _juego.partida else null


func _terminar() -> void:
	_juego.partida.jugador.tutorial = null
	Ajustes.cambiar("tutorial", false)
	_juego.guardar()
	hide()
