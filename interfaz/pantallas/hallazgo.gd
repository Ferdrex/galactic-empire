class_name PantallaHallazgo
extends Ventana


func _construir() -> void:
	color = Estilo.MORADO
	var hallazgo: Dictionary = juego.partida.jugador.discovery
	encabezar(hallazgo.titulo, Datos.lecturas.hallazgos[hallazgo.kind])
	parrafo(hallazgo.cuerpo)
	boton("Anotar en el archivo", cerrada.emit)
