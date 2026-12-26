class_name PantallaFinal
extends Ventana
## Victoria o derrota.


func _construir() -> void:
	cerrable = false
	var j := juego.partida.jugador
	var victoria: bool = j.victoria and not j.derrota
	color = Estilo.DORADO if victoria else Estilo.ROJO
	encabezar("Emperador galáctico" if victoria else "El Imperio cae")
	parrafo(Datos.lecturas.victorias[j.victoriaTipo] if victoria else "El Trono se apaga. Sin corona, sin temor, sin mapa.")
	if victoria:
		dato("Senda", Util.mayuscula(j.victoriaTipo), Estilo.DORADO)
	var cronica := Cronica.crear(j)
	for cifra: Array in cronica.cifras:
		dato(cifra[0], Util.abreviar(cifra[1]))
	if victoria:
		boton("Seguir gobernando", juego.seguir_gobernando)
	boton("Volver al menú", juego.volver_al_menu, Estilo.APAGADO)
	tarjeta("Últimos hechos", func() -> void:
		for hito: String in cronica.hitos:
			nota(hito))
