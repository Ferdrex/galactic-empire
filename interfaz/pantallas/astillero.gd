class_name PantallaAstillero
extends Ventana


func _construir() -> void:
	ancho = 860.0 if Movil.activo else 620.0
	var j := juego.partida.jugador
	encabezar("Astillero imperial", "%s recursos · %d naves · %s soldados" % [Util.abreviar(j.rec), j.flota, Util.abreviar(j.sold)])
	fijar(Hangar.new(j))
	tarjeta("Poder de combate", _poder, Estilo.ROJO)
	nota("Mantener la flota, las tropas y los mundos cuesta %s recursos por turno." % Util.abreviar(Imperio.gastos(j)))
	tarjeta("Naves", _ofertas.bind(Datos.reglas.ofertas_naves, juego.partida.comprar_naves, "naves", Estilo.CIAN))
	tarjeta("Soldados", _ofertas.bind(Datos.reglas.ofertas_soldados, juego.partida.comprar_soldados, "soldados", Estilo.VERDE), Estilo.VERDE)


func _poder() -> void:
	var j := juego.partida.jugador
	var capital: Dictionary = juego.partida.sistemas[0].planetas[0]
	dato("Fuerza de ataque", str(roundi(Acciones.poder_ataque(j))))
	var defensa := Turno.fuerza_defensa(j, Imperio.edificios(j, capital))
	var enemigo: Variant = Turno.sitiador(juego.partida.sistemas)
	if enemigo == null:
		dato("Defensa del Trono", Util.abreviar(defensa))
		return
	var asedio: float = Turno.fuerza_asedio(j, enemigo)[1]
	dato("Defensa del Trono", "%s · un asedio hoy llegaría a %s" % [Util.abreviar(defensa), Util.abreviar(asedio)], Estilo.VERDE if defensa >= asedio else Estilo.ROJO)


func _ofertas(ofertas: Array, comprar: Callable, que: String, tono: Color) -> void:
	for i in ofertas.size():
		var cantidad: int = ofertas[i][0]
		var costo: int = ofertas[i][1]
		var unidad := que if cantidad > 1 else que.trim_suffix("s")
		boton("+%s %s · %s recursos" % [Util.abreviar(cantidad), unidad, Util.abreviar(costo)], juego.ordenar.bind(comprar.bind(i)), tono) \
				.bloquear(juego.partida.jugador.rec < costo)
