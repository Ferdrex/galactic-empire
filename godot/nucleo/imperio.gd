class_name Imperio
extends RefCounted
## Consultas y cambios sobre lo que posee el jugador. Equivale a
## src/game/sim-core.ts y a la primera mitad de src/game/sim.ts.

const LISTAS := ["aliados", "controlados", "anexados", "invasiones", "civilizados", "colonias"]
const LISTA_POR_ESTADO := {
	"aliado": "aliados",
	"controlado": "controlados",
	"anexado": "anexados",
	"invadido": "invasiones",
	"civilizado": "civilizados",
	"colonia": "colonias",
}


static func nuevo(dificultad: String) -> Dictionary:
	var d: Dictionary = Datos.reglas.dificultades[dificultad]
	return {
		"seed": 1,
		"seedLabel": "IMP-0001",
		"rep": 50,
		"flota": d.flota,
		"sold": d.sold,
		"rec": d.rec,
		"ciencia": 0,
		"influencia": 0,
		"artefactos": 0,
		"turno": 0,
		"aliados": [],
		"controlados": [],
		"anexados": [],
		"invasiones": [],
		"civilizados": [],
		"colonias": [],
		"destruidos": 0,
		"techs": [],
		"logros": [],
		"edificios": {},
		"notificaciones": [],
		"logEventos": ["El Trono de Nebulae jura lealtad. El Imperio despierta."],
		"tutorialDone": false,
		"victoria": false,
		"derrota": false,
		"senalDescubierta": false,
		"umbralEstudiado": false,
		"dayanaDescubierta": false,
		"edicto": null,
		"edictoTurno": 0,
		"crisis": null,
		"dificultad": dificultad,
		"acciones": d.acciones,
		"accionesMax": d.acciones,
		"victoriaTipo": "",
		"victoriasVistas": [],
		"amenazaCapital": 0,
		"repelioAsedio": false,
		"guerraSanta": false,
		"pendingEvent": null,
		"discovery": null,
		"rngSalt": 0,
		"rutas": 0,
		"favorNomada": null,
	}


static func es_propio(p: Dictionary) -> bool:
	return p.estado in LISTA_POR_ESTADO


static func planetas(sistemas: Array) -> Array:
	var todos := []
	for s: Dictionary in sistemas:
		todos.append_array(s.planetas)
	return todos


static func buscar_planeta(sistemas: Array, id: Variant) -> Variant:
	for p: Dictionary in planetas(sistemas):
		if p.id == id:
			return p
	return null


static func quitar(j: Dictionary, p: Dictionary) -> void:
	for lista: String in LISTAS:
		j[lista].erase(p.id)


static func otorgar(j: Dictionary, p: Dictionary, estado: String) -> void:
	quitar(j, p)
	p.estado = estado
	if estado in LISTA_POR_ESTADO:
		j[LISTA_POR_ESTADO[estado]].append(p.id)
	elif estado == "destruido":
		j.destruidos += 1
		j.edificios.erase(p.id)
		p.merge({"edificios": [], "civ": null, "vida": false, "lealtad": 0, "unrest": ""}, true)


static func edificios(j: Dictionary, p: Dictionary) -> Array:
	return j.edificios.get(p.id, p.edificios)


static func contar_edificios(j: Dictionary, ids: Array) -> int:
	var n := 0
	for lista: Array in j.edificios.values():
		for id: String in lista:
			if id in ids:
				n += 1
	return n


static func total_edificios(j: Dictionary) -> int:
	var n := 0
	for lista: Array in j.edificios.values():
		n += lista.size()
	return n


static func total_mundos(j: Dictionary) -> int:
	var ids := {}
	for lista: String in LISTAS:
		for id: String in j[lista]:
			ids[id] = true
	return ids.size()


static func poder(j: Dictionary) -> int:
	return j.flota * 100 + floori(j.sold / 100.0) + total_mundos(j) * 2000 + j.techs.size() * 800 + j.ciencia * 15 + j.influencia * 20 + j.artefactos * 400


static func nivel_recurso(sistemas: Array, id: String) -> float:
	var n := 0.0
	for p: Dictionary in planetas(sistemas):
		if not es_propio(p):
			continue
		var r: Dictionary = p.recursos
		if r.primario.id == id:
			n += r.primario.riqueza
		if r.secundario.id == id:
			n += r.secundario.riqueza * 0.5
		if r.oculto and r.oculto.revelado and r.oculto.id == id:
			n += r.oculto.riqueza
	return n


static func costo_tecnologia(j: Dictionary, id: String, sistemas: Array) -> int:
	var factor := 0.8 if contar_edificios(j, ["academia"]) > 0 else 1.0
	var exoticos := nivel_recurso(sistemas, "exoticos")
	if exoticos >= 4:
		factor *= 0.85
	elif exoticos >= 2:
		factor *= 0.92
	if nivel_recurso(sistemas, "energia") >= 5:
		factor *= 0.95
	var ciencia := 0.9 if j.ciencia >= 40 else 1.0
	# Cada tecnología encarece la siguiente: sin esto se compran todas en pocos turnos.
	var escalada: float = 1 + j.techs.size() * 0.4
	return maxi(200, floori(Datos.reglas.tecnologias[id].costo * factor * ciencia * escalada * Doctrinas.factor(j, "tech")))


static func costo_explorar(j: Dictionary, sistemas: Array) -> int:
	var costo := 220 * maxi(1, sistemas.size())
	if j.dificultad == "pacifista":
		costo = floori(costo * 0.8)
	if j.dificultad == "tirano":
		costo = floori(costo * 1.15)
	if contar_edificios(j, ["baliza", "academia"]) > 0:
		costo = floori(costo * 0.85)
	if "propulsion" in j.techs:
		costo = floori(costo * 0.85)
	if "sensores" in j.techs:
		costo = floori(costo * 0.8)
	var combustible := nivel_recurso(sistemas, "combustible")
	if combustible >= 5:
		costo = floori(costo * 0.75)
	elif combustible >= 2:
		costo = floori(costo * 0.88)
	if planetas(sistemas).any(func(p: Dictionary) -> bool: return p.superTipo == "nexo" and es_propio(p)):
		costo = floori(costo * 0.9)
	return maxi(120, floori(costo * Doctrinas.factor(j, "explore")))


static func puede_construir(actuales: Array, id: String) -> bool:
	if id not in Datos.reglas.edificios:
		return false
	if id == "mina":
		return actuales.count("mina") < 2
	return not Datos.reglas.edificios[id].unique or id not in actuales


## Añade los logros nuevos y los devuelve.
static func revisar_logros(j: Dictionary, sistemas: Array) -> Array:
	var todos := planetas(sistemas)
	var mundos := total_mundos(j)
	var cumplidos := {
		"primer_contacto": j.aliados.size() >= 1,
		"destructor": j.destruidos >= 1,
		"legion": j.sold >= 100000,
		"explorador": sistemas.size() >= 3,
		"senor": mundos >= 5,
		"conquistador": mundos >= 10,
		"emperador": mundos >= 15,
		"tecnoc": j.techs.size() >= 5,
		"pacifista": j.aliados.size() >= 5 and j.destruidos == 0,
		"constructor": total_edificios(j) >= 8,
		"velo": j.senalDescubierta,
		"colonizador": j.colonias.size() >= 3,
		"asedio_roto": j.repelioAsedio,
		"cartografo": todos.filter(func(p: Dictionary) -> bool: return Planetas.conoce(p, "estudiado")).size() >= 8,
		"mercader": contar_edificios(j, ["mercado"]) >= 3,
		"custodio": j.destruidos == 0 and todos.any(func(p: Dictionary) -> bool: return p.superTipo == "sagrado" and p.estado == "aliado"),
		"despertar": j.artefactos >= 3,
	}
	var nuevos := []
	for id: String in Datos.reglas.logros:
		if id not in j.logros and cumplidos[id]:
			j.logros.append(id)
			nuevos.append(id)
	return nuevos


## Senda de victoria cumplida, o "" si no hay ninguna.
static func revisar_victoria(j: Dictionary, sistemas: Array) -> String:
	var mundos := total_mundos(j)
	if mundos >= 15:
		return "conquista"
	if j.techs.size() >= 5 and contar_edificios(j, ["academia"]) > 0 and mundos >= 8:
		return "ciencia"
	var socios: int = j.aliados.size() + j.anexados.size()
	if j.destruidos == 0 and j.invasiones.is_empty():
		if socios >= 7 and sistemas.size() >= 4 and j.influencia >= 25:
			return "diplomacia"
		if socios >= 5 and j.influencia >= 70:
			return "diplomacia"
	if contar_edificios(j, ["mercado"]) >= 3 and total_edificios(j) >= 14 and j.rec >= 45000 and mundos >= 6:
		return "economia"
	if j.senalDescubierta and j.umbralEstudiado and j.artefactos >= 3:
		return "misterio"
	if j.artefactos >= 5 and j.ciencia >= 60:
		return "misterio"
	return ""


static func objetivo(j: Dictionary, sistemas: Array) -> String:
	return "Conquista %d/15 · Diplomacia %d/7 aliados · Ciencia %d/5 tec · Eco %d · Misterio %d/3 · %d sistemas" % [
		total_mundos(j), j.aliados.size(), j.techs.size(), j.rec, j.artefactos, sistemas.size()]
