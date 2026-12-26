class_name Eventos
extends RefCounted
## Sucesos entre turnos y hallazgos al explorar. Equivale a src/game/events.ts.
## Los textos y pesos están en datos/eventos.json; aquí, cuándo salen y qué hacen.

const TIPOS_CON_VIDA := ["Selvatico", "Oceanico"]
const OPCIONES_TURBIAS := ["vender", "reprimir", "explotar"]


## Elige el suceso del turno, o null. Cada candidato que depende de un mundo gasta
## un valor aleatorio al apuntarse, así que el orden de esta lista importa.
static func elegir(rng: Rng, j: Dictionary, sistemas: Array) -> Variant:
	var frecuencia: float = {"tirano": 0.48, "pacifista": 0.32}.get(j.dificultad, 0.4)
	if not rng.suerte(frecuencia):
		return null

	var todos := Imperio.planetas(sistemas)
	var propios := todos.filter(func(p: Dictionary) -> bool: return Imperio.es_propio(p) and not p.esCapital)
	var libres := todos.filter(func(p: Dictionary) -> bool: return p.civ and not p.estado and p.conocimiento != "detectado")
	var inquietos := propios.filter(func(p: Dictionary) -> bool: return p.lealtad < 45)
	var mercaderes := _con_rasgo(propios + libres, "comerciante")
	var estudiados := todos.filter(func(p: Dictionary) -> bool: return Planetas.conoce(p, "estudiado"))
	var sagrados := _de_super_tipo(todos, "sagrado").filter(func(p: Dictionary) -> bool: return p.estado != "destruido")

	# Ecos de decisiones anteriores.
	var misticos := _con_rasgo(todos, "mistica")
	var vengativos := todos.filter(func(p: Dictionary) -> bool:
		return p.civ and "traicion" in p.civ.hechos and "venganza" not in p.civ.hechos and p.civ.memoria <= -35)
	var agradecidos := misticos.filter(func(p: Dictionary) -> bool:
		return "ayuda" in p.civ.hechos and "gratitud" not in p.civ.hechos and p.civ.memoria >= 35)
	var ofendidos := misticos.filter(func(p: Dictionary) -> bool:
		return "coalicion" not in p.civ.hechos and p.civ.memoria <= -20)

	var candidatos := []
	var apuntar := func(id: String, p: Variant = null, otro: Variant = null, factor := 1.0) -> void:
		candidatos.append([[id, p, otro], Datos.eventos[id].peso * factor])
	var sortear := func(id: String, mundos: Array) -> void:
		if mundos:
			apuntar.call(id, rng.elegir(mundos))

	sortear.call("refugio", libres)
	sortear.call("motin", inquietos)
	sortear.call("ruta", mercaderes)
	apuntar.call("piratas", null, null, Doctrinas.factor(j, "pirates"))
	apuntar.call("epidemia")
	sortear.call("descubrimiento", estudiados)
	sortear.call("migracion", _con_rasgo(libres, "nomada"))
	sortear.call("mente", _de_super_tipo(todos, "mente"))
	if not j.guerraSanta:
		sortear.call("peregrinacion", sagrados)
	sortear.call("forja", _de_super_tipo(todos, "fabrica"))
	sortear.call("tumba", _de_super_tipo(todos, "tumba"))
	sortear.call("nexo", _de_super_tipo(todos, "nexo"))
	if libres.size() >= 2:
		apuntar.call("guerra_civs", libres[0], libres[1])
	apuntar.call("ia")
	apuntar.call("terraform", propios[0] if propios else todos[0])
	if j.senalDescubierta and not j.umbralEstudiado:
		apuntar.call("senal")
	sortear.call("venganza", vengativos)
	sortear.call("gratitud", agradecidos)
	if j.guerraSanta and ofendidos.size() >= 2:
		apuntar.call("coalicion")
	return _crear.callv(rng.elegir_con_peso(candidatos, candidatos[0][0]))


## Aplica la opción elegida y devuelve {mensajes, color, log}.
static func resolver(rng: Rng, evento: Dictionary, opcion: String, j: Dictionary, sistemas: Array) -> Dictionary:
	var p: Variant = Imperio.buscar_planeta(sistemas, evento.get("planetId"))
	var otro: Variant = Imperio.buscar_planeta(sistemas, evento.get("planetBId"))
	var mensaje := _resolver(rng, evento.id, opcion, j, sistemas, p, otro)
	return {
		"mensajes": [mensaje] if mensaje else [],
		"color": "orange" if opcion in OPCIONES_TURBIAS else "cyan",
		"log": mensaje if mensaje else "El ciclo sigue.",
	}


static func _resolver(rng: Rng, id: String, opcion: String, j: Dictionary, sistemas: Array, p: Variant, otro: Variant) -> String:
	var todos := Imperio.planetas(sistemas)
	match id:
		"refugio":
			match opcion:
				"aceptar":
					j.influencia += 8
					_sumar(j, "sold", -400)
					_sumar(j, "rec", -200)
					_recordar(p, 18, "refugio")
					_lealtad(p, 6)
					return "Aceptas a los refugiados. El Imperio se hace mas pesado y mas recordado."
				"vender":
					_sumar(j, "rec", 900)
					_reputacion(j, -8)
					_recordar(p, -30, "traicion")
					return "Los vendes como colonos. El rec llega. La fama, tambien."
				"entregar":
					_reputacion(j, 4)
					_sumar(j, "influencia", -10)
					_recordar(p, -40, "traicion")
					return "Los entregas. Los militaristas asienten. Nadie mas."
			_recordar(p, -6, "traicion")
			return "La senal se apaga. Alguien lo anotara."
		"motin":
			match opcion:
				"autonomia":
					_lealtad(p, 18)
					p.unrest = ""
					j.influencia += 4
					return "%s recibe estatuto. El tributo bajara, la bandera no se ira." % p.nombre
				"reprimir":
					_sumar(j, "sold", -2500)
					_lealtad(p, -8)
					p.unrest = "sabotaje" if p.lealtad < 20 else "protestas"
					_reputacion(j, -4)
					return "La tropa entra. Las calles callan. Las paredes no."
			j.influencia += 6
			_lealtad(p, 8)
			return "Mediadores. Tiempo comprado, no lealtad."
		"ruta":
			match opcion:
				"abrir":
					_sumar(j, "rec", 600)
					j.influencia += 6
					j.rutas += 1
					_recordar(p, 14, "comercio")
					return "La ruta se abre. Los peajes empiezan a contar cada ciclo."
				"monopolio":
					_sumar(j, "rec", 1400)
					_lealtad(p, -12)
					_recordar(p, -8, "comercio")
					return "Monopolio imperial. El rec sube. El mercado no olvida."
			return "Rechazas. Las naves mercantes buscan otro sol."
		"piratas":
			match opcion:
				"cazar":
					var perdidas := 1 if "escudos" in j.techs else 2
					j.flota = maxi(1, j.flota - perdidas)
					_reputacion(j, 6)
					_sumar(j, "rec", 400)
					return "Cazas a los lobos. Pierdes %d naves. La ruta respira." % perdidas
				"pagar":
					_sumar(j, "rec", -700)
					return "Pagas. Barato frente a un convoy perdido."
			_sumar(j, "rec", -1100)
			for mundo: Dictionary in todos:
				if mundo.estado == "colonia":
					_lealtad(mundo, -4)
			return "Los piratas se sirven. Las colonias lo notan."
		"epidemia":
			var nanobots: bool = "nanobots" in j.techs
			match opcion:
				"cuarentena":
					_sumar(j, "sold", -800 if nanobots else -4000)
					return "Cuarentena. El contagio se corta con nombres."
				"ciencia":
					_sumar(j, "rec", -500)
					j.ciencia += 18 if nanobots else 10
					return "Los laboratorios se encienden. La fiebre enseña."
			for mundo: Dictionary in todos:
				if mundo.vida and mundo.estado:
					_lealtad(mundo, -2 if nanobots else -8)
			return "Sigues operando. La lealtad tose."
		"descubrimiento":
			match opcion:
				"publicar":
					j.ciencia += 12
					_reputacion(j, 4)
					return "Publicas. Las academias celebran."
				"secretar":
					var oculto: Variant = p.recursos.oculto
					if oculto and not oculto.revelado:
						oculto.revelado = true
						if oculto.id == "artefactos":
							j.artefactos += 1
						return "Clasificado: %s bajo %s." % [Datos.textos.recursos[oculto.id].nombre, p.nombre]
					if rng.suerte(0.4):
						j.artefactos += 1
					j.ciencia += 6
					return "Lo archivas. Algo queda en la caja."
			_sumar(j, "rec", 1600)
			_sumar(j, "ciencia", -4)
			return "Una liga paga. El archivo se adelgaza."
		"migracion":
			if not p.civ:
				return ""
			match opcion:
				"dejar":
					var pueblo: String = p.civ.nombre
					_vaciar(p)
					return "%s abandonan %s. El mundo queda a la sonda." % [pueblo, p.nombre]
				"salvoconducto":
					j.influencia += 10
					_recordar(p, 16, "ayuda")
					p.civ.migrado = true
					j.favorNomada = {"civ": p.civ, "turno": j.turno + rng.entero(2, 5)}
					_vaciar(p)
					return "Salvoconducto. Volveran. Lo recuerdan como deuda, no como huida."
			Imperio.otorgar(j, p, "invadido")
			p.lealtad = 22
			_recordar(p, -25, "invasion")
			return "Los retienes. Es una invasion con otro nombre."
		"mente":
			match opcion:
				"escuchar":
					j.ciencia += 16
					p.anomalia = true
					for mundo: Dictionary in todos:
						if mundo.estado and rng.suerte(0.25):
							_lealtad(mundo, -5)
					return "Escuchas. Aprendes. Alguien mas tambien escucha, dentro de tus mundos."
				"aislar":
					_sumar(j, "ciencia", -4)
					return "Aislas el sistema. Los suenos cesan."
			_sumar(j, "rec", 800)
			_recordar(p, -40, "invasion")
			return "Fuerzas la mente. El botin llega. La consciencia no perdonara."
		"peregrinacion":
			match opcion:
				"permitir":
					j.influencia += 12
					_recordar(p, 10, "ayuda")
					return "El rito se cumple. Las teocracias anotan tu nombre en el lado correcto."
				"tasar":
					_sumar(j, "rec", 700)
					_recordar(p, -12, "comercio")
					return "Tasas lo sagrado. El rec es limpio. La memoria, no."
			_reputacion(j, -6)
			_recordar(p, -18, "traicion")
			return "Prohibes. Orden en orbita, herida en el mito."
		"forja":
			match opcion:
				"alimentar":
					_sumar(j, "rec", -900)
					j.flota += 2
					return "La forja escupe dos quillas."
				"nacionalizar":
					if p.estado in ["anexado", "controlado", "colonia"] or p.esCapital:
						j.flota += 3
						return "Nacionalizas turnos. Tres naves."
					_recordar(p, -20, "invasion")
					_reputacion(j, -5)
					return "Intentas nacionalizar lo que no es tuyo. Casus belli."
			return "La forja sigue ajenos ritmos."
		"tumba":
			match opcion:
				"excavar":
					if rng.suerte(0.55):
						j.artefactos += 1
						j.ciencia += 8
						if p.recursos.oculto:
							p.recursos.oculto.revelado = true
						return "Un sello cede. Un artefacto cabe en la palma y no deberia."
					p.vida = true
					p.anomalia = true
					return "Despiertas algo. El silencio se acaba."
				"sello":
					_sumar(j, "ciencia", -3)
					return "Sellas. El pulso queda bajo llave."
			j.influencia += 8
			if rng.suerte(0.3):
				j.artefactos += 1
			return "Los misticos interpretan. A veces aciertan."
		"nexo":
			match opcion:
				"aduana":
					_sumar(j, "rec", 900 if p.estado else 200)
					return "Aduana. El peaje encuentra dueño."
				"escolta":
					j.flota = maxi(1, j.flota - 1)
					_lealtad(p, 8)
					return "Una nave se queda. El nexo respira."
			_sumar(j, "rec", -600)
			return "El caos se sirve solo."
		"guerra_civs":
			match opcion:
				"mediar":
					_sumar(j, "rec", -400)
					j.influencia += 14
					_recordar(p, 10, "ayuda")
					_recordar(otro, 10, "ayuda")
					return "Medias. Nadie gana la guerra. El Imperio gana la mesa."
				"armas":
					_sumar(j, "rec", 1600)
					_reputacion(j, -10)
					return "Vendes a ambos. El rec es honesto. Tu nombre, no."
			var debil: Dictionary = p if _tech(p) <= _tech(otro) else otro
			_recordar(debil, 22, "ayuda")
			return "Apoyas a %s. Recuerdan." % (debil.civ.nombre if debil.civ else "el mas debil")
		"ia":
			var ciberneticos := _con_rasgo(todos, "cibernetica")
			match opcion:
				"escaño":
					j.ciencia += 14
					_recordar_todos(ciberneticos, 12, "ayuda")
					return "La red vota. Los mundos maquina inclinan la cabeza."
				"jaula":
					_recordar_todos(ciberneticos, -16, "traicion")
					return "Enjaulas la red. Duerme. Los ciberneticos no."
			if "ia_tactica" not in j.techs:
				j.ciencia += 10
			_reputacion(j, -4)
			return "Fusionas la red a la corona. Eficaz. Intimo. Irreversible."
		"terraform":
			match opcion:
				"reparar":
					_sumar(j, "rec", -600)
					_lealtad(p, 10)
					return "Reparas el clima de %s." % p.nombre
				"aprovechar":
					_sumar(j, "rec", 800)
					_lealtad(p, -10)
					p.dna.riqueza = mini(100, p.dna.riqueza + 6)
					return "El nuevo bioma se explota. El vecindario no aplaude."
			return "Abandonas el proyecto. El clima se acomoda solo."
		"senal":
			match opcion:
				"estudiar":
					j.ciencia += 20
					return "Priorizas el Velo. Las academias giran hacia el borde."
				"ocultar":
					_sumar(j, "ciencia", -8)
					return "Ocultas la nota. La galaxia duerme un poco mas."
			_reputacion(j, 8)
			for mundo: Dictionary in _de_super_tipo(todos, "mente"):
				mundo.anomalia = true
			return "Difundes. Las mentes se agitan."
		"venganza":
			if not p.civ:
				return ""
			match opcion:
				"enmendar":
					_sumar(j, "influencia", -10)
					_recordar(p, 12, "venganza")
					return "%s acepta el gesto, aunque no olvida. La ira se enfria un poco." % p.civ.nombre
				"vigilar":
					_sumar(j, "rec", -700)
					p.civ.militarismo = mini(100, p.civ.militarismo + 5)
					_recordar(p, 0, "venganza")
					return "Refuerzas la frontera. %s sigue armandose, pero no te tomara por sorpresa." % p.civ.nombre
			p.civ.militarismo = mini(100, p.civ.militarismo + 20)
			_recordar(p, -10, "venganza")
			p.civ.actitud = "hostil"
			return "Ignoras la amenaza. %s se arma abiertamente contra ti." % p.civ.nombre
		"gratitud":
			if not p.civ:
				return ""
			match opcion:
				"conocimiento":
					j.ciencia += 14
					_recordar(p, 4, "gratitud")
					return "%s abre su archivo sagrado. El conocimiento tiene precio, pero hoy es un regalo." % p.civ.nombre
				"recursos":
					_sumar(j, "rec", 1100)
					_recordar(p, 4, "gratitud")
					return "Sus ofrendas llenan las bodegas imperiales."
			j.influencia += 14
			_recordar(p, 15, "gratitud")
			return "Pides solo su palabra. %s la da — y la memoria vale mas que cualquier bodega." % p.civ.nombre
		"coalicion":
			var misticos := _con_rasgo(todos, "mistica")
			match opcion:
				"gesto":
					_sumar(j, "rec", -1200)
					_sumar(j, "influencia", -8)
					_recordar_todos(misticos, 10, "coalicion")
					return "Levantas un santuario nuevo en tierra neutral. No borra lo hecho, pero algunas casas bajan la guardia."
				"ignorar":
					_recordar_todos(misticos, -5, "coalicion")
					return "No respondes. La coalicion mistica se consolida sin oposicion."
			_reputacion(j, 6)
			_recordar_todos(misticos, -15, "coalicion")
			return "Declaras que no temes a sus dioses. Cada casa mistica de la galaxia lo recuerda."
	return ""


## Lo que llama la atención al descubrir un sistema, o null.
static func hallazgo(s: Dictionary) -> Variant:
	var pruebas := [
		["super", "Lectura que no cierra",
			"%s no se comporta como un sistema ordinario. Hay un mundo que distorsiona las sondas. Hay que estudiarlo.",
			func(p: Dictionary) -> bool: return p.superTipo != ""],
		["civilizacion", "Senales inteligentes",
			"En %s hay trafico que no es ruido estelar. Alguien construye, nombra y espera.",
			func(p: Dictionary) -> bool: return p.civ and p.civ.tech >= 8],
		["raro", "Un mundo fuera de catalogo",
			"Las curvas de %s no coinciden con ningun tipo habitual. Vale la pena una sonda larga.",
			func(p: Dictionary) -> bool: return p.dna.rareza >= 78],
		["anomalia", "Anomalia",
			"Una frecuencia en %s no deberia existir. Los sensores piden una segunda pasada.",
			func(p: Dictionary) -> bool: return p.anomalia],
		["ruina", "Ecos de una era anterior",
			"%s esta habitado por silencio. Hay geometria que nadie mantiene.",
			func(p: Dictionary) -> bool: return p.ruinas],
	]
	for prueba: Array in pruebas:
		var i: int = s.planetas.find_custom(prueba[3])
		if i >= 0:
			return crear_hallazgo(prueba[0], prueba[1], prueba[2] % s.nombre, s.id, s.planetas[i].id)
	if s.abandonado:
		return crear_hallazgo("ruina", "Sistema abandonado", "%s no responde. Quien vivio aqui se fue... o fue apagado." % s.nombre, s.id)
	return null


static func crear_hallazgo(tipo: String, titulo: String, cuerpo: String, id_sistema: String, id_planeta: Variant = null) -> Dictionary:
	return {"kind": tipo, "titulo": titulo, "cuerpo": cuerpo, "planetId": id_planeta, "systemId": id_sistema}


static func _crear(id: String, p: Variant, otro: Variant) -> Dictionary:
	var datos: Dictionary = Datos.eventos[id]
	var campos := {}
	if p:
		campos = {"planeta": p.nombre, "lealtad": Util.redondear(p.lealtad)}
		if p.civ:
			campos.civ = p.civ.nombre
	if otro:
		campos.civ_b = otro.civ.nombre
	return {
		"id": id,
		"titulo": datos.titulo.format(campos),
		"cuerpo": datos.cuerpo.format(campos),
		"opciones": datos.opciones,
		"planetId": p.id if p else null,
		"planetBId": otro.id if otro else null,
	}


static func _con_rasgo(mundos: Array, rasgo: String) -> Array:
	return mundos.filter(func(p: Dictionary) -> bool: return Civilizaciones.tiene(p.civ, rasgo))


static func _de_super_tipo(mundos: Array, super_tipo: String) -> Array:
	return mundos.filter(func(p: Dictionary) -> bool: return p.superTipo == super_tipo)


static func _sumar(j: Dictionary, clave: String, cantidad: int) -> void:
	j[clave] = maxi(0, j[clave] + cantidad)


static func _reputacion(j: Dictionary, cantidad: int) -> void:
	j.rep = clampi(j.rep + cantidad, 0, 100)


static func _lealtad(p: Dictionary, cantidad: int) -> void:
	p.lealtad = clampf(p.lealtad + cantidad, 0, 100)


## El pueblo pudo haber emigrado el mismo turno en que salió el suceso.
static func _recordar(p: Dictionary, cambio: int, hecho: String) -> void:
	if p.civ:
		Civilizaciones.recordar(p.civ, cambio, hecho)


static func _recordar_todos(mundos: Array, cambio: int, hecho: String) -> void:
	for p: Dictionary in mundos:
		Civilizaciones.recordar(p.civ, cambio, hecho)


static func _tech(p: Dictionary) -> int:
	return p.civ.tech if p.civ else 9


static func _vaciar(p: Dictionary) -> void:
	p.civ = null
	p.vida = p.tipo in TIPOS_CON_VIDA
