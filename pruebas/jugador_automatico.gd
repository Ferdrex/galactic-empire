extends RefCounted
## Jugador que sigue un estilo fijo. Solo usa las órdenes de Partida.

const ESTILOS := ["conquista", "diplomacia", "ciencia", "economia", "misterio", "novato"]
const DOCTRINAS := {"conquista": "cruzada", "diplomacia": "pax", "ciencia": "ciencias", "economia": "frontera", "misterio": "ciencias"}
const TECNOLOGIAS := {
	"conquista": ["propulsion", "ia_tactica"],
	"diplomacia": ["xenolinguistica", "propulsion"],
	"ciencia": ["economia", "xenolinguistica", "propulsion", "sensores", "escudos", "ia_tactica", "nanobots"],
	"economia": ["economia"],
	"misterio": ["sensores", "propulsion"],
	"novato": ["propulsion", "xenolinguistica", "economia", "sensores", "escudos"],
}
const EDIFICIOS := {
	"conquista": ["centro_control", "mina", "templo"],
	"diplomacia": ["templo", "mercado", "mina"],
	"ciencia": ["mina", "academia", "mercado", "templo"],
	"economia": ["mina", "mercado", "templo", "mina", "academia", "baliza"],
	"misterio": ["mina", "laboratorio", "academia", "muralla"],
	"novato": ["mina", "cuartel", "mercado", "academia"],
}
## Lo que se guarda para explorar y colonizar.
const RESERVA := 900
const RATIO_SEGURO := 1.9
## Quien busca la ciencia deja de crecer aquí para no gastar en gobernar.
const MUNDOS_DEL_SABIO := 12
const ACADEMIAS_DEL_SABIO := 4


static func jugar(dificultad: String, estilo: String, codigo: String, turnos: int) -> Partida:
	var partida := Partida.nueva(dificultad, codigo)
	var azar := RandomNumberGenerator.new()
	azar.seed = hash(codigo + estilo)
	if estilo in DOCTRINAS:
		partida.promulgar(DOCTRINAS[estilo])
	var j := partida.jugador
	while not j.victoria and not j.derrota and j.turno < turnos:
		if j.pendingEvent:
			var opciones: Array = j.pendingEvent.opciones
			var i := azar.randi() % opciones.size() if estilo == "novato" else 0
			partida.resolver_suceso(opciones[i].id)
			continue
		if j.discovery:
			partida.cerrar_hallazgo()
		_gastar(partida, estilo)
		while j.acciones > 0 and not j.victoria and _mover(partida, estilo, azar):
			_gastar(partida, estilo)
		if not j.victoria:
			partida.siguiente_turno()
	return partida


static func _gastar(partida: Partida, estilo: String) -> void:
	var j := partida.jugador
	# El novato reacciona tarde y a medias.
	var enemigo: Variant = Turno.sitiador(partida.sistemas)
	if enemigo and j.amenazaCapital >= (75 if estilo == "novato" else 50):
		var temida: float = Turno.fuerza_asedio(j, enemigo)[0 if estilo == "novato" else 1]
		var edificios := Imperio.edificios(j, partida.sistemas[0].planetas[0])
		while Turno.fuerza_defensa(j, edificios) < temida and partida.comprar_naves(0) == "":
			pass
	for mundo: Dictionary in Imperio.planetas(partida.sistemas):
		if not Imperio.es_propio(mundo):
			continue
		for id: String in EDIFICIOS[estilo]:
			var actuales := Imperio.edificios(j, mundo)
			if id == "academia" and Imperio.contar_edificios(j, ["academia"]) >= ACADEMIAS_DEL_SABIO:
				continue
			if actuales.count(id) >= EDIFICIOS[estilo].count(id) or actuales.size() >= Planetas.ranuras(mundo):
				continue
			if j.rec - RESERVA >= Imperio.costo_edificio(j, id):
				_elegir(partida, mundo)
				partida.construir(id)
	for id: String in TECNOLOGIAS[estilo]:
		if id not in j.techs and j.rec - RESERVA >= Imperio.costo_tecnologia(j, id, partida.sistemas):
			partida.investigar(id)


## Construir no exige estar en el sistema para las reglas, pero sí para la interfaz.
static func _elegir(partida: Partida, mundo: Dictionary) -> void:
	for s: Dictionary in partida.sistemas:
		var i: int = s.planetas.find(mundo)
		if i >= 0:
			partida.sistema = s
			partida.seleccion = i


## Gasta una acción. Devuelve false si no hay nada útil que hacer.
static func _mover(partida: Partida, estilo: String, azar: RandomNumberGenerator) -> bool:
	if estilo == "ciencia" and Imperio.total_mundos(partida.jugador) >= MUNDOS_DEL_SABIO:
		return false
	var mejor := _mejor(partida, partida.sistema, estilo, azar)
	if not mejor:
		for s: Dictionary in partida.sistemas:
			if s.id != partida.sistema.id and _mejor(partida, s, estilo, azar):
				return partida.viajar(s.id) == ""
		return partida.explorar() == ""
	partida.seleccion = mejor.indice
	if mejor.accion == "invadir":
		_armarse(partida, partida.planeta_elegido())
	return partida.actuar(mejor.accion) == ""


static func _mejor(partida: Partida, s: Dictionary, estilo: String, azar: RandomNumberGenerator) -> Dictionary:
	var j := partida.jugador
	var elegida := {}
	var maximo := 0.0
	for i in s.planetas.size():
		var p: Dictionary = s.planetas[i]
		for accion: Dictionary in Acciones.disponibles(p):
			var valor := _valor(accion.id, p, j, estilo)
			if estilo == "novato" and valor > 0:
				valor *= azar.randf_range(0.4, 1.6)
			if valor > maximo:
				maximo = valor
				elegida = {"indice": i, "accion": accion.id}
	return elegida


static func _valor(accion: String, p: Dictionary, j: Dictionary, estilo: String) -> float:
	var pronostico := Acciones.estimar(accion, p, j)
	if pronostico.disabled:
		return 0.0
	var prob: float = float(pronostico.label.trim_suffix("%")) / 100.0 if pronostico.label.ends_with("%") else 1.0
	match accion:
		"estudiar":
			if p.conocimiento == "detectado":
				return 0.7
			if estilo == "misterio" and (p.conocimiento != "conocido" and (p.superTipo or p.recursos.oculto) or p.catalogo == "VEL-0a"):
				return 0.9
			return 0.0
		"congeniar":
			var necesario := 0.35 if estilo == "diplomacia" else 0.5
			return prob if prob >= necesario else 0.0
		"colonizar":
			return 0.95
		"civilizar":
			return 0.6 if p.estado == "" else 0.0
		"anexar":
			if estilo == "conquista" and p.estado == "invadido":
				return prob * 0.7 if prob >= 0.3 else 0.0
			return prob * 0.6 if estilo == "diplomacia" and p.estado == "" and prob >= 0.5 else 0.0
		"controlar":
			return prob * 0.5 if estilo in ["conquista", "ciencia", "economia", "novato"] and p.estado == "" and prob >= 0.6 else 0.0
		"invadir":
			if estilo not in ["conquista", "novato"] or Imperio.es_propio(p) or p.conocimiento == "detectado":
				return 0.0
			var falta := _naves_que_faltan(p, j)
			return (1.0 if estilo == "conquista" else 0.5) if falta * 200 <= j.rec else 0.0
	return 0.0


static func _naves_que_faltan(p: Dictionary, j: Dictionary) -> int:
	var necesario := Acciones.defensa_esperada(p) * RATIO_SEGURO
	var actual := Acciones.poder_ataque(j)
	return 0 if actual >= necesario else ceili((necesario - actual) / 2.0)


static func _armarse(partida: Partida, p: Dictionary) -> void:
	var falta := _naves_que_faltan(p, partida.jugador)
	while falta > 0 and partida.comprar_naves(0) == "":
		falta -= 1
