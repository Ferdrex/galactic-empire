class_name Batalla
extends Escenario
## El desembarco sobre el mundo invadido. Termina solo o al saltarlo.

signal terminada

const POR_BANDO := 6
const COLOR_PROPIO := Color("ff7a5c")
const COLOR_ENEMIGO := Color("7dffa0")
const LUGAR_CAMARA := Vector3(2.6, 2.4, 9.0)
const PUNTO_DE_VISTA := Vector3(0.0, 1.1, 0.0)

var plan: PlanBatalla
var tiempo := 0.0

var _combatientes: Array[Combatiente] = []
var _naves: Array[Node3D] = []
var _temblor := 0.0


func _init(p: Dictionary, civ: Dictionary, relacion: float, clave: String) -> void:
	super()
	plan = PlanBatalla.new(relacion)
	var colores: Array = Datos.colores.mundos[p.tipo]
	var cielo := Color(colores[0]).lerp(Color("05040a"), 0.45)
	ambientar(cielo, Color(colores[2]), 0.045)
	_crear_suelo(Color(colores[1]).lerp(Color("05040a"), 0.35), Color(colores[2]))
	camara.fov = 40.0
	_formar("imperio-soldado", 1, plan.bajas_propias, plan.huye == "propio", COLOR_PROPIO)
	_formar("enemigo-" + PlanBatalla.nivel(civ), -1, plan.bajas_enemigas, plan.huye == "enemigo", COLOR_ENEMIGO)
	_crear_naves("imperial", clave, -1)
	_crear_naves(Modelos.faccion(civ), civ.id, 1)


func _process(delta: float) -> void:
	tiempo += delta
	for soldado in _combatientes:
		soldado.actualizar(tiempo)
	for i in _naves.size():
		_naves[i].position.x += delta * (0.35 if i < 2 else -0.35)
	_temblor = maxf(0.0, _temblor - delta * 1.6)
	var fuerza := _temblor * _temblor
	var sacudida := Vector3(sin(tiempo * 41.0) * 0.12, sin(tiempo * 53.0) * 0.08, 0.0) * fuerza
	camara.look_at_from_position(LUGAR_CAMARA + Vector3(-tiempo * 0.12, 0.0, 0.0) + sacudida, PUNTO_DE_VISTA)
	if tiempo >= plan.duracion:
		set_process(false)
		terminada.emit()


func _formar(modelo: String, sentido: int, bajas: float, huyen: bool, color: Color) -> void:
	var caidos := roundi(bajas * POR_BANDO)
	var fin := plan.ruptura if huyen else plan.duracion * 0.9
	var turnos := range(POR_BANDO)
	turnos.shuffle()
	for i in POR_BANDO:
		var soldado := Combatiente.new(modelo, color)
		soldado.sentido = sentido
		soldado.llegada = plan.avance
		soldado.puesto = Vector3(-sentido * (1.7 + (i % 2) * 0.8 + randf() * 0.25), 0.0, (i - POR_BANDO / 2.0 + 0.5) * 0.85)
		soldado.origen = soldado.puesto - Vector3(sentido * 3.6, 0.0, 0.0)
		if turnos[i] < caidos:
			soldado.cae = lerpf(plan.avance, fin, (turnos[i] + 1.0) / (caidos + 1.0)) + randf() * 0.3
		elif huyen:
			soldado.huye = plan.ruptura + randf() * 0.4
		soldado.disparo.connect(_sacudir.bind(0.1))
		soldado.caida.connect(_sacudir.bind(0.25))
		espacio.add_child(soldado)
		_combatientes.append(soldado)


func _sacudir(cuanto: float) -> void:
	if Ajustes.valores.menos_movimiento:
		return
	_temblor = minf(1.0, _temblor + cuanto)


func _crear_suelo(color: Color, detalle: Color) -> void:
	var ruido := FastNoiseLite.new()
	ruido.frequency = 0.02
	var tonos := Gradient.new()
	tonos.colors = PackedColorArray([color.darkened(0.45), color.lerp(detalle, 0.25)])
	var textura := NoiseTexture2D.new()
	textura.noise = ruido
	textura.color_ramp = tonos
	textura.seamless = true
	var material := StandardMaterial3D.new()
	material.albedo_texture = textura
	material.uv1_scale = Vector3(18, 18, 18)
	material.roughness = 0.95
	var forma := PlaneMesh.new()
	forma.size = Vector2(240, 240)
	forma.material = material
	var suelo := MeshInstance3D.new()
	suelo.mesh = forma
	espacio.add_child(suelo)
	var roca := SphereMesh.new()
	roca.radial_segments = 7
	roca.rings = 3
	var material_roca := StandardMaterial3D.new()
	material_roca.albedo_color = color.darkened(0.3)
	material_roca.roughness = 1.0
	roca.material = material_roca
	for i in 26:
		var piedra := MeshInstance3D.new()
		piedra.mesh = roca
		piedra.scale = Vector3(randf_range(0.4, 2.2), randf_range(0.3, 1.6), randf_range(0.4, 1.8))
		piedra.position = Vector3(randf_range(-14, 14), 0.0, randf_range(-16, -4.5))
		piedra.rotation.y = randf() * TAU
		espacio.add_child(piedra)


func _crear_naves(faccion: String, clave: String, lado: int) -> void:
	for i in 2:
		var nave := Modelos.nave(Rng.hash_texto(clave) % 5 + i, faccion, clave)
		nave.scale = Vector3.ONE * (3.4 - i * 1.2)
		nave.position = Vector3(lado * (4.2 + i * 2.6), 3.5 + i * 0.7, -6.0 - i * 2.0)
		nave.rotation.y = -PI / 2.0 * lado
		espacio.add_child(nave)
		_naves.append(nave)
