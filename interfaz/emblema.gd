class_name Emblema
extends Control
## Emblema de un pueblo, dibujado a partir de sus datos: la forma sale de su
## gobierno y los colores de sus rasgos. El mismo pueblo tiene siempre el mismo.

## El dibujo se piensa en una hoja de 64 por 64.
const LADO := 64.0
const CENTRO := Vector2(32, 32)

var _gobierno: String
var _color: Color
var _segundo: Color
var _semilla: int


func _init(civ: Dictionary, tamano: float) -> void:
	custom_minimum_size = Vector2.ONE * tamano
	size_flags_vertical = Control.SIZE_SHRINK_CENTER
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_gobierno = civ.cultura.gobierno
	var rasgos: Array = civ.rasgos if civ.rasgos else ["colectivista"]
	_color = Color(Datos.colores.rasgos[rasgos[0]])
	_segundo = Color(Datos.colores.rasgos[rasgos[1 % rasgos.size()]])
	_semilla = Rng.hash_texto(civ.id)


func _draw() -> void:
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE * custom_minimum_size.x / LADO)
	_circulo(CENTRO, 31, Color(_color, 0.3), 1.0)
	var rng := Rng.new(_semilla)
	var giro := rng.siguiente() * TAU
	match _gobierno:
		"teocracia":
			var rayos := rng.entero(8, 12)
			for i in rayos:
				_linea([CENTRO, CENTRO + Vector2.from_angle(giro + TAU * i / rayos) * 26], _color, 2.0)
			_disco(CENTRO, 9, _color)
			_disco(CENTRO, 4, _segundo)
		"junta_militar":
			for y in [0, 12]:
				_linea([Vector2(14, 30 + y), Vector2(32, 12 + y), Vector2(50, 30 + y)], _color, 3.0)
			_disco(CENTRO, 2.5, _segundo)
		"democracia":
			var puntas := rng.entero(5, 7)
			var estrella := _poligono(24, puntas * 2, giro, 10)
			draw_colored_polygon(estrella, _color)
			_linea(estrella + PackedVector2Array([estrella[0]]), _segundo, 1.5)
		"liga_mercantil":
			var borde := _poligono(23, 6, giro)
			_linea(borde + PackedVector2Array([borde[0]]), _color, 2.5)
			draw_colored_polygon(_poligono(10, 6, giro), _segundo)
		"colectivo":
			for i in 3:
				_circulo(CENTRO + Vector2.from_angle(giro + TAU * i / 3.0) * 9, 15, _segundo if i == 1 else _color, 2.5)
		"monarquia":
			var corona := PackedVector2Array([Vector2(14, 44), Vector2(14, 26), Vector2(23, 34), Vector2(32, 16), Vector2(41, 34), Vector2(50, 26), Vector2(50, 44)])
			draw_colored_polygon(corona, _color)
			_linea(corona + PackedVector2Array([corona[0]]), _segundo, 1.5)
		"red_neural":
			var nodos := []
			for i in rng.entero(5, 7):
				nodos.append(CENTRO + Vector2.from_angle(rng.siguiente() * TAU) * (12 + rng.siguiente() * 12))
			for a: Vector2 in nodos:
				for b: Vector2 in nodos:
					if a.x < b.x:
						_linea([a, b], Color(_color, 0.5), 1.0)
			for nodo: Vector2 in nodos:
				_disco(nodo, 2.6, _color)
			_disco(CENTRO, 3, _segundo)
		"consejo_anciano":
			_circulo(CENTRO, 22, _color, 2.0)
			_circulo(CENTRO, 14, _segundo, 2.0)
			_disco(CENTRO, 6, _color)
		"corporacion":
			for i in 9:
				var lugar := Vector2(11 + i % 3 * 14.5, 11 + i / 3 * 14.5)
				draw_rect(Rect2(lugar, Vector2(12, 12)), _segundo if i % 2 else _color)
		_:
			for i in rng.entero(9, 14):
				var lugar := CENTRO + Vector2.from_angle(rng.siguiente() * TAU) * rng.siguiente() * 22
				_disco(lugar, 2.2 + rng.siguiente() * 1.6, _color if i % 3 else _segundo)


func _poligono(radio: float, puntos: int, giro: float, radio_interior := radio) -> PackedVector2Array:
	var vertices := PackedVector2Array()
	for i in puntos:
		vertices.append(CENTRO + Vector2.from_angle(giro + TAU * i / puntos) * (radio_interior if i % 2 else radio))
	return vertices


func _disco(lugar: Vector2, radio: float, color: Color) -> void:
	draw_circle(lugar, radio, color, true, -1.0, true)


func _circulo(lugar: Vector2, radio: float, color: Color, grosor: float) -> void:
	draw_circle(lugar, radio, color, false, grosor, true)


func _linea(puntos: PackedVector2Array, color: Color, grosor: float) -> void:
	draw_polyline(puntos, color, grosor, true)
