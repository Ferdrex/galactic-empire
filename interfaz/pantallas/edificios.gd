class_name PantallaEdificios
extends Ventana


func _construir() -> void:
	var partida := juego.partida
	var p: Dictionary = partida.planeta_elegido()
	var actuales := Imperio.edificios(partida.jugador, p)
	var ranuras := Planetas.ranuras(p)
	encabezar("Edificios", "%s · %d de %d ranuras · %s recursos" % [p.nombre, actuales.size(), ranuras, Util.abreviar(partida.jugador.rec)])
	if actuales:
		tarjeta("Construidos", func() -> void:
			for id: String in actuales:
				var edificio: Dictionary = Datos.reglas.edificios[id]
				dato(edificio.nombre, edificio.efecto))
	if actuales.size() >= ranuras:
		parrafo("Sin ranuras. El radio del mundo limita la obra.", Estilo.ROJO)
		return
	for id: String in Datos.reglas.edificios:
		var edificio: Dictionary = Datos.reglas.edificios[id]
		tarjeta(edificio.nombre, func() -> void:
			nota(edificio.efecto)
			if Imperio.puede_construir(actuales, id):
				var costo := Imperio.costo_edificio(partida.jugador, id)
				boton("Construir · %s recursos" % Util.abreviar(costo), juego.ordenar.bind(partida.construir.bind(id))) \
						.bloquear(partida.jugador.rec < costo)
			else:
				nota("Ya construido", Estilo.VERDE))
