class_name PlanoGalactico
extends Control
## Dibujo de los sistemas conocidos y sus rutas. Un clic en uno viaja hasta él.

signal sistema_elegido(id: String)

const MARGEN := 34.0
const COLOR_ESPECIAL := Color("ffe08a")

var _partida: Partida
var _senalado := -1


func _init(partida: Partida) -> void:
	_partida = partida
	custom_minimum_size.y = 330
	if not Movil.activo:
		mouse_exited.connect(_senalar.bind(-1))


func _draw() -> void:
	draw_style_box(Estilo.caja(Estilo.FONDO, Estilo.BORDE, 10, 0), Rect2(Vector2.ZERO, size))
	var sistemas := _partida.sistemas
	for i in range(1, 10):
		var x := size.x * i / 10.0
		draw_line(Vector2(x, 1), Vector2(x, size.y - 1), Color(Estilo.BORDE, 0.35))
		var y := size.y * i / 10.0
		draw_line(Vector2(1, y), Vector2(size.x - 1, y), Color(Estilo.BORDE, 0.35))
	for i in range(1, sistemas.size()):
		draw_line(_punto(sistemas[i - 1]), _punto(sistemas[i]), Estilo.BORDE, 1.0, true)
	for i in sistemas.size():
		var s: Dictionary = sistemas[i]
		var propio: bool = s.planetas.any(Imperio.es_propio)
		var color := Estilo.DORADO if propio else Color(Datos.textos.color_estrellas[s.tipo])
		var lugar := _punto(s)
		draw_circle(lugar, 11.0, Color(color, 0.15), true, -1.0, true)
		draw_circle(lugar, 5.0, color, true, -1.0, true)
		if s.id == _partida.sistema.id:
			draw_circle(lugar, 11.0, Estilo.DORADO, false, 1.5, true)
		if Movil.activo and i == _senalado:
			draw_circle(lugar, 17.0, Estilo.CIAN, false, 2.0, true)
		if s.planetas.any(func(p: Dictionary) -> bool: return p.superTipo and Planetas.conoce(p, "explorado")):
			draw_circle(lugar + Vector2(9, -9), 3.0, COLOR_ESPECIAL, true, -1.0, true)
	_escribir_nombres()


## El sistema señalado y el actual van primero; los demás, si caben sin pisarse.
func _escribir_nombres() -> void:
	var sistemas := _partida.sistemas
	var orden := range(sistemas.size())
	orden.sort_custom(func(a: int, b: int) -> bool: return _prioridad(a) > _prioridad(b))
	var ocupados: Array[Rect2] = []
	for i: int in orden:
		var nombre := Lecturas.nombre_sistema(sistemas[i])
		var tamano := Estilo.TITULOS.get_string_size(nombre, HORIZONTAL_ALIGNMENT_LEFT, -1, 12)
		var esquina := _punto(sistemas[i]) + Vector2(-tamano.x / 2.0, 14)
		esquina.x = clampf(esquina.x, 6, size.x - tamano.x - 6)
		var sitio := Rect2(esquina, tamano)
		if ocupados.any(sitio.intersects):
			continue
		ocupados.append(sitio)
		var color := Estilo.DORADO if _prioridad(i) else Estilo.APAGADO
		draw_string(Estilo.TITULOS, esquina + Vector2(0, tamano.y * 0.75), nombre, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, color)


func _prioridad(i: int) -> int:
	return 2 if i == _senalado else 1 if _partida.sistemas[i].id == _partida.sistema.id else 0


func _gui_input(evento: InputEvent) -> void:
	if evento is InputEventMouseMotion and not Movil.activo:
		_senalar(_sistema_en(evento.position))
	elif evento is InputEventMouseButton and evento.pressed and evento.button_index == MOUSE_BUTTON_LEFT:
		var i := _sistema_en(evento.position)
		# Viajar gasta una acción: con el dedo, el primer toque solo señala.
		if Movil.activo and i != _senalado:
			_senalar(i)
			return
		if i >= 0 and _partida.sistemas[i].id != _partida.sistema.id:
			sistema_elegido.emit(_partida.sistemas[i].id)


func _senalar(indice: int) -> void:
	_senalado = indice
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND if indice >= 0 else Control.CURSOR_ARROW
	queue_redraw()


func _punto(s: Dictionary) -> Vector2:
	return Vector2(MARGEN, MARGEN) + Vector2(s.mapX, s.mapY) / 100.0 * (size - Vector2(MARGEN, MARGEN) * 2.0)


func _sistema_en(lugar: Vector2) -> int:
	var mejor := -1
	var cerca := Movil.TOQUE / 2.0 if Movil.activo else 14.0
	for i in _partida.sistemas.size():
		var lejos := _punto(_partida.sistemas[i]).distance_to(lugar)
		if lejos < cerca:
			mejor = i
			cerca = lejos
	return mejor
