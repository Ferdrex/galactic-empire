class_name PantallaCiencia
extends Ventana


func _construir() -> void:
	color = Estilo.CIAN
	var partida := juego.partida
	var j := partida.jugador
	encabezar("Centro de investigación", "%s recursos · %d ciencia · %d tecnologías" % [Util.abreviar(j.rec), j.ciencia, j.techs.size()])
	nota("Cada tecnología encarece las siguientes. Investigar no gasta acciones.")
	for id: String in Datos.reglas.tecnologias:
		var tecnologia: Dictionary = Datos.reglas.tecnologias[id]
		tarjeta(tecnologia.nombre, func() -> void:
			nota(tecnologia.desc)
			if id in j.techs:
				nota("Ya investigada", Estilo.VERDE)
				return
			var costo := Imperio.costo_tecnologia(j, id, partida.sistemas)
			boton("Investigar · %s rec" % Util.abreviar(costo), juego.ordenar.bind(partida.investigar.bind(id))).bloquear(j.rec < costo))
