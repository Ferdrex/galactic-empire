class_name Rng
extends RefCounted
## Generador mulberry32, idéntico al de src/game/rng.ts: la misma semilla da los
## mismos valores. GDScript usa enteros de 64 bits, por eso se recorta a 32.

const MASCARA := 0xFFFFFFFF
const LETRAS := "ABCDEFGHJKLMNPQRSTUVWXYZ"

var _estado: int


func _init(semilla: int) -> void:
	_estado = semilla & MASCARA


func siguiente_u32() -> int:
	_estado = (_estado + 0x6d2b79f5) & MASCARA
	var t := _estado
	t = imul(t ^ (t >> 15), t | 1)
	t = (t ^ (t + imul(t ^ (t >> 7), t | 61))) & MASCARA
	return (t ^ (t >> 14)) & MASCARA


## Valor en [0, 1).
func siguiente() -> float:
	return siguiente_u32() / 4294967296.0


## Entero entre los dos extremos, ambos incluidos.
func entero(minimo: int, maximo: int) -> int:
	if maximo < minimo:
		return minimo
	return floori(siguiente() * (maximo - minimo + 1)) + minimo


func rango(minimo: float, maximo: float) -> float:
	return minimo + siguiente() * (maximo - minimo)


func suerte(probabilidad: float) -> bool:
	return siguiente() < probabilidad


## Con una lista vacía devuelve null, pero gasta igual un valor (como la web).
func elegir(lista: Array) -> Variant:
	var i := floori(siguiente() * lista.size())
	return lista[i] if lista else null


## Cada opción es [valor, peso].
func elegir_con_peso(opciones: Array, por_defecto: Variant) -> Variant:
	var total := 0.0
	for opcion: Array in opciones:
		total += opcion[1]
	var r := siguiente() * total
	for opcion: Array in opciones:
		r -= opcion[1]
		if r <= 0.0:
			return opcion[0]
	return por_defecto


func barajar(lista: Array) -> Array:
	var copia := lista.duplicate()
	for i in range(copia.size() - 1, 0, -1):
		var j := floori(siguiente() * (i + 1))
		var temporal: Variant = copia[i]
		copia[i] = copia[j]
		copia[j] = temporal
	return copia


## Multiplicación de 32 bits, como Math.imul.
static func imul(a: int, b: int) -> int:
	return (a * b) & MASCARA


static func mezclar(a: int, b: int) -> int:
	return (imul(a ^ b, 0x9e3779b9) ^ (b << 7)) & MASCARA


static func hash_texto(texto: String) -> int:
	var h := 2166136261
	for i in texto.length():
		h = imul(h ^ texto.unicode_at(i), 16777619)
	return h


static func etiqueta(semilla: int) -> String:
	var n := semilla & MASCARA
	var base := LETRAS.length()
	@warning_ignore("integer_division")
	return "%s%s%s-%d" % [LETRAS[n % base], LETRAS[n / base % base], LETRAS[n / (base * base) % base], n % 9000 + 1000]


## El mismo código de universo siempre da la misma semilla. Sin código, crea uno.
static func semilla_canonica(codigo := "") -> Dictionary:
	var texto := codigo.strip_edges().to_upper()
	if texto.is_empty():
		texto = etiqueta(randi())
	elif _son_digitos(texto):
		var numero := 0
		for i in texto.length():
			numero = (numero * 10 + texto.unicode_at(i) - 48) & MASCARA
		numero = maxi(numero, 1)
		return {"semilla": numero, "codigo": etiqueta(numero)}
	return {"semilla": maxi(hash_texto(texto), 1), "codigo": texto}


static func _son_digitos(texto: String) -> bool:
	for i in texto.length():
		var c := texto.unicode_at(i)
		if c < 48 or c > 57:
			return false
	return true
