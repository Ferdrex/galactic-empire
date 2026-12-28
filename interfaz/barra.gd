class_name Barra
extends Control
## Información fija durante la partida: recursos arriba, mundos y pantallas abajo.

const ALTO_SUPERIOR := 92.0
const ALTO_INFERIOR := 134.0

## La parte de arriba ocupa más renglones cuando no cabe en uno.
signal alto_cambiado(alto: float)

## En el celular, las pantallas van en una columna a la izquierda, al alcance del pulgar.
const ANCHO_COLUMNA := 112.0
const ALTO_BOTON_COLUMNA := 36.0
const ANCHO_MUNDO := 128.0
## Lo que ocupa abajo la fila de mundos, con sus márgenes.
const ALTO_INFERIOR_MOVIL := 74.0
const ALTO_CON_COSTO := 372.0

## Lo que tapa una ventana lateral. En el celular, lo de abajo se aparta para seguir a la vista.
var hueco_derecho := 0.0

var _juego: Juego


func _init(dueno: Juego) -> void:
	_juego = dueno
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)


func actualizar() -> void:
	for hijo in get_children():
		remove_child(hijo)
		hijo.queue_free()
	if Movil.activo:
		_crear_movil()
		return
	_crear_superior()
	_crear_inferior()


func _crear_movil() -> void:
	var lado := Movil.margen(self)
	var todo := Estilo.columna(6)
	todo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	todo.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(todo)
	var arriba := _panel(_cabecera_movil(), 12 + roundi(lado), 3)
	arriba.resized.connect(func() -> void: alto_cambiado.emit(arriba.size.y))
	todo.add_child(arriba)

	var columna := Estilo.columna(4)
	columna.custom_minimum_size.x = ANCHO_COLUMNA
	columna.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var partida := _juego.partida
	# En una pantalla muy baja no cabe un segundo renglón; el costo está también en el mapa.
	var costo := Util.abreviar(Imperio.costo_explorar(partida.jugador, partida.sistemas)) if size.y >= ALTO_CON_COSTO else ""
	var explorar := Boton.new("Explorar", _juego.explorar, Estilo.DORADO, costo)
	for b: Boton in [
		explorar,
		Boton.new("Mapa", _juego.abrir.bind("mapa"), Estilo.TEXTO),
		Boton.new("Astillero", _juego.abrir.bind("astillero"), Estilo.TEXTO),
		Boton.new("Ciencia", _juego.abrir.bind("ciencia"), Estilo.TEXTO),
		Boton.new("Imperio", _juego.abrir.bind("imperio"), Estilo.TEXTO),
	]:
		b.agrandar(14)
		b.custom_minimum_size.y = ALTO_BOTON_COLUMNA
		b.size_flags_vertical = Control.SIZE_EXPAND_FILL
		columna.add_child(b)
	var medio := _apartar(columna, lado + 8.0, 0.0)
	medio.size_flags_vertical = Control.SIZE_EXPAND_FILL
	medio.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	todo.add_child(medio)

	var fila := Estilo.fila()
	fila.mouse_filter = Control.MOUSE_FILTER_IGNORE
	fila.add_child(_mundos_movil())
	var turno := Boton.new("Avanzar turno", _juego.avanzar_turno, Estilo.DORADO)
	turno.size_flags_horizontal = Control.SIZE_SHRINK_END
	turno.custom_minimum_size.x = 150
	fila.add_child(turno)
	var abajo := _apartar(fila, lado + 8.0, maxf(hueco_derecho, lado) + 8.0)
	abajo.add_theme_constant_override("margin_bottom", 8)
	todo.add_child(abajo)


func _cabecera_movil() -> Control:
	var j := _juego.partida.jugador
	var s := _juego.partida.sistema
	var fila := Estilo.fila(12)
	var lugar := Estilo.columna(-2)
	lugar.alignment = BoxContainer.ALIGNMENT_CENTER
	lugar.custom_minimum_size.x = 156
	for linea: Label in [Estilo.titulo(s.nombre, Estilo.DORADO, 14), Estilo.etiqueta("Turno %d · %s" % [j.turno, s.tipo], Estilo.APAGADO, 12)]:
		linea.autowrap_mode = TextServer.AUTOWRAP_OFF
		linea.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		lugar.add_child(linea)
	fila.add_child(lugar)
	var lista := ScrollContainer.new()
	lista.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	lista.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	lista.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var cifras := Estilo.fila(14)
	cifras.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cifras.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_cifras(cifras)
	lista.add_child(cifras)
	fila.add_child(lista)
	_cifra(fila, "Acciones", "%d de %d" % [j.acciones, j.accionesMax], Estilo.DORADO if j.acciones else Estilo.ROJO)
	var pausa := Boton.new("Pausa", _juego.abrir.bind("pausa"), Estilo.APAGADO)
	pausa.custom_minimum_size = Vector2(84, 44)
	pausa.size_flags_horizontal = Control.SIZE_SHRINK_END
	fila.add_child(pausa)
	return fila


func _mundos_movil() -> ScrollContainer:
	var partida := _juego.partida
	var lista := ScrollContainer.new()
	lista.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	lista.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	lista.scroll_deadzone = roundi(Movil.TOLERANCIA)
	lista.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var mundos := _fichas_mundos()
	mundos.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for ficha: Boton in mundos.get_children():
		ficha.custom_minimum_size.x = ANCHO_MUNDO
	lista.add_child(mundos)
	if partida.seleccion >= 0:
		_mostrar_elegido(lista, mundos.get_child(partida.seleccion))
	return lista


## La lista se rehace con cada orden: se desplaza hasta el mundo elegido.
func _mostrar_elegido(lista: ScrollContainer, ficha: Control) -> void:
	await get_tree().process_frame
	if is_instance_valid(lista) and is_instance_valid(ficha) and lista.is_inside_tree():
		lista.ensure_control_visible(ficha)


func _apartar(contenido: Control, izquierda: float, derecha: float) -> MarginContainer:
	var m := MarginContainer.new()
	m.mouse_filter = Control.MOUSE_FILTER_IGNORE
	m.add_theme_constant_override("margin_left", roundi(izquierda))
	m.add_theme_constant_override("margin_right", roundi(derecha))
	m.add_child(contenido)
	return m


func _crear_superior() -> void:
	var j := _juego.partida.jugador
	var s := _juego.partida.sistema
	var columna := Estilo.columna(6)

	var cabecera := Estilo.fila(16)
	cabecera.add_child(Estilo.titulo(s.nombre, Estilo.DORADO, 18))
	var detalle := Estilo.etiqueta("%s · turno %d" % [s.tipo, j.turno], Estilo.APAGADO, 14, false)
	detalle.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cabecera.add_child(detalle)
	(cabecera.get_child(0) as Label).autowrap_mode = TextServer.AUTOWRAP_OFF
	cabecera.add_child(Estilo.etiqueta("Acciones %d de %d" % [j.acciones, j.accionesMax], Estilo.DORADO if j.acciones else Estilo.ROJO, 15, false))
	var pausa := Boton.new("Pausa", _juego.abrir.bind("pausa"), Estilo.APAGADO)
	pausa.custom_minimum_size = Vector2(90, 34)
	pausa.size_flags_horizontal = Control.SIZE_SHRINK_END
	cabecera.add_child(pausa)
	columna.add_child(cabecera)

	var cifras := HFlowContainer.new()
	cifras.add_theme_constant_override("h_separation", 22)
	_cifras(cifras)
	columna.add_child(cifras)

	var panel := _panel(columna)
	panel.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	panel.resized.connect(func() -> void: alto_cambiado.emit(maxf(panel.size.y, ALTO_SUPERIOR)))
	add_child(panel)


func _cifras(cifras: Container) -> void:
	var j := _juego.partida.jugador
	# En el celular la fila puede no caber entera: lo urgente va primero.
	if Movil.activo:
		_alarmas(cifras)
	_cifra(cifras, "Recursos", Util.abreviar(j.rec), Estilo.DORADO)
	_cifra(cifras, "Naves", str(j.flota), Estilo.TEXTO)
	_cifra(cifras, "Soldados", Util.abreviar(j.sold), Estilo.TEXTO)
	_cifra(cifras, "Ciencia", str(j.ciencia), Estilo.CIAN)
	_cifra(cifras, "Influencia", str(j.influencia), Estilo.VERDE)
	_cifra(cifras, "Reputación", "%d%%" % j.rep, Estilo.ROJO if j.rep < 30 else Estilo.VERDE)
	_cifra(cifras, "Mundos", str(Imperio.total_mundos(j)), Estilo.TEXTO)
	_cifra(cifras, "Poder", Util.abreviar(Imperio.poder(j)), Estilo.CIAN)
	if j.artefactos:
		_cifra(cifras, "Artefactos", str(j.artefactos), Estilo.MORADO)
	if j.rutas:
		_cifra(cifras, "Rutas", str(j.rutas), Estilo.VERDE)
	if not Movil.activo:
		_alarmas(cifras)


func _alarmas(cifras: Container) -> void:
	var j := _juego.partida.jugador
	if j.crisis:
		_cifra(cifras, j.crisis.nombre, "%d%%" % Util.redondear(j.crisis.intensidad), Estilo.ROJO)
	if j.amenazaCapital >= 40:
		_cifra(cifras, Movil.texto("Amenaza al Trono", "Amenaza"), "%d%%" % j.amenazaCapital, Estilo.ROJO)


func _crear_inferior() -> void:
	var partida := _juego.partida
	var columna := Estilo.columna(10)
	columna.add_child(_fichas_mundos())

	var botones := Estilo.fila()
	var costo := Imperio.costo_explorar(partida.jugador, partida.sistemas)
	botones.add_child(Boton.new("Explorar · %s" % Util.abreviar(costo), _juego.explorar, Estilo.TEXTO))
	botones.add_child(Boton.new("Mapa", _juego.abrir.bind("mapa"), Estilo.TEXTO))
	botones.add_child(Boton.new("Astillero", _juego.abrir.bind("astillero"), Estilo.TEXTO))
	botones.add_child(Boton.new("Ciencia", _juego.abrir.bind("ciencia"), Estilo.TEXTO))
	botones.add_child(Boton.new("Imperio", _juego.abrir.bind("imperio"), Estilo.TEXTO))
	botones.add_child(Boton.new("Avanzar turno", _juego.avanzar_turno, Estilo.DORADO))
	columna.add_child(botones)

	var panel := _panel(columna)
	panel.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	add_child(panel)


func _fichas_mundos() -> HBoxContainer:
	var partida := _juego.partida
	var mundos := Estilo.fila()
	for i in partida.sistema.planetas.size():
		var p: Dictionary = partida.sistema.planetas[i]
		var tono := Color(Datos.textos.color_estados[p.estado]) if p.estado else Estilo.APAGADO
		var ficha := Boton.new(p.nombre, _juego.elegir_mundo.bind(i), tono, Lecturas.resumen(p)).alinear_a_la_izquierda()
		ficha.custom_minimum_size.y = 52
		if i == partida.seleccion:
			ficha.add_theme_stylebox_override("normal", ficha.get_theme_stylebox("pressed"))
		mundos.add_child(ficha)
	return mundos


func _panel(contenido: Control, horizontal := 20, vertical := 10) -> PanelContainer:
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel", Estilo.caja(Color(Estilo.FONDO, 0.82), Color(Estilo.DORADO, 0.2), 0, 0))
	panel.add_child(Estilo.margen(contenido, horizontal, vertical))
	return panel


func _cifra(donde: Control, nombre: String, valor: String, tono: Color) -> void:
	if Movil.activo:
		# La cifra encima y su nombre debajo: caben más y se leen mejor.
		var celda := Estilo.columna(-3)
		celda.alignment = BoxContainer.ALIGNMENT_CENTER
		for linea: Label in [Estilo.etiqueta(valor, tono, 16, false), Estilo.etiqueta(nombre, Estilo.APAGADO, 12, false)]:
			linea.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			celda.add_child(linea)
		donde.add_child(celda)
		return
	var fila := Estilo.fila(6)
	fila.add_child(Estilo.etiqueta(nombre, Estilo.APAGADO, 14, false))
	fila.add_child(Estilo.etiqueta(valor, tono, 15, false))
	donde.add_child(fila)
