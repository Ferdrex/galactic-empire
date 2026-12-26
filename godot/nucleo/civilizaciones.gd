class_name Civilizaciones
extends RefCounted
## Pueblos: rasgos, cultura, historia y memoria. Equivale a src/game/civ.ts.

const VALORES := {
	"cientifica": ["verificacion", "archivo", "curiosidad"],
	"militarista": ["honor", "disciplina", "frontera"],
	"comerciante": ["trueque", "deuda sagrada", "ruta abierta"],
	"mistica": ["augurio", "silencio", "ciclo"],
	"pacifista": ["hospitalidad", "medida", "memoria"],
	"nomada": ["partida", "cielo abierto", "no-raiz"],
	"cibernetica": ["sincronia", "latencia cero", "copia"],
	"democratica": ["consenso", "voto", "plaza"],
	"colectivista": ["nido", "aporte", "nosotros"],
	"individualista": ["nombre propio", "contrato", "fuga"],
	"artistica": ["forma", "eco", "belleza util"],
}
const FILOSOFIAS := [
	"El cielo no es un techo, es un archivo.",
	"Quien no nombra, no posee.",
	"La deuda se paga en orbitas.",
	"Toda raiz es un acuerdo temporal.",
	"La guerra es un lenguaje; prefieren no hablarlo.",
	"La maquina recita la plegaria antigua.",
	"El consenso es mas lento que la nave, y mas duradero.",
	"Lo sagrado no se extrae; se visita.",
]
const ORIGENES := {
	"Oceanico": "aprendieron a leer las mareas y salieron de los atolones",
	"Volcanico": "domaron la caldera y forjaron el primer metal",
	"Helado": "excavaron ciudades bajo el hielo para no morir de noche",
	"Selvatico": "pactaron con el dosel y dejaron de quemar el bosque",
	"Cristalino": "oyeron el planeta cantar y copiaron su frecuencia",
	"Gaseoso": "alzaron ciudades-globo sobre el ojo de la tormenta",
	"Desertico": "siguieron los oasis y unieron las tribus del polvo",
}


static func generar(rng: Rng, familia: String, tipo: String, super_tipo: String, usados: Dictionary, tendencia := "", turno := 0) -> Dictionary:
	if not tendencia:
		tendencia = rng.elegir(["cientifica", "militarista", "comerciante", "mistica", "pacifista"])
	var mezcla := [tendencia]
	mezcla.append_array(rng.barajar(["colectivista", "individualista", "artistica", "nomada", "cibernetica", "democratica", "pacifista", "militarista"]))
	var rasgos := []
	for rasgo: String in rng.barajar(mezcla):
		if rasgo not in rasgos:
			rasgos.append(rasgo)
	rasgos = rasgos.slice(0, rng.entero(2, 3))
	var obligado: String = {"fortaleza": "militarista", "mente": "cientifica", "fabrica": "cibernetica", "sagrado": "mistica", "nexo": "comerciante"}.get(super_tipo, "")
	if obligado and obligado not in rasgos:
		if super_tipo == "fabrica":
			rasgos.append(obligado)
		else:
			rasgos[0] = obligado

	var nombre := Nombres.de_civilizacion(rng, familia, usados)
	var edad := rng.entero(420, 28000)
	var tech := mini(10, rng.entero(2, 8) + mini(3, floori(turno / 10.0)) + (2 if "cientifica" in rasgos else 0))
	var felicidad := rng.entero(28, 88) + (8 if "pacifista" in rasgos else 0)
	var militarismo := rng.entero(8, 82) + (18 if "militarista" in rasgos else 0) - (16 if "pacifista" in rasgos else 0)
	match super_tipo:
		"antiguo":
			tech = 15
			felicidad = 92
			militarismo = rng.entero(18, 48)
		"fortaleza":
			militarismo = maxi(militarismo, 86)
			tech = maxi(tech, 8)
		"mente":
			tech = maxi(tech, 10)
			militarismo = maxi(militarismo, 55)
	felicidad = clampi(felicidad, 5, 99)
	militarismo = clampi(militarismo, 0, 100)
	var gobierno := _gobierno(rasgos, rng)
	var cultura := _cultura(rng, familia, rasgos, gobierno)
	var cronica := _cronica(rng, nombre, rasgos, tipo, edad, tech)
	var id := "c-" + String.num_int64(rng.entero(1000000, 900000000), 16)
	var poblacion := rng.entero(2, 80)
	poblacion *= 10 ** rng.entero(6, 10)
	return {
		"id": id,
		"nombre": nombre,
		"edad": edad,
		"poblacion": poblacion,
		"rasgos": rasgos,
		"historia": cronica.map(func(e: Dictionary) -> String: return "Año %d: %s" % [e.anno, e.texto]),
		"cronica": cronica,
		"tech": tech,
		"felicidad": felicidad,
		"militarismo": militarismo,
		"cultura": cultura,
		"actitud": _actitud_inicial(rng, rasgos, super_tipo),
		"memoria": 0,
		"hechos": [],
		"migrado": false,
	}


static func leal(rng: Rng, usados: Dictionary, primitiva: bool) -> Dictionary:
	var c := generar(rng, "tribal" if primitiva else "colonial", "Oceanico", "", usados, "mistica" if primitiva else "pacifista")
	c.nombre += " (Despertados)" if primitiva else " (Leales al Imperio)"
	c.tech = 1 if primitiva else 2
	c.felicidad = 70 if primitiva else 90
	c.militarismo = 10 if primitiva else 14
	c.rasgos = ["pacifista", "mistica"] if primitiva else ["pacifista", "colectivista"]
	c.actitud = "amigable"
	c.memoria = 30
	return c


static func recordar(civ: Dictionary, cambio: int, hecho: String) -> void:
	civ.memoria = clampi(civ.memoria + cambio, -100, 100)
	if hecho not in civ.hechos:
		civ.hechos.append(hecho)
	civ.actitud = _actitud(civ)


## Lleva la noticia de un hecho al resto de la galaxia. Con «rasgos», solo a quienes tengan alguno.
static func propagar(sistemas: Array, id_origen: String, cambio: int, hecho: String, rasgos := []) -> void:
	for sistema: Dictionary in sistemas:
		for p: Dictionary in sistema.planetas:
			if not p.civ or p.id == id_origen:
				continue
			if rasgos and not rasgos.any(func(r: String) -> bool: return r in p.civ.rasgos):
				continue
			recordar(p.civ, cambio, hecho)


static func tiene(civ: Variant, rasgo: String) -> bool:
	return civ != null and rasgo in civ.rasgos


static func _gobierno(rasgos: Array, rng: Rng) -> String:
	if "cibernetica" in rasgos:
		return rng.elegir(["red_neural", "colectivo"])
	if "militarista" in rasgos:
		return rng.elegir(["junta_militar", "monarquia"])
	if "comerciante" in rasgos:
		return rng.elegir(["liga_mercantil", "corporacion"])
	if "mistica" in rasgos:
		return rng.elegir(["teocracia", "consejo_anciano"])
	if "democratica" in rasgos or "cientifica" in rasgos:
		return rng.elegir(["democracia", "colectivo"])
	if "nomada" in rasgos:
		return rng.elegir(["consejo_anciano", "enjambre"])
	if "colectivista" in rasgos:
		return rng.elegir(["colectivo", "enjambre"])
	return rng.elegir(["monarquia", "democracia", "consejo_anciano"])


## Devuelve el texto del primer rasgo presente.
static func _segun_rasgo(rasgos: Array, opciones: Dictionary, por_defecto: String) -> String:
	for rasgo: String in opciones:
		if rasgo in rasgos:
			return opciones[rasgo]
	return por_defecto


static func _cultura(rng: Rng, familia: String, rasgos: Array, gobierno: String) -> Dictionary:
	var valores: Array = VALORES[rasgos[0]].duplicate()
	valores.append_array(VALORES[rasgos[1] if rasgos.size() > 1 else rasgos[0]])
	valores = rng.barajar(valores).slice(0, 3)
	var filosofia: String = rng.elegir(FILOSOFIAS)
	return {
		"nombre": Nombres.de_cultura(rng, familia),
		"valores": valores,
		"gobierno": gobierno,
		"filosofia": filosofia,
		"estiloEconomico": _segun_rasgo(rasgos, {
			"comerciante": "Rutas y peajes",
			"cientifica": "Patrocinio academico",
			"colectivista": "Aporte comun",
			"militarista": "Botin y racion",
		}, "Trueque mixto"),
		"posturaMilitar": _segun_rasgo(rasgos, {
			"militarista": "Disuasion armada",
			"pacifista": "Defensa simbolica",
			"nomada": "Huir para volver",
		}, "Guarnicion limitada"),
		"relacionTech": _segun_rasgo(rasgos, {
			"cibernetica": "Simbiosis maquina-cuerpo",
			"mistica": "Tecnologia como rito",
			"cientifica": "Metodo y archivo",
		}, "Herramienta, no altar"),
	}


static func _cronica(rng: Rng, nombre: String, rasgos: Array, tipo: String, edad: int, tech: int) -> Array:
	var eventos := []
	var agregar := func(texto: String, causa: String) -> void:
		var anterior: int = eventos[-1].anno if eventos else maxi(40, floori(edad * 0.08))
		eventos.append({"anno": mini(edad - 10, anterior + rng.entero(80, 420)), "texto": texto, "causa": causa})

	agregar.call("%s %s." % [nombre, ORIGENES[tipo]], "origen")
	if "cientifica" in rasgos or tech >= 6:
		agregar.call("Descubrieron un principio de fusion y reescribieron su calendario.", "ciencia")
		if rng.suerte(0.7):
			agregar.call("Una crisis energetica dividio academias y casas.", "cisma")
			if "militarista" in rasgos or rng.suerte(0.45):
				agregar.call("Surgio una faccion armada que prometia racionar el fuego.", "facción")
				agregar.call("La faccion fue derrotada; el archivo volvio a las plazas.", "resolucion")
	elif "comerciante" in rasgos:
		agregar.call("Fundaron una liga para tasar las orbitas interiores.", "liga")
		agregar.call("Una guerra de recursos corto las rutas durante una generacion.", "guerra")
		agregar.call("Reabrieron el comercio con un tratado de peajes sagrados.", "paz")
	elif "militarista" in rasgos:
		agregar.call("Una junta unifico los clanes bajo una sola orbita de guerra.", "unificacion")
		if rng.suerte(0.5):
			agregar.call("Fracaso una campana contra un mundo vecino y nacio la doctrina de la espera.", "derrota")
		else:
			agregar.call("Tomaron un satelite y lo convirtieron en atalaya permanente.", "conquista")
	elif "mistica" in rasgos:
		agregar.call("Un eclipse fue leido como pacto y nacio el rito del umbral.", "rito")
		agregar.call("Los sacerdotes prohibieron una maquina; los tecnicos la escondieron.", "tabu")
	elif "nomada" in rasgos:
		agregar.call("Abandonaron las ciudades de la costa cuando el clima giro.", "exodo")
		agregar.call("Aprendieron a vivir en naves-arca entre dos cosechas.", "arca")
	elif "cibernetica" in rasgos:
		agregar.call("Una mente de archivo reclamo voto en el consejo.", "ia")
		agregar.call("Pactaron limites: la red sueña, el cuerpo decide.", "pacto")
	else:
		agregar.call("Una hambruna corto la era y reordeno las casas.", "crisis")
		agregar.call("Se restablecio un gobierno %s." % Datos.textos.gobiernos[_gobierno(rasgos, rng)].to_lower(), "orden")
	if tech >= 8:
		agregar.call("Alcanzaron el viaje orbital y dejaron ofrendas en la luna mas fria.", "orbita")
	if eventos.size() < 3:
		agregar.call("Una generacion de paz les enseño a temer el silencio mas que la guerra.", "pausa")
	return eventos.slice(0, 6)


static func _actitud_inicial(rng: Rng, rasgos: Array, super_tipo: String) -> String:
	if super_tipo == "sagrado":
		return rng.elegir(["desconfiado", "devoto", "neutral"])
	if super_tipo == "fortaleza" or "militarista" in rasgos:
		return rng.elegir(["desconfiado", "hostil", "neutral"])
	if "pacifista" in rasgos or "comerciante" in rasgos:
		return rng.elegir(["neutral", "interesado", "amigable"])
	return rng.elegir(["neutral", "desconfiado", "interesado"])


static func _actitud(civ: Dictionary) -> String:
	var m: int = civ.memoria
	if m <= -50:
		return "hostil"
	if m <= -18:
		return "desconfiado"
	if m >= 55 and "mistica" in civ.rasgos:
		return "devoto"
	if m >= 40:
		return "amigable"
	if m >= 15:
		return "interesado"
	if "militarista" in civ.rasgos and m < 10:
		return "desconfiado"
	if m <= -5:
		return "temeroso"
	return "neutral"
