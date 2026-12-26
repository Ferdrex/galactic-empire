class_name PantallaAyuda
extends Ventana


func _construir() -> void:
	encabezar("Cómo se juega")
	for regla: String in Datos.lecturas.como_se_juega:
		parrafo("• " + regla)
	boton("Entendido", cerrada.emit)
