class_name FichaMundo
extends Ventana
## Todo lo que se sabe del mundo elegido y lo que se puede hacer con él.

var _p: Dictionary


func _init(dueno: Juego) -> void:
	super(dueno)
	lateral = true


func _construir() -> void:
	_p = juego.partida.planeta_elegido()
	encabezar(_p.nombre, Datos.textos.tipos[_p.tipo] + (" · capital imperial" if _p.esCapital else ""))
	var explorado := Planetas.conoce(_p, "explorado")
	var estudiado := Planetas.conoce(_p, "estudiado")
	if not _p.esCapital and Imperio.es_propio(_p):
		tarjeta("Situación imperial", _situacion, Estilo.DORADO)
	elif _p.esCapital:
		boton("Edificios", juego.abrir.bind("edificios"), Estilo.CIAN, _ranuras())
	_acciones()
	tarjeta("Identidad", _identidad.bind(explorado, estudiado))
	tarjeta("Entorno", _entorno.bind(explorado, estudiado))
	tarjeta("Recursos", _recursos.bind(explorado, estudiado))
	if explorado and _p.civ:
		tarjeta("Civilización", _civilizacion.bind(estudiado))
		if estudiado:
			tarjeta("Historia", _historia)
	elif explorado:
		tarjeta("Biosfera", func() -> void:
			if _p.vida:
				parrafo("Vida detectada, sin interlocutor diplomático.", Estilo.VERDE, 14)
			else:
				parrafo("Sin señales de vida.", Estilo.APAGADO, 14))


func _acciones() -> void:
	var jugador := juego.partida.jugador
	var sin_acciones: bool = jugador.acciones < 1
	var lista := Acciones.disponibles(_p)
	if not lista:
		return
	if sin_acciones:
		nota("Sin acciones este turno. Avanza el turno para reponerlas.", Estilo.ROJO)
	tarjeta("Acciones", func() -> void:
		for accion: Dictionary in lista:
			var pronostico := Acciones.estimar(accion.id, _p, jugador)
			var detalle: String = " · ".join([pronostico.label, pronostico.detail].filter(func(t: String) -> bool: return t != ""))
			var ordenar := juego.actuar.bind(accion.id)
			if accion.id == "destruir":
				ordenar = juego.confirmar.bind("Destruir el planeta", "%s. No se puede deshacer." % pronostico.detail.trim_suffix("."), ordenar)
			var tono: Color = Estilo.ROJO if accion.id == "destruir" else Estilo.POR_NOMBRE[accion.tone]
			boton(accion.label, ordenar, tono, detalle).bloquear(sin_acciones or pronostico.disabled))


func _situacion() -> void:
	var grave: bool = _p.lealtad < 30
	var tono := Estilo.ROJO if grave else Estilo.DORADO if _p.lealtad < 55 else Estilo.VERDE
	dato("Lealtad", "%d%%" % Util.redondear(_p.lealtad), tono)
	medidor(_p.lealtad, 100, tono)
	nota(Lecturas.lealtad(_p))
	dato("Estabilidad", Datos.lecturas.disturbios[_p.unrest][0], Estilo.ROJO if _p.unrest else Estilo.VERDE)
	dato("Estatuto", Util.mayuscula(_p.estado), Estilo.DORADO)
	boton("Edificios", juego.abrir.bind("edificios"), Estilo.CIAN, _ranuras())


func _ranuras() -> String:
	return "%d de %d ranuras ocupadas" % [Imperio.edificios(juego.partida.jugador, _p).size(), Planetas.ranuras(_p)]


func _identidad(explorado: bool, estudiado: bool) -> void:
	dato("Catálogo", _p.catalogo, Estilo.CIAN)
	dato("Conocimiento", Util.mayuscula(_p.conocimiento), Estilo.DORADO)
	if estudiado:
		dato("Origen del nombre", Datos.textos.origenes[_p.nameOrigin])
		dato("Rareza", str(_p.dna.rareza), Estilo.DORADO if _p.dna.rareza >= 70 else Estilo.TEXTO)
	if not explorado:
		if _p.anomalia:
			nota("Las sondas no cierran. Hay una lectura anómala.", Estilo.CIAN)
		nota("Estudia el mundo para saber qué es y por qué importa.")
		return
	if _p.superTipo:
		parrafo(Datos.textos.supermundos[_p.superTipo], Color(Datos.colores.supermundos[_p.superTipo]), 14)
		nota(Datos.textos.detalle_supermundos[_p.superTipo])
	nota(Lecturas.importancia(_p))


func _entorno(explorado: bool, estudiado: bool) -> void:
	if not explorado:
		nota("Temperatura y bioma pendientes de sonda. " + ("Hay señales." if _p.senales else "Sin tráfico evidente."))
		return
	dato("Bioma", _p.bioma, Estilo.CIAN)
	dato("Temperatura", "%d °C" % _p.temp)
	dato("Gravedad", "%s g" % Util.texto(_p.grav))
	dato("Atmósfera", Util.mayuscula(Lecturas.nombre(_p.atmosfera, "atmosferas")))
	dato("Radio", "%s km" % Util.abreviar(_p.radio))
	dato("Lunas", str(_p.lunas))
	if estudiado:
		dato("Habitabilidad", "%d%%" % _p.dna.habitabilidad, Estilo.VERDE)
		nota(Lecturas.tramo("habitabilidad", _p.dna.habitabilidad))
		dato("Peligro", "%d%%" % _p.dna.peligrosidad, Estilo.ROJO if _p.dna.peligrosidad >= 60 else Estilo.TEXTO)
		nota(Lecturas.tramo("peligro", _p.dna.peligrosidad))


func _recursos(explorado: bool, estudiado: bool) -> void:
	if not explorado:
		nota("Inventario planetario desconocido.")
	elif not estudiado:
		nota("Hay explotación posible (%s). Una sonda larga revelará la veta." % _p.recurso)
	else:
		_veta("Principal", _p.recursos.primario, Estilo.DORADO)
		_veta("Secundario", _p.recursos.secundario, Estilo.TEXTO)
		if _p.recursos.oculto and _p.recursos.oculto.revelado:
			_veta("Oculto", _p.recursos.oculto, Estilo.CIAN)
		elif _p.recursos.oculto:
			nota("Lecturas residuales: un recurso no identificado.", Estilo.CIAN)
		nota(Datos.textos.recursos[_p.recursos.primario.id].funcion)


func _veta(nombre: String, veta: Dictionary, tono: Color) -> void:
	dato(nombre, "%s · %d/5" % [Datos.textos.recursos[veta.id].nombre, veta.riqueza], tono)


func _civilizacion(estudiado: bool) -> void:
	var civ: Dictionary = _p.civ
	var cabecera := Estilo.fila(12)
	cabecera.add_child(Emblema.new(civ, 56))
	var textos := Estilo.columna(2)
	textos.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	textos.add_child(Estilo.etiqueta(civ.nombre, Estilo.DORADO))
	textos.add_child(Estilo.etiqueta(Lecturas.deseos(civ), Estilo.APAGADO, 13))
	cabecera.add_child(textos)
	agregar(cabecera)
	dato("Población", Util.abreviar(civ.poblacion))
	if not estudiado:
		nota("Sociedad detectada. Estudia el mundo para leer su gobierno y su memoria.")
		return
	dato("Gobierno", Datos.textos.gobiernos[civ.cultura.gobierno])
	dato("Cultura", civ.cultura.nombre)
	dato("Rasgos", ", ".join(civ.rasgos.map(Lecturas.nombre.bind("rasgos"))))
	var tono_actitud := Estilo.ROJO if civ.actitud == "hostil" else Estilo.VERDE if civ.actitud == "amigable" else Estilo.TEXTO
	dato("Actitud", Util.mayuscula(civ.actitud), tono_actitud)
	nota(Datos.lecturas.actitud[civ.actitud])
	if civ.memoria:
		dato("Memoria del Imperio", Util.con_signo(civ.memoria), Estilo.VERDE if civ.memoria > 0 else Estilo.ROJO)
	dato("Tecnología", str(civ.tech), Estilo.CIAN)
	nota(Lecturas.tramo("tech", civ.tech))
	dato("Felicidad", "%d%%" % civ.felicidad, Estilo.VERDE if civ.felicidad >= 50 else Estilo.ROJO)
	nota(Lecturas.tramo("felicidad", civ.felicidad))
	dato("Militarismo", "%d%%" % civ.militarismo, Estilo.ROJO if civ.militarismo >= 70 else Estilo.TEXTO)
	nota(Lecturas.tramo("militarismo", civ.militarismo))
	nota("«%s»" % civ.cultura.filosofia)


func _historia() -> void:
	var hechos: Array = _p.civ.cronica if Planetas.conoce(_p, "conocido") else _p.civ.cronica.slice(0, 1)
	for hecho: Dictionary in hechos:
		nota("Año %d. %s" % [hecho.anno, hecho.texto])
