class_name Guardado
extends RefCounted
## Partidas en disco: tres ranuras, cada una con una copia de la versión anterior.
## Se guardan en el formato binario de Godot porque al pasar por texto (JSON) los
## decimales pierden precisión y la partida cargada dejaría de ser idéntica.

const VERSION := 1
const RANURAS := 3
const CARPETA := "user://partidas"


static func guardar(partida: Partida, ranura: int, carpeta := CARPETA) -> Error:
	var ruta := _ruta(ranura, carpeta)
	var error := DirAccess.make_dir_recursive_absolute(carpeta)
	if error:
		return error
	# Se escribe aparte y se renombra: un corte a medias no estropea la partida.
	var archivo := FileAccess.open(ruta + ".tmp", FileAccess.WRITE)
	if archivo == null:
		return FileAccess.get_open_error()
	archivo.store_var({
		"version": VERSION,
		"sistemaId": partida.sistema.id,
		"jugador": partida.jugador,
		"sistemas": partida.sistemas,
	})
	error = archivo.get_error()
	archivo.close()
	if error:
		return error
	if _leer(ruta):
		DirAccess.rename_absolute(ruta, ruta + ".bak")
	return DirAccess.rename_absolute(ruta + ".tmp", ruta)


## Devuelve null si la ranura está vacía o no se puede leer.
static func cargar(ranura: int, carpeta := CARPETA) -> Partida:
	var datos := _leer_ranura(ranura, carpeta)
	if not datos:
		return null
	var partida := Partida.new()
	partida.jugador = datos.jugador
	# Campos que una versión posterior del juego haya añadido.
	partida.jugador.merge(Imperio.nuevo(datos.jugador.dificultad))
	partida.sistemas = datos.sistemas
	# Las primeras versiones seguían contando los edificios de mundos perdidos.
	for p: Dictionary in Imperio.planetas(partida.sistemas):
		if not Imperio.es_propio(p):
			partida.jugador.edificios.erase(p.id)
	partida.sistema = partida.sistemas[0]
	for s: Dictionary in partida.sistemas:
		if s.id == datos.sistemaId:
			partida.sistema = s
	return partida


## Datos para la lista de partidas; vacío si no hay ninguna.
static func resumen(ranura: int, carpeta := CARPETA) -> Dictionary:
	var datos := _leer_ranura(ranura, carpeta)
	if not datos:
		return {}
	var j: Dictionary = datos.jugador
	return {
		"turno": j.turno,
		"mundos": Imperio.total_mundos(j),
		"dificultad": j.dificultad,
		"codigo": j.seedLabel,
	}


static func borrar(ranura: int, carpeta := CARPETA) -> void:
	for ruta: String in [_ruta(ranura, carpeta), _ruta(ranura, carpeta) + ".bak"]:
		if FileAccess.file_exists(ruta):
			DirAccess.remove_absolute(ruta)


static func _ruta(ranura: int, carpeta: String) -> String:
	return "%s/ranura_%d.partida" % [carpeta, ranura]


static func _leer_ranura(ranura: int, carpeta: String) -> Dictionary:
	var ruta := _ruta(ranura, carpeta)
	var datos := _leer(ruta)
	return datos if datos else _leer(ruta + ".bak")


static func _leer(ruta: String) -> Dictionary:
	if not FileAccess.file_exists(ruta):
		return {}
	var archivo := FileAccess.open(ruta, FileAccess.READ)
	var datos: Variant = archivo.get_var() if archivo else null
	if datos is not Dictionary or datos.get("version", 0) > VERSION:
		return {}
	return datos if datos.get("jugador") and datos.get("sistemas") else {}
