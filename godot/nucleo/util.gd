class_name Util
extends RefCounted
## Conversiones que deben comportarse igual que en la versión web.


## Math.round de JavaScript: los .5 siempre suben.
static func redondear(x: float) -> int:
	return floori(x + 0.5)


static func acotar_entero(x: float, minimo: int, maximo: int) -> int:
	return clampi(redondear(x), minimo, maximo)


## Número como texto, sin «.0» cuando es entero.
static func texto(x: float) -> String:
	return str(int(x)) if x == floorf(x) else str(x)


static func miles(n: int) -> String:
	return texto(redondear(n / 100.0) / 10.0) + "K" if n >= 1000 else str(n)


static func mayuscula(palabra: String) -> String:
	return palabra.left(1).to_upper() + palabra.substr(1)


## JSON solo tiene números decimales: recupera los enteros.
static func normalizar(valor: Variant) -> Variant:
	match typeof(valor):
		TYPE_FLOAT:
			return int(valor) if valor == floorf(valor) and absf(valor) < 9.0e15 else valor
		TYPE_ARRAY:
			for i in valor.size():
				valor[i] = normalizar(valor[i])
		TYPE_DICTIONARY:
			for clave: Variant in valor:
				valor[clave] = normalizar(valor[clave])
	return valor
