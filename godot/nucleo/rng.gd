class_name Rng
extends RefCounted
## Generador mulberry32, idéntico al de src/game/rng.ts: la misma semilla da los
## mismos valores. GDScript usa enteros de 64 bits, por eso se recorta a 32.

const MASCARA := 0xFFFFFFFF

var _estado: int


func _init(semilla: int) -> void:
	_estado = semilla & MASCARA


func siguiente_u32() -> int:
	_estado = (_estado + 0x6d2b79f5) & MASCARA
	var t := _estado
	t = _imul(t ^ (t >> 15), t | 1)
	t = (t ^ (t + _imul(t ^ (t >> 7), t | 61))) & MASCARA
	return (t ^ (t >> 14)) & MASCARA


## Valor en [0, 1).
func siguiente() -> float:
	return siguiente_u32() / 4294967296.0


static func _imul(a: int, b: int) -> int:
	return (a * b) & MASCARA
