class_name PantallaCronica
extends Ventana
## La historia de la partida, que se puede guardar como imagen o copiar.

const HITOS_EN_LAMINA := 9


func _construir() -> void:
	color = Estilo.MORADO
	ancho = 640.0
	var j := juego.partida.jugador
	var cronica := Cronica.crear(j)
	encabezar(cronica.titulo, "Universo %s · %s" % [j.seedLabel, Datos.reglas.dificultades[j.dificultad].nombre])
	parrafo(cronica.resumen)
	tarjeta("Cifras del reinado", agregar.bind(_cifras(cronica)), Estilo.DORADO)
	tarjeta("Momentos del reinado", func() -> void:
		for hito: String in cronica.hitos:
			nota(hito, Estilo.TEXTO)
		if not cronica.hitos:
			nota("Todavía no ha pasado nada que merezca un cronista."))
	if cronica.logros:
		tarjeta("Logros · %d de %d" % [cronica.logros.size(), Datos.reglas.logros.size()], func() -> void:
			for id: String in cronica.logros:
				dato(Datos.reglas.logros[id].nombre, Datos.reglas.logros[id].desc, Estilo.APAGADO))
	boton("Guardar como imagen", _guardar_imagen, Estilo.CIAN)
	boton("Copiar como texto", func() -> void:
		DisplayServer.clipboard_set(Cronica.como_texto(j))
		juego.avisar("Crónica copiada"), Estilo.CIAN)


func _cifras(cronica: Dictionary) -> GridContainer:
	var rejilla := GridContainer.new()
	rejilla.columns = 4
	rejilla.add_theme_constant_override("v_separation", 12)
	for cifra: Array in cronica.cifras:
		var celda := Estilo.columna(0)
		celda.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		celda.add_child(Estilo.titulo(Util.abreviar(cifra[1]), Estilo.DORADO, 22))
		celda.add_child(Estilo.etiqueta(cifra[0], Estilo.APAGADO, 13))
		rejilla.add_child(celda)
	return rejilla


func _guardar_imagen() -> void:
	var lienzo := SubViewport.new()
	lienzo.size = Vector2i(1080, 1350)
	lienzo.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	lienzo.add_child(_lamina())
	add_child(lienzo)
	# Un cuadro para colocar los textos y otro para dibujarlos.
	await get_tree().process_frame
	await get_tree().process_frame
	await RenderingServer.frame_post_draw
	var imagen := lienzo.get_texture().get_image()
	lienzo.queue_free()
	var carpeta := OS.get_system_dir(OS.SYSTEM_DIR_PICTURES)
	if not carpeta:
		carpeta = OS.get_user_data_dir()
	var ruta := carpeta.path_join("cronica-%s-turno-%d.png" % [juego.partida.jugador.seedLabel.validate_filename(), juego.partida.jugador.turno])
	if imagen and imagen.save_png(ruta) == OK:
		juego.avisar("Imagen guardada en " + ruta)
	else:
		juego.avisar("No se pudo guardar la imagen")


func _lamina() -> Control:
	var j := juego.partida.jugador
	var cronica := Cronica.crear(j)
	var fondo := PanelContainer.new()
	fondo.theme = Estilo.tema()
	fondo.set_anchors_preset(Control.PRESET_FULL_RECT)
	fondo.add_theme_stylebox_override("panel", Estilo.caja(Estilo.FONDO, Estilo.DORADO, 0, 0))
	var columna := Estilo.columna(26)
	for linea: Label in [
		Estilo.titulo(ProjectSettings.get_setting("application/config/name"), Estilo.CIAN, 30),
		Estilo.titulo(cronica.titulo, Estilo.DORADO, 58),
		Estilo.etiqueta(cronica.resumen, Estilo.TEXTO, 28),
	]:
		linea.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		columna.add_child(linea)
	var rejilla := GridContainer.new()
	rejilla.columns = 4
	rejilla.add_theme_constant_override("v_separation", 24)
	for cifra: Array in cronica.cifras:
		var celda := Estilo.columna(0)
		celda.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		celda.add_child(Estilo.titulo(Util.abreviar(cifra[1]), Estilo.DORADO, 46))
		celda.add_child(Estilo.etiqueta(cifra[0], Estilo.APAGADO, 20))
		rejilla.add_child(celda)
	columna.add_child(rejilla)
	columna.add_child(Estilo.titulo("Momentos del reinado", Estilo.CIAN, 28))
	for hito: String in cronica.hitos.slice(-HITOS_EN_LAMINA):
		columna.add_child(Estilo.etiqueta(hito, Estilo.TEXTO, 23))
	var pie := Estilo.etiqueta("Universo %s" % j.seedLabel, Estilo.APAGADO, 20)
	pie.size_flags_vertical = Control.SIZE_EXPAND | Control.SIZE_SHRINK_END
	pie.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	columna.add_child(pie)
	fondo.add_child(Estilo.margen(columna, 80, 70))
	return fondo
