class_name Ventana
extends PanelContainer
## Base de todas las pantallas: título, contenido con desplazamiento y piezas
## comunes. Cada pantalla añade lo suyo en _construir().

## El jugador quiere cerrar la ventana.
signal cerrada

const ANCHO := 460.0
const ANCHO_MOVIL := 600.0
const ANCHO_LATERAL_MOVIL := 400.0
## Parte del ancho que se lleva lo que queda fijo a la izquierda.
const PARTE_FIJA := 0.46

var juego: Juego
var cerrable := true
var color := Estilo.DORADO
var ancho := ANCHO
## Una ventana lateral ocupa el alto disponible y deja ver el sistema.
var lateral := false

var _cuerpo := Estilo.columna(10)
var _destino: VBoxContainer = _cuerpo
var _desplazable := ScrollContainer.new()
var _alto_maximo := 0.0
## A la izquierda del contenido, en el celular, va lo que debe quedar siempre a la vista.
var _zona := Estilo.fila(0)
var _dividida := false


func _init(dueno: Juego) -> void:
	juego = dueno


func _ready() -> void:
	_construir()


const APARICION := 0.18


## Aparece con un fundido breve y un leve crecimiento.
func aparecer() -> void:
	modulate.a = 0.0
	_suavizar().tween_property(self, "modulate:a", 1.0, APARICION)
	if Ajustes.valores.menos_movimiento:
		return
	# Los contenedores fijan la posición y la escala al colocar la ventana: se espera a que lo hagan.
	await get_tree().process_frame
	if is_inside_tree():
		pivot_offset = size / 2.0
		_suavizar().tween_property(self, "scale", Vector2.ONE, APARICION).from(Vector2.ONE * 0.97)


## Un botón del ratón pulsado, sin contar la rueda.
static func es_clic(evento: InputEvent) -> bool:
	return evento is InputEventMouseButton and evento.pressed and evento.button_index <= MOUSE_BUTTON_MIDDLE


## La rueda se queda en la ventana: si no, al llegar al tope movería también la vista de detrás.
func _gui_input(evento: InputEvent) -> void:
	if evento is InputEventMouseButton:
		accept_event()


func _suavizar() -> Tween:
	return create_tween().set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)


## Botones que se pueden pulsar, sin contar el de cerrar si hay otros.
func botones() -> Array[Node]:
	var todos := find_children("*", "BaseButton", true, false).filter(func(b: BaseButton) -> bool: return not b.disabled)
	if cerrable and todos.size() > 1:
		todos.append(todos.pop_front())
	return todos


## Cada pantalla la redefine.
func _construir() -> void:
	pass


func encabezar(texto: String, subtitulo := "") -> void:
	if Movil.activo:
		var util := juego.ancho_util()
		ancho = minf(ANCHO_LATERAL_MOVIL, util * 0.44) if lateral else minf(maxf(ancho, ANCHO_MOVIL), util - 24.0)
	custom_minimum_size.x = ancho
	add_theme_stylebox_override("panel", Estilo.caja(Color(Estilo.SUPERFICIE, 0.96), Color(color, 0.55), 16, 0))
	var todo := Estilo.columna(0)
	add_child(todo)
	var cabecera := Estilo.fila(12)
	var textos := Estilo.columna(2)
	textos.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	textos.add_child(Estilo.titulo(texto, color))
	if subtitulo:
		textos.add_child(Estilo.etiqueta(subtitulo, Estilo.APAGADO, 13))
	cabecera.add_child(textos)
	if cerrable:
		var cerrar := Boton.new("×", cerrada.emit, Estilo.APAGADO)
		cerrar.agrandar(26)
		cerrar.custom_minimum_size = Vector2.ONE * (Movil.TOQUE if Movil.activo else 42.0)
		cerrar.size_flags_horizontal = Control.SIZE_SHRINK_END
		cerrar.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		cerrar.tooltip_text = "Cerrar (Esc)"
		cabecera.add_child(cerrar)
	todo.add_child(Estilo.margen(cabecera, 16, 6) if Movil.activo else Estilo.margen(cabecera, 20, 14))
	var linea := HSeparator.new()
	linea.add_theme_stylebox_override("separator", Estilo.caja(Estilo.BORDE, Estilo.BORDE, 0, 0))
	linea.add_theme_constant_override("separation", 1)
	todo.add_child(linea)
	_desplazable.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_desplazable.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_desplazable.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_desplazable.size_flags_stretch_ratio = 1.0 - PARTE_FIJA
	_zona.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_zona.add_child(_desplazable)
	todo.add_child(_zona)
	if Movil.activo:
		_desplazable.scroll_deadzone = roundi(Movil.TOLERANCIA)
	var interior := Estilo.margen(_cuerpo, 16, 12) if Movil.activo else Estilo.margen(_cuerpo, 20, 16)
	interior.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_cuerpo.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_desplazable.add_child(interior)
	interior.minimum_size_changed.connect(_ajustar_alto)


## Alto que puede ocupar el contenido antes de mostrar la barra.
func limitar_alto(alto: float) -> void:
	_alto_maximo = alto
	_ajustar_alto()


func desplazamiento() -> int:
	return _desplazable.scroll_vertical


func desplazar(valor: int) -> void:
	_desplazable.scroll_vertical = valor


func _ajustar_alto() -> void:
	if lateral or _desplazable.get_child_count() == 0:
		return
	var contenido: Control = _desplazable.get_child(0)
	var tope := _alto_maximo - (72.0 if Movil.activo else 90.0)
	_desplazable.custom_minimum_size.y = tope if _dividida else minf(contenido.get_combined_minimum_size().y, tope)


## En el celular, lo pone a la izquierda y deja la lista a la derecha. En la computadora, encima.
func fijar(nodo: Control) -> void:
	if not Movil.activo:
		agregar(nodo)
		return
	_dividida = true
	nodo.size_flags_vertical = Control.SIZE_EXPAND_FILL
	nodo.custom_minimum_size.y = 0.0
	var marco := Estilo.margen(nodo, 12, 12)
	marco.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	marco.size_flags_stretch_ratio = PARTE_FIJA
	_zona.add_child(marco)
	_zona.move_child(marco, 0)
	_ajustar_alto()


## Lo que se añada dentro de «contenido» queda en un recuadro con título.
func tarjeta(texto: String, contenido: Callable, tono := Estilo.CIAN) -> void:
	var marco := PanelContainer.new()
	marco.add_theme_stylebox_override("panel", Estilo.caja(Color(Estilo.ELEVADO, 0.8), Color(tono, 0.25), 10, 0))
	var columna := Estilo.columna(6)
	marco.add_child(Estilo.margen(columna, 14, 11))
	Movil.dejar_arrastrar(marco)
	_destino.add_child(marco)
	var anterior := _destino
	_destino = columna
	if texto:
		columna.add_child(Estilo.titulo(texto, tono, 14))
	contenido.call()
	_destino = anterior


func parrafo(texto: String, tono := Estilo.TEXTO, tamano := 15) -> void:
	_destino.add_child(Estilo.etiqueta(texto, tono, tamano))


func nota(texto: String, tono := Estilo.APAGADO) -> void:
	parrafo(texto, tono, 13)


func dato(nombre: String, valor: String, tono := Estilo.TEXTO) -> void:
	var fila := Estilo.fila(12)
	fila.add_child(Estilo.etiqueta(nombre, Estilo.APAGADO, 14, false))
	var derecha := Estilo.etiqueta(valor, tono, 14)
	derecha.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	derecha.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	fila.add_child(derecha)
	_destino.add_child(fila)


func medidor(valor: float, maximo: float, tono := Estilo.DORADO) -> void:
	var barra := ProgressBar.new()
	barra.max_value = maximo
	barra.value = valor
	barra.show_percentage = false
	barra.custom_minimum_size.y = 7
	barra.add_theme_stylebox_override("background", Estilo.caja(Estilo.BORDE, Estilo.BORDE, 3, 0))
	barra.add_theme_stylebox_override("fill", Estilo.caja(tono, tono, 3, 0))
	_destino.add_child(barra)


func boton(texto: String, accion: Callable, tono := Estilo.DORADO, detalle := "") -> Boton:
	var b := Boton.new(texto, accion, tono, detalle)
	_destino.add_child(b)
	return b


func agregar(nodo: Control) -> void:
	_destino.add_child(nodo)
