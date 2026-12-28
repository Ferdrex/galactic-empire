extends SceneTree
## Juega con la interfaz pulsando botones al azar, como lo haría una persona, y
## comprueba que nunca se queda sin salida y que pasa por todas las pantallas.
##
##   godot --headless --path . -s pruebas/comprobar_interfaz.gd
##
## Con «-- semilla» cambia la secuencia de pulsaciones. Con «-- --movil», juega con la
## interfaz del celular.

const PULSACIONES := 1500
## Botones que sacarían de la partida o no llevan a ninguna parte.
const EVITAR := ["Salir", "Ver cinemática", "Volver al menú", "Borrar", "Opciones", "Cómo se juega", "Créditos",
	"Guardar como imagen", "Copiar como texto"]

## Cada semilla usa su carpeta para poder lanzar varias pruebas a la vez.
var _carpeta := "user://prueba_interfaz"
var _fallos := 0
var _vistas := {}


func _initialize() -> void:
	_probar.call_deferred()


func _probar() -> void:
	var argumentos := _argumentos()
	var semilla := int(argumentos[0]) if argumentos else 7
	seed(semilla)
	_carpeta += "_%d%s" % [semilla, "_movil" if Movil.activo else ""]
	Ajustes.ruta = _carpeta + "_ajustes.cfg"
	var juego: Juego = (load("res://juego/juego.tscn") as PackedScene).instantiate()
	juego.carpeta = _carpeta
	juego.con_carga = false
	for ranura in range(1, Guardado.RANURAS + 1):
		Guardado.borrar(ranura, _carpeta)
	root.add_child(juego)
	await process_frame

	_exigir(_pulsar("Jugar", juego), "el menú abre las partidas")
	_exigir(_pulsar("Nueva partida", juego), "una ranura vacía ofrece empezar")
	_exigir(_pulsar("Despertar el Imperio", juego), "se puede empezar una partida")
	_exigir(juego.partida != null, "la partida empieza")
	await _tutorial(juego)
	await _ganar(juego)

	var turnos := 0
	var finales := 0
	for i in PULSACIONES:
		_vistas[juego.pantalla] = true
		if juego.pantalla == "final":
			finales += 1
			if not _pulsar("Seguir gobernando", juego):
				juego.empezar(["pacifista", "equilibrado", "tirano"].pick_random(), "")
				_vistas["derrota"] = true
				continue
		# Recursos de sobra para que el azar llegue a todas partes.
		if i % 40 == 0 and juego.partida:
			juego.partida.jugador.rec += 20000
		var botones := _botones(juego).filter(func(b: Boton) -> bool: return b.texto() not in EVITAR)
		if not botones:
			_exigir(false, "sin botones en la pantalla «%s»" % juego.pantalla)
			break
		var boton: Boton = botones.pick_random()
		if boton.texto() == "Avanzar turno":
			turnos += 1
		boton.pressed.emit()
		_saltar(juego)
		if i % 25 == 0:
			await process_frame
	_exigir("batalla" in _vistas, "se vio una batalla")
	for nombre: String in Juego._pantallas:
		if nombre not in ["opciones", "ayuda", "partidas", "nueva", "final", "creditos"]:
			_exigir(nombre in _vistas, "se pasó por la pantalla «%s»" % nombre)

	_probar_continuar(juego)
	await _accesibilidad(juego)
	for nombre in ["opciones", "ayuda", "creditos", "pausa"]:
		juego.abrir(nombre)
		await process_frame
		_exigir(juego.pantalla == nombre, "abre «%s»" % nombre)
	juego.volver_al_menu()
	juego.queue_free()
	await process_frame
	await process_frame
	for ranura in range(1, Guardado.RANURAS + 1):
		Guardado.borrar(ranura, _carpeta)
	DirAccess.remove_absolute(_carpeta)
	DirAccess.remove_absolute(Ajustes.ruta)
	print("%d pulsaciones, %d turnos, %d finales." % [PULSACIONES, turnos, finales])
	print("Todo correcto" if _fallos == 0 else "%d fallos" % _fallos)
	quit(mini(_fallos, 1))


## Lo que se escribe tras «--», sin la opción del celular.
func _argumentos() -> Array:
	return Array(OS.get_cmdline_user_args()).filter(func(a: String) -> bool: return a != Movil.ARGUMENTO)


## Una partida entera sin ayudas: busca aliados, explora y pasa turnos hasta el final.
func _ganar(juego: Juego) -> void:
	var intentados := {}
	for i in 3000:
		if juego.pantalla == "final" or juego.partida.jugador.turno > 80:
			break
		var j := juego.partida.jugador
		if j.turno not in intentados:
			intentados[j.turno] = {}
		var hechos: Dictionary = intentados[j.turno]
		if juego.pantalla == "ficha":
			var p: Dictionary = juego.partida.sistema.planetas[juego.partida.seleccion]
			hechos[p.id] = hechos.get(p.id, 0) + 1
			var intentar := ["Congeniar / Diplomacia", "Establecer colonia"]
			if p.conocimiento == "detectado":
				intentar = ["Estudiar el mundo"]
			var hecho: bool = j.acciones > 0 and hechos[p.id] < 4 and intentar.any(_pulsar.bind(juego))
			if not hecho:
				_pulsar("×", juego)
		elif juego.pantalla == "suceso":
			_botones(juego)[0].pressed.emit()
		elif juego._ventana:
			_botones(juego)[-1].pressed.emit()
		elif _peligra(juego.partida) and j.rec >= 1000:
			_pulsar("Astillero", juego)
			_botones(juego).filter(func(b: Boton) -> bool: return b.texto().begins_with("+5 naves"))[0].pressed.emit()
			_pulsar("×", juego)
		else:
			var pendiente := -1
			var planetas: Array = juego.partida.sistema.planetas
			for k in planetas.size():
				if j.acciones > 0 and planetas[k].id not in hechos and not Imperio.es_propio(planetas[k]) and planetas[k].estado != "destruido":
					pendiente = k
			if pendiente >= 0:
				juego.elegir_mundo(pendiente)
			else:
				var explorar := _botones(juego).filter(func(b: Boton) -> bool: return b.texto().begins_with("Explorar"))
				if j.acciones > 0 and explorar and juego.partida.jugador.rec >= Imperio.costo_explorar(j, juego.partida.sistemas):
					explorar[0].pressed.emit()
				else:
					_pulsar("Avanzar turno", juego)
		_saltar(juego)
		if i % 25 == 0:
			await process_frame
	var j := juego.partida.jugador
	var final := "turno %d, %s" % [j.turno, j.victoriaTipo if j.victoria else "sin victoria"]
	# Con otras semillas, este jugador tan simple también puede perder.
	if _argumentos():
		print("       partida sin ayudas: " + final)
	else:
		_exigir(j.victoria, "se gana una partida entera sin ayudas (%s)" % final)


## Sigue los pasos en orden y comprueba que el tutorial avanza y se despide.
func _tutorial(juego: Juego) -> void:
	_exigir(juego._tutorial.visible, "la primera partida muestra el tutorial")
	var j := juego.partida.jugador
	j.rec += 5000
	juego.elegir_mundo(0)
	juego.actuar("estudiar")
	juego.actuar("estudiar")
	juego.elegir_mundo(1)
	var tratos := Acciones.disponibles(juego.partida.sistema.planetas[1]).map(func(a: Dictionary) -> String: return a.id)
	juego.actuar(tratos.filter(func(id: String) -> bool: return id in Tutorial.TRATOS)[0])
	_saltar(juego)
	for nombre in ["edificios", "imperio"]:
		juego.partida.elegir(0)
		juego.abrir(nombre)
	juego.avanzar_turno()
	j.pendingEvent = null
	juego.explorar()
	_saltar(juego)
	_exigir(j.tutorial != null and j.tutorial.paso == Datos.textos.tutorial.size() - 1, "el tutorial avanza al hacer lo que pide")
	juego._tutorial._terminar()
	_exigir(not juego._tutorial.visible and not Ajustes.valores.tutorial, "el tutorial termina y no vuelve en la siguiente partida")
	await process_frame


## Termina el fundido y la batalla, si los hay.
func _saltar(juego: Juego) -> void:
	juego._terminar_transicion()
	if juego._batalla:
		_vistas["batalla"] = true
		juego._cerrar_batalla()


## El teclado llega a los botones de la ventana y las opciones de accesibilidad se aplican.
func _accesibilidad(juego: Juego) -> void:
	juego.abrir("pausa")
	_tecla(KEY_TAB)
	await process_frame
	var foco := root.gui_get_focus_owner()
	_exigir(foco != null and juego._ventana.is_ancestor_of(foco), "Tab lleva a un botón de la ventana")
	for i in 30:
		_tecla(KEY_TAB)
		await process_frame
	_exigir(juego._ventana.is_ancestor_of(root.gui_get_focus_owner()), "Tab no sale de la ventana")
	juego.abrir("opciones")
	_exigir(juego._ventana.is_ancestor_of(root.gui_get_focus_owner()), "una ventana abierta con el teclado lo recibe")
	var antes := root.content_scale_factor
	_exigir(_pulsar("Muy grande", juego), "se puede agrandar el texto")
	await process_frame
	_exigir(root.content_scale_factor > antes * 1.1 and juego.pantalla == "opciones", "el tamaño del texto se aplica")
	_pulsar("Normal", juego)
	Ajustes.cambiar("contraste", true)
	juego.redibujar()
	_exigir(Estilo.TEXTO == Color.WHITE, "el contraste alto se aplica")
	Ajustes.cambiar("contraste", false)
	Ajustes.cambiar("menos_movimiento", true)
	juego._transicion("Salto hiperlumínico", "viaje", juego.abrir.bind("mapa"))
	_exigir(juego._cortina.material == null, "sin movimiento, el salto es un fundido")
	_saltar(juego)
	Ajustes.cambiar("menos_movimiento", false)
	juego.redibujar()
	await process_frame


func _tecla(tecla: Key) -> void:
	for pulsada: bool in [true, false]:
		var evento := InputEventKey.new()
		evento.keycode = tecla
		evento.pressed = pulsada
		root.push_input(evento)


func _peligra(partida: Partida) -> bool:
	var enemigo: Variant = Turno.sitiador(partida.sistemas)
	if enemigo == null or partida.jugador.amenazaCapital < 50:
		return false
	return Turno.fuerza_defensa(partida.jugador, []) < Turno.fuerza_asedio(partida.jugador, enemigo)[1]


func _probar_continuar(juego: Juego) -> void:
	var antes := juego.partida.jugador.duplicate(true)
	juego.guardar()
	juego.volver_al_menu()
	_pulsar("Jugar", juego)
	_exigir(_pulsar("Continuar", juego), "la partida guardada se puede continuar")
	_exigir(juego.partida != null and juego.partida.jugador == antes, "la partida continúa donde quedó")


## Botones que una persona podría pulsar ahora mismo.
func _botones(juego: Juego) -> Array:
	var origen: Node = juego._interfaz
	if juego._fondo.visible:
		origen = juego._ventana
	return origen.find_children("*", "Button", true, false).filter(func(b: Node) -> bool:
		return b is Boton and not b.disabled and b.is_visible_in_tree())


func _pulsar(texto: String, juego: Juego) -> bool:
	for boton: Boton in _botones(juego):
		if boton.texto() == texto:
			boton.pressed.emit()
			return true
	return false


func _exigir(condicion: bool, que: String) -> void:
	print(("ok     " if condicion else "FALLO  ") + que)
	if not condicion:
		_fallos += 1
