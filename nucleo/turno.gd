class_name Turno
extends RefCounted
## Lo que ocurre al pasar el turno.

const NAVES_DEFENSA := 120
const DISTURBIOS := [[42, ""], [30, "protestas"], [20, "sabotaje"], [12, "huelgas"], [7, "secesion"]]


static func generador(j: Dictionary) -> Rng:
	return Rng.new(j.seed ^ Rng.imul(j.turno + 1, 9973) ^ Rng.imul(j.rngSalt + 1, 2243))


static func cobrar_tributo(j: Dictionary, sistemas: Array, rng: Rng) -> Dictionary:
	var notas := []
	var economia: bool = "economia" in j.techs
	var e: Dictionary = Datos.reglas.equilibrio
	var factor: float = e.tributo * Datos.reglas.dificultades[j.dificultad].tributo * (1.5 if economia else 1.0) * Doctrinas.factor(j, "tribute")
	var biologicos := Imperio.nivel_recurso(sistemas, "biologicos")
	var ingresos := 0
	var ciencia_previa: int = j.ciencia
	for s: Dictionary in sistemas:
		var fabrica := _posee_super(s, "fabrica")
		var nexo := _posee_super(s, "nexo")
		for p: Dictionary in s.planetas:
			if not Imperio.es_propio(p):
				continue
			if p.unrest in ["huelgas", "guerra_civil"]:
				notas.append("%s: producción detenida (%s)" % [p.nombre, Datos.lecturas.disturbios[p.unrest][0].to_lower()])
				continue
			ingresos += floori((Datos.reglas.tributo[p.estado] + _tributo_extra(p, fabrica, nexo)) * factor)
			if p.recursos.primario.id == "conocimiento" and Planetas.conoce(p, "estudiado"):
				j.ciencia += 3 if p.superTipo == "antiguo" else 1
	j.rec += ingresos

	for s: Dictionary in sistemas:
		for p: Dictionary in s.planetas:
			if not Imperio.es_propio(p):
				continue
			var edificios := Imperio.edificios(j, p)
			for id: String in edificios:
				var nota := _producir(id, p, s, j, sistemas, rng)
				if nota:
					notas.append("%s: %s" % [p.nombre, nota])
			if p.superTipo == "fabrica" and "astillero" not in edificios and rng.suerte(0.35):
				j.flota += 1
				notas.append("%s: la forja escupe una quilla extra" % p.nombre)
	j.ciencia += roundi((j.ciencia - ciencia_previa) * (Doctrinas.factor(j, "science") - 1.0))
	if biologicos >= 4:
		j.influencia += 1
	if j.rutas > 0:
		var n := floori(j.rutas * e.ruta * (1.5 if economia else 1.0))
		j.rec += n
		ingresos += n
		notas.append("Rutas abiertas (%d): +%d" % [j.rutas, n])
	var gastos := Imperio.gastos(j)
	if gastos > j.rec:
		var desertores := maxi(1, floori(j.flota * 0.1))
		j.flota = maxi(1, j.flota - desertores)
		notas.push_front("No alcanza para pagar a la flota: desertan %s" % Util.contar(desertores, "nave", "naves"))
	j.rec = maxi(0, j.rec - gastos)
	return {"ingresos": ingresos, "gastos": gastos, "notas": notas}


static func _tributo_extra(p: Dictionary, fabrica: bool, nexo: bool) -> int:
	var extra: int = p.dna.riqueza * 4 + p.recursos.primario.riqueza * 40 + p.recursos.secundario.riqueza * 18
	if p.recursos.oculto and p.recursos.oculto.revelado:
		extra += p.recursos.oculto.riqueza * 50
	extra += {"Cristalino": 80, "Gaseoso": 140, "Volcanico": 70}.get(p.tipo, 0)
	if fabrica:
		extra = floori(extra * 1.15)
	if nexo:
		extra = floori(extra * 1.12)
	if p.unrest == "protestas":
		extra = floori(extra * 0.7)
	if p.unrest == "sabotaje":
		extra = floori(extra * 0.55)
	if p.estado == "aliado" and Civilizaciones.tiene(p.civ, "comerciante"):
		extra += 180
	if p.superTipo == "nexo":
		extra += 220
	return extra


static func _producir(edificio: String, p: Dictionary, s: Dictionary, j: Dictionary, sistemas: Array, rng: Rng) -> String:
	match edificio:
		"mina":
			var n: int = Datos.reglas.equilibrio.mina_rica if p.recursos.primario.id == "minerales" or p.tipo == "Volcanico" else Datos.reglas.equilibrio.mina
			j.rec += n
			return "mina +%d" % n
		"cuartel":
			var n := 3200 if p.tipo == "Selvatico" or p.superTipo == "fortaleza" else 2000
			j.sold += n
			return "cuartel +%sK soldados" % Util.texto(n / 1000.0)
		"astillero":
			var fabrica: bool = p.superTipo == "fabrica"
			var naves := 2 if fabrica else 1
			if (p.tipo == "Gaseoso" or fabrica) and rng.suerte(0.5):
				naves += 1
			j.flota += naves
			return "astillero +%d nave%s" % [naves, "s" if naves > 1 else ""]
		"academia":
			var n := 5 if Imperio.nivel_recurso(sistemas, "energia") >= 4 else 3
			j.ciencia += n
			return "academia +%d ciencia" % n
		"laboratorio":
			j.ciencia += 5
			var oculto: Variant = p.recursos.oculto
			if oculto and not oculto.revelado and rng.suerte(0.28):
				oculto.revelado = true
				if oculto.id == "artefactos":
					j.artefactos += 1
				return "laboratorio revela %s" % Datos.textos.recursos[oculto.id].nombre
		"mercado":
			var n: int = Datos.reglas.equilibrio.mercado + (180 if p.superTipo == "nexo" else 0) + (80 if "economia" in j.techs else 0)
			j.rec += n
			j.influencia += 1
			return "mercado +%d" % n
		"templo":
			j.influencia += 3 if p.superTipo == "sagrado" else 1
		"baliza":
			if not Planetas.conoce(s, "explorado"):
				s.conocimiento = "explorado"
	return ""


static func actualizar_lealtad(j: Dictionary, sistemas: Array) -> Array:
	var notas := []
	var hay_comida := Imperio.nivel_recurso(sistemas, "alimentos") >= 6
	for s: Dictionary in sistemas:
		var mente_libre: bool = s.planetas.any(func(p: Dictionary) -> bool:
			return p.superTipo == "mente" and not Imperio.es_propio(p) and p.estado != "destruido")
		for p: Dictionary in s.planetas:
			if not Imperio.es_propio(p) or p.esCapital:
				continue
			p.lealtad = clampf(p.lealtad + _cambio_lealtad(p, j, hay_comida, mente_libre), 0, 100)
			var disturbio := _disturbio(p.lealtad)
			if disturbio and disturbio != p.unrest:
				notas.append("%s: %s" % [p.nombre, Datos.lecturas.disturbios[disturbio][0].to_lower()])
			p.unrest = disturbio
	return notas


## Cuánto sube o baja la lealtad de un mundo en un turno.
static func _cambio_lealtad(p: Dictionary, j: Dictionary, hay_comida: bool, mente_libre: bool) -> float:
	var d := 0.0
	match p.estado:
		"invadido":
			d -= 5 + maxf(0, (45 - j.rep) / 12.0)
		"controlado":
			d -= 2
		"aliado":
			d += (j.rep - 40) / 25.0 + (p.civ.memoria / 40.0 if p.civ else 0.0)
		"anexado":
			d += 0.6
		"civilizado", "colonia":
			d += 1.2
	var edificios := Imperio.edificios(j, p)
	if "centro_control" in edificios:
		d += 3
	if "muralla" in edificios:
		d += 1.5
	if "templo" in edificios:
		d += 2.2
	if p.estado == "invadido":
		if Civilizaciones.tiene(p.civ, "individualista"):
			d -= 1.5
		if Civilizaciones.tiene(p.civ, "militarista"):
			d -= 2
	if p.dna.calidadVida < 30:
		d -= 0.8
	if p.recursos.primario.id == "alimentos":
		d += 0.6
	if hay_comida:
		d += 0.4
	if j.dificultad == "tirano":
		d -= 1.2
	if j.dificultad == "pacifista":
		d += 0.8
	if mente_libre and p.superTipo != "mente":
		d -= 1.4
	if j.guerraSanta and Civilizaciones.tiene(p.civ, "mistica"):
		d -= 2.5
	if p.civ and p.civ.memoria < -30:
		d -= 1.2
	return d + Doctrinas.lealtad(j)


static func _disturbio(lealtad: float) -> String:
	for tramo: Array in DISTURBIOS:
		if lealtad >= tramo[0]:
			return tramo[1]
	return "guerra_civil"


## Suceso del turno, sistemas ocultos y crisis.
static func sucesos(j: Dictionary, sistemas: Array, rng: Rng) -> Dictionary:
	var suceso: Variant = Eventos.elegir(rng, j, sistemas)
	if suceso:
		j.pendingEvent = suceso
	var forzar: bool = suceso != null and suceso.id == "senal"
	var senal := ""
	if not j.senalDescubierta and (forzar or rng.suerte(0.08 + j.ciencia / 400.0)):
		j.senalDescubierta = true
		var s := Generador.borde_del_velo(Rng.new(j.seed ^ (j.turno + 99) * 7919), j.turno)
		sistemas.append(s)
		senal = "Una señal extraña llega del borde del universo. El mapa marca un sistema nuevo: %s." % s.nombre
	var jardin := ""
	if not j.dayanaDescubierta and rng.suerte(0.06 + j.rep / 600.0):
		j.dayanaDescubierta = true
		var s := Generador.jardin_de_dayana(Rng.new(j.seed ^ (j.turno + 41) * 104173), j.turno)
		sistemas.append(s)
		jardin = "Los astrónomos marcan un jardín imposible bajo una estrella moribunda: %s." % s.nombre
	return {"suceso": suceso, "senal": senal, "jardin": jardin, "crisis": Doctrinas.avanzar_crisis(j, sistemas, rng)}


## Los nómadas a los que se dio salvoconducto vuelven. Devuelve un aviso o null.
static func regreso_nomada(j: Dictionary, sistemas: Array) -> Variant:
	if not j.favorNomada or j.turno < j.favorNomada.turno:
		return null
	var destinos := Imperio.planetas(sistemas).filter(func(p: Dictionary) -> bool:
		return not p.civ and p.estado == "" and not p.esCapital and p.tipo != "Gaseoso")
	if not destinos:
		return null
	var destino: Dictionary = destinos[j.turno * 17 % destinos.size()]
	var civ: Dictionary = j.favorNomada.civ
	civ.migrado = false
	civ.memoria = mini(100, civ.memoria + 18)
	civ.actitud = "amigable"
	_asentar(civ, destino)
	if destino.conocimiento == "detectado":
		destino.conocimiento = "explorado"
	j.favorNomada = null
	if j.influencia >= 18:
		Imperio.otorgar(j, destino, "aliado")
		destino.lealtad = 72
		return _aviso(j, "migracion", "%s reaparecen en %s y juran la corona. El salvoconducto se cobra." % [civ.nombre, destino.nombre])
	return _aviso(j, "migracion", "%s reaparecen en %s. Recuerdan el salvoconducto." % [civ.nombre, destino.nombre])


static func rebeliones(j: Dictionary, sistemas: Array, rng: Rng) -> Array:
	var avisos := []
	var agresividad: float = {"tirano": 1.35, "pacifista": 0.7}.get(j.dificultad, 1.0)
	for p: Dictionary in Imperio.planetas(sistemas):
		if not Imperio.es_propio(p) or p.esCapital:
			continue
		var edificios := Imperio.edificios(j, p).duplicate()
		if p.unrest == "sabotaje" and rng.suerte(0.35) and p.edificios:
			var perdido: String = p.edificios.pop_back()
			j.edificios[p.id] = p.edificios
			avisos.append(_aviso(j, "unrest", "Sabotaje en %s: se pierde %s." % [p.nombre, perdido]))
		if p.unrest not in ["guerra_civil", "secesion"] and p.lealtad > 12:
			continue
		var prob: float = {"guerra_civil": 0.55, "secesion": 0.32}.get(p.unrest, 0.2) * agresividad
		if "centro_control" in edificios:
			prob *= 0.45
		if "muralla" in edificios:
			prob *= 0.7
		if "templo" in edificios:
			prob *= 0.8
		if p.estado == "invadido":
			prob += 0.1
		if Civilizaciones.tiene(p.civ, "militarista"):
			prob += 0.08
		if not rng.suerte(prob):
			continue
		_perder(j, p, 40, 6, 400)
		p.unrest = "independencia"
		if p.civ:
			Civilizaciones.recordar(p.civ, -8, "liberacion")
		avisos.append(_aviso(j, "rebelion", "%s se declara independiente. La corona pierde un mundo." % p.nombre))
	return avisos


## Turno de las civilizaciones libres.
static func rivales(j: Dictionary, sistemas: Array, rng: Rng) -> Array:
	var avisos := []
	var tirano: bool = j.dificultad == "tirano"
	var umbral := 48 if tirano else 58
	var prob_ataque: float = {"tirano": 0.28, "pacifista": 0.12}.get(j.dificultad, 0.18)
	if j.guerraSanta:
		prob_ataque += 0.12
	prob_ataque *= Doctrinas.factor(j, "ia")
	for s: Dictionary in sistemas:
		for p: Dictionary in s.planetas:
			if not p.civ or Imperio.es_propio(p):
				continue
			var civ: Dictionary = p.civ
			if j.turno % 3 == 0:
				var avance := 0
				if "cientifica" in civ.rasgos:
					avance = 1 if rng.suerte(0.7) else 2
				elif rng.suerte(0.5):
					avance = 1
				civ.tech = mini(civ.tech + avance, 15 if p.superTipo == "antiguo" else 10)
				var agresiva: bool = civ.militarismo > umbral or (civ.actitud == "hostil" and "militarista" in civ.rasgos)
				if agresiva and rng.suerte(prob_ataque + (0.1 if civ.memoria < -20 else 0.0)):
					var aviso: Variant = _atacar(j, s, p, rng)
					if aviso:
						avisos.append(aviso)
			if "nomada" in civ.rasgos and j.turno > 4 and rng.suerte(0.06):
				civ.migrado = true
				var destino: Variant = rng.elegir(s.planetas.filter(func(o: Dictionary) -> bool:
					return o.id != p.id and not o.civ and o.estado == ""))
				if destino:
					_asentar(civ, destino)
					p.civ = null
					avisos.append(_aviso(j, "migracion", "Una nación nómada abandona %s y aparece en %s." % [p.nombre, destino.nombre]))
			if p.superTipo and j.turno > 8 and j.turno % 5 == 0 and rng.suerte(0.38 if tirano else 0.22):
				var i: int = s.planetas.find_custom(func(o: Dictionary) -> bool:
					return o.id != p.id and Imperio.es_propio(o) and not o.esCapital)
				if i >= 0:
					var presa: Dictionary = s.planetas[i]
					_perder(j, presa, 30, 4, 0)
					avisos.append(_aviso(j, "expansion_super", "%s expande su influencia y arranca %s de tu corona." % [p.nombre, presa.nombre]))
	return avisos


static func _atacar(j: Dictionary, s: Dictionary, enemigo: Dictionary, rng: Rng) -> Variant:
	var objetivos: Array = s.planetas.filter(func(p: Dictionary) -> bool:
		return not p.esCapital and p.estado in ["controlado", "colonia", "anexado", "invadido"])
	if not objetivos:
		return null
	var objetivo: Dictionary = rng.elegir(objetivos)
	var agresividad: float = {"tirano": 1.35, "pacifista": 0.75}.get(j.dificultad, 1.0)
	var ataque: float = enemigo.civ.tech * rng.entero(50, 150) * agresividad
	ataque *= {"fortaleza": 1.4, "fabrica": 1.2}.get(enemigo.superTipo, 1.0)
	if j.guerraSanta and "mistica" in enemigo.civ.rasgos:
		ataque *= 1.35
	if Doctrinas.ofende_a(j, enemigo.civ):
		ataque *= 1.2
	var edificios := Imperio.edificios(j, objetivo)
	if ataque <= fuerza_defensa(j, edificios) * 0.7:
		return _aviso(j, "ataque_repelido", "%s atacó %s — repelido por tu flota." % [enemigo.nombre, objetivo.nombre])
	if "centro_control" in edificios and rng.suerte(0.55):
		j.sold = maxi(0, j.sold - 1500)
		return _aviso(j, "ataque_repelido", "%s asaltó %s, pero el Centro de Control sostuvo la línea." % [enemigo.nombre, objetivo.nombre])
	_perder(j, objetivo, 35, 5, 300)
	return _aviso(j, "ataque_exitoso", "%s ha sido reconquistado por %s." % [objetivo.nombre, enemigo.nombre])


static func asedio(j: Dictionary, sistemas: Array, rng: Rng) -> Array:
	var enemigo: Variant = sitiador(sistemas)
	if enemigo == null:
		j.amenazaCapital = maxi(0, j.amenazaCapital - 8)
		return []
	var tech: int = enemigo.civ.tech
	var tirano: bool = j.dificultad == "tirano"
	var edificios := Imperio.edificios(j, sistemas[0].planetas[0])
	var subida := 6 + tech + (4 if tirano else 0)
	if "muralla" in edificios:
		subida -= 4
	if j.flota >= 12:
		subida -= 3
	if "escudos" in j.techs:
		subida -= 2
	# Desde otro sistema tardan más en reunir la flota.
	if enemigo not in sistemas[0].planetas:
		subida = ceili(subida / 2.0)
	j.amenazaCapital = clampi(j.amenazaCapital + maxi(1, subida), 0, 110)
	if j.amenazaCapital < 70:
		return []
	var fuerza := fuerza_asedio(j, enemigo)
	if j.amenazaCapital < 100:
		var consejo := "Tu defensa basta." if fuerza_defensa(j, edificios) >= fuerza[1] else "Tu defensa puede no bastar: refuerza la flota."
		return [_aviso(j, "asedio", "%s concentra flotas cerca del Trono. Amenaza %d%%. %s" % [enemigo.nombre, j.amenazaCapital, consejo])]

	var ataque := lerpf(fuerza[0], fuerza[1], rng.siguiente())
	j.amenazaCapital = 40
	if ataque > fuerza_defensa(j, edificios):
		j.derrota = true
		return [_aviso(j, "asedio", "%s rompe el cerco. El Trono de Nebulae cae." % enemigo.nombre)]
	var naves := floori(2 + tech / 3.0)
	j.flota = maxi(1, j.flota - naves)
	j.sold = maxi(0, j.sold - 1500 - tech * 400)
	j.repelioAsedio = true
	return [_aviso(j, "ataque_repelido", "Asedio al Trono repelido. Pierdes %d naves y tropas, pero la corona permanece." % naves)]


## El pueblo libre y belicoso más avanzado, o null si nadie amenaza el Trono.
static func sitiador(sistemas: Array) -> Variant:
	var enemigo: Variant = null
	for p: Dictionary in Imperio.planetas(sistemas):
		if p.civ and not Imperio.es_propio(p) and (p.civ.militarismo >= 50 or p.civ.actitud == "hostil"):
			if enemigo == null or p.civ.tech > enemigo.civ.tech:
				enemigo = p
	return enemigo


## Fuerza mínima y máxima con la que atacaría. Crece con los turnos.
static func fuerza_asedio(j: Dictionary, enemigo: Dictionary) -> Array:
	var base: float = enemigo.civ.tech * Datos.reglas.dificultades[j.dificultad].asedio
	base *= 1.0 + float(j.turno) / Datos.reglas.equilibrio.turnos_para_doblar_asedio
	return [base * 70, base * 160]


static func fuerza_defensa(j: Dictionary, edificios: Array) -> float:
	var defensa: float = j.flota * NAVES_DEFENSA + j.sold / 80.0
	if "escudos" in j.techs:
		defensa *= 1.5
	if "muralla" in edificios:
		defensa *= 1.4
	return defensa


static func _perder(j: Dictionary, p: Dictionary, lealtad: int, reputacion: int, recursos: int) -> void:
	Imperio.quitar(j, p)
	p.estado = ""
	p.lealtad = lealtad
	j.rep = maxi(0, j.rep - reputacion)
	j.rec = maxi(0, j.rec - recursos)


static func _asentar(civ: Dictionary, destino: Dictionary) -> void:
	destino.civ = civ
	destino.vida = true
	destino.senales = true


static func _posee_super(s: Dictionary, super_tipo: String) -> bool:
	return s.planetas.any(func(p: Dictionary) -> bool: return p.superTipo == super_tipo and Imperio.es_propio(p))


static func _aviso(j: Dictionary, tipo: String, mensaje: String) -> Dictionary:
	return {"tipo": tipo, "mensaje": mensaje, "turno": j.turno}
