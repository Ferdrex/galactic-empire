class_name PantallaResultado
extends Ventana

const EFECTOS := {
	"rep": "Reputación",
	"flota": "Naves",
	"sold": "Soldados",
	"rec": "Recursos",
	"ciencia": "Ciencia",
	"influencia": "Influencia",
	"artefactos": "Artefactos",
}


func _construir() -> void:
	var r: Dictionary = juego.partida.ultimo_resultado
	color = Estilo.POR_NOMBRE[r.color]
	encabezar(r.titulo)
	for mensaje: String in r.mensajes:
		parrafo(mensaje)
	for clave: String in EFECTOS:
		var cambio: int = r.get(clave, 0)
		if cambio:
			dato(EFECTOS[clave], Util.con_signo(cambio), Estilo.VERDE if cambio > 0 else Estilo.ROJO)
	boton("Continuar", cerrada.emit)
