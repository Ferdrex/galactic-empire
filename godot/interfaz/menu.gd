class_name Menu
extends Control
## Portada del juego.


func _init(juego: Juego) -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)
	var columna := Estilo.columna(14)
	columna.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	columna.offset_left = 90
	columna.alignment = BoxContainer.ALIGNMENT_CENTER
	columna.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(columna)
	columna.add_child(_texto(Estilo.titulo("FERDREX GAMES STUDIOS", Color(Estilo.DORADO, 0.8), 14)))
	columna.add_child(_texto(Estilo.titulo("GALACTIC\nEMPIRE", Estilo.DORADO, 76)))
	columna.add_child(_texto(Estilo.etiqueta("Cada mundo es un lugar que podrías recordar", Estilo.APAGADO, 16)))
	var hueco := Control.new()
	hueco.custom_minimum_size.y = 24
	columna.add_child(hueco)
	var botones := Estilo.columna(10)
	botones.custom_minimum_size.x = 320
	botones.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	botones.add_child(Boton.new("Jugar", juego.abrir.bind("partidas")))
	botones.add_child(Boton.new("Cómo se juega", juego.abrir.bind("ayuda"), Estilo.TEXTO))
	botones.add_child(Boton.new("Ver cinemática", juego.ver_cinematica, Estilo.TEXTO))
	botones.add_child(Boton.new("Opciones", juego.abrir.bind("opciones"), Estilo.TEXTO))
	botones.add_child(Boton.new("Salir", juego.salir, Estilo.APAGADO))
	columna.add_child(botones)


func _texto(e: Label) -> Label:
	e.autowrap_mode = TextServer.AUTOWRAP_OFF
	e.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return e
