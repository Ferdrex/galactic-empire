class_name Juego
extends Node
## Une las reglas (Partida), la vista 3D y las pantallas. Las pantallas piden aquí
## las órdenes; tras cada una se guarda, se actualiza la vista y se decide qué mostrar.

const CINEMATICA := "res://assets/video/cinematica-batalla.ogv"
const DURACION_TRANSICION := 0.9
const DURACION_SALTO := 1.7
const SALTO := preload("res://interfaz/salto.gdshader")
## Cada cuántos segundos se anota la fluidez en el registro (user://logs).
const REGISTRO_FLUIDEZ := 20.0
## Milisegundos a partir de los que un cuadro se anota como parón.
const PARON := 400
const AMENAZA_CON_MUSICA := 40

static var _pantallas := {
	"ficha": FichaMundo,
	"edificios": PantallaEdificios,
	"mapa": PantallaMapa,
	"astillero": PantallaAstillero,
	"ciencia": PantallaCiencia,
	"imperio": PantallaImperio,
	"suceso": PantallaSuceso,
	"informe": PantallaInforme,
	"resultado": PantallaResultado,
	"hallazgo": PantallaHallazgo,
	"final": PantallaFinal,
	"cronica": PantallaCronica,
	"pausa": PantallaPausa,
	"opciones": PantallaOpciones,
	"ayuda": PantallaAyuda,
	"creditos": PantallaCreditos,
	"partidas": PantallaPartidas,
	"nueva": PantallaNuevaPartida,
}

## Las pruebas usan otra carpeta para no tocar las partidas del jugador.
var carpeta := Guardado.CARPETA
var partida: Partida
var ranura := 1
## Las pruebas sin dibujo no tienen nada que preparar.
var con_carga := DisplayServer.get_name() != "headless"
var pantalla := ""

var _ventana: Ventana
var _vista := SistemaSolar.new()
var _sonido := Sonido.new()
var _interfaz := Control.new()
var _fondo := ColorRect.new()
var _centro := CenterContainer.new()
var _barra := Barra.new(self)
var _alto_barra := Barra.ALTO_SUPERIOR
var _menu: Menu
var _tutorial := Tutorial.new(self)
var _batalla: VistaBatalla
var _aviso := Estilo.etiqueta("", Estilo.TEXTO, 16, false)
var _tiempo_aviso: Tween
var _cortina := ColorRect.new()
var _rotulo := Estilo.titulo("", Estilo.DORADO, 26)
var _tiempo_cortina: Tween
## Velo que se aclara al entrar y salir de una partida. No detiene al jugador.
var _velo := ColorRect.new()
var _tiempo_velo: Tween
var _con_teclado := false
var _video := VideoStreamPlayer.new()
var _ultimo_cuadro := 0
var _medida := Vector2i.ZERO


func _ready() -> void:
	Ajustes.cargar()
	if Movil.activo:
		# El botón Atrás de Android cierra ventanas en vez de salir del juego.
		get_tree().quit_on_go_back = false
		get_window().size_changed.connect(_al_cambiar_pantalla)
	add_child(_vista)
	add_child(_sonido)
	_vista.mundo_elegido.connect(elegir_mundo)
	_crear_interfaz()
	if con_carga:
		var carga := Precarga.new(_vista)
		_interfaz.add_child(carga)
		_menu.hide()
		_barra.hide()
		_tutorial.hide()
		await carga.empezar()
	volver_al_menu()
	var reloj := Timer.new()
	reloj.timeout.connect(func() -> void:
		print("Cuadros por segundo: %d (%s)" % [Engine.get_frames_per_second(), _donde()]))
	add_child(reloj)
	reloj.start(REGISTRO_FLUIDEZ)


func _process(_delta: float) -> void:
	var ahora := Time.get_ticks_msec()
	if _ultimo_cuadro and ahora - _ultimo_cuadro > PARON:
		print("Parón de %d ms (%s)" % [ahora - _ultimo_cuadro, _donde()])
	_ultimo_cuadro = ahora


## Nombre de lo que se está viendo, para el registro.
func _donde() -> String:
	if _batalla:
		return "batalla"
	return pantalla if pantalla else "sistema" if partida else "menú"


func _crear_interfaz() -> void:
	var capa := CanvasLayer.new()
	add_child(capa)
	capa.add_child(_interfaz)
	_interfaz.theme = Estilo.tema()
	_interfaz.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_interfaz.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_interfaz.add_child(_barra)
	_barra.alto_cambiado.connect(func(alto: float) -> void:
		_alto_barra = alto
		_tutorial.position.y = alto + (8 if Movil.activo else 14)
		if _ventana and _ventana.lateral:
			_ventana.offset_top = alto + _separacion())
	_menu = Menu.new(self)
	_interfaz.add_child(_menu)

	_interfaz.add_child(_tutorial)

	_fondo.color = Color(Estilo.FONDO, 0.6)
	_fondo.set_anchors_preset(Control.PRESET_FULL_RECT)
	_fondo.gui_input.connect(_al_pulsar_fondo)
	_fondo.hide()
	_interfaz.add_child(_fondo)
	_centro.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_centro.set_anchors_preset(Control.PRESET_FULL_RECT)
	_interfaz.add_child(_centro)

	var marco := CenterContainer.new()
	marco.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	marco.offset_top = 6
	marco.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var panel := PanelContainer.new()
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_theme_stylebox_override("panel", Estilo.caja(Estilo.ELEVADO, Estilo.DORADO, 10, 12))
	panel.add_child(_aviso)
	marco.add_child(panel)
	marco.modulate.a = 0.0
	marco.z_index = 1
	_interfaz.add_child(marco)

	_cortina.color = Estilo.FONDO
	_cortina.set_anchors_preset(Control.PRESET_FULL_RECT)
	_cortina.gui_input.connect(func(evento: InputEvent) -> void:
		if Ventana.es_clic(evento):
			_terminar_transicion())
	_rotulo.set_anchors_preset(Control.PRESET_FULL_RECT)
	_rotulo.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_rotulo.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_rotulo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_cortina.add_child(_rotulo)
	_cortina.hide()
	_interfaz.add_child(_cortina)

	_velo.color = Estilo.FONDO
	_velo.set_anchors_preset(Control.PRESET_FULL_RECT)
	_velo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_interfaz.add_child(_velo)

	_video.stream = load(CINEMATICA)
	_video.expand = true
	_video.bus = "musica"
	_video.set_anchors_preset(Control.PRESET_FULL_RECT)
	_video.finished.connect(_cerrar_cinematica)
	_video.gui_input.connect(func(evento: InputEvent) -> void:
		if Ventana.es_clic(evento):
			_cerrar_cinematica())
	_video.hide()
	_interfaz.add_child(_video)


# --- Menú y partidas ---

func volver_al_menu() -> void:
	partida = null
	_cerrar_ventana()
	_barra.hide()
	_tutorial.hide()
	_menu.show()
	_vista.mostrar(Generador.sistema_inicial(Rng.new(randi())), -1)
	_vista.con_nombres = false
	_vista.lado = SistemaSolar.DERECHA
	_sonido.musica("menu")
	_aclarar(1.2)


func preparar_partida(nueva_ranura: int) -> void:
	ranura = nueva_ranura
	abrir("nueva")


func empezar(dificultad: String, codigo: String) -> void:
	partida = Partida.nueva(dificultad, codigo)
	if Ajustes.valores.tutorial:
		_tutorial.empezar()
	guardar()
	_entrar()


func continuar(otra_ranura: int) -> void:
	var cargada := Guardado.cargar(otra_ranura, carpeta)
	if cargada == null:
		avisar("No se pudo abrir la partida", "error")
		return
	ranura = otra_ranura
	partida = cargada
	_entrar()


func borrar(otra_ranura: int) -> void:
	Guardado.borrar(otra_ranura, carpeta)
	abrir("partidas")


func guardar_a_mano() -> void:
	if guardar():
		avisar("Partida guardada")


func salir() -> void:
	get_tree().quit()


func ver_cinematica() -> void:
	_sonido.pausar_musica(true)
	_video.show()
	_video.play()


func _cerrar_cinematica() -> void:
	_video.stop()
	_video.hide()
	_sonido.pausar_musica(false)


func repetir_tutorial() -> void:
	_tutorial.empezar()
	guardar()
	_mostrar_pendiente()


func _entrar() -> void:
	_menu.hide()
	_barra.show()
	_aclarar(0.8)
	_mostrar_pendiente()


# --- Órdenes del jugador ---

func elegir_mundo(indice: int) -> void:
	if partida and not _fondo.visible and not partida.elegir(indice):
		abrir("ficha")


## Ejecuta una orden de la partida y vuelve a dibujar la pantalla abierta.
func ordenar(orden: Callable) -> bool:
	if not _cumplir(orden):
		return false
	if partida.jugador.victoria:
		_mostrar_pendiente()
	else:
		abrir(pantalla)
	return true


func actuar(accion: String) -> void:
	var p: Dictionary = partida.planeta_elegido()
	# La batalla puede cambiar al pueblo: se muestra al que defendía.
	var defensores: Variant = p.civ.duplicate(true) if p.civ else null
	if not _cumplir(partida.actuar.bind(accion)):
		return
	_tutorial.hecho(accion)
	if accion == "destruir" and partida.ultimo_resultado.exito:
		_destruir(partida.seleccion)
	elif accion == "invadir":
		var despues := abrir.bind("resultado")
		if defensores and Ajustes.valores.batallas:
			despues = _mostrar_batalla.bind(p, defensores)
		_transicion("La flota entra en combate", "combate", despues)
	else:
		abrir("resultado")


func explorar() -> void:
	if _cumplir(partida.explorar):
		_tutorial.hecho("explorar")
		_transicion("Salto hiperlumínico", "viaje", _mostrar_pendiente)


func viajar(id: String) -> void:
	if _cumplir(partida.viajar.bind(id)):
		_transicion("Salto hiperlumínico", "viaje", _mostrar_pendiente)


func avanzar_turno() -> void:
	if _cumplir(partida.siguiente_turno):
		_tutorial.hecho("turno")
		abrir("informe")


func resolver(opcion: String) -> void:
	if _cumplir(partida.resolver_suceso.bind(opcion)):
		abrir("resultado")


func seguir_gobernando() -> void:
	partida.seguir_gobernando()
	guardar()
	_mostrar_pendiente()


func _cumplir(orden: Callable) -> bool:
	var logros: int = partida.jugador.logros.size()
	var motivo: String = orden.call()
	if motivo:
		avisar(motivo, "error")
		return false
	var nuevos: Array = partida.jugador.logros.slice(logros)
	if nuevos:
		avisar("Logro: " + ", ".join(nuevos.map(func(id: String) -> String: return Datos.reglas.logros[id].nombre)), "logro")
	guardar()
	return true


func guardar() -> bool:
	var error := Guardado.guardar(partida, ranura, carpeta)
	if error:
		avisar("No se pudo guardar la partida (%s)" % error_string(error), "error")
	return error == OK


# --- Pantallas ---

func abrir(nombre: String) -> void:
	var lugar := _ventana.desplazamiento() if _ventana and nombre == pantalla else 0
	var foco := _ventana.botones().find(get_viewport().gui_get_focus_owner()) if _ventana and nombre == pantalla else 0
	_poner(_pantallas[nombre].new(self), nombre)
	if _con_teclado:
		_enfocar(maxi(foco, 0))
	_tutorial.hecho(nombre)
	if lugar:
		# El contenido tiene que ocupar su sitio antes de poder desplazarse.
		await get_tree().process_frame
		if _ventana and pantalla == nombre:
			_ventana.desplazar(lugar)


func confirmar(texto: String, aviso: String, accion: Callable) -> void:
	_poner(PantallaConfirmacion.new(self, texto, aviso, accion), "confirmacion")
	if _con_teclado:
		_enfocar(0)


func avisar(texto: String, sonido := "aviso") -> void:
	Sonido.tocar(sonido)
	_aviso.text = texto
	var marco: Control = _aviso.get_parent().get_parent()
	if _tiempo_aviso:
		_tiempo_aviso.kill()
	marco.modulate.a = 1.0
	_tiempo_aviso = create_tween()
	_tiempo_aviso.tween_property(marco, "modulate:a", 0.0, 0.4).set_delay(2.2)


func _poner(ventana: Ventana, nombre: String) -> void:
	var es_nueva := nombre != pantalla
	var habia_fondo := _fondo.visible
	_cerrar_ventana()
	pantalla = nombre
	if es_nueva:
		print("Abrir ", nombre)
	_ventana = ventana
	_ventana.cerrada.connect(_al_cerrar)
	_fondo.visible = not _ventana.lateral
	if _ventana.lateral:
		_interfaz.add_child(_ventana)
		_interfaz.move_child(_ventana, _fondo.get_index())
		_ventana.set_anchors_and_offsets_preset(Control.PRESET_RIGHT_WIDE)
		var lado := maxf(Movil.margen(_interfaz), 8.0) if Movil.activo else 16.0
		_ventana.offset_left = -_ventana.ancho - lado
		_ventana.offset_right = -lado
		_ventana.offset_top = _alto_barra + _separacion()
		_ventana.offset_bottom = -8.0 if Movil.activo else -Barra.ALTO_INFERIOR - 10
	else:
		_centro.add_child(_ventana)
		_ventana.limitar_alto(_interfaz.size.y - 12.0 if Movil.activo else _interfaz.size.y * 0.86)
	_atender_solo_ventana(_fondo.visible)
	if es_nueva:
		Sonido.tocar({"informe": "turno", "suceso": "suceso"}.get(nombre, "abrir"))
		_ventana.aparecer()
		if _fondo.visible and not habia_fondo:
			_fondo.modulate.a = 0.0
			_fondo.create_tween().tween_property(_fondo, "modulate:a", 1.0, Ventana.APARICION)
	_actualizar_vista()


func _separacion() -> float:
	return 6.0 if Movil.activo else 10.0


func interfaz() -> Control:
	return _interfaz


## Ancho de la pantalla sin lo que tapan la cámara o las esquinas del celular.
func ancho_util() -> float:
	return _interfaz.size.x - Movil.margen(_interfaz) * 2.0


## Lo que ocupa a la derecha la ventana lateral, si hay una.
func ancho_lateral() -> float:
	return -_ventana.offset_left if _ventana and _ventana.lateral else 0.0


func _cerrar_ventana() -> void:
	if _ventana:
		_ventana.get_parent().remove_child(_ventana)
		_ventana.queue_free()
	_ventana = null
	pantalla = ""
	_fondo.hide()
	_atender_solo_ventana(false)


## Con una ventana delante, el teclado no alcanza lo que queda detrás.
func _atender_solo_ventana(activo: bool) -> void:
	for detras: Control in [_barra, _menu, _tutorial]:
		detras.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_DISABLED if activo else Control.FOCUS_BEHAVIOR_INHERITED


## Lleva el teclado a un botón de la ventana o, si no hay ninguna, a la barra o al menú.
func _enfocar(indice := 0) -> void:
	var opciones: Array[Node]
	if _ventana:
		opciones = _ventana.botones()
	else:
		opciones = (_barra if partida else _menu).find_children("*", "Boton", true, false)
	if opciones:
		(opciones[mini(indice, opciones.size() - 1)] as Control).grab_focus()


## Rehace todo lo visible tras cambiar el tamaño o los colores.
func redibujar() -> void:
	_interfaz.theme = Estilo.tema()
	var nuevo := Menu.new(self)
	nuevo.visible = _menu.visible
	_menu.add_sibling(nuevo)
	_menu.queue_free()
	_interfaz.remove_child(_menu)
	_menu = nuevo
	if pantalla in _pantallas:
		abrir(pantalla)
	elif Movil.activo:
		_actualizar_vista()


## El celular se giró o la ventana cambió de tamaño: todo se vuelve a medir.
func _al_cambiar_pantalla() -> void:
	var medida := get_window().size
	if medida == _medida:
		return
	_medida = medida
	Ajustes.ajustar_pantalla()
	redibujar.call_deferred()


func _actualizar_vista() -> void:
	if not partida:
		return
	_barra.hueco_derecho = ancho_lateral()
	_barra.actualizar()
	_tutorial.actualizar()
	_vista.mostrar(partida.sistema, partida.seleccion)
	_vista.con_nombres = true
	_vista.lado = SistemaSolar.IZQUIERDA if _ventana and _ventana.lateral else 0.0
	if Movil.activo:
		_vista.lado = SistemaSolar.CON_FICHA_MOVIL if _vista.lado else SistemaSolar.SIN_FICHA_MOVIL
	elif _tutorial.visible:
		# El tutorial ocupa la izquierda.
		_vista.lado -= SistemaSolar.HUECO_TUTORIAL
	var j := partida.jugador
	if j.derrota:
		_sonido.musica("derrota")
	elif j.victoria:
		_sonido.musica("victoria")
	else:
		_sonido.musica("asedio-capital" if j.amenazaCapital >= AMENAZA_CON_MUSICA else "espacio-ambiente")


func _mostrar_batalla(p: Dictionary, defensores: Dictionary) -> void:
	_cerrar_ventana()
	_batalla = VistaBatalla.new(partida, p, defensores)
	_batalla.terminada.connect(_cerrar_batalla)
	_interfaz.add_child(_batalla)
	_interfaz.move_child(_batalla, _cortina.get_index())
	# Mientras tanto no se dibuja el sistema, que quedaría tapado.
	get_viewport().disable_3d = true


func _cerrar_batalla() -> void:
	if not _batalla:
		return
	_batalla.queue_free()
	_batalla = null
	get_viewport().disable_3d = false
	abrir("resultado")


## Lo que el jugador debe ver antes de seguir: final, suceso, hallazgo o el sistema.
func _mostrar_pendiente() -> void:
	var j := partida.jugador
	if j.derrota or j.victoria:
		abrir("final")
	elif j.pendingEvent:
		abrir("suceso")
	elif j.discovery:
		abrir("hallazgo")
	elif partida.seleccion >= 0:
		abrir("ficha")
	else:
		_cerrar_ventana()
		_actualizar_vista()


func _al_cerrar() -> void:
	match pantalla:
		"ficha":
			partida.seleccion = -1
			_mostrar_pendiente()
		"hallazgo":
			partida.cerrar_hallazgo()
			guardar()
			_mostrar_pendiente()
		"nueva", "confirmacion" when partida == null:
			abrir("partidas")
		"cronica" when partida.jugador.victoria or partida.jugador.derrota:
			abrir("final")
		"opciones", "ayuda", "cronica" when partida != null:
			abrir("pausa")
		_ when partida != null:
			_mostrar_pendiente()
		_:
			_cerrar_ventana()


func _al_pulsar_fondo(evento: InputEvent) -> void:
	_fondo.accept_event()
	if Ventana.es_clic(evento) and _ventana and _ventana.cerrable:
		_al_cerrar()


func _aclarar(duracion: float) -> void:
	if _tiempo_velo:
		_tiempo_velo.kill()
	_velo.modulate.a = 1.0
	_tiempo_velo = create_tween()
	_tiempo_velo.tween_property(_velo, "modulate:a", 0.0, duracion).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD)


func _transicion(texto: String, efecto: String, despues: Callable) -> void:
	_sonido.efecto(efecto)
	_rotulo.text = texto
	_cortina.material = null
	var duracion := DURACION_TRANSICION
	if efecto == "viaje" and not Ajustes.valores.menos_movimiento:
		duracion = DURACION_SALTO
		var tunel := ShaderMaterial.new()
		tunel.shader = SALTO
		_cortina.material = tunel
		create_tween().tween_method(func(avance: float) -> void: tunel.set_shader_parameter("avance", avance), 0.0, 1.0, duracion)
	_cortina.modulate.a = 0.0
	_cortina.show()
	_tiempo_cortina = create_tween()
	_tiempo_cortina.tween_property(_cortina, "modulate:a", 1.0, duracion * 0.35)
	_tiempo_cortina.tween_callback(despues)
	_tiempo_cortina.tween_interval(duracion * 0.3)
	_tiempo_cortina.tween_property(_cortina, "modulate:a", 0.0, duracion * 0.35)
	_tiempo_cortina.tween_callback(_cortina.hide)


## El mundo estalla a la vista. La cortina, transparente, impide pulsar nada mientras tanto.
func _destruir(indice: int) -> void:
	if Ajustes.valores.menos_movimiento:
		_transicion("Impacto confirmado", "destruccion", abrir.bind("resultado"))
		return
	print("Destruir un mundo")
	_sonido.efecto("destruccion")
	_cerrar_ventana()
	_cortina.modulate.a = 0.0
	_cortina.show()
	_vista.destruir(indice)
	_tiempo_cortina = create_tween()
	_tiempo_cortina.tween_interval(Explosion.DURACION)
	_tiempo_cortina.tween_callback(abrir.bind("resultado"))
	_tiempo_cortina.tween_callback(_cortina.hide)


## Un clic durante la transición la completa de inmediato.
func _terminar_transicion() -> void:
	if _tiempo_cortina and _tiempo_cortina.is_valid():
		_tiempo_cortina.custom_step(10.0)


func _input(evento: InputEvent) -> void:
	if evento is InputEventMouseButton:
		_con_teclado = false
	elif evento is InputEventKey:
		_con_teclado = true


## El botón o el gesto Atrás de Android.
func _notification(que: int) -> void:
	if que == NOTIFICATION_WM_GO_BACK_REQUEST:
		_atras()


## Cierra lo que esté delante; sin nada que cerrar, abre la pausa o sale desde el menú.
func _atras() -> void:
	if not (partida or _menu.visible):
		return
	if _video.visible:
		_cerrar_cinematica()
	elif _cortina.visible:
		_terminar_transicion()
	elif _batalla:
		_cerrar_batalla()
	elif _ventana:
		if _ventana.cerrable:
			_al_cerrar()
	elif partida:
		abrir("pausa")
	else:
		salir()


func _unhandled_key_input(evento: InputEvent) -> void:
	if not evento.is_pressed() or evento.is_echo() or not (partida or _menu.visible):
		return
	var tecla := (evento as InputEventKey).keycode
	if tecla == KEY_F11:
		Ajustes.cambiar("pantalla_completa", not Ajustes.valores.pantalla_completa)
	elif _video.visible:
		_cerrar_cinematica()
	elif _cortina.visible:
		_terminar_transicion()
	elif _batalla:
		_cerrar_batalla()
	elif tecla == KEY_ESCAPE:
		if _ventana and _ventana.cerrable:
			_al_cerrar()
		elif partida and not _ventana:
			abrir("pausa")
	elif tecla in [KEY_TAB, KEY_UP, KEY_DOWN, KEY_LEFT, KEY_RIGHT] and not get_viewport().gui_get_focus_owner():
		_enfocar()
	elif partida and not _fondo.visible:
		_atajo(tecla)


func _atajo(tecla: Key) -> void:
	match tecla:
		KEY_E:
			explorar()
		KEY_T:
			avanzar_turno()
		KEY_M:
			abrir("mapa")
		KEY_B:
			abrir("astillero")
		KEY_C:
			abrir("ciencia")
		KEY_I:
			abrir("imperio")
		_:
			if tecla >= KEY_1 and tecla <= KEY_9:
				elegir_mundo(tecla - KEY_1)
