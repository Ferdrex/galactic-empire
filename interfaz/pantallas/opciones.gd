class_name PantallaOpciones
extends Ventana

const TAMANOS := {"Normal": 1.0, "Grande": 1.12, "Muy grande": 1.25}


func _construir() -> void:
	color = Estilo.CIAN
	encabezar("Opciones")
	_volumen("Música", "musica")
	_volumen("Efectos", "efectos")
	_casilla("Silenciar todo", "silencio")
	if not Movil.activo:
		_casilla("Pantalla completa (F11)", "pantalla_completa")
	_casilla("Gráficos ligeros, para que vaya más fluido", "graficos_ligeros")
	_casilla("Mostrar las batallas en 3D", "batallas")
	_casilla("Tutorial en las partidas nuevas", "tutorial")
	tarjeta("Accesibilidad", _accesibilidad)
	boton("Listo", cerrada.emit)


func _accesibilidad() -> void:
	nota("Tamaño de los textos y los botones")
	var fila := Estilo.fila()
	for tamano: String in TAMANOS:
		var opcion := Boton.new(tamano, _cambiar_y_redibujar.bind("tamano_texto", TAMANOS[tamano]), Estilo.CIAN)
		if is_equal_approx(Ajustes.valores.tamano_texto, TAMANOS[tamano]):
			opcion.add_theme_stylebox_override("normal", opcion.get_theme_stylebox("pressed"))
		fila.add_child(opcion)
	agregar(fila)
	_casilla("Contraste alto", "contraste", _cambiar_y_redibujar)
	_casilla("Menos movimiento, sin destellos ni sacudidas", "menos_movimiento")
	if not Movil.activo:
		nota("Los botones también se manejan con el teclado: Tab y las flechas eligen, Intro pulsa y Esc cierra.")


func _cambiar_y_redibujar(clave: String, valor: Variant) -> void:
	Ajustes.cambiar(clave, valor)
	# La pantalla se rehace: se espera a que termine la pulsación.
	juego.redibujar.call_deferred()


func _volumen(nombre: String, clave: String) -> void:
	parrafo(nombre, Estilo.DORADO)
	var barra := HSlider.new()
	barra.max_value = 100
	barra.value = Ajustes.valores[clave] * 100.0
	barra.custom_minimum_size.y = Movil.TOQUE if Movil.activo else 28.0
	barra.value_changed.connect(func(valor: float) -> void: Ajustes.cambiar(clave, valor / 100.0))
	agregar(barra)


func _casilla(nombre: String, clave: String, cambiar := Ajustes.cambiar) -> void:
	var casilla := CheckBox.new()
	casilla.text = nombre
	if Movil.activo:
		casilla.custom_minimum_size.y = Movil.TOQUE
		Movil.dejar_arrastrar(casilla)
	casilla.button_pressed = Ajustes.valores[clave]
	casilla.toggled.connect(func(activa: bool) -> void:
		Sonido.tocar("pulsar")
		cambiar.call(clave, activa))
	agregar(casilla)
