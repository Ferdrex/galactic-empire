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
	if _j.amenazaCapital > 0:
		parrafo("Amenaza sobre el Trono: %d%%" % _j.amenazaCapital, Estilo.ROJO if _j.amenazaCapital >= 40 else Estilo.DORADO)
	tarjeta("Caminos a la corona", _caminos, Estilo.DORADO)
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
	var mundos := Imperio.total_mundos(_j)
	_camino("Conquista", "%d de 15 mundos" % mundos, mundos, 15, Estilo.ROJO)
	_camino("Diplomacia", "%s, %d influencia" % [Util.contar(_j.aliados.size() + _j.anexados.size(), "socio", "socios"), _j.influencia], _j.aliados.size() + _j.anexados.size(), 7, Estilo.VERDE)
	nota("7 aliados o anexados con 25 de influencia y 4 sistemas, o 5 con 70 de influencia. Sin invasiones ni mundos destruidos.")
	_camino("Ciencia", "%d de 5 tecnologías" % _j.techs.size(), _j.techs.size(), 5, Estilo.CIAN)
	nota("También hacen falta una academia y 8 mundos.")
	var mercados := Imperio.contar_edificios(_j, ["mercado"])
	_camino("Economía", "%d de 3 mercados" % mercados, mercados, 3, Estilo.DORADO)
	nota("También 14 edificios (tienes %d), 45K recursos y 6 mundos." % Imperio.total_edificios(_j))
	_camino("Misterio", "%d de 3 artefactos" % _j.artefactos, _j.artefactos, 3, Estilo.MORADO)
	nota("Encuentra la señal del Velo y estudia su mundo, o reúne 5 artefactos y 60 de ciencia.")


func _camino(nombre: String, avance: String, valor: float, maximo: float, tono: Color) -> void:
	dato(nombre, avance, tono)
	medidor(valor, maximo, tono)


func _doctrinas() -> void:
	if _j.edicto:
		var vigente: Dictionary = Datos.reglas.doctrinas[_j.edicto]
		parrafo(vigente.nombre, Estilo.DORADO)
		nota(vigente.efecto)
		var espera := Doctrinas.espera_restante(_j)
		if espera:
			nota("Cambio posible en %d turno%s." % [espera, "" if espera == 1 else "s"])
	else:
		nota("Sin doctrina. La primera es gratis.")
	for id: String in Datos.reglas.doctrinas:
		if id == _j.edicto:
			continue
		var doctrina: Dictionary = Datos.reglas.doctrinas[id]
		boton("%s · %s" % [doctrina.nombre, Doctrinas.costo(_j)], juego.ordenar.bind(juego.partida.promulgar.bind(id)), Estilo.CIAN, doctrina.efecto) \
				.bloquear(Doctrinas.impedimento(_j, id) != "")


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
			dato(p.civ.nombre, "%s (%s)" % [p.civ.actitud, Util.con_signo(p.civ.memoria)], Estilo.ROJO if p.civ.memoria < 0 else Estilo.VERDE))
