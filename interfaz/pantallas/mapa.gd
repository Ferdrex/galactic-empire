class_name PantallaMapa
extends Ventana


func _construir() -> void:
	ancho = 860.0 if Movil.activo else 620.0
	var partida := juego.partida
	var j := partida.jugador
	encabezar("Mapa galáctico", Util.contar(partida.sistemas.size(), "sistema conocido", "sistemas conocidos"))
	var plano := PlanoGalactico.new(partida)
	plano.sistema_elegido.connect(juego.viajar)
	fijar(plano)
	nota("Dorado: tienes mundos allí. Con anillo: donde estás. Con punto: hay un mundo especial. "
			+ Movil.texto("Haz clic en un sistema para viajar.", "Toca un sistema para ver su nombre y tócalo otra vez para viajar."))
	var gratis: bool = "propulsion" in j.techs
	nota("Con la propulsión cuántica, viajar no gasta acciones." if gratis else "Viajar gasta 1 acción. Te quedan %d." % j.acciones)
	var costo := Imperio.costo_explorar(j, partida.sistemas)
	boton("Explorar un sistema nuevo", juego.explorar, Estilo.DORADO, "%s recursos · 1 acción" % Util.abreviar(costo)) \
			.bloquear(j.acciones < 1 or j.rec < costo)
	for s: Dictionary in partida.sistemas:
		var actual: bool = s.id == partida.sistema.id
		tarjeta(Lecturas.nombre_sistema(s) + (" · aquí" if actual else ""), _sistema.bind(s), Estilo.DORADO if actual else Estilo.CIAN)


func _sistema(s: Dictionary) -> void:
	var partida := juego.partida
	var propios: int = s.planetas.filter(Imperio.es_propio).size()
	dato(s.tipo, "%d mundos, %d tuyos" % [s.planetas.size(), propios])
	var pendientes: int = s.planetas.filter(func(p: Dictionary) -> bool: return not Planetas.conoce(p, "explorado")).size()
	var pueblos: int = s.planetas.filter(func(p: Dictionary) -> bool:
		return p.civ and Planetas.conoce(p, "explorado") and not Imperio.es_propio(p)).size()
	var notas := []
	if pendientes:
		notas.append(Util.contar(pendientes, "mundo sin estudiar", "mundos sin estudiar"))
	if pueblos:
		notas.append(Util.contar(pueblos, "pueblo libre", "pueblos libres"))
	if notas:
		nota(" · ".join(notas))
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
