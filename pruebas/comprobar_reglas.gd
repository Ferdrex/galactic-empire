extends SceneTree
## Comprueba las reglas: mismas decisiones, mismo resultado; partidas enteras sin
## estados imposibles; las cinco victorias alcanzables; y los errores ya corregidos.
##
##   godot --headless --path . -s pruebas/comprobar_reglas.gd

const Jugador := preload("res://pruebas/jugador_automatico.gd")
const SENDAS := ["conquista", "diplomacia", "ciencia", "economia", "misterio"]
const PARTIDAS := 6
const TURNOS := 100
## Duración razonable de una partida normal, en turnos.
const DURACION := [12, 28]

var _fallos := 0
var _carpeta := "user://prueba_guardado_%d" % OS.get_process_id()


func _init() -> void:
	_repetible()
	_guardado()
	_respaldo()
	_sendas()
	_partidas_validas()
	_una_ruta_por_mundo()
	_liberar_una_vez()
	_edificios_de_mundos_perdidos()
	_socios_con_historia()
	_suerte_por_intento()
	_pronostico_exacto()
	_quiebra()
	_asedio()
	_doctrinas()
	_hitos()
	print("Reglas correctas" if _fallos == 0 else "%d fallos" % _fallos)
	quit(mini(_fallos, 1))


func _repetible() -> void:
	var a := Jugador.jugar("equilibrado", "novato", "REPETIR", 25)
	var b := Jugador.jugar("equilibrado", "novato", "REPETIR", 25)
	_exigir(_huella(a) == _huella(b), "las mismas decisiones dan la misma partida")


func _guardado() -> void:
	var partida := Jugador.jugar("equilibrado", "novato", "GUARDAR", 12)
	Guardado.guardar(partida, 1, _carpeta)
	var cargada := Guardado.cargar(1, _carpeta)
	_exigir(cargada != null and _huella(cargada) == _huella(partida), "guardar y cargar no cambia nada")
	for p: Partida in [partida, cargada]:
		while p.jugador.pendingEvent:
			p.resolver_suceso(p.jugador.pendingEvent.opciones[0].id)
		p.siguiente_turno()
	_exigir(_huella(cargada) == _huella(partida), "la partida cargada continúa igual")


func _respaldo() -> void:
	var partida := Partida.nueva("equilibrado", "RESPALDO")
	Guardado.guardar(partida, 2, _carpeta)
	partida.siguiente_turno()
	Guardado.guardar(partida, 2, _carpeta)
	_exigir(Guardado.resumen(2, _carpeta).get("turno") == 1, "la ranura muestra el último turno")
	var archivo := FileAccess.open(_carpeta + "/ranura_2.partida", FileAccess.WRITE)
	archivo.store_string("{ dañado")
	archivo.close()
	Engine.print_error_messages = false
	var recuperada := Guardado.cargar(2, _carpeta)
	Engine.print_error_messages = true
	_exigir(recuperada != null and recuperada.jugador.turno == 0, "se recupera la copia anterior de una partida dañada")
	_exigir(not Guardado.resumen(3, _carpeta) and not Guardado.cargar(3, _carpeta), "una ranura vacía aparece vacía")
	for ranura in [1, 2]:
		Guardado.borrar(ranura, _carpeta)
	_exigir(Guardado.cargar(2, _carpeta) == null, "una partida borrada no se puede cargar")
	DirAccess.remove_absolute(_carpeta)


func _sendas() -> void:
	for senda: String in SENDAS:
		var duraciones := []
		var lograda := false
		for i in PARTIDAS:
			var j := Jugador.jugar("equilibrado", senda, "SENDA-%d" % i, TURNOS).jugador
			if j.victoria:
				duraciones.append(j.turno)
				lograda = lograda or j.victoriaTipo == senda
		duraciones.sort()
		var mediana: int = duraciones[duraciones.size() / 2] if duraciones else 0
		_exigir(lograda, "se puede ganar por %s" % senda)
		_exigir(mediana >= DURACION[0] and mediana <= DURACION[1], "ganar buscando %s lleva un tiempo razonable (%d turnos)" % [senda, mediana])


func _partidas_validas() -> void:
	var problema := ""
	for dificultad: String in Datos.reglas.dificultades:
		for i in PARTIDAS:
			var partida := Jugador.jugar(dificultad, "novato", "AZAR-%d" % i, TURNOS)
			if not problema:
				problema = _problema(partida)
	_exigir(problema == "", "las partidas acaban en un estado posible " + problema)


func _problema(partida: Partida) -> String:
	var j := partida.jugador
	for clave in ["rec", "sold", "ciencia", "influencia", "artefactos", "rep"]:
		if j[clave] < 0:
			return "(%s negativo)" % clave
	if j.flota < 1 or j.rep > 100:
		return "(flota o reputación fuera de límites)"
	var propios := {}
	for p: Dictionary in Imperio.planetas(partida.sistemas):
		if p.lealtad < 0 or p.lealtad > 100:
			return "(lealtad fuera de límites)"
		if Imperio.es_propio(p):
			propios[p.id] = true
			if p.id not in j[Imperio.LISTA_POR_ESTADO[p.estado]]:
				return "(mundo fuera de su lista)"
			if p.edificios.size() > Planetas.ranuras(p):
				return "(demasiados edificios)"
	if propios.size() != Imperio.total_mundos(j):
		return "(mundos de más en las listas)"
	for id: String in j.edificios:
		if id not in propios:
			return "(edificios de un mundo ajeno)"
	return ""


func _una_ruta_por_mundo() -> void:
	var partida := _con_vecino()
	partida.actuar("comerciar")
	partida.actuar("comerciar")
	_exigir(partida.jugador.rutas == 1, "comerciar dos veces con un mundo abre una sola ruta")


func _liberar_una_vez() -> void:
	var partida := _con_vecino()
	var j := partida.jugador
	var p: Dictionary = partida.planeta_elegido()
	for i in 2:
		Imperio.otorgar(j, p, "aliado")
		partida.actuar("liberar")
	_exigir(j.influencia == 12, "liberar el mismo mundo solo da influencia una vez")


func _edificios_de_mundos_perdidos() -> void:
	var partida := _con_vecino()
	var j := partida.jugador
	var p: Dictionary = partida.planeta_elegido()
	var antes := Imperio.total_edificios(j)
	Imperio.otorgar(j, p, "anexado")
	j.rec = 5000
	partida.construir("mercado")
	_exigir(Imperio.total_edificios(j) == antes + 1, "un edificio nuevo cuenta")
	Imperio.quitar(j, p)
	_exigir(Imperio.total_edificios(j) == antes, "los edificios de un mundo perdido no cuentan")
	Imperio.otorgar(j, p, "anexado")
	_exigir(Imperio.contar_edificios(j, ["mercado"]) == 1, "al recuperar el mundo vuelven sus edificios")


func _socios_con_historia() -> void:
	var partida := _con_vecino()
	var j := partida.jugador
	var p: Dictionary = partida.planeta_elegido()
	Imperio.otorgar(j, p, "anexado")
	_exigir(Imperio.socios(j, partida.sistemas) == 1, "un pueblo anexado cuenta como socio")
	p.civ.tutelada = true
	_exigir(Imperio.socios(j, partida.sistemas) == 0, "un pueblo fundado por el Imperio no cuenta como socio")


func _suerte_por_intento() -> void:
	var partida := _con_vecino()
	var sal: int = partida.jugador.rngSalt
	partida.actuar("congeniar")
	_exigir(partida.jugador.rngSalt != sal, "cada intento tiene su propia suerte")


## Repite el mismo intento con muchas semillas y compara la frecuencia con lo que se muestra.
func _pronostico_exacto() -> void:
	for accion in ["congeniar", "anexar", "controlar"]:
		var peor := 0.0
		for felicidad in [40, 60]:
			var partida := _con_vecino()
			var j := partida.jugador
			var p: Dictionary = partida.planeta_elegido()
			p.civ.merge({"felicidad": felicidad, "militarismo": 40, "rasgos": ["individualista"], "memoria": 0, "actitud": "neutral"}, true)
			var mostrado := float(Acciones.estimar(accion, p, j).label.trim_suffix("%")) / 100.0
			var exitos := 0
			for i in 2000:
				j.seed = i * 7919
				if Acciones.ejecutar(accion, p.duplicate(true), j).exito:
					exitos += 1
			peor = maxf(peor, absf(exitos / 2000.0 - mostrado))
		_exigir(peor < 0.05, "el porcentaje de «%s» es el real (se desvía %.1f puntos)" % [accion, peor * 100])


func _quiebra() -> void:
	var partida := Partida.nueva("equilibrado", "QUIEBRA")
	partida.jugador.flota = 2000
	partida.siguiente_turno()
	_exigir(partida.jugador.rec == 0 and partida.jugador.flota <= 1800, "sin recursos para pagarla, la flota deserta")


func _asedio() -> void:
	for defendido: bool in [false, true]:
		var partida := _con_vecino()
		var j := partida.jugador
		var p: Dictionary = partida.planeta_elegido()
		p.civ.merge({"tech": 10, "militarismo": 90}, true)
		j.merge({"amenazaCapital": 99, "flota": 200 if defendido else 1, "sold": 0}, true)
		Turno.asedio(j, partida.sistemas, Rng.new(1))
		_exigir(j.derrota != defendido, "el asedio %s" % ("se rechaza con flota suficiente" if defendido else "derriba un Trono sin defensa"))


## Lo que promete el texto de cada doctrina tiene que notarse.
func _doctrinas() -> void:
	var ciencia := []
	for edicto: Variant in [null, "ciencias"]:
		var partida := Partida.nueva("equilibrado", "DOCTRINA")
		var j := partida.jugador
		j.edicto = edicto
		j.edificios[partida.sistema.planetas[0].id] = ["academia", "laboratorio"]
		var antes: int = j.ciencia
		Turno.cobrar_tributo(j, partida.sistemas, Rng.new(1))
		ciencia.append(j.ciencia - antes)
	_exigir(ciencia[1] > ciencia[0], "el Edicto de las Ciencias da más ciencia por turno (%d y %d)" % ciencia)

	var partida := _con_vecino()
	var p: Dictionary = partida.planeta_elegido()
	p.civ.merge({"felicidad": 50, "militarismo": 40, "rasgos": ["mistica"], "memoria": 0}, true)
	var sin_cruzada := float(Acciones.estimar("congeniar", p, partida.jugador).label.trim_suffix("%"))
	partida.jugador.edicto = "cruzada"
	var con_cruzada := float(Acciones.estimar("congeniar", p, partida.jugador).label.trim_suffix("%"))
	_exigir(con_cruzada < sin_cruzada, "la Cruzada aleja a los pueblos místicos (%d%% y %d%%)" % [sin_cruzada, con_cruzada])


func _hitos() -> void:
	var j := Jugador.jugar("equilibrado", "conquista", "CRONICA", TURNOS).jugador
	var hitos: Array = Cronica.crear(j).hitos
	_exigir(hitos.any(func(h: String) -> bool: return "primera conquista" in h) and "Victoria" in hitos[-1], "la crónica recoge la primera conquista y la victoria")
	j.erase("hitos")
	_exigir(not Cronica.crear(j).hitos.is_empty(), "una partida antigua también tiene crónica")


## Partida nueva con un pueblo ya estudiado y elegido en el sistema inicial.
func _con_vecino() -> Partida:
	var partida := Partida.nueva("equilibrado", "VECINO")
	partida.jugador.acciones = 9
	var i: int = partida.sistema.planetas.find_custom(func(p: Dictionary) -> bool: return p.civ and not p.esCapital)
	if i < 0:
		i = 1
		var p: Dictionary = partida.sistema.planetas[1]
		p.civ = Civilizaciones.leal(Rng.new(5), {}, false)
		p.vida = true
	partida.seleccion = i
	var vecino: Dictionary = partida.sistema.planetas[i]
	vecino.conocimiento = "conocido"
	vecino.civ.actitud = "neutral"
	return partida


func _huella(partida: Partida) -> PackedByteArray:
	return var_to_bytes([partida.jugador, partida.sistemas, partida.sistema.id])


func _exigir(condicion: bool, que: String) -> void:
	print(("ok     " if condicion else "FALLO  ") + que)
	if not condicion:
		_fallos += 1
