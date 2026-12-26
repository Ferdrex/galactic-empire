class_name PantallaCiencia
extends Ventana


func _construir() -> void:
	color = Estilo.CIAN
	var partida := juego.partida
	var j := partida.jugador
	encabezar("Centro de investigación", "%s recursos · %d ciencia · %d tecnologías" % [Util.abreviar(j.rec), j.ciencia, j.techs.size()])
	nota("Cada tecnología encarece las siguientes. Investigar no gasta acciones.")
	_descuentos()
	var orden: Array = Datos.reglas.tecnologias.keys()
	orden = orden.filter(func(id: String) -> bool: return id not in j.techs) + j.techs
	for id: String in orden:
		var tecnologia: Dictionary = Datos.reglas.tecnologias[id]
		tarjeta(tecnologia.nombre, func() -> void:
			nota(tecnologia.desc)
			if id in j.techs:
				nota("Ya investigada", Estilo.VERDE)
				return
			var costo := Imperio.costo_tecnologia(j, id, partida.sistemas)
			boton("Investigar · %s recursos" % Util.abreviar(costo), juego.ordenar.bind(partida.investigar.bind(id))).bloquear(j.rec < costo))


func _descuentos() -> void:
	var j := juego.partida.jugador
	var sistemas := juego.partida.sistemas
	var exoticos := Imperio.nivel_recurso(sistemas, "exoticos")
	var fuentes := [
		["Academia", Imperio.contar_edificios(j, ["academia"]) > 0, "−20%", "construye una"],
		["40 de ciencia", j.ciencia >= 40, "−10%", "tienes %d" % j.ciencia],
		["Mundos con exóticos", exoticos >= 2, "−15%" if exoticos >= 4 else "−8%", "domina uno rico en exóticos"],
		["Mundos con energía", Imperio.nivel_recurso(sistemas, "energia") >= 5, "−5%", "domina varios"],
	]
	tarjeta("Descuentos", func() -> void:
		for fuente: Array in fuentes:
			dato(fuente[0], fuente[2] if fuente[1] else fuente[3], Estilo.VERDE if fuente[1] else Estilo.APAGADO))
