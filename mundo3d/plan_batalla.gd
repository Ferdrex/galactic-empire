class_name PlanBatalla
extends RefCounted
## Cuánto dura una batalla y cuántos caen, según la relación de fuerzas con la que
## las reglas ya decidieron el resultado. Aquí no se decide nada.

const DURACION_MINIMA := 6.0
const DURACION_MAXIMA := 16.0
const NIVELES := [[1.3, "elite"], [0.85, "avanzado"], [0.45, "industrial"], [0.0, "primitivo"]]

var duracion: float
## Lo que tardan los dos bandos en llegar a su sitio.
var avance: float
## Momento en que huye el bando derrotado. Igual a la duración si nadie huye.
var ruptura: float
var bajas_propias: float
var bajas_enemigas: float
## "propio", "enemigo" o "" si los dos aguantan hasta el final.
var huye := ""


func _init(relacion: float) -> void:
	if relacion > 1.8:
		bajas_propias = 0.08
		bajas_enemigas = 0.85
		huye = "enemigo"
	elif relacion > 1.1:
		bajas_propias = 0.3
		bajas_enemigas = 0.6
	elif relacion > 0.65:
		bajas_propias = 0.6
		bajas_enemigas = 0.3
	else:
		bajas_propias = 0.8
		bajas_enemigas = 0.08
		huye = "propio"
	# Cuanto más igualada, más larga.
	var igualdad := 1.0 / (1.0 + absf(minf(relacion, 6.0) - 1.0) * 1.6)
	duracion = lerpf(DURACION_MINIMA, DURACION_MAXIMA, pow(igualdad, 2.2))
	avance = 1.4
	ruptura = lerpf(avance, duracion, 0.6) if huye else duracion


## Aspecto de los defensores, según su técnica y su militarismo.
static func nivel(civ: Dictionary) -> String:
	var fuerza: float = civ.tech / 12.0 + civ.militarismo / 100.0
	for tramo: Array in NIVELES:
		if fuerza >= tramo[0]:
			return tramo[1]
	return "primitivo"
