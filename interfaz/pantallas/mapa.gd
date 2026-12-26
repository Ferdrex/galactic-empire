class_name PantallaMapa
extends Ventana


func _construir() -> void:
	ancho = 620.0
	var partida := juego.partida
	var j := partida.jugador
	encabezar("Mapa galáctico", Util.contar(partida.sistemas.size(), "sistema conocido", "sistemas conocidos"))
	var plano := PlanoGalactico.new(partida)
	plano.sistema_elegido.connect(juego.viajar)
	agregar(plano)
	var gratis: bool = "propulsion" in j.techs
	nota("Con la propulsión cuántica, viajar no gasta acciones." if gratis else "Viajar gasta 1 acción. Te quedan %d." % j.acciones)
	var costo := Imperio.costo_explorar(j, partida.sistemas)
	boton("Explorar un sistema nuevo", juego.explorar, Estilo.DORADO, "%s rec · 1 acción" % Util.abreviar(costo)) \
			.bloquear(j.acciones < 1 or j.rec < costo)
	for s: Dictionary in partida.sistemas:
		var actual: bool = s.id == partida.sistema.id
		tarjeta(Lecturas.nombre_sistema(s) + (" · aquí" if actual else ""), _sistema.bind(s), Estilo.DORADO if actual else Estilo.CIAN)


func _sistema(s: Dictionary) -> void:
	var partida := juego.partida
	var propios: int = s.planetas.filter(Imperio.es_propio).size()
	dato(s.tipo, "%d mundos, %d tuyos" % [s.planetas.size(), propios])
	if s.anomalia:
		nota("Anomalía detectada.", Estilo.CIAN)
	if s.abandonado:
		nota("Sistema silencioso.")
	var especiales: Array = s.planetas.filter(func(p: Dictionary) -> bool: return p.superTipo and Planetas.conoce(p, "explorado"))
	if especiales:
		nota(" · ".join(especiales.map(Lecturas.resumen)), Estilo.DORADO)
	if s.id != partida.sistema.id:
		boton("Viajar", juego.viajar.bind(s.id), Estilo.CIAN) \
				.bloquear(partida.jugador.acciones < 1 and "propulsion" not in partida.jugador.techs)
