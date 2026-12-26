class_name PantallaOpciones
extends Ventana


func _construir() -> void:
	color = Estilo.CIAN
	encabezar("Opciones")
	_volumen("Música", "musica")
	_volumen("Efectos", "efectos")
	_casilla("Silenciar todo", "silencio")
	_casilla("Pantalla completa (F11)", "pantalla_completa")
	_casilla("Mostrar las batallas en 3D", "batallas")
	_casilla("Tutorial en las partidas nuevas", "tutorial")
	boton("Listo", cerrada.emit)


func _volumen(nombre: String, clave: String) -> void:
	parrafo(nombre, Estilo.DORADO)
	var barra := HSlider.new()
	barra.max_value = 100
	barra.value = Ajustes.valores[clave] * 100.0
	barra.custom_minimum_size.y = 28
	barra.value_changed.connect(func(valor: float) -> void: Ajustes.cambiar(clave, valor / 100.0))
	agregar(barra)


func _casilla(nombre: String, clave: String) -> void:
	var casilla := CheckBox.new()
	casilla.text = nombre
	casilla.button_pressed = Ajustes.valores[clave]
	casilla.toggled.connect(func(activa: bool) -> void: Ajustes.cambiar(clave, activa))
	agregar(casilla)
