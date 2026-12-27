extends SceneTree
## Un mono al teclado: clics, rueda, arrastres y teclas al azar, sin esperar a que
## terminen los fundidos ni las batallas. Busca errores que cerrarían el ejecutable.
##
##   godot --headless --fixed-fps 30 --path . -s pruebas/mono.gd -- [semilla] [acciones]
##
## Los fallos salen como «SCRIPT ERROR» en la salida.

const TECLAS := [KEY_ESCAPE, KEY_ESCAPE, KEY_ENTER, KEY_SPACE, KEY_TAB, KEY_UP, KEY_DOWN, KEY_E, KEY_T, KEY_M, KEY_B]
const PROHIBIDOS := ["Salir", "Guardar como imagen", "Copiar como texto"]

var _juego: Juego


func _initialize() -> void:
	_probar.call_deferred()


func _probar() -> void:
	var argumentos := OS.get_cmdline_user_args()
	var semilla := int(argumentos[0]) if argumentos else 1
	var acciones := int(argumentos[1]) if argumentos.size() > 1 else 4000
	seed(semilla)
	var carpeta := "user://prueba_mono_%d" % semilla
	Ajustes.ruta = carpeta + "_ajustes.cfg"
	_juego = (load("res://juego/juego.tscn") as PackedScene).instantiate()
	_juego.carpeta = carpeta
	_juego.con_carga = false
	root.add_child(_juego)
	await process_frame
	var vistas := {}
	var destruidos := 0
	for i in acciones:
		vistas[_juego.pantalla] = true
		var j: Variant = _juego.partida.jugador if _juego.partida else null
		if j and i % 30 == 0:
			j.rec += 20000
			j.acciones = maxi(j.acciones, 3)
			j.flota = maxi(j.flota, 12)
			j.sold = maxi(j.sold, 40000)
		var suerte := randf()
		if suerte < 0.62:
			var botones := root.find_children("*", "Boton", true, false).filter(func(b: Boton) -> bool:
				return b.is_visible_in_tree() and not b.disabled and b.texto() not in PROHIBIDOS)
			if botones:
				var boton: Boton = botones.pick_random()
				if boton.texto() == "Destruir el planeta":
					destruidos += 1
				_clic(boton.get_global_rect().get_center())
		elif suerte < 0.74:
			_clic(Vector2(randf(), randf()) * root.get_visible_rect().size)
		elif suerte < 0.8 and _juego.partida:
			_clic(_juego._vista.posicion_en_pantalla(randi() % _juego.partida.sistema.planetas.size()))
		elif suerte < 0.9:
			for pulsada: bool in [true, false]:
				var tecla := InputEventKey.new()
				tecla.keycode = TECLAS.pick_random() if pulsada else KEY_ESCAPE
				tecla.pressed = pulsada
				root.push_input(tecla)
		else:
			_boton_raton(Vector2(randf(), randf()) * root.get_visible_rect().size, [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN].pick_random(), true)
		# Casi siempre pulsa deprisa; a veces deja que todo termine.
		for k in ([1, 1, 2, 5, 20, 90].pick_random() as int):
			await process_frame
	_juego.queue_free()
	await process_frame
	await process_frame
	for ranura in range(1, Guardado.RANURAS + 1):
		Guardado.borrar(ranura, carpeta)
	DirAccess.remove_absolute(carpeta)
	DirAccess.remove_absolute(Ajustes.ruta)
	print("Semilla %d: %d acciones, %d mundos destruidos, %d pantallas. Terminado." % [semilla, acciones, destruidos, vistas.size()])
	quit()


func _clic(punto: Vector2) -> void:
	_boton_raton(punto, MOUSE_BUTTON_LEFT, true)
	_boton_raton(punto, MOUSE_BUTTON_LEFT, false)


func _boton_raton(punto: Vector2, cual: MouseButton, pulsado: bool) -> void:
	var evento := InputEventMouseButton.new()
	evento.button_index = cual
	evento.position = root.get_final_transform() * punto
	evento.global_position = evento.position
	evento.pressed = pulsado
	root.push_input(evento)
