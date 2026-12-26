class_name Imperio
extends RefCounted
## Consultas y cambios sobre lo que posee el jugador.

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
		"conquistados": 0,
		"techs": [],
		"logros": [],
		"edificios": {},
		"notificaciones": [],
		"logEventos": ["El Trono de Nebulae jura lealtad. El Imperio despierta."],
		"hitos": [],
		"tutorial": null,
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
	# Los edificios se quedan en el mundo, pero dejan de contar para el imperio.
	j.edificios.erase(p.id)


static func otorgar(j: Dictionary, p: Dictionary, estado: String) -> void:
	quitar(j, p)
	p.estado = estado
	if estado in LISTA_POR_ESTADO:
		j[LISTA_POR_ESTADO[estado]].append(p.id)
		if p.edificios:
			j.edificios[p.id] = p.edificios.duplicate()
	elif estado == "destruido":
		j.destruidos += 1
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


static func costo_edificio(j: Dictionary, id: String) -> int:
	return Util.redondear(Datos.reglas.edificios[id].costo * (1.0 + total_edificios(j) * Datos.reglas.equilibrio.encarecimiento_edificio))


## Lo que cuesta cada turno sostener las tropas y gobernar tantos mundos.
static func gastos(j: Dictionary) -> int:
	var e: Dictionary = Datos.reglas.equilibrio
	var mundos := total_mundos(j)
	var tropas: float = j.flota * e.mantenimiento_nave + j.sold / 1000.0 * e.mantenimiento_mil_soldados
	return Util.redondear(tropas) + mundos * maxi(0, mundos - e.administracion_mundos_libres) * e.administracion_por_mundo


## Pueblos con historia propia que siguen al Trono por acuerdo. No cuentan los que
## el Imperio fundó ni los mundos sin civilización.
static func socios(j: Dictionary, sistemas: Array) -> int:
	return planetas(sistemas).filter(func(p: Dictionary) -> bool:
		return p.id in j.aliados + j.anexados and p.civ and not p.civ.get("tutelada", false)).size()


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


## Requisitos de cada senda: [clave, lo que hay, lo que hace falta].
static func requisitos(j: Dictionary, sistemas: Array, senda: String) -> Array:
	var tiene := {}
	match senda:
		"conquista":
			tiene = {"conquistados": j.conquistados, "mundos": total_mundos(j)}
		"diplomacia":
			tiene = {"socios": socios(j, sistemas), "influencia": j.influencia, "sistemas": sistemas.size()}
		"ciencia":
			tiene = {"tecnologias": j.techs.size(), "academias": contar_edificios(j, ["academia"]), "ciencia": j.ciencia, "mundos": total_mundos(j)}
		"economia":
			tiene = {"mercados": contar_edificios(j, ["mercado"]), "edificios": total_edificios(j), "rec": j.rec, "mundos": total_mundos(j)}
		"misterio":
			tiene = {"artefactos": j.artefactos}
	var pide: Dictionary = Datos.reglas.victorias[senda]
	return pide.keys().map(func(clave: String) -> Array: return [clave, tiene[clave], pide[clave]])


## Condiciones que no se miden con un número.
static func impedimento_senda(j: Dictionary, senda: String) -> String:
	if senda == "diplomacia" and (j.destruidos or j.invasiones):
		return "Cerrada mientras haya mundos invadidos" if j.invasiones and not j.destruidos else "Cerrada: has destruido un mundo"
	if senda == "misterio" and not j.umbralEstudiado:
		return "Falta estudiar el mundo del Velo" if j.senalDescubierta else "Falta encontrar la señal del Velo"
	return ""


## Senda de victoria cumplida que no se haya celebrado ya, o "" si no hay ninguna.
static func revisar_victoria(j: Dictionary, sistemas: Array) -> String:
	for senda: String in Datos.reglas.victorias:
		if senda in j.victoriasVistas or impedimento_senda(j, senda):
			continue
		if requisitos(j, sistemas, senda).all(func(r: Array) -> bool: return r[1] >= r[2]):
			return senda
	return ""
