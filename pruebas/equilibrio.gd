extends SceneTree
## Juega muchas partidas con estilos distintos y resume cuánto duran y cómo acaban.
## Sirve para ajustar las reglas; no es una prueba que apruebe o falle.
##
##   godot --headless --path . -s pruebas/equilibrio.gd -- [partidas] [turnos]

const Jugador := preload("res://pruebas/jugador_automatico.gd")


func _initialize() -> void:
	var argumentos := OS.get_cmdline_user_args()
	var partidas := int(argumentos[0]) if argumentos.size() > 0 else 20
	var turnos := int(argumentos[1]) if argumentos.size() > 1 else 80
	print("%-12s %-12s %6s %6s %6s  %s" % ["dificultad", "estilo", "gana", "cae", "turno", "sendas y turnos (mín-máx)"])
	for dificultad: String in Datos.reglas.dificultades:
		for estilo: String in Jugador.ESTILOS:
			_resumir(dificultad, estilo, partidas, turnos)
	quit()


func _resumir(dificultad: String, estilo: String, partidas: int, turnos: int) -> void:
	var victorias := []
	var caidas := 0
	var sendas := {}
	for i in partidas:
		var j := Jugador.jugar(dificultad, estilo, "EQ-%d" % i, turnos).jugador
		if j.victoria:
			victorias.append(j.turno)
			sendas[j.victoriaTipo] = sendas.get(j.victoriaTipo, 0) + 1
		elif j.derrota:
			caidas += 1
	victorias.sort()
	var mediana := str(victorias[victorias.size() / 2]) if victorias else "-"
	var rango := "%d-%d" % [victorias[0], victorias[-1]] if victorias else ""
	print("%-12s %-12s %5d%% %5d%% %6s  %s %s" % [
		dificultad, estilo, victorias.size() * 100 / partidas, caidas * 100 / partidas, mediana, sendas, rango])
