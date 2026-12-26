class_name Acciones
extends RefCounted
## Lo que el jugador puede hacer con un mundo.

const LEALTAD_INICIAL := {
	"aliado": 75,
	"anexado": 62,
	"controlado": 48,
	"invadido": 28,
	"civilizado": 88,
	"colonia": 80,
}
const FACTOR_DEFENSA_SUPER := {
	"fortaleza": 3.2,
	"mente": 1.6,
	"fabrica": 1.25,
	"sagrado": 2.0,
	"antiguo": 5.0,
	"nexo": 1.15,
}


static func ejecutar(accion: String, p: Dictionary, j: Dictionary) -> Dictionary:
	match accion:
		"estudiar":
			return _estudiar(p, j)
		"congeniar":
			return _congeniar(p, j)
		"invadir":
			return _invadir(p, j)
		"controlar":
			return _controlar(p, j)
		"destruir":
			return _destruir(p, j)
		"anexar":
			return _anexar(p, j)
		"civilizar":
			return _civilizar(p, j)
		"colonizar":
			return _colonizar(p, j)
		"comerciar":
			return _comerciar(p, j)
		"liberar":
			return _liberar(p)
	return _fallo("ERROR", "grey", ["Acción desconocida."])


static func disponibles(p: Dictionary) -> Array:
	var lista := []
	var ofrecer := func(id: String, texto: String, tono: String) -> void:
		lista.append({"id": id, "label": texto, "tone": tono})
	if p.estado == "destruido":
		return lista
	if p.conocimiento != "conocido":
		ofrecer.call("estudiar", "Estudiar el Trono" if p.esCapital else "Estudiar el mundo", "cyan")
	if p.esCapital:
		return lista
	if Imperio.es_propio(p):
		match p.estado:
			"aliado":
				ofrecer.call("anexar", "Proponer anexión", "blue")
			"invadido":
				ofrecer.call("anexar", "Pacificar y anexar", "blue")
				if p.civ:
					ofrecer.call("controlar", "Pasar a control encubierto", "purple")
			"controlado":
				ofrecer.call("anexar", "Formalizar anexión", "blue")
			"civilizado":
				ofrecer.call("anexar", "Integrar al Imperio", "blue")
			"colonia":
				if not p.civ:
					ofrecer.call("civilizar", "Fundar civilización leal", "cyan")
		if p.civ and ("comerciante" in p.civ.rasgos or p.estado == "aliado"):
			ofrecer.call("comerciar", "Renovar ruta comercial", "gold")
		ofrecer.call("liberar", "Liberar el mundo", "green")
	elif p.conocimiento == "detectado":
		ofrecer.call("invadir", "Invadir a ciegas", "red")
	elif not p.vida:
		ofrecer.call("colonizar", "Establecer colonia", "orange")
	else:
		ofrecer.call("congeniar", "Congeniar / Diplomacia", "green")
		ofrecer.call("invadir", "Invadir el planeta", "red")
		if p.civ:
			ofrecer.call("comerciar", "Abrir comercio", "gold")
			ofrecer.call("controlar", "Control en las sombras", "purple")
			ofrecer.call("anexar", "Proponer anexión", "blue")
		else:
			ofrecer.call("civilizar", "Civilizar el planeta", "cyan")
	ofrecer.call("destruir", "Destruir el planeta", "grey")
	return lista


## Pronóstico que se muestra antes de actuar.
static func estimar(accion: String, p: Dictionary, j: Dictionary) -> Dictionary:
	if p.conocimiento == "detectado" and accion in ["invadir", "congeniar"]:
		return _pronostico("Ciego", "Estudia el mundo antes de jugarte la flota", "grey")
	match accion:
		"estudiar":
			if p.conocimiento == "conocido":
				return _pronostico("Completo", "Ya no queda mapa que abrir", "grey", true)
			return _pronostico("Sonda", "Revela nombres, recursos y sociedad", "cyan")
		"comerciar":
			if not p.civ:
				return _pronostico("Imposible", "Sin interlocutor", "grey", true)
			if "comerciante" not in p.civ.rasgos and p.civ.actitud == "hostil":
				return _pronostico("Cerrado", "No hay mesa", "grey", true)
			return _pronostico("Ruta", "Recursos por memoria", "gold")
		"liberar":
			if not Imperio.es_propio(p) or p.esCapital:
				return _pronostico("Imposible", "", "grey", true)
			return _pronostico("Gesto", "Devuelve el mundo, gana memoria", "green")
		"congeniar":
			if not p.civ:
				return _pronostico("Seguro", "Vida primitiva", "green")
			return _porcentaje(_probabilidad_alianza(p, j))
		"invadir":
			return _estimar_invasion(p, j)
		"controlar":
			if not p.civ:
				return _pronostico("Imposible", "Sin civilización", "grey", true)
			return _porcentaje(_probabilidad_control(p, j))
		"anexar":
			if not p.civ and p.estado != "colonia":
				return _pronostico("Imposible", "Sin civilización", "grey", true)
			return _porcentaje(_probabilidad_anexion(p, j))
		"civilizar":
			if j.rec < 500 or j.sold < 500:
				return _pronostico("Faltan recursos", "500 recursos y 500 soldados", "grey", true)
			return _pronostico("Seguro", "Fundar colonia leal", "cyan")
		"colonizar":
			var costo := Planetas.costo_colonia(p, j)
			if j.rec < costo.rec or j.sold < costo.sold:
				return _pronostico("Faltan recursos", "%d recursos y %d soldados" % [costo.rec, costo.sold], "grey", true)
			return _pronostico("Seguro", "%d recursos · %d colonos · colonia %d%%" % [costo.rec, costo.sold, p.dna.potencialColonial], "orange")
		"destruir":
			if p.esCapital:
				return _pronostico("Prohibido", "El Trono no cae", "grey", true)
			if p.superTipo == "sagrado":
				return _pronostico("Sacrilegio", "Guerra santa. Reputación −90", "red")
			if p.superTipo == "antiguo":
				return _pronostico("Irreversible", "Cierras el misterio para siempre", "red")
			return _pronostico("Irreversible", "Reputación −40. La galaxia recuerda.", "grey")
	return _pronostico("", "", "grey")


## Suma al imperio los efectos numéricos de una acción.
static func aplicar_efectos(j: Dictionary, r: Dictionary) -> void:
	j.rep = clampi(j.rep + r.rep, 0, 100)
	j.flota = maxi(1, j.flota + r.flota)
	for clave: String in ["sold", "rec", "ciencia", "influencia", "artefactos"]:
		j[clave] = maxi(0, j[clave] + r.get(clave, 0))


## Cómo reacciona el resto de la galaxia.
static func aplicar_consecuencias(j: Dictionary, sistemas: Array, p: Dictionary, accion: String, r: Dictionary) -> void:
	if not r.exito:
		return
	match accion:
		"destruir":
			if p.superTipo == "sagrado":
				j.guerraSanta = true
				Civilizaciones.propagar(sistemas, p.id, -40, "sacrilegio", ["mistica"])
				Civilizaciones.propagar(sistemas, p.id, -18, "destruccion")
			else:
				Civilizaciones.propagar(sistemas, p.id, -16, "destruccion")
				Civilizaciones.propagar(sistemas, p.id, -8, "destruccion", ["pacifista"])
		"invadir":
			Civilizaciones.propagar(sistemas, p.id, -8, "invasion", ["pacifista"])
			Civilizaciones.propagar(sistemas, p.id, 6, "invasion", ["militarista"])
		"congeniar":
			Civilizaciones.propagar(sistemas, p.id, 4, "alianza", ["comerciante", "pacifista"])
		"liberar":
			Civilizaciones.propagar(sistemas, p.id, 10, "liberacion")
		"comerciar":
			# Cada mundo sostiene una sola ruta; los tratos siguientes solo dejan ganancia.
			if not p.get("ruta", false):
				p.ruta = true
				j.rutas += 1


static func poder_ataque(j: Dictionary) -> float:
	var base: float = j.flota * 2.0 + j.sold / 5000.0
	if "propulsion" in j.techs:
		base *= 1.5
	if "ia_tactica" in j.techs:
		base += j.sold / 2500.0
	return base * Doctrinas.factor(j, "attack")


static func defensa_esperada(p: Dictionary) -> float:
	if not p.civ:
		return 0.1 + p.dna.peligrosidad / 200.0
	var defensa: float = p.civ.tech * (1 + p.civ.militarismo / 100.0)
	defensa *= FACTOR_DEFENSA_SUPER.get(p.superTipo, 1.0)
	if "militarista" in p.civ.rasgos:
		defensa *= 1.15
	if "muralla" in p.edificios:
		defensa *= 1.25
	return defensa


static func _estimar_invasion(p: Dictionary, j: Dictionary) -> Dictionary:
	if not p.civ:
		return _pronostico("Sin defensas", "Ocupación inmediata", "orange")
	var ratio := poder_ataque(j) / maxf(defensa_esperada(p), 0.1)
	if p.superTipo == "fortaleza":
		return _pronostico(
			"Aplastante" if ratio > 1.8 else "Victorioso" if ratio > 1.1 else "Sangriento",
			"Fortaleza · fuerza %.1fx · satélites" % ratio,
			"gold" if ratio > 1.1 else "red")
	var detalle := "Fuerza %.1fx" % ratio
	if ratio > 1.8:
		return _pronostico("Aplastante", detalle, "green")
	if ratio > 1.1:
		return _pronostico("Victorioso", detalle, "gold")
	if ratio > 0.65:
		return _pronostico("Dudoso", detalle, "orange")
	return _pronostico("Suicida", detalle, "red")


static func _bono_reputacion(j: Dictionary) -> float:
	return (j.rep - 50) / 200.0


static func _bono_memoria(p: Dictionary) -> float:
	return p.civ.memoria / 200.0 if p.civ else 0.0


## Las probabilidades son las mismas que muestra el pronóstico.
static func _probabilidad_alianza(p: Dictionary, j: Dictionary) -> float:
	var civ: Dictionary = p.civ
	var prob: float = 0.1 + civ.felicidad / 100.0 - civ.militarismo / 220.0
	if "pacifista" in civ.rasgos:
		prob += 0.22
	if "militarista" in civ.rasgos:
		prob -= 0.18
		if j.flota >= 12:
			prob += 0.12
	if "comerciante" in civ.rasgos:
		prob += 0.08
	if "xenolinguistica" in j.techs:
		prob += 0.1
	if j.guerraSanta and "mistica" in civ.rasgos:
		prob -= 0.35
	if Doctrinas.ofende_a(j, civ):
		prob -= 0.2
	prob += _bono_reputacion(j) + _bono_memoria(p)
	if civ.actitud == "hostil":
		prob -= 0.2
	if civ.actitud in ["amigable", "interesado"]:
		prob += 0.12
	return _acotar(prob)


static func _probabilidad_control(p: Dictionary, j: Dictionary) -> float:
	var civ: Dictionary = p.civ
	var prob: float = ((100 - civ.militarismo) / 100.0) * 0.6
	if "comerciante" in civ.rasgos or "colectivista" in civ.rasgos:
		prob += 0.28
	if "cibernetica" in civ.rasgos and "ia_tactica" in j.techs:
		prob += 0.15
	if p.estado == "invadido":
		prob += 0.12
	if "democratica" in civ.rasgos:
		prob -= 0.12
	prob -= civ.tech * 0.04
	return _acotar(prob + _bono_reputacion(j) * 0.5 + _bono_memoria(p))


static func _probabilidad_anexion(p: Dictionary, j: Dictionary) -> float:
	var bono: float = {"aliado": 0.3, "invadido": 0.08, "controlado": 0.15}.get(p.estado, 0.0)
	var felicidad: float = p.civ.felicidad / 100.0 if p.civ else 0.6
	var tech: int = p.civ.tech if p.civ else 1
	var prob: float = felicidad * 0.5 + bono - tech / 30.0 + _bono_reputacion(j) + 0.15 + (p.lealtad - 40) / 200.0 + _bono_memoria(p)
	if Civilizaciones.tiene(p.civ, "democratica") and p.civ.felicidad < 60:
		prob -= 0.18
	if Civilizaciones.tiene(p.civ, "individualista"):
		prob -= 0.08
	return _acotar(prob)


## Nada es seguro ni imposible.
static func _acotar(prob: float) -> float:
	return clampf(prob, 0.04, 0.96)


static func _estudiar(p: Dictionary, j: Dictionary) -> Dictionary:
	var rng := _rng(j, p.seed)
	var xeno: bool = "xenolinguistica" in j.techs
	var m := []
	var hallazgo := {}
	var datos := [
		"El nombre nativo aparece en los archivos: %s." % p.nombreNativo,
		"Bioma: %s. Recurso principal: %s." % [p.bioma, p.recurso],
	]
	if p.civ:
		datos.append("%s llevan %d años sobre este suelo." % [p.civ.nombre, p.civ.edad])
	var oculto: Variant = p.recursos.oculto
	match p.conocimiento:
		"desconocido", "detectado":
			var nivel := "estudiado" if "sensores" in j.techs else "explorado"
			Planetas.revelar(p, nivel, xeno)
			m.append("La sonda confirma un mundo %s. Catálogo: %s." % [Datos.textos.tipos[p.tipo].to_lower(), p.catalogo])
			if nivel == "estudiado":
				m.append_array(datos)
			if p.superTipo:
				m.append("Las lecturas no cierran. Hay algo más que un planeta.")
			elif p.senales:
				m.append("Hay tráfico. Alguien — o algo — emite.")
		"explorado":
			Planetas.revelar(p, "estudiado", xeno)
			p.nombre = "%s — %s" % [p.catalogo, p.nombreNativo]
			m.append_array(datos)
			if oculto and not oculto.revelado and rng.suerte(0.35 + p.dna.potencialCientifico / 250.0):
				oculto.revelado = true
				m.append("Hallazgo: %s oculto bajo la corteza." % Datos.textos.recursos[oculto.id].nombre)
				if oculto.id == "artefactos":
					hallazgo = {"ciencia": 8, "artefactos": 1}
		_:
			Planetas.revelar(p, "conocido", xeno)
			m.append("%s queda cartografiado. Ya no es un punto: es un lugar." % p.nombre)
			if p.civ:
				m.append(p.civ.cultura.filosofia)
			if p.superTipo == "tumba" and oculto and not oculto.revelado and rng.suerte(0.55):
				oculto.revelado = true
				m.append("Bajo el silencio: %s." % Datos.textos.recursos[oculto.id].nombre)
				if oculto.id == "artefactos":
					hallazgo = {"ciencia": 10, "artefactos": 1, "hecho": "estudio"}
	if hallazgo:
		return _exito("ESTUDIO — RELICARIO", "gold", "exploracion", m, "", hallazgo)
	if p.catalogo == "VEL-0a":
		j.umbralEstudiado = true
		m.append("La nota del Velo se deja leer. El misterio tiene puerta.")
	var ciencia := 4 + floori(p.dna.potencialCientifico / 20.0) + (8 if p.superTipo == "antiguo" else 0)
	return _exito("MUNDO ESTUDIADO", "cyan", "exploracion", m, "", {"ciencia": ciencia, "hecho": "estudio"})


static func _congeniar(p: Dictionary, j: Dictionary) -> Dictionary:
	var rng := _rng(j, 11)
	var xeno: bool = "xenolinguistica" in j.techs
	Planetas.revelar(p, "estudiado", xeno)
	if not p.civ:
		return _exito("CONTACTO PRIMITIVO", "green", "diplomacia", [
			"Tus sondas descienden hacia %s..." % p.nombre,
			"La vida primitiva observa tus drones con curiosidad.",
			"Nace una alianza humilde. El universo es un poco menos solitario.",
		], "aliado", {"rep": 8, "rec": rng.entero(50, 199), "influencia": 4, "hecho": "alianza"})
	var civ: Dictionary = p.civ
	if rng.suerte(_probabilidad_alianza(p, j)):
		Civilizaciones.recordar(civ, 16, "alianza")
		Planetas.revelar(p, "conocido", xeno)
		return _exito("ALIANZA ESTABLECIDA", "green", "diplomacia", [
			"Tus emisarios llegan a %s..." % civ.nombre,
			"Ven tu flota y deciden que el tratado es cordura." if "militarista" in civ.rasgos else "Propones un tratado de no agresión y comercio.",
			"Desde hoy, %s cuenta como aliado del Imperio." % civ.nombre,
			civ.cultura.filosofia,
		], "aliado", {
			"rep": 12,
			"rec": rng.entero(400, 900) if "comerciante" in civ.rasgos else rng.entero(200, 699),
			"influencia": 8,
			"ciencia": 6 if "cientifica" in civ.rasgos else 0,
			"hecho": "alianza",
		})
	Civilizaciones.recordar(civ, -6, "traicion")
	return _fallo("RECHAZO DIPLOMÁTICO", "orange", [
		"%s no firman. %s" % [civ.nombre, "Ya te tenían por amenaza." if civ.actitud == "hostil" else "Aún no confían."],
		"La misión diplomática fracasa.",
	], {"rep": -4})


static func _invadir(p: Dictionary, j: Dictionary) -> Dictionary:
	var rng := _rng(j, 23)
	Planetas.revelar(p, "explorado", "xenolinguistica" in j.techs)
	if not p.civ:
		return _exito("CONQUISTA SIN RESISTENCIA", "orange", "combate", [
			"Tu flota orbita %s... No hay defensas." % p.nombre,
			"Tus tropas descienden sin oposición.",
			"%s es territorio imperial. Lealtad baja: vigila rebeliones." % p.nombre,
		], "invadido", {"rep": -8, "rec": rng.entero(300, 799), "hecho": "invasion", "fuerzaRatio": 99})
	var civ: Dictionary = p.civ
	var defensa := defensa_esperada(p) * (0.82 + rng.siguiente() * 0.36)
	var ratio := poder_ataque(j) / maxf(defensa, 0.1)
	var botin := 3500 if p.superTipo else 0
	var satelites := _naves_perdidas(rng.entero(1, 3), j) if p.superTipo == "fortaleza" else 0
	var es_mente: bool = p.superTipo == "mente"
	Civilizaciones.recordar(civ, -22, "invasion")
	if ratio > 1.8:
		var m := [
			"La flota imperial llega en formación de asalto...",
			"Fuerza %.1fx. Las defensas de %s colapsan en minutos." % [ratio, civ.nombre],
			"Rendición total. El mundo queda invadido — su lealtad es frágil.",
		]
		if satelites:
			m.append("Satélites de la fortaleza derriban %d naves al caer." % satelites)
		return _exito("VICTORIA APLASTANTE", "orange", "combate", m, "invadido", {
			"rep": -16, "rec": rng.entero(500, 1199) + botin, "flota": -satelites, "hecho": "invasion", "fuerzaRatio": ratio})
	if ratio > 1.1:
		var naves := _naves_perdidas(rng.entero(1, 3), j) + satelites + (2 if es_mente else 0)
		var tropas := _tropas_perdidas(rng.entero(500, 2999), j) + (4000 if es_mente else 0)
		return _exito("VICTORIA COSTOSA", "gold", "combate", [
			"%s opone resistencia feroz. Nivel técnico %d · fuerza %.1fx." % [civ.nombre, civ.tech, ratio],
			"Pierdes %d naves y %s soldados." % [naves, Util.miles(tropas)],
			"%s conquistado. Pacifícalo antes de que se rebele." % p.nombre,
		], "invadido", {
			"rep": -22, "rec": rng.entero(200, 699) + botin, "flota": -naves, "sold": -tropas, "hecho": "invasion", "fuerzaRatio": ratio})
	if ratio > 0.65:
		var naves := _naves_perdidas(rng.entero(2, 4), j) + satelites + (3 if es_mente else 0)
		var tropas := _tropas_perdidas(rng.entero(2000, 7999), j) + (5000 if es_mente else 0)
		return _fallo("DERROTA TÁCTICA", "red", [
			"El nivel técnico %d de %s supera tus estimaciones (fuerza %.1fx)." % [civ.tech, civ.nombre, ratio],
			"Pierdes %d naves y %s soldados. Retirada." % [naves, Util.miles(tropas)],
		], {"rep": -12, "flota": -naves, "sold": -tropas, "fuerzaRatio": ratio})
	var naves := _naves_perdidas(rng.entero(3, 7), j) + satelites + (5 if es_mente else 0)
	var tropas := _tropas_perdidas(rng.entero(5000, 19999), j) + (10000 if es_mente else 0)
	return _fallo("DERROTA CATASTRÓFICA", "red", [
		"%s tendía una trampa. Nivel técnico %d. Fuerza %.1fx." % [civ.nombre, civ.tech, ratio],
		"Pierdes %d naves y %s soldados." % [naves, Util.miles(tropas)],
		"Mensaje: No vuelvas.",
	], {"rep": -28, "flota": -naves, "sold": -tropas, "fuerzaRatio": ratio})


static func _controlar(p: Dictionary, j: Dictionary) -> Dictionary:
	if not p.civ:
		return _fallo("IMPOSIBLE", "grey", ["No hay civilización que controlar."])
	var rng := _rng(j, 41)
	var invadido: bool = p.estado == "invadido"
	if rng.suerte(_probabilidad_control(p, j)):
		Civilizaciones.recordar(p.civ, 4 if invadido else -8, "anexion")
		return _exito("CONTROL EN LAS SOMBRAS", "purple", "diplomacia", [
			"Tus agentes llevan meses en posición...",
			"La red cree que las órdenes nacen dentro." if "cibernetica" in p.civ.rasgos else "Sus líderes toman decisiones que creen propias.",
			"El control perfecto es el que no se percibe.",
		], "controlado", {"rep": 4 if invadido else -5, "rec": rng.entero(400, 999), "hecho": "anexion"})
	Civilizaciones.recordar(p.civ, -18, "traicion")
	return _fallo("OPERACIÓN COMPROMETIDA", "red", [
		"Tus agentes son descubiertos.", "La galaxia entera se entera del intento."], {"rep": -18})


static func _destruir(p: Dictionary, j: Dictionary) -> Dictionary:
	if p.esCapital:
		return _fallo("EL TRONO NO CAE", "grey", ["Ningún emperador destruye su propia corona."])
	var rng := _rng(j, 73)
	var m := [
		"El arma orbital se carga lentamente...",
		"Coordenadas confirmadas. No hay marcha atrás.",
		"--- IMPACTO CONFIRMADO ---",
		"%s se fragmenta en miles de pedazos." % p.nombre,
	]
	if p.superTipo == "sagrado":
		m.append_array(["Has destruido un Mundo Sagrado.", "Todas las teocracias lo recordarán."])
		return _exito("SACRILEGIO CÓSMICO", "red", "destruccion", m, "destruido", {"rep": -90, "hecho": "sacrilegio"})
	if p.superTipo == "antiguo":
		m.append("El misterio se cierra. Nadie volverá a leer esa nota.")
		return _exito("ARCHIVO QUEMADO", "red", "destruccion", m, "destruido", {"rep": -55, "ciencia": -20, "hecho": "destruccion"})
	if p.civ and p.civ.tech >= 9 and rng.suerte(0.35):
		var naves := _naves_perdidas(rng.entero(2, 4), j)
		m.append("ALERTA: %s contraataca. Pierdes %d naves." % [p.civ.nombre, naves])
		return _exito("VICTORIA PÍRRICA", "red", "destruccion", m, "destruido", {"rep": -50, "flota": -naves, "hecho": "destruccion"})
	return _exito("PLANETA ANIQUILADO", "red", "destruccion", m, "destruido", {"rep": -40, "hecho": "destruccion"})


static func _anexar(p: Dictionary, j: Dictionary) -> Dictionary:
	if not p.civ and p.estado != "colonia":
		return _fallo("IMPOSIBLE", "grey", ["No hay civilización con quien negociar."])
	var rng := _rng(j, 57)
	if rng.suerte(_probabilidad_anexion(p, j)):
		if p.civ:
			Civilizaciones.recordar(p.civ, 10, "anexion")
		Planetas.revelar(p, "conocido", "xenolinguistica" in j.techs)
		return _exito("ANEXIÓN COMPLETADA", "blue", "diplomacia", [
			"Propones a %s la unión formal..." % (p.civ.nombre if p.civ else p.nombre),
			"Sus líderes firman el tratado. La corona se agranda.",
			"%s es parte del Imperio. Lealtad estabilizada." % p.nombre,
		], "anexado", {"rep": 8, "rec": rng.entero(300, 899), "influencia": 5, "hecho": "anexion"})
	if p.civ:
		Civilizaciones.recordar(p.civ, -6, "traicion")
	return _fallo("ANEXIÓN RECHAZADA", "orange", ["%s rechaza la propuesta." % (p.civ.nombre if p.civ else p.nombre)], {"rep": -6})


static func _civilizar(p: Dictionary, j: Dictionary) -> Dictionary:
	if j.rec < 500 or j.sold < 500:
		return _fallo("RECURSOS INSUFICIENTES", "grey", ["Necesitas 500 recursos y 500 soldados como colonos."])
	return _exito("CIVILIZACIÓN FUNDADA", "cyan", "diplomacia", [
		"Tus 500 colonos descienden hacia %s..." % p.nombre,
		"Nace una casa leal al Imperio.",
		"Técnica baja. Felicidad alta. Recuerdan quién los fundó.",
	], "civilizado", {"rep": 5, "rec": -500, "sold": -500, "influencia": 3})


static func _colonizar(p: Dictionary, j: Dictionary) -> Dictionary:
	var costo := Planetas.costo_colonia(p, j)
	if j.rec < costo.rec or j.sold < costo.sold:
		return _fallo("RECURSOS INSUFICIENTES", "grey", ["Necesitas %d recursos y %d soldados." % [costo.rec, costo.sold]])
	Planetas.revelar(p, "estudiado", "xenolinguistica" in j.techs)
	return _exito("COLONIA ESTABLECIDA", "orange", "diplomacia", [
		"Tus ingenieros aterrizan en %s..." % p.nombre,
		"Recurso principal: %s. Potencial colonial %d%%." % [p.recurso, p.dna.potencialColonial],
		"Ciudades flotantes. Caro, pero el combustible fluye." if p.tipo == "Gaseoso" else "Generará tributo por turno al Imperio.",
	], "colonia", {"rep": 3, "rec": -costo.rec, "sold": -costo.sold})


static func _comerciar(p: Dictionary, j: Dictionary) -> Dictionary:
	if not p.civ:
		return _fallo("IMPOSIBLE", "grey", ["No hay mesa de comercio."])
	var civ: Dictionary = p.civ
	if civ.actitud == "hostil" and "comerciante" not in civ.rasgos:
		return _fallo("PUERTO CERRADO", "orange", ["No comercian con quien consideran invasor."])
	Civilizaciones.recordar(civ, 10, "comercio")
	Planetas.revelar(p, "estudiado", "xenolinguistica" in j.techs)
	return _exito("RUTA ABIERTA", "gold", "diplomacia", [
		"%s aceptan el trueque." % civ.nombre,
		civ.cultura.estiloEconomico + ".",
		"El peaje no es vasallaje. Todavía.",
	], "", {
		"rec": 350 + p.dna.riqueza * 8 + (400 if "comerciante" in civ.rasgos else 0),
		"ciencia": 5 if "cientifica" in civ.rasgos else 0,
		"influencia": 3,
		"hecho": "comercio",
	})


static func _liberar(p: Dictionary) -> Dictionary:
	if not Imperio.es_propio(p) or p.esCapital:
		return _fallo("IMPOSIBLE", "grey", ["No puedes liberar esto."])
	# El gesto solo impresiona la primera vez.
	var primera: bool = not p.get("liberado", false)
	p.liberado = true
	if p.civ:
		Civilizaciones.recordar(p.civ, 28 if primera else 0, "liberacion")
	return _exito("MUNDO LIBERADO", "green", "diplomacia", [
		"Retiras la corona de %s." % p.nombre,
		"La galaxia lo lee como gesto... o como debilidad, según quién mire.",
	], "", {"rep": 10 if primera else 0, "influencia": 12 if primera else 0, "hecho": "liberacion"})


static func _rng(j: Dictionary, sal: int) -> Rng:
	return Rng.new(j.seed ^ Rng.imul(j.turno + 1, 7919) ^ Rng.imul(j.rngSalt + 3, 1301) ^ sal)


static func _naves_perdidas(n: int, j: Dictionary) -> int:
	return maxi(1, floori(n * 0.65)) if "escudos" in j.techs else n


static func _tropas_perdidas(n: int, j: Dictionary) -> int:
	return floori(n * 0.5) if "nanobots" in j.techs else n


static func _exito(titulo: String, color: String, tipo: String, mensajes: Array, estado: String, extras: Dictionary) -> Dictionary:
	return _resultado(true, titulo, color, tipo, mensajes, estado, extras)


static func _fallo(titulo: String, color: String, mensajes: Array, extras := {}) -> Dictionary:
	return _resultado(false, titulo, color, "diplomacia", mensajes, "", extras)


static func _resultado(exito: bool, titulo: String, color: String, tipo: String, mensajes: Array, estado: String, extras: Dictionary) -> Dictionary:
	var r := {
		"exito": exito,
		"titulo": titulo,
		"color": color,
		"tipo": tipo,
		"mensajes": mensajes,
		"estadoNuevo": estado,
		"rep": 0,
		"rec": 0,
		"flota": 0,
		"sold": 0,
	}
	r.merge(extras, true)
	return r


static func _pronostico(titulo: String, detalle: String, tono: String, bloqueada := false) -> Dictionary:
	return {"label": titulo, "detail": detalle, "tone": tono, "disabled": bloqueada}


static func _porcentaje(probabilidad: float) -> Dictionary:
	var pct := Util.redondear(probabilidad * 100)
	if pct >= 65:
		return _pronostico("%d%%" % pct, "Favorable", "green")
	if pct >= 40:
		return _pronostico("%d%%" % pct, "Incierto", "gold")
	return _pronostico("%d%%" % pct, "Difícil", "orange")
