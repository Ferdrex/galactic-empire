class_name Generador
extends RefCounted
## Sistemas y mundos. Equivale a src/game/generator.ts.

const SISTEMA_IMPERIAL := "Sistema Imperial"
const BORDE_DEL_VELO := "Borde del Velo"
const JARDIN_DE_DAYANA := "Jardin de Dayana"


static func sistema(rng: Rng, turno: int, dificultad: String, usados: Dictionary) -> Dictionary:
	var cantidad := rng.entero(3, 7)
	var semilla := rng.entero(1000000, 2000000000)
	var r := rng.siguiente()
	var estrella := "Pulsar"
	if r < 0.38:
		estrella = "Enana Amarilla"
	elif r < 0.58:
		estrella = "Gigante Roja"
	elif r < 0.72:
		estrella = "Enana Blanca"
	elif r < 0.86:
		estrella = "Supergigante Azul"
	var nombres := Nombres.de_estrella(rng, usados)
	var planetas := []
	var supermundos := 0
	for i in cantidad:
		var admite_super := supermundos < 1 or (turno > 6 and supermundos < 2 and rng.suerte(0.08))
		var p := _planeta(rng, i, turno, dificultad, usados, estrella, nombres.nombre, admite_super, semilla)
		if p.superTipo:
			supermundos += 1
		planetas.append(p)
	var x := 8 + rng.siguiente() * 84
	var y := 10 + rng.siguiente() * 80
	var abandonado: bool = planetas.all(func(p: Dictionary) -> bool: return not p.civ) and rng.suerte(0.12)
	return {
		"id": "s-" + String.num_int64(semilla, 16),
		"nombre": nombres.nombre,
		"catalogo": nombres.catalogo,
		"tipo": estrella,
		"edad": rng.entero(180, 12000),
		"seed": semilla,
		"planetas": planetas,
		"discoveredTurn": turno,
		"mapX": x,
		"mapY": y,
		"conocimiento": "detectado",
		"anomalia": planetas.any(func(p: Dictionary) -> bool: return p.anomalia),
		"abandonado": abandonado,
	}


static func _planeta(rng: Rng, i: int, turno: int, dificultad: String, usados: Dictionary, estrella: String, nombre_estrella: String, admite_super: bool, semilla_sistema: int) -> Dictionary:
	var tipo := Planetas.elegir_tipo(rng, i, estrella)
	var adn := Planetas.generar_adn(rng, tipo)
	var super_tipo := ""
	if admite_super and (adn.rareza > 62 or rng.suerte(Planetas.probabilidad_super(turno, dificultad, adn.rareza))):
		super_tipo = Planetas.elegir_super(rng, tipo, adn)
	var fisica := Planetas.generar_fisica(rng, tipo, i, estrella, super_tipo)
	if super_tipo:
		adn.rareza = maxi(adn.rareza, 72)
		adn.valorEstrategico = mini(100, adn.valorEstrategico + 22)
	var recursos := Planetas.generar_recursos(rng, tipo, adn, super_tipo)
	var bioma: String = rng.elegir(Datos.textos.biomas[tipo])
	var prob := Planetas.probabilidad_vida(tipo, adn, fisica.atmosfera, super_tipo)
	var vida := rng.suerte(prob.vida)
	if super_tipo == "tumba":
		vida = rng.suerte(0.08)
	elif super_tipo:
		vida = true
	var ruina := super_tipo == "tumba" or (not vida and rng.suerte(0.12 + adn.rareza / 400.0))
	var habitado := vida and super_tipo != "tumba"
	var nombres := Nombres.de_planeta(rng, usados, tipo, super_tipo, habitado, bioma, nombre_estrella, ruina)
	var civ: Variant = null
	if habitado and (super_tipo or rng.suerte(prob.civ)):
		civ = Civilizaciones.generar(rng, nombres.familia, tipo, super_tipo, usados, adn.tendenciaCultural, turno)
		nombres.epico = "%s, %s" % [nombres.nativo, civ.cultura.nombre]
	var anomalia: bool = super_tipo in ["mente", "antiguo"] or (adn.rareza > 80 and rng.suerte(0.4))
	var senales: bool = civ != null or anomalia or rng.suerte(0.15)
	return {
		"id": "p-%s-%d" % [String.num_int64(semilla_sistema, 16), i],
		"nombre": nombres.catalogo,
		"catalogo": nombres.catalogo,
		"nombreNativo": nombres.nativo,
		"nombreEpico": nombres.epico,
		"nameOrigin": nombres.origen,
		"nameFamily": nombres.familia,
		"tipo": tipo,
		"radio": fisica.radio,
		"temp": fisica.temp,
		"grav": fisica.grav,
		"lunas": fisica.lunas,
		"atmosfera": fisica.atmosfera,
		"vida": vida,
		"bioma": bioma,
		"recurso": recursos.sabor,
		"recursos": recursos.recursos,
		"civ": civ,
		"estado": "",
		"edificios": [],
		"superTipo": super_tipo,
		"esCapital": false,
		"orbitRadius": 4.2 + i * 2.55,
		"orbitSpeed": 0.06 + rng.siguiente() * 0.14,
		"orbitPhase": rng.siguiente() * PI * 2,
		"spin": 0.16 + rng.siguiente() * 0.38,
		"lealtad": 50,
		"unrest": "",
		"conocimiento": "detectado",
		"dna": adn,
		"seed": Rng.mezclar(semilla_sistema, i * 7919 + 13),
		"ruinas": ruina,
		"senales": senales,
		"anomalia": anomalia,
	}


static func sistema_inicial(rng: Rng) -> Dictionary:
	var usados := {}
	var s := sistema(rng, 0, "equilibrado", usados)
	s.merge({
		"nombre": SISTEMA_IMPERIAL,
		"catalogo": "IMP-0",
		"tipo": "Enana Amarilla",
		"mapX": 50,
		"mapY": 52,
		"conocimiento": "conocido",
		"abandonado": false,
		"anomalia": false,
	}, true)
	s.planetas[0].merge({
		"nombre": "Trono de Nebulae",
		"catalogo": "IMP-0a",
		"nombreNativo": "Trono de Nebulae",
		"nombreEpico": "Trono de Nebulae, Cuna de la Corona",
		"nameOrigin": "colonial",
		"nameFamily": "colonial",
		"tipo": "Oceanico",
		"radio": 6371,
		"temp": 18,
		"grav": 1,
		"lunas": 1,
		"atmosfera": "respirable",
		"vida": true,
		"bioma": "Arrecifes de cristal",
		"recurso": "Mareas energeticas",
		"recursos": {
			"primario": {"id": "energia", "riqueza": 4, "revelado": true},
			"secundario": {"id": "alimentos", "riqueza": 3, "revelado": true},
			"oculto": {"id": "conocimiento", "riqueza": 3, "revelado": false},
		},
		"civ": null,
		"estado": "colonia",
		"edificios": ["mina"],
		"superTipo": "",
		"esCapital": true,
		"orbitRadius": 5.2,
		"lealtad": 100,
		"unrest": "",
		"conocimiento": "conocido",
		"dna": {
			"habitabilidad": 86,
			"riqueza": 62,
			"peligrosidad": 12,
			"rareza": 40,
			"estabilidad": 88,
			"potencialColonial": 95,
			"potencialCientifico": 55,
			"valorEstrategico": 100,
			"tendenciaCultural": "pacifista",
			"calidadVida": 84,
		},
		"ruinas": false,
		"senales": false,
		"anomalia": false,
	}, true)

	# Los sistemas tienen al menos tres mundos: un desierto vacío y un vecino pacífico.
	var desierto: Dictionary = s.planetas[1]
	desierto.merge({
		"tipo": "Desertico",
		"vida": false,
		"civ": null,
		"superTipo": "",
		"estado": "",
		"bioma": rng.elegir(Datos.textos.biomas.Desertico),
		"atmosfera": "tenue",
	}, true)
	Planetas.revelar(desierto, "conocido", false)

	var vecino: Dictionary = s.planetas[2]
	var pueblo := Civilizaciones.generar(rng, "tribal", vecino.tipo, "", usados, "pacifista")
	pueblo.merge({
		"tech": 2,
		"militarismo": 16,
		"felicidad": 74,
		"rasgos": ["pacifista", "comerciante"],
		"actitud": "interesado",
	}, true)
	vecino.merge({"vida": true, "civ": pueblo, "superTipo": "", "estado": ""}, true)
	Planetas.revelar(vecino, "conocido", false)

	for p: Dictionary in s.planetas.slice(3):
		p.conocimiento = "explorado"
		p.nombre = p.catalogo
		if p.superTipo:
			p.superTipo = ""
			if p.civ and p.civ.tech > 6:
				p.civ.tech = 5
	return s


static func borde_del_velo(rng: Rng, turno: int) -> Dictionary:
	var usados := {}
	var s := _sistema_especial(rng, turno, usados, BORDE_DEL_VELO, "VEL-0", "Pulsar", 88, 14)
	var umbral: Dictionary = s.planetas[0]
	umbral.merge({
		"nombre": "Umbral-0",
		"catalogo": "VEL-0a",
		"nombreNativo": "Umbral-0",
		"nombreEpico": "Umbral-0, la nota abierta",
		"nameOrigin": "ancient",
		"nameFamily": "ancient",
		"tipo": "Cristalino",
		"superTipo": "antiguo",
		"vida": true,
		"radio": 14000,
		"bioma": "Cavernas resonantes",
		"recurso": "Silicio cuantico",
		"atmosfera": "tenue",
		"recursos": {
			"primario": {"id": "conocimiento", "riqueza": 5, "revelado": false},
			"secundario": {"id": "exoticos", "riqueza": 4, "revelado": false},
			"oculto": {"id": "artefactos", "riqueza": 5, "revelado": false},
		},
		"civ": Civilizaciones.generar(rng, "inherited", "Cristalino", "antiguo", usados),
		"lealtad": 50,
		"conocimiento": "detectado",
		"anomalia": true,
		"ruinas": true,
		"senales": true,
	}, true)
	umbral.civ.merge({
		"nombre": "Los que ya entendieron",
		"tech": 15,
		"felicidad": 100,
		"militarismo": 38,
		"historia": [
			"Año 0: dejaron una nota. Ya entendimos.",
			"Año del Velo: la senal sigue abierta para quien se atreva.",
		],
		"cronica": [
			{"anno": 0, "texto": "Dejaron una nota. Ya entendimos.", "causa": "origen"},
			{"anno": 1, "texto": "La senal sigue abierta para quien se atreva.", "causa": "velo"},
		],
	}, true)
	umbral.dna.merge({"rareza": 100, "potencialCientifico": 100}, true)
	return s


static func jardin_de_dayana(rng: Rng, turno: int) -> Dictionary:
	var usados := {}
	var s := _sistema_especial(rng, turno, usados, JARDIN_DE_DAYANA, "DAY-0", "Gigante Roja", 14, 82)
	var jardin: Dictionary = s.planetas[0]
	jardin.merge({
		"nombre": "Dayana",
		"catalogo": "DAY-0a",
		"nombreNativo": "Dayana",
		"nombreEpico": "Dayana, el Jardin que no se Marchita",
		"nameOrigin": "religious",
		"nameFamily": "religious",
		"tipo": "Selvatico",
		"superTipo": "sagrado",
		"vida": true,
		"radio": 9800,
		"bioma": "Selva eterna bajo luz roja",
		"recurso": "Frutos de dosel",
		"atmosfera": "respirable",
		"recursos": {
			"primario": {"id": "biologicos", "riqueza": 5, "revelado": false},
			"secundario": {"id": "conocimiento", "riqueza": 3, "revelado": false},
			"oculto": {"id": "artefactos", "riqueza": 4, "revelado": false},
		},
		"civ": Civilizaciones.generar(rng, "religious", "Selvatico", "sagrado", usados),
		"lealtad": 50,
		"conocimiento": "detectado",
		"anomalia": true,
		"ruinas": false,
		"senales": false,
	}, true)
	jardin.civ.merge({
		"nombre": "Los Guardianes de Dayana",
		"tech": 8,
		"felicidad": 95,
		"militarismo": 12,
		"historia": [
			"Año 0: Dayana entrego su aliento al ultimo arbol.",
			"Año de la Savia: el jardin no volvio a marchitarse.",
		],
		"cronica": [
			{"anno": 0, "texto": "Dayana entrego su aliento al ultimo arbol.", "causa": "origen"},
			{"anno": 1, "texto": "El jardin no volvio a marchitarse.", "causa": "jardin"},
		],
	}, true)
	jardin.dna.merge({"rareza": 92, "potencialCientifico": 55}, true)
	return s


static func _sistema_especial(rng: Rng, turno: int, usados: Dictionary, nombre: String, catalogo: String, estrella: String, x: int, y: int) -> Dictionary:
	var s := sistema(rng, turno, "equilibrado", usados)
	s.merge({
		"nombre": nombre,
		"catalogo": catalogo,
		"tipo": estrella,
		"mapX": x,
		"mapY": y,
		"conocimiento": "detectado",
		"anomalia": true,
		"abandonado": false,
	}, true)
	return s


static func nombres_usados(sistemas: Array) -> Dictionary:
	var usados := {}
	for s: Dictionary in sistemas:
		var nombres := [s.nombre, s.catalogo]
		for p: Dictionary in s.planetas:
			nombres.append_array([p.nombre, p.catalogo, p.nombreNativo, p.nombreEpico])
			if p.civ:
				nombres.append_array([p.civ.nombre, p.civ.cultura.nombre])
		for nombre: String in nombres:
			if nombre:
				usados[nombre.to_lower()] = true
	return usados
