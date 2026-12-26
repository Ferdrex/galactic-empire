class_name PantallaImperio
extends Ventana

const LISTAS := {
	"aliados": "Aliados",
	"controlados": "Controlados",
	"anexados": "Anexados",
	"invasiones": "Invadidos",
	"civilizados": "Civilizados",
	"colonias": "Colonias",
}

const REQUISITOS := {
	"conquistados": "Invadidos",
	"mundos": "Mundos",
	"socios": "Pueblos aliados o anexados",
	"influencia": "Influencia",
	"sistemas": "Sistemas",
	"tecnologias": "Tecnologías",
	"academias": "Academias",
	"ciencia": "Ciencia",
	"mercados": "Mercados",
	"edificios": "Edificios",
	"rec": "Recursos",
	"artefactos": "Artefactos",
}
const EFECTOS_DOCTRINA := {
	"tribute": "tributo",
	"attack": "fuerza de ataque",
	"explore": "costo de explorar",
	"tech": "costo de tecnologías",
	"science": "ciencia por turno",
	"ia": "ataques rivales y cismas",
	"pirates": "piratería",
}
const CAMINOS := {
	"conquista": ["Conquista", Estilo.ROJO],
	"diplomacia": ["Diplomacia", Estilo.VERDE],
	"ciencia": ["Ciencia", Estilo.CIAN],
	"economia": ["Economía", Estilo.DORADO],
	"misterio": ["Misterio", Estilo.MORADO],
}

var _j: Dictionary


func _construir() -> void:
	color = Estilo.MORADO
	ancho = 520.0
	_j = juego.partida.jugador
	encabezar("Imperio galáctico", "Poder %s · %d mundos · universo %s" % [Util.abreviar(Imperio.poder(_j)), Imperio.total_mundos(_j), _j.seedLabel])
	if _j.crisis:
		parrafo("Crisis: %s, %d%%" % [_j.crisis.nombre, Util.redondear(_j.crisis.intensidad)], Estilo.ROJO)
	if _j.guerraSanta:
		parrafo("Guerra santa: las teocracias no perdonan.", Estilo.ROJO)
	dato("Gastos por turno", "%s recursos" % Util.abreviar(Imperio.gastos(_j)), Estilo.DORADO)
	tarjeta("Caminos a la corona", _caminos, Estilo.DORADO)
	tarjeta("Defensa del Trono", _defensa, Estilo.ROJO)
	tarjeta("Doctrina imperial", _doctrinas)
	tarjeta("Dominios", _dominios)
	_memoria()
	if _j.logros:
		tarjeta("Logros", func() -> void:
			for id: String in _j.logros:
				dato(Datos.reglas.logros[id].nombre, Datos.reglas.logros[id].desc, Estilo.APAGADO))
	tarjeta("Últimos hechos", func() -> void:
		for hecho: String in _j.logEventos.slice(0, 8):
			nota(hecho))


func _caminos() -> void:
	for senda: String in CAMINOS:
		var tono: Color = CAMINOS[senda][1]
		var requisitos := Imperio.requisitos(_j, juego.partida.sistemas, senda)
		var avance := 0.0
		var partes := []
		for r: Array in requisitos:
			avance += minf(1.0, float(r[1]) / r[2]) / requisitos.size()
			partes.append("%s %s de %s" % [REQUISITOS[r[0]], Util.abreviar(r[1]), Util.abreviar(r[2])])
		dato(CAMINOS[senda][0], "%d%%" % floori(avance * 100), tono)
		medidor(avance, 1.0, tono)
		nota(" · ".join(partes))
		var impedimento := Imperio.impedimento_senda(_j, senda)
		if impedimento:
			nota(impedimento, Estilo.ROJO)


func _defensa() -> void:
	var enemigo: Variant = Turno.sitiador(juego.partida.sistemas)
	dato("Amenaza", "%d%%" % _j.amenazaCapital, Estilo.ROJO if _j.amenazaCapital >= 40 else Estilo.TEXTO)
	var capital: Dictionary = juego.partida.sistemas[0].planetas[0]
	var defensa := Turno.fuerza_defensa(_j, Imperio.edificios(_j, capital))
	dato("Tu defensa", Util.abreviar(defensa))
	if enemigo == null:
		nota("Ningún pueblo conocido prepara un asedio.")
		return
	var fuerza := Turno.fuerza_asedio(_j, enemigo)
	dato("Fuerza de %s" % enemigo.nombre, "%s a %s" % [Util.abreviar(fuerza[0]), Util.abreviar(fuerza[1])], Estilo.ROJO if defensa < fuerza[1] else Estilo.VERDE)
	nota("Al llegar la amenaza a 100% atacarán. Si tu defensa no alcanza, cae el Trono.")


func _doctrinas() -> void:
	if _j.edicto:
		var vigente: Dictionary = Datos.reglas.doctrinas[_j.edicto]
		parrafo(vigente.nombre, Estilo.DORADO)
		nota(vigente.blurb)
		_efectos(_j.edicto)
		var espera := Doctrinas.espera_restante(_j)
		if espera:
			nota("Cambio posible en %d turno%s." % [espera, "" if espera == 1 else "s"])
	else:
		nota("Sin doctrina. La primera es gratis.")
	for id: String in Datos.reglas.doctrinas:
		if id == _j.edicto:
			continue
		var doctrina: Dictionary = Datos.reglas.doctrinas[id]
		boton("%s · %s" % [doctrina.nombre, Doctrinas.costo(_j)], juego.ordenar.bind(juego.partida.promulgar.bind(id)), Estilo.CIAN) \
				.bloquear(Doctrinas.impedimento(_j, id) != "")
		_efectos(id)


## Las cifras exactas de una doctrina, tal como las usan las reglas.
func _efectos(id: String) -> void:
	var doctrina: Dictionary = Datos.reglas.doctrinas[id]
	var partes := []
	for clave: String in EFECTOS_DOCTRINA:
		if doctrina[clave] != 1:
			partes.append("%s %s%%" % [EFECTOS_DOCTRINA[clave], Util.con_signo(roundi((doctrina[clave] - 1.0) * 100))])
	partes.append("lealtad %s%s por turno" % ["+" if doctrina.loyalty > 0 else "", Util.texto(doctrina.loyalty)])
	if id == "cruzada":
		partes.append("los pueblos místicos libres se vuelven más hostiles")
	nota(Util.mayuscula(", ".join(partes)) + ".")


func _dominios() -> void:
	for lista: String in LISTAS:
		if _j[lista]:
			var nombres: Array = _j[lista].map(func(id: String) -> String: return Imperio.buscar_planeta(juego.partida.sistemas, id).nombre)
			dato("%s (%d)" % [LISTAS[lista], nombres.size()], ", ".join(nombres))
	if _j.destruidos:
		dato("Mundos destruidos", str(_j.destruidos), Estilo.ROJO)


func _memoria() -> void:
	var pueblos := Imperio.planetas(juego.partida.sistemas).filter(func(p: Dictionary) -> bool:
		return p.civ and Planetas.conoce(p, "explorado") and (p.civ.memoria or p.civ.actitud in ["hostil", "devoto"]))
	if not pueblos:
		return
	pueblos.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return absi(a.civ.memoria) > absi(b.civ.memoria))
	tarjeta("Memoria galáctica", func() -> void:
		for p: Dictionary in pueblos.slice(0, 8):
			var fila := Estilo.fila(10)
			fila.add_child(Emblema.new(p.civ, 30))
			var nombre := Estilo.etiqueta(p.civ.nombre, Estilo.TEXTO, 14)
			nombre.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			fila.add_child(nombre)
			var tono := Estilo.ROJO if p.civ.memoria < 0 or p.civ.actitud == "hostil" else Estilo.VERDE
			fila.add_child(Estilo.etiqueta("%s (%s)" % [p.civ.actitud, Util.con_signo(p.civ.memoria)], tono, 14, false))
			agregar(fila))
