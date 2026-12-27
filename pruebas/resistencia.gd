extends SceneTree
## Usa el juego sin parar y con el dibujo encendido, en busca de cierres y parones:
## destruye mundos, abre pantallas, ve batallas y entra y sale de la partida.
##
##   godot --path . --audio-driver Dummy -s pruebas/resistencia.gd -- [vueltas]
##
## Escribe cuánto tarda el cuadro más lento de cada paso y cuánta memoria queda en uso.

const CARPETA := "user://prueba_resistencia"
const RANURA := 1

var _juego: Juego
var _fallos := 0


func _initialize() -> void:
	_probar.call_deferred()


func _probar() -> void:
	seed(5)
	Ajustes.ruta = CARPETA + "_ajustes.cfg"
	var argumentos := OS.get_cmdline_user_args()
	var vueltas := int(argumentos[0]) if argumentos else 3
	_juego = (load("res://juego/juego.tscn") as PackedScene).instantiate()
	_juego.carpeta = CARPETA
	root.add_child(_juego)
	while not _juego._menu.visible:
		await process_frame
	await _medir("menú", 1.0)
	var nodos := 0
	for vuelta in vueltas:
		print("--- Vuelta %d" % (vuelta + 1))
		_juego.empezar("equilibrado", "RESISTE%d" % vuelta)
		_juego._tutorial._terminar()
		var j := _juego.partida.jugador
		j.flota = 40
		j.sold = 90000
		await _medir("sistema", 0.5)
		for nombre: String in ["astillero", "mapa", "ciencia", "imperio", "cronica", "opciones", "astillero"]:
			_juego.abrir(nombre)
			await _medir(nombre, 0.5)
		for salto in 3:
			j.rec = 90000
			j.acciones = 5
			j.pendingEvent = null
			_juego._al_cerrar()
			_juego.explorar()
			await _medir("salto", Juego.DURACION_SALTO + 0.2)
			_juego.partida.cerrar_hallazgo()
			for i in _juego.partida.sistema.planetas.size():
				await _mundo(i)
		_juego.avanzar_turno()
		await _medir("turno", 0.3)
		_juego.volver_al_menu()
		await _medir("menú", 0.5)
		# El menú enseña un sistema al azar: se cambia por uno fijo para poder comparar.
		_juego._vista.mostrar(Generador.sistema_inicial(Rng.new(1)), -1)
		await _medir("menú fijo", 0.3)
		var quedan := int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT))
		print("Nodos: %d · objetos: %d · vídeo: %.0f MB" % [quedan, Performance.get_monitor(Performance.OBJECT_COUNT),
			Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0])
		if nodos and quedan > nodos:
			_fallar("se acumulan nodos: %d después de %d" % [quedan, nodos])
		# La primera vuelta crea cosas que ya no se repiten: cuenta desde la segunda.
		if vuelta:
			nodos = quedan
	_juego.queue_free()
	await process_frame
	await process_frame
	Guardado.borrar(RANURA, CARPETA)
	DirAccess.remove_absolute(CARPETA)
	DirAccess.remove_absolute(Ajustes.ruta)
	print("Todo correcto" if _fallos == 0 else "%d fallos" % _fallos)
	quit(mini(_fallos, 1))


## Mira la ficha de un mundo; si está habitado hay batalla, y al final se destruye.
func _mundo(indice: int) -> void:
	var partida := _juego.partida
	var p: Dictionary = partida.sistema.planetas[indice]
	if p.esCapital or p.estado == "destruido":
		return
	p.conocimiento = "estudiado"
	_juego._cerrar_ventana()
	_juego.elegir_mundo(indice)
	await _medir("ficha " + p.tipo, 0.5)
	if p.civ:
		_juego._mostrar_batalla(p, p.civ.duplicate(true)) if partida.ultimo_resultado and "fuerzaRatio" in partida.ultimo_resultado else _juego.actuar("invadir")
		await _medir("batalla", 2.5)
		_juego._terminar_transicion()
		_juego._cerrar_batalla()
	partida.elegir(indice)
	for intento in 40:
		if p.estado == "destruido":
			break
		partida.jugador.acciones = 5
		partida.jugador.rec = 90000
		partida.jugador.flota = 40
		partida.jugador.sold = 90000
		_juego._terminar_transicion()
		_juego.actuar("destruir")
	if p.estado == "destruido":
		await _medir("destruir " + p.tipo, Explosion.DURACION + 0.4)
		if _juego.pantalla != "resultado" and not partida.jugador.victoria:
			_fallar("tras destruir se ve «%s»" % _juego.pantalla)
	partida.jugador.derrota = false
	partida.jugador.pendingEvent = null


## Deja pasar unos segundos de juego y anota el cuadro más lento.
func _medir(paso: String, segundos: float) -> void:
	var peor := 0.0
	var cuadros := 0
	var restante := segundos
	var antes := Time.get_ticks_usec()
	while restante > 0.0 or cuadros < 3:
		await process_frame
		var ahora := Time.get_ticks_usec()
		peor = maxf(peor, (ahora - antes) / 1000.0)
		antes = ahora
		cuadros += 1
		restante -= root.get_process_delta_time()
	print("%-22s peor cuadro %6.0f ms en %d cuadros" % [paso, peor, cuadros])


func _fallar(motivo: String) -> void:
	_fallos += 1
	print("FALLO  " + motivo)
