extends SceneTree
## Comprueba la versión para celular: medidas, toques, dos dedos, arrastre y botón Atrás.
##
##   godot --headless --path . -s pruebas/comprobar_movil.gd
##
## Con «-- pantalla=celular» prueba solo ese tamaño, para lanzar varias a la vez.
## Sin --headless y con «-- capturas=carpeta» guarda además una imagen de cada pantalla.

## Ancho, alto y puntos por pulgada, a la mitad de los píxeles reales para que quepan en un monitor.
const PANTALLAS := {
	"celular": [1200, 540, 210],
	"celular_pequeno": [800, 360, 160],
	"tableta": [1280, 800, 160],
}
const TEXTOS := [1.0, 1.25]
const EN_PARTIDA := ["", "ficha", "edificios", "mapa", "astillero", "ciencia", "imperio", "cronica", "pausa", "opciones", "ayuda"]
const EN_MENU := ["", "partidas", "nueva", "opciones", "ayuda", "creditos"]
## Alto mínimo de un botón en dp. La columna de botones es la más apretada.
const ALTO_MINIMO := 35.0

var _fallos := 0
var _juego: Juego
var _capturas := ""
var _nombre := ""
## Cada prueba usa su carpeta para poder lanzar varias a la vez.
var _carpeta := "user://prueba_movil"
var _pantallas := PANTALLAS.keys()


func _initialize() -> void:
	Movil.activo = true
	Ajustes.valores.graficos_ligeros = true
	_probar.call_deferred()


func _probar() -> void:
	for argumento in OS.get_cmdline_user_args():
		if argumento.begins_with("capturas="):
			_capturas = argumento.trim_prefix("capturas=")
		if argumento.begins_with("pantalla="):
			_pantallas = [argumento.trim_prefix("pantalla=")]
			_carpeta += "_" + _pantallas[0]
	Ajustes.ruta = _carpeta + "_ajustes.cfg"
	seed(5)
	_medir("celular")
	_juego = (load("res://juego/juego.tscn") as PackedScene).instantiate()
	_juego.carpeta = _carpeta
	_juego.con_carga = false
	root.add_child(_juego)
	await _esperar(3)
	for pantalla: String in _pantallas:
		_medir(pantalla)
		for texto: float in TEXTOS:
			Ajustes.cambiar("tamano_texto", texto)
			_juego.redibujar()
			_nombre = "%s-%d" % [pantalla, roundi(texto * 100)]
			await _recorrer()
	Ajustes.cambiar("tamano_texto", 1.0)
	_medir("celular")
	await _toques()
	_juego.queue_free()
	await process_frame
	for ranura in range(1, Guardado.RANURAS + 1):
		Guardado.borrar(ranura, _carpeta)
	DirAccess.remove_absolute(_carpeta)
	DirAccess.remove_absolute(Ajustes.ruta)
	print("Todo correcto" if _fallos == 0 else "%d fallos" % _fallos)
	quit(mini(_fallos, 1))


func _medir(pantalla: String) -> void:
	var medidas: Array = PANTALLAS[pantalla]
	Movil.densidad = medidas[2]
	root.size = Vector2i(medidas[0], medidas[1])


## Abre todas las pantallas y revisa que los botones quepan y tengan tamaño de dedo.
func _recorrer() -> void:
	_juego.volver_al_menu()
	for nombre: String in EN_MENU:
		await _revisar(nombre, "menu")
	_juego.ranura = 1
	Ajustes.valores.tutorial = true
	_juego.empezar("equilibrado", "PRUEBA")
	_juego.partida.jugador.rec = 9000
	_juego.partida.jugador.amenazaCapital = 45
	await _revisar("", "tutorial")
	_juego.elegir_mundo(1)
	await _revisar("ficha", "tutorial")
	_juego._tutorial._terminar()
	for i in 3:
		_juego.partida.jugador.acciones = 3
		_juego.partida.jugador.rec = 9000
		_juego.partida.explorar()
		_juego.partida.jugador.pendingEvent = null
		_juego.partida.jugador.discovery = null
	for nombre: String in EN_PARTIDA:
		_juego.partida.seleccion = 0
		await _revisar(nombre, "partida")


func _revisar(nombre: String, grupo: String) -> void:
	if nombre:
		_juego.abrir(nombre)
	else:
		if _juego.partida:
			_juego.partida.seleccion = -1
		_juego._cerrar_ventana()
		_juego._actualizar_vista()
	# Con dibujo se espera a que termine de aparecer.
	await _esperar(30 if _capturas else 4)
	var marco := root.get_visible_rect().grow(0.5)
	var malos: Array[String] = []
	var origen: Node = _juego._ventana if _juego._fondo.visible else _juego._interfaz
	for boton: Control in origen.find_children("*", "BaseButton", true, false):
		if not boton.is_visible_in_tree():
			continue
		var sitio := boton.get_global_rect()
		var lista := _lista_de(boton)
		if sitio.size.y * Ajustes.valores.tamano_texto < ALTO_MINIMO or sitio.size.x < 40:
			malos.append("%s mide %s" % [_texto(boton), sitio.size])
		var visible := lista.get_global_rect().grow(0.5) if lista else marco
		var cabe_ancho := sitio.position.x >= visible.position.x and sitio.end.x <= visible.end.x
		if lista and lista.horizontal_scroll_mode != ScrollContainer.SCROLL_MODE_DISABLED:
			cabe_ancho = true
		if not cabe_ancho or (not lista and not marco.encloses(sitio)):
			malos.append("%s se sale: %s" % [_texto(boton), sitio])
	if _juego._ventana and not marco.encloses(_juego._ventana.get_global_rect()):
		malos.append("la ventana se sale: %s" % _juego._ventana.get_global_rect())
	if _juego._ventana and _juego._ventana.lateral and _juego._tutorial.visible \
			and _juego._tutorial.get_global_rect().intersects(_juego._ventana.get_global_rect()):
		malos.append("el tutorial pisa la ficha")
	if _juego._tutorial.visible and _juego._tutorial.get_global_rect().end.y > marco.end.y - Barra.ALTO_INFERIOR_MOVIL + 8.0:
		malos.append("el tutorial tapa los botones de abajo")
	var cual := "%s/%s/%s" % [_nombre, grupo, nombre if nombre else "sistema"]
	_exigir(malos.is_empty(), "%s cabe %s" % [cual, "; ".join(malos)])
	if _capturas:
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png(_capturas.path_join(cual.replace("/", "_") + ".png"))


## Toques de verdad: pasan por el mismo camino que los del celular.
func _toques() -> void:
	Input.emulate_touch_from_mouse = true
	_juego.empezar("equilibrado", "PRUEBA")
	_juego._tutorial._terminar()
	_juego.partida.seleccion = -1
	_juego._cerrar_ventana()
	_juego._actualizar_vista()
	await _esperar(40)
	var vista := _juego._vista
	var visible := -1
	for i in vista._mundos.size():
		var punto := vista.posicion_en_pantalla(i)
		if vista.mundo_en(punto) == i and Rect2(150, 80, 700, 230).has_point(punto):
			visible = i
	_exigir(visible >= 0, "hay un mundo a la vista")
	var giro := vista._giro
	await _tocar(vista.posicion_en_pantalla(visible))
	_exigir(_juego.pantalla == "ficha" and _juego.partida.seleccion == visible, "tocar un mundo abre su ficha")

	var lista := _juego._ventana._desplazable
	var centro := lista.get_global_rect().get_center()
	var acciones: int = _juego.partida.jugador.acciones
	await _arrastrar(centro, centro - Vector2(0, 90))
	_exigir(lista.scroll_vertical > 20, "arrastrar mueve la lista (%d)" % lista.scroll_vertical)
	_exigir(_juego.pantalla == "ficha" and _juego.partida.jugador.acciones == acciones, "arrastrar sobre un botón no lo pulsa")

	_atras()
	await _esperar(3)
	_exigir(_juego.pantalla == "", "Atrás cierra la ficha")
	giro = vista._giro
	vista._giro_objetivo = NAN
	await _arrastrar(Vector2(500, 200), Vector2(620, 200))
	_exigir(absf(vista._giro - giro) > 0.1, "arrastrar gira la vista")
	_exigir(_juego.pantalla == "", "arrastrar no elige ningún mundo")

	var antes := vista._distancia_objetivo
	giro = vista._giro
	_dedo(0, Vector2(450, 200), true)
	_dedo(1, Vector2(550, 200), true)
	for i in 10:
		_mover(0, Vector2(450 - i * 8, 200), Vector2(-8, 0))
		_mover(1, Vector2(550 + i * 8, 200), Vector2(8, 0))
		await process_frame
	_dedo(1, Vector2(622, 200), false)
	_dedo(0, Vector2(378, 200), false)
	await _esperar(3)
	_exigir(vista._distancia_objetivo < antes * 0.7, "separar dos dedos acerca la vista")
	_exigir(is_equal_approx(vista._giro, giro) and _juego.pantalla == "", "con dos dedos no gira ni elige")
	_exigir(vista._dedos.is_empty(), "no quedan dedos pendientes")

	_atras()
	await _esperar(3)
	_exigir(_juego.pantalla == "pausa", "Atrás abre la pausa")
	_atras()
	await _esperar(3)

	_juego.partida.jugador.rec = 9000
	_juego.partida.explorar()
	_juego.partida.jugador.pendingEvent = null
	_juego.partida.jugador.discovery = null
	_juego.partida.jugador.acciones = 3
	_juego.abrir("mapa")
	await _esperar(20)
	var plano: PlanoGalactico = _juego._ventana.find_children("*", "PlanoGalactico", true, false)[0]
	var destino: Dictionary = _juego.partida.sistemas[0]
	var punto := plano.global_position + plano._punto(destino)
	await _tocar(punto)
	_exigir(_juego.partida.sistema.id != destino.id and plano._senalado == 0, "el primer toque en el mapa solo señala")
	await _tocar(punto)
	_exigir(_juego.partida.sistema.id == destino.id, "el segundo toque viaja")
	_juego._terminar_transicion()
	await _batalla()
	Input.emulate_touch_from_mouse = false


func _batalla() -> void:
	var planetas: Array = _juego.partida.sistema.planetas
	_juego.partida.elegir(planetas.find_custom(func(otro: Dictionary) -> bool: return otro.civ != null and not otro.esCapital))
	var p: Dictionary = _juego.partida.planeta_elegido()
	_juego.partida.actuar("invadir")
	_juego._mostrar_batalla(p, p.civ.duplicate(true))
	await _esperar(5)
	_exigir(_juego._batalla != null, "se ve la batalla")
	while _capturas and _juego._batalla and _juego._batalla._batalla.tiempo < 4.0:
		await process_frame
	_exigir(_juego._batalla._batalla.espacio.size.y >= 500, "la batalla se dibuja con detalle %s" % _juego._batalla._batalla.espacio.size)
	if _capturas:
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png(_capturas.path_join("celular_batalla.png"))
	await _tocar(Vector2(480, 200))
	_exigir(_juego._batalla == null and _juego.pantalla == "resultado", "un toque salta la batalla")


func _tocar(punto: Vector2) -> void:
	_dedo(0, punto, true)
	await _esperar(2)
	_dedo(0, punto, false)
	await _esperar(4)


func _arrastrar(desde: Vector2, hasta: Vector2) -> void:
	_dedo(0, desde, true)
	await process_frame
	for i in 10:
		_mover(0, desde.lerp(hasta, (i + 1) / 10.0), (hasta - desde) / 10.0)
		await process_frame
	_dedo(0, hasta, false)
	await _esperar(3)


## Los puntos se dan en unidades de la interfaz; la pantalla los entrega en píxeles.
func _dedo(indice: int, punto: Vector2, pulsado: bool) -> void:
	var evento := InputEventScreenTouch.new()
	evento.index = indice
	evento.position = root.get_final_transform() * punto
	evento.pressed = pulsado
	Input.parse_input_event(evento)


func _mover(indice: int, punto: Vector2, cambio: Vector2) -> void:
	var evento := InputEventScreenDrag.new()
	evento.index = indice
	evento.position = root.get_final_transform() * punto
	evento.relative = root.get_final_transform().basis_xform(cambio)
	Input.parse_input_event(evento)


func _atras() -> void:
	root.propagate_notification(Node.NOTIFICATION_WM_GO_BACK_REQUEST)


func _lista_de(nodo: Node) -> ScrollContainer:
	while nodo:
		if nodo is ScrollContainer:
			return nodo
		nodo = nodo.get_parent()
	return null


func _texto(boton: Control) -> String:
	return (boton as Boton).texto() if boton is Boton else (boton as Button).text


func _esperar(cuadros: int) -> void:
	for i in cuadros:
		await process_frame


func _exigir(condicion: bool, que: String) -> void:
	print(("ok     " if condicion else "FALLO  ") + que)
	if not condicion:
		_fallos += 1
