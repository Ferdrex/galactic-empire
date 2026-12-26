class_name PantallaSuceso
extends Ventana


func _construir() -> void:
	cerrable = false
	var suceso: Dictionary = juego.partida.jugador.pendingEvent
	encabezar(suceso.titulo, "El Imperio espera tu decisión")
	parrafo(suceso.cuerpo)
	for opcion: Dictionary in suceso.opciones:
		var tono := Estilo.ROJO if opcion.id in Eventos.OPCIONES_TURBIAS else Estilo.DORADO
		boton(opcion.label, juego.resolver.bind(opcion.id), tono, opcion.hint)
