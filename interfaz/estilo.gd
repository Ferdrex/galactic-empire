class_name Estilo
extends RefCounted
## Colores y tema visual de la interfaz.

const FONDO := Color("07060c")
const SUPERFICIE := Color("10101a")
const ELEVADO := Color("171724")
const DORADO := Color("d4b45a")
const CIAN := Color("4ecdc4")
const ROJO := Color("e0675d")
const VERDE := Color("7dba7a")
const MORADO := Color("a78fff")
const TITULOS := preload("res://assets/fonts/Cinzel.ttf")

## Estos cambian con la opción de contraste alto.
static var TEXTO := Color("efe6d2")
static var APAGADO := Color("a39b8a")
static var BORDE := Color("3a3424")

## Nombres de color que usan las reglas.
static var POR_NOMBRE := {
	"gold": DORADO,
	"cyan": CIAN,
	"red": ROJO,
	"green": VERDE,
	"purple": MORADO,
	"orange": Color("dc9a50"),
	"blue": Color("6aa8ff"),
	"grey": APAGADO,
}


static func contrastar(alto: bool) -> void:
	TEXTO = Color.WHITE if alto else Color("efe6d2")
	APAGADO = Color("dcd6c8") if alto else Color("a39b8a")
	BORDE = Color("a8955a") if alto else Color("3a3424")
	POR_NOMBRE.grey = APAGADO


static func tema() -> Theme:
	var t := Theme.new()
	t.default_font_size = 15
	t.set_color("font_color", "Label", TEXTO)
	t.set_stylebox("panel", "PanelContainer", caja(Color(SUPERFICIE, 0.96), BORDE, 14, 0))
	t.set_stylebox("normal", "LineEdit", caja(ELEVADO, BORDE, 8, 10))
	t.set_stylebox("focus", "LineEdit", caja(Color.TRANSPARENT, DORADO, 8, 10))
	t.set_color("font_color", "LineEdit", TEXTO)
	t.set_color("font_placeholder_color", "LineEdit", Color(APAGADO, 0.7))
	t.set_icon("unchecked", "CheckBox", _icono_casilla(false))
	t.set_icon("checked", "CheckBox", _icono_casilla(true))
	if Movil.activo:
		for estado: String in ["grabber", "grabber_highlight"]:
			t.set_icon(estado, "HSlider", _icono_tirador())
		t.set_stylebox("slider", "HSlider", caja(BORDE, BORDE, 4, 4))
		t.set_stylebox("grabber_area", "HSlider", caja(DORADO, DORADO, 4, 4))
		t.set_stylebox("grabber_area_highlight", "HSlider", caja(DORADO, DORADO, 4, 4))
		t.set_constant("h_separation", "CheckBox", 12)
	return t


static func _icono_casilla(marcada: bool) -> ImageTexture:
	var lado := 28 if Movil.activo else 20
	var imagen := Image.create_empty(lado, lado, false, Image.FORMAT_RGBA8)
	imagen.fill(CIAN if marcada else APAGADO)
	imagen.fill_rect(Rect2i(2, 2, lado - 4, lado - 4), ELEVADO)
	if marcada:
		imagen.fill_rect(Rect2i(5, 5, lado - 10, lado - 10), CIAN)
	return ImageTexture.create_from_image(imagen)


## Círculo grande para arrastrar con el dedo.
static func _icono_tirador() -> ImageTexture:
	var lado := 32
	var imagen := Image.create_empty(lado, lado, false, Image.FORMAT_RGBA8)
	for x in lado:
		for y in lado:
			var lejos := Vector2(x + 0.5, y + 0.5).distance_to(Vector2.ONE * lado / 2.0)
			imagen.set_pixel(x, y, Color(DORADO, clampf(lado / 2.0 - lejos, 0.0, 1.0)))
	return ImageTexture.create_from_image(imagen)


static func caja(fondo: Color, borde: Color, radio: int, margen: int, grosor := 1) -> StyleBoxFlat:
	var c := StyleBoxFlat.new()
	c.bg_color = fondo
	c.border_color = borde
	c.set_border_width_all(grosor)
	c.set_corner_radius_all(radio)
	c.set_content_margin_all(margen)
	return c


static func etiqueta(texto: String, color := TEXTO, tamano := 15, ajustar := true) -> Label:
	var e := Label.new()
	e.text = texto
	e.add_theme_color_override("font_color", color)
	e.add_theme_font_size_override("font_size", tamano)
	if ajustar:
		e.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return e


static func titulo(texto: String, color := DORADO, tamano := 20) -> Label:
	var e := etiqueta(texto, color, tamano)
	e.add_theme_font_override("font", TITULOS)
	return e


static func columna(separacion := 8) -> VBoxContainer:
	var c := VBoxContainer.new()
	c.add_theme_constant_override("separation", separacion)
	return c


static func fila(separacion := 8) -> HBoxContainer:
	var f := HBoxContainer.new()
	f.add_theme_constant_override("separation", separacion)
	return f


static func margen(contenido: Control, horizontal: int, vertical: int) -> MarginContainer:
	var m := MarginContainer.new()
	for lado in ["left", "right"]:
		m.add_theme_constant_override("margin_" + lado, horizontal)
	for lado in ["top", "bottom"]:
		m.add_theme_constant_override("margin_" + lado, vertical)
	m.add_child(contenido)
	return m
