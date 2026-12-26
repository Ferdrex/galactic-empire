class_name PantallaAstillero
extends Ventana


func _construir() -> void:
	var j := juego.partida.jugador
	encabezar("Astillero imperial", "%s recursos · %d naves · %s soldados" % [Util.abreviar(j.rec), j.flota, Util.abreviar(j.sold)])
	nota("Mantener la flota, las tropas y los mundos cuesta %s rec por turno." % Util.abreviar(Imperio.gastos(j)))
	tarjeta("Naves", _ofertas.bind(Datos.reglas.ofertas_naves, juego.partida.comprar_naves, "naves", Estilo.CIAN))
	tarjeta("Soldados", _ofertas.bind(Datos.reglas.ofertas_soldados, juego.partida.comprar_soldados, "soldados", Estilo.VERDE), Estilo.VERDE)


func _ofertas(ofertas: Array, comprar: Callable, que: String, tono: Color) -> void:
	for i in ofertas.size():
		var cantidad: int = ofertas[i][0]
		var costo: int = ofertas[i][1]
		var unidad := que if cantidad > 1 else que.trim_suffix("s")
		boton("+%s %s · %s rec" % [Util.abreviar(cantidad), unidad, Util.abreviar(costo)], juego.ordenar.bind(comprar.bind(i)), tono) \
				.bloquear(juego.partida.jugador.rec < costo)
