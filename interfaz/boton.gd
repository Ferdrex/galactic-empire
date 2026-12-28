class_name Boton
extends Button
## Botón del juego: un texto y, si hace falta, una línea de detalle debajo.

var _titulo: Label
var _detalle: Label


func _init(texto: String, accion: Callable, color := Estilo.DORADO, detalle := "") -> void:
	name = "Boton"
	focus_mode = Control.FOCUS_ALL
	custom_minimum_size = Vector2(0, 56 if detalle else Movil.TOQUE if Movil.activo else 42.0)
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	add_theme_stylebox_override("normal", Estilo.caja(Color(Estilo.ELEVADO, 0.85), Color(color, 0.45), 8, 6))
	# Tras un toque el botón seguiría «señalado»: en el celular se ve igual que en reposo.
	add_theme_stylebox_override("hover", get_theme_stylebox("normal") if Movil.activo else Estilo.caja(Color(color, 0.14), Color(color, 0.85), 8, 6))
	add_theme_stylebox_override("pressed", Estilo.caja(Color(color, 0.26), color, 8, 6))
	add_theme_stylebox_override("disabled", Estilo.caja(Color(Estilo.ELEVADO, 0.4), Color(Estilo.BORDE, 0.6), 8, 6))
	add_theme_stylebox_override("focus", Estilo.caja(Color.TRANSPARENT, Color(color, 0.9), 8, 6, 2))

	var columna := Estilo.columna(1)
	columna.alignment = BoxContainer.ALIGNMENT_CENTER
	columna.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 8)
	columna.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(columna)
	_titulo = _linea(Estilo.titulo(texto, color, 15))
	columna.add_child(_titulo)
	if detalle:
		_detalle = _linea(Estilo.etiqueta(detalle, Estilo.APAGADO, 13))
		columna.add_child(_detalle)
	mouse_entered.connect(func() -> void:
		if not disabled and not Movil.activo:
			Sonido.tocar("pasar"))
	pressed.connect(Sonido.tocar.bind("pulsar"))
	pressed.connect(accion)
	Movil.dejar_arrastrar(self)


## Bloquea el botón si se cumple la condición.
func bloquear(condicion: bool) -> Boton:
	disabled = condicion
	if condicion:
		mouse_default_cursor_shape = Control.CURSOR_ARROW
		_titulo.modulate.a = 0.45
	return self


func texto() -> String:
	return _titulo.text


func cambiar_texto(nuevo: String) -> void:
	_titulo.text = nuevo


func agrandar(tamano: int) -> void:
	_titulo.add_theme_font_size_override("font_size", tamano)


func alinear_a_la_izquierda() -> Boton:
	for linea in [_titulo, _detalle]:
		if linea:
			linea.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	return self


func _linea(e: Label) -> Label:
	e.autowrap_mode = TextServer.AUTOWRAP_OFF
	e.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	e.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	e.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return e
