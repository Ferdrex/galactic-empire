class_name PlanoGalactico
extends Control
## Dibujo de los sistemas conocidos y sus rutas. Un clic en uno viaja hasta él.

signal sistema_elegido(id: String)

const MARGEN := 18.0

var _partida: Partida
var _senalado := -1


func _init(partida: Partida) -> void:
	_partida = partida
	custom_minimum_size.y = 230
	mouse_exited.connect(_senalar.bind(-1))


func _draw() -> void:
	draw_style_box(Estilo.caja(Estilo.FONDO, Estilo.BORDE, 10, 0), Rect2(Vector2.ZERO, size))
	var sistemas := _partida.sistemas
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
	if _senalado >= 0:
		var nombre := Lecturas.nombre_sistema(sistemas[_senalado])
		draw_string(Estilo.TITULOS, Vector2(12, size.y - 12), nombre, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Estilo.DORADO)


func _gui_input(evento: InputEvent) -> void:
	if evento is InputEventMouseMotion:
		_senalar(_sistema_en(evento.position))
	elif evento is InputEventMouseButton and evento.pressed and evento.button_index == MOUSE_BUTTON_LEFT:
		var i := _sistema_en(evento.position)
		if i >= 0 and _partida.sistemas[i].id != _partida.sistema.id:
			sistema_elegido.emit(_partida.sistemas[i].id)


func _senalar(indice: int) -> void:
	_senalado = indice
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND if indice >= 0 else Control.CURSOR_ARROW
	queue_redraw()


func _punto(s: Dictionary) -> Vector2:
	return Vector2(MARGEN, MARGEN) + Vector2(s.mapX, s.mapY) / 100.0 * (size - Vector2(MARGEN, MARGEN) * 2.0)


func _sistema_en(lugar: Vector2) -> int:
	return _partida.sistemas.find_custom(func(s: Dictionary) -> bool: return _punto(s).distance_to(lugar) < 14.0)
