extends SceneTree
## Repite en Godot las partidas grabadas en la versión web (pruebas/web/grabar.ts)
## y comprueba que el estado coincide tras cada decisión. También prueba el guardado.
##
##   godot --headless --path godot -s pruebas/comprobar_reglas.gd
##
## Con «-- partida:paso» imprime el estado de ese paso para compararlo con DETALLE.
## Con «-- /ruta/otras.json» usa otra grabación.

const GRABACION := "res://pruebas/partidas/partidas.json"
const ACCIONES := [
	"estudiar", "congeniar", "invadir", "controlar", "destruir", "anexar", "civilizar", "colonizar", "comerciar", "liberar",
]

var _fallos := 0
var _carpeta := "user://prueba_guardado_%d" % OS.get_process_id()


func _init() -> void:
	var grabacion := GRABACION
	var detalle := [-1, -1]
	for argumento in OS.get_cmdline_user_args():
		if argumento.ends_with(".json"):
			grabacion = argumento
			continue
		detalle = Array(argumento.split(":")).map(func(n: String) -> int: return int(n))
	var grabadas: Array = Util.normalizar(JSON.parse_string(FileAccess.get_file_as_string(grabacion)))
	var pasos := 0
	for n in grabadas.size():
		if detalle[0] in [-1, n]:
			pasos += _repetir(n, grabadas[n], detalle[1])
	if detalle[0] == -1:
		_probar_respaldo()
		if _fallos == 0:
			print("Reglas correctas: %d partidas, %d estados idénticos a la versión web." % [grabadas.size(), pasos])
		else:
			print("%d fallos." % _fallos)
	quit(mini(_fallos, 1))


## Devuelve cuántos estados coincidieron. Se detiene en la primera diferencia.
func _repetir(n: int, grabada: Dictionary, paso_detalle: int) -> int:
	var partida := Partida.nueva(grabada.dificultad, grabada.codigo)
	for paso in grabada.huellas.size():
		if paso > 0:
			_ejecutar(partida, grabada.ordenes[paso - 1])
		var texto := _canonico(_estado(partida))
		if paso == paso_detalle:
			print(texto)
			return paso
		if texto.md5_text().left(10) != grabada.huellas[paso]:
			_fallar("Partida %d, paso %d: el estado difiere tras %s" % [n, paso, grabada.ordenes[paso - 1] if paso else "empezar"])
			return paso
		# A media partida, guardar y cargar no debe cambiar nada.
		if paso % 50 == 25:
			partida = _guardar_y_cargar(partida, texto)
	return grabada.huellas.size()


func _ejecutar(partida: Partida, orden: Array) -> void:
	match orden[0]:
		"elegir":
			partida.elegir(orden[1])
		"explorar":
			partida.explorar()
		"viajar":
			partida.viajar(orden[1])
		"actuar":
			partida.actuar(orden[1])
		"naves":
			partida.comprar_naves(orden[1])
		"soldados":
			partida.comprar_soldados(orden[1])
		"investigar":
			partida.investigar(orden[1])
		"promulgar":
			partida.promulgar(orden[1])
		"construir":
			partida.construir(orden[1])
		"turno":
			partida.siguiente_turno()
		"resolver":
			partida.resolver_suceso(orden[1])
		"cerrar_hallazgo":
			partida.cerrar_hallazgo()
		"seguir":
			partida.seguir_gobernando()
		"dar":
			partida.jugador[orden[1]] = orden[2]


func _guardar_y_cargar(partida: Partida, esperado: String) -> Partida:
	Guardado.guardar(partida, 1, _carpeta)
	var cargada := Guardado.cargar(1, _carpeta)
	if cargada == null:
		_fallar("La partida guardada no se pudo cargar")
		return partida
	# La selección y los últimos avisos en pantalla no se guardan.
	cargada.seleccion = partida.seleccion
	cargada.ultimo_resultado = partida.ultimo_resultado
	cargada.informe = partida.informe
	if _canonico(_estado(cargada)) != esperado:
		_fallar("La partida cambia al guardarla y cargarla")
	return cargada


func _probar_respaldo() -> void:
	var partida := Partida.nueva("equilibrado", "RESPALDO")
	Guardado.guardar(partida, 2, _carpeta)
	partida.siguiente_turno()
	Guardado.guardar(partida, 2, _carpeta)
	if Guardado.resumen(2, _carpeta).get("turno") != 1:
		_fallar("El resumen de la ranura no muestra el último turno")
	var archivo := FileAccess.open(_carpeta + "/ranura_2.partida", FileAccess.WRITE)
	archivo.store_string("{ dañado")
	archivo.close()
	Engine.print_error_messages = false
	var recuperada := Guardado.cargar(2, _carpeta)
	Engine.print_error_messages = true
	if recuperada == null or recuperada.jugador.turno != 0:
		_fallar("No se recuperó la copia anterior de una partida dañada")
	if Guardado.resumen(3, _carpeta) or Guardado.cargar(3, _carpeta):
		_fallar("Una ranura vacía no aparece vacía")
	for ranura in [1, 2]:
		Guardado.borrar(ranura, _carpeta)
	if Guardado.cargar(2, _carpeta):
		_fallar("Una partida borrada se puede cargar")
	DirAccess.remove_absolute(_carpeta)


func _estado(partida: Partida) -> Dictionary:
	var j := partida.jugador
	var s := partida.sistemas
	var cronica := Cronica.crear(j)
	cronica.cifras = cronica.cifras.map(func(c: Array) -> Array: return [c[0], str(c[1])])
	cronica.logros = cronica.logros.map(func(id: String) -> String: return Datos.reglas.logros[id].nombre)
	return {
		"jugador": j,
		"sistemas": s,
		"sistema": partida.sistema.id,
		"seleccion": partida.seleccion,
		"resultado": partida.ultimo_resultado,
		"informe": partida.informe,
		"mundos": partida.sistema.planetas.map(func(p: Dictionary) -> Dictionary: return {
			"disponibles": Acciones.disponibles(p),
			"pronosticos": ACCIONES.map(func(a: String) -> Dictionary: return Acciones.estimar(a, p, j)),
		}),
		"explorar": Imperio.costo_explorar(j, s),
		"tecnologias": Datos.reglas.tecnologias.keys().map(func(id: String) -> int: return Imperio.costo_tecnologia(j, id, s)),
		"poder": Imperio.poder(j),
		"objetivo": Imperio.objetivo(j, s),
		"cronica": cronica,
	}


## Texto único para cada estado; grabar.ts lo construye igual.
func _canonico(v: Variant) -> String:
	match typeof(v):
		TYPE_NIL:
			return "nada"
		TYPE_BOOL:
			return "si" if v else "no"
		TYPE_INT:
			return str(v)
		TYPE_FLOAT:
			return str(int(v)) if v == floorf(v) else "~%d" % floori(v * 1e6 + 0.5)
		TYPE_ARRAY:
			return "[" + ",".join(v.map(_canonico)) + "]"
		TYPE_DICTIONARY:
			var claves: Array = v.keys()
			claves.sort()
			var partes := PackedStringArray()
			for clave: String in claves:
				if v[clave] != null:
					partes.append(clave + ":" + _canonico(v[clave]))
			return "{" + ",".join(partes) + "}"
	return "\"" + v.replace("\\", "\\\\").replace("\"", "\\\"") + "\""


func _fallar(mensaje: String) -> void:
	_fallos += 1
	printerr(mensaje)
