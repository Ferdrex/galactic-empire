class_name Partida
extends RefCounted
## Una partida en curso y las órdenes del jugador. Cada orden devuelve "" si se
## cumplió, o el motivo por el que no.

const LIMITE_REGISTRO := 40
const AVISOS_MEMORABLES := ["ataque_exitoso", "rebelion", "expansion_super", "crisis"]
const SIN_ACCIONES := "Sin acciones este turno"
const SUCESO_PENDIENTE := "Hay una decisión pendiente"
const SIN_RECURSOS := "Recursos insuficientes"

var jugador: Dictionary
var sistemas: Array
var sistema: Dictionary
var seleccion := -1
var ultimo_resultado: Variant = null
var informe: Variant = null


static func nueva(dificultad := "equilibrado", codigo := "") -> Partida:
	var origen := Rng.semilla_canonica(codigo)
	var partida := Partida.new()
	partida.sistema = Generador.sistema_inicial(Rng.new(origen.semilla))
	partida.sistemas = [partida.sistema]
	var j := Imperio.nuevo(dificultad)
	j.seed = origen.semilla
	j.seedLabel = origen.codigo
	var capital: Dictionary = partida.sistema.planetas[0]
	j.colonias = [capital.id]
	j.edificios = {capital.id: capital.edificios.duplicate()}
	partida.jugador = j
	return partida


func planeta_elegido() -> Variant:
	return sistema.planetas[seleccion] if seleccion >= 0 else null


func elegir(indice: int) -> String:
	if indice < 0 or indice >= sistema.planetas.size():
		return "Mundo desconocido"
	seleccion = indice
	return ""


func explorar() -> String:
	if jugador.pendingEvent:
		return SUCESO_PENDIENTE
	if jugador.acciones < 1:
		return SIN_ACCIONES
	var costo := Imperio.costo_explorar(jugador, sistemas)
	if jugador.rec < costo:
		return "Explorar cuesta %d recursos" % costo
	var sal: int = Rng.imul(jugador.turno + 3, 7919) ^ Rng.imul(sistemas.size() + 1, 1301) ^ jugador.rngSalt
	var rng := Rng.new(Rng.mezclar(jugador.seed, sal))
	var nuevo := Generador.sistema(rng, jugador.turno, jugador.dificultad, Generador.nombres_usados(sistemas))
	if "sensores" in jugador.techs:
		nuevo.conocimiento = "explorado"
		for p: Dictionary in nuevo.planetas:
			Planetas.revelar(p, "explorado", _xenolinguistica())
	sistemas.append(nuevo)
	jugador.rec -= costo
	jugador.acciones -= 1
	jugador.rngSalt += 1
	jugador.discovery = Eventos.hallazgo(nuevo)
	_registrar("Exploración: %s%s." % [nuevo.nombre, " (silencio)" if nuevo.abandonado else ""])
	_revisar_logros()
	sistema = nuevo
	seleccion = -1
	return ""


func viajar(id: String) -> String:
	var i := sistemas.find_custom(func(s: Dictionary) -> bool: return s.id == id)
	if i < 0:
		return "Sistema desconocido"
	if "propulsion" not in jugador.techs:
		if jugador.acciones < 1:
			return SIN_ACCIONES
		jugador.acciones -= 1
	sistema = sistemas[i]
	seleccion = -1
	if "sensores" in jugador.techs:
		_barrer_sensores()
	return ""


func actuar(accion: String) -> String:
	var p: Variant = planeta_elegido()
	if p == null:
		return "Elige un mundo"
	if jugador.pendingEvent:
		return SUCESO_PENDIENTE
	if jugador.acciones < 1:
		return SIN_ACCIONES
	var usados := Generador.nombres_usados(sistemas)
	var r := Acciones.ejecutar(accion, p, jugador)
	jugador.acciones -= 1
	# Cada intento tiene su propia suerte, también dentro del mismo turno.
	jugador.rngSalt += 1
	Acciones.aplicar_efectos(jugador, r)
	if accion == "liberar" and r.exito:
		Imperio.quitar(jugador, p)
		p.merge({"estado": "", "lealtad": 55, "unrest": ""}, true)
	elif r.estadoNuevo:
		Imperio.otorgar(jugador, p, r.estadoNuevo)
		p.lealtad = Acciones.LEALTAD_INICIAL.get(r.estadoNuevo, 50)
		if not p.civ and r.estadoNuevo in ["civilizado", "aliado"]:
			var primitiva: bool = r.estadoNuevo == "aliado"
			var sal: int = jugador.turno * 1337 + seleccion + (9 if primitiva else 0)
			p.civ = Civilizaciones.leal(Rng.new(Rng.mezclar(jugador.seed, sal)), usados, primitiva)
			p.civ.tutelada = true
			p.vida = true
	if accion == "invadir" and r.exito:
		jugador.conquistados += 1
		if jugador.conquistados == 1:
			_anotar_hito("La primera conquista: %s cae ante la flota imperial." % p.nombre)
	elif accion == "destruir" and r.exito:
		_anotar_hito("El Imperio destruye %s." % p.nombre)
	Acciones.aplicar_consecuencias(jugador, sistemas, p, accion, r)
	if accion == "estudiar" and r.exito:
		_anunciar_estudio(p)
	_revisar_logros()
	_revisar_victoria()
	ultimo_resultado = r
	return ""


func comprar_naves(oferta: int) -> String:
	return _comprar("flota", Datos.reglas.ofertas_naves[oferta])


func comprar_soldados(oferta: int) -> String:
	return _comprar("sold", Datos.reglas.ofertas_soldados[oferta])


func investigar(id: String) -> String:
	if id not in Datos.reglas.tecnologias:
		return "Tecnología desconocida"
	if id in jugador.techs:
		return "Tecnología ya investigada"
	var costo := Imperio.costo_tecnologia(jugador, id, sistemas)
	if jugador.rec < costo:
		return SIN_RECURSOS
	jugador.rec -= costo
	jugador.techs.append(id)
	_revisar_logros()
	_revisar_victoria()
	return ""


func promulgar(id: String) -> String:
	var motivo := Doctrinas.impedimento(jugador, id)
	if not motivo:
		Doctrinas.promulgar(jugador, id)
	return motivo


func construir(id: String) -> String:
	var p: Variant = planeta_elegido()
	if p == null or not Imperio.es_propio(p):
		return "Elige un mundo del Imperio"
	var actuales := Imperio.edificios(jugador, p)
	if not Imperio.puede_construir(actuales, id):
		return "No se puede construir aquí"
	if actuales.size() >= Planetas.ranuras(p):
		return "Sin espacio para más edificios"
	var costo := Imperio.costo_edificio(jugador, id)
	if jugador.rec < costo:
		return SIN_RECURSOS
	jugador.rec -= costo
	p.edificios = actuales + [id]
	jugador.edificios[p.id] = p.edificios.duplicate()
	_revisar_logros()
	_revisar_victoria()
	return ""


func siguiente_turno() -> String:
	if jugador.pendingEvent:
		return "Resuelve el suceso antes de avanzar el ciclo"
	var j := jugador
	j.turno += 1
	j.acciones = j.accionesMax
	var rng := Turno.generador(j)
	var tributo := Turno.cobrar_tributo(j, sistemas, rng)
	var lealtad := Turno.actualizar_lealtad(j, sistemas)
	var novedades := Turno.sucesos(j, sistemas, rng)
	var nomada: Variant = Turno.regreso_nomada(j, sistemas)
	var avisos := Turno.rebeliones(j, sistemas, rng)
	avisos.append_array(Turno.rivales(j, sistemas, rng))
	avisos.append_array(Turno.asedio(j, sistemas, rng))
	for aviso: Variant in [nomada, novedades.crisis]:
		if aviso:
			avisos.append(aviso)
	j.notificaciones = avisos

	var evento: Variant = null
	if novedades.senal:
		evento = _anunciar_sistema("anomalia", "La señal del Velo", novedades.senal, Generador.BORDE_DEL_VELO)
	elif novedades.jardin:
		evento = _anunciar_sistema("super", "El jardín imposible", novedades.jardin, Generador.JARDIN_DE_DAYANA)
	if novedades.suceso:
		_registrar("Suceso: %s" % novedades.suceso.titulo)
		if not evento:
			evento = {"color": "gold", "mensaje": novedades.suceso.titulo}
	for aviso: Dictionary in avisos:
		_registrar(aviso.mensaje)
		if aviso.tipo in AVISOS_MEMORABLES:
			_anotar_hito(aviso.mensaje)
	var logros := _revisar_logros()
	_revisar_victoria()

	for p: Dictionary in Imperio.planetas(sistemas):
		if Imperio.es_propio(p) and not p.esCapital and p.lealtad < 25:
			lealtad.append("%s lealtad %d%%" % [p.nombre, Util.redondear(p.lealtad)])
	informe = {
		"turno": j.turno,
		"ingresos": tributo.ingresos,
		"gastos": tributo.gastos,
		"edificios": tributo.notas.slice(0, 8),
		"evento": evento,
		"ia": avisos,
		"logros": logros,
		"lealtad": lealtad,
	}
	seleccion = -1
	return ""


func resolver_suceso(opcion: String) -> String:
	var suceso: Variant = jugador.pendingEvent
	if not suceso:
		return "No hay ninguna decisión pendiente"
	var r := Eventos.resolver(Turno.generador(jugador), suceso, opcion, jugador, sistemas)
	jugador.pendingEvent = null
	jugador.rngSalt += 1
	_registrar(r.log)
	_revisar_logros()
	_revisar_victoria()
	ultimo_resultado = {
		"exito": true,
		"titulo": suceso.titulo,
		"color": r.color,
		"tipo": "diplomacia",
		"mensajes": r.mensajes,
		"estadoNuevo": "",
		"rep": 0,
		"rec": 0,
		"flota": 0,
		"sold": 0,
	}
	return ""


## Cierra el hallazgo y, si su mundo está en este sistema, lo elige.
func cerrar_hallazgo() -> void:
	var hallazgo: Variant = jugador.discovery
	jugador.discovery = null
	if hallazgo and hallazgo.planetId:
		var i: int = sistema.planetas.find_custom(func(p: Dictionary) -> bool: return p.id == hallazgo.planetId)
		if i >= 0:
			seleccion = i


## Tras una victoria, continuar la partida. Esa senda no vuelve a anunciarse.
func seguir_gobernando() -> void:
	if jugador.victoriaTipo not in jugador.victoriasVistas:
		jugador.victoriasVistas.append(jugador.victoriaTipo)
	jugador.victoria = false


func _comprar(clave: String, oferta: Array) -> String:
	if jugador.rec < oferta[1]:
		return SIN_RECURSOS
	jugador.rec -= oferta[1]
	jugador[clave] += oferta[0]
	return ""


func _xenolinguistica() -> bool:
	return "xenolinguistica" in jugador.techs


func _registrar(texto: String) -> void:
	jugador.logEventos.push_front(texto)
	jugador.logEventos.resize(mini(jugador.logEventos.size(), LIMITE_REGISTRO))


## Momentos que recogerá la crónica del reinado.
func _anotar_hito(texto: String) -> void:
	jugador.get_or_add("hitos", []).append({"turno": jugador.turno, "texto": texto})


func _revisar_logros() -> Array:
	var nuevos := Imperio.revisar_logros(jugador, sistemas)
	for id: String in nuevos:
		_registrar("Logro: " + Datos.reglas.logros[id].nombre)
		_anotar_hito("%s: %s" % [Datos.reglas.logros[id].nombre, Datos.reglas.logros[id].desc])
	return nuevos


func _revisar_victoria() -> void:
	var senda := Imperio.revisar_victoria(jugador, sistemas)
	if senda:
		if not jugador.victoria:
			_anotar_hito("Victoria por la senda de %s." % senda)
		jugador.victoria = true
		jugador.victoriaTipo = senda


## Los sensores estudian un mundo pendiente al llegar a un sistema.
func _barrer_sensores() -> void:
	for p: Dictionary in sistema.planetas:
		if not Planetas.conoce(p, "estudiado"):
			Planetas.revelar(p, "estudiado", _xenolinguistica())
			if not Planetas.conoce(sistema, "explorado"):
				sistema.conocimiento = "explorado"
			return


func _anunciar_estudio(p: Dictionary) -> void:
	if p.superTipo and p.conocimiento != "detectado":
		jugador.discovery = Eventos.crear_hallazgo(
			"antigua" if p.superTipo in ["antiguo", "tumba"] else "super",
			"Una era anterior" if p.superTipo == "antiguo" else "Mundo especial",
			"%s no es un mundo más. Las reglas locales son otras." % p.nombre, sistema.id, p.id)
	elif p.recursos.oculto and p.recursos.oculto.revelado:
		jugador.discovery = Eventos.crear_hallazgo(
			"recurso", "Hallazgo bajo la corteza",
			"%s escondía %s. El inventario imperial cambia." % [p.nombre, Datos.textos.recursos[p.recursos.oculto.id].nombre], sistema.id, p.id)


func _anunciar_sistema(tipo: String, titulo: String, mensaje: String, nombre: String) -> Dictionary:
	_registrar(mensaje)
	var i := sistemas.find_custom(func(s: Dictionary) -> bool: return s.nombre == nombre)
	jugador.discovery = Eventos.crear_hallazgo(tipo, titulo, mensaje, sistemas[i].id)
	return {"color": "cyan", "mensaje": mensaje}
