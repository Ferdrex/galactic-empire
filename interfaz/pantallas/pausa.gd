class_name PantallaPausa
extends Ventana


func _construir() -> void:
	encabezar("Pausa", "Universo %s · ranura %d" % [juego.partida.jugador.seedLabel, juego.ranura])
	boton("Reanudar", cerrada.emit)
	boton("Guardar partida", juego.guardar_a_mano)
	boton("Crónica del reinado", juego.abrir.bind("cronica"), Estilo.MORADO)
	boton("Opciones", juego.abrir.bind("opciones"), Estilo.CIAN)
	boton("Cómo se juega", juego.abrir.bind("ayuda"), Estilo.CIAN)
	boton("Repetir el tutorial", juego.repetir_tutorial, Estilo.CIAN)
	boton("Volver al menú", juego.volver_al_menu, Estilo.APAGADO)
	nota("La partida se guarda sola después de cada decisión.")
	if not Movil.activo:
		nota("Teclas: Esc pausa · 1 a 9 mundo · E explorar · M mapa · T turno · B astillero · C ciencia · I imperio · F11 pantalla completa")
