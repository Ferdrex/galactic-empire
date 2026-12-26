class_name Datos
extends RefCounted
## Contenido editable del juego. Los valores están en res://datos/*.json.

static var reglas: Dictionary = _cargar("res://datos/reglas.json")
static var textos: Dictionary = _cargar("res://datos/textos.json")
static var eventos: Dictionary = _cargar("res://datos/eventos.json")
static var lecturas: Dictionary = _cargar("res://datos/lecturas.json")
static var colores: Dictionary = _cargar("res://datos/colores.json")


static func _cargar(ruta: String) -> Dictionary:
	return Util.normalizar((load(ruta) as JSON).data.duplicate(true))
