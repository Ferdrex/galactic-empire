class_name PantallaPartidas
extends Ventana


func _construir() -> void:
	encabezar("Partidas", "Cada ranura es independiente")
	for ranura in range(1, Guardado.RANURAS + 1):
		var datos := Guardado.resumen(ranura, juego.carpeta)
		tarjeta("Ranura %d" % ranura, func() -> void:
			if not datos:
				boton("Nueva partida", juego.preparar_partida.bind(ranura))
				return
			nota("Turno %d · %d mundos · %s · %s" % [datos.turno, datos.mundos, Datos.reglas.dificultades[datos.dificultad].nombre, datos.codigo])
			boton("Continuar", juego.continuar.bind(ranura))
			boton("Borrar", juego.confirmar.bind("Borrar la ranura %d" % ranura, "La partida se pierde para siempre.", juego.borrar.bind(ranura)), Estilo.ROJO), Estilo.DORADO)
