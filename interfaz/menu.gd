class_name Menu
extends Control
## Portada del juego.


func _init(juego: Juego) -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)
	var columna := Estilo.columna(4 if Movil.activo else 14)
	columna.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	columna.offset_left = 56 + Movil.margen(juego.interfaz()) if Movil.activo else 90.0
	columna.alignment = BoxContainer.ALIGNMENT_CENTER
	columna.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(columna)
	columna.add_child(_texto(Estilo.titulo("FERDREX GAMES STUDIOS", Color(Estilo.DORADO, 0.8), 14)))
	var tamano: float = 1.0 / Ajustes.valores.tamano_texto
	columna.add_child(_texto(Estilo.titulo("TRONO DE", Estilo.DORADO, roundi((26 if Movil.activo else 44) * tamano))))
	columna.add_child(_texto(Estilo.titulo("NEBULAE", Estilo.DORADO, roundi((52 if Movil.activo else 76) * tamano))))
	columna.add_child(_texto(Estilo.etiqueta("El despertar del imperio", Estilo.APAGADO, 16)))
	var hueco := Control.new()
	hueco.custom_minimum_size.y = 6 if Movil.activo else 12
	columna.add_child(hueco)
	var botones := Estilo.columna(10)
	botones.custom_minimum_size.x = 400 if Movil.activo else 320
	botones.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	botones.add_child(Boton.new("Jugar", juego.abrir.bind("partidas")))
	# Apaisado en el celular no hay alto para un botón por renglón.
	var primeros: BoxContainer = Estilo.fila(10) if Movil.activo else botones
	primeros.add_child(Boton.new("Cómo se juega", juego.abrir.bind("ayuda"), Estilo.TEXTO))
	primeros.add_child(Boton.new("Ver cinemática", juego.ver_cinematica, Estilo.TEXTO))
	if primeros != botones:
		botones.add_child(primeros)
	var opciones := Boton.new("Opciones", juego.abrir.bind("opciones"), Estilo.TEXTO)
	var ultimos := Estilo.fila(10)
	(ultimos if Movil.activo else botones).add_child(opciones)
	ultimos.add_child(Boton.new("Créditos", juego.abrir.bind("creditos"), Estilo.TEXTO))
	ultimos.add_child(Boton.new("Salir", juego.salir, Estilo.APAGADO))
	botones.add_child(ultimos)
	columna.add_child(botones)
	var version := _texto(Estilo.etiqueta("Versión %s" % ProjectSettings.get_setting("application/config/version"), Estilo.APAGADO, 13))
	add_child(version)
	version.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT, Control.PRESET_MODE_MINSIZE, 16)


func _texto(e: Label) -> Label:
	e.autowrap_mode = TextServer.AUTOWRAP_OFF
	e.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return e
