class_name Barra
extends Control
## Información fija durante la partida: recursos arriba, mundos y pantallas abajo.

const ALTO_SUPERIOR := 92.0
const ALTO_INFERIOR := 134.0

## La parte de arriba ocupa más renglones cuando no cabe en uno.
signal alto_cambiado(alto: float)

var _juego: Juego


func _init(dueno: Juego) -> void:
	_juego = dueno
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)


func actualizar() -> void:
	for hijo in get_children():
		remove_child(hijo)
		hijo.queue_free()
	_crear_superior()
	_crear_inferior()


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
	if j.crisis:
		_cifra(cifras, j.crisis.nombre, "%d%%" % Util.redondear(j.crisis.intensidad), Estilo.ROJO)
	if j.amenazaCapital >= 40:
		_cifra(cifras, "Amenaza al Trono", "%d%%" % j.amenazaCapital, Estilo.ROJO)
	columna.add_child(cifras)

	var panel := _panel(columna)
	panel.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	panel.resized.connect(func() -> void: alto_cambiado.emit(maxf(panel.size.y, ALTO_SUPERIOR)))
	add_child(panel)


func _crear_inferior() -> void:
	var partida := _juego.partida
	var columna := Estilo.columna(10)
	var mundos := Estilo.fila()
	for i in partida.sistema.planetas.size():
		var p: Dictionary = partida.sistema.planetas[i]
		var tono := Color(Datos.textos.color_estados[p.estado]) if p.estado else Estilo.APAGADO
		var ficha := Boton.new(p.nombre, _juego.elegir_mundo.bind(i), tono, Lecturas.resumen(p)).alinear_a_la_izquierda()
		ficha.custom_minimum_size.y = 52
		if i == partida.seleccion:
			ficha.add_theme_stylebox_override("normal", ficha.get_theme_stylebox("pressed"))
		mundos.add_child(ficha)
	columna.add_child(mundos)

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


func _panel(contenido: Control) -> PanelContainer:
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel", Estilo.caja(Color(Estilo.FONDO, 0.82), Color(Estilo.DORADO, 0.2), 0, 0))
	panel.add_child(Estilo.margen(contenido, 20, 10))
	return panel


func _cifra(donde: Control, nombre: String, valor: String, tono: Color) -> void:
	var fila := Estilo.fila(6)
	fila.add_child(Estilo.etiqueta(nombre, Estilo.APAGADO, 14, false))
	fila.add_child(Estilo.etiqueta(valor, tono, 15, false))
	donde.add_child(fila)
