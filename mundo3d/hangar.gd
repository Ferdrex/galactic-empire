class_name Hangar
extends Escenario
## La flota y las tropas del jugador en formación. Arrastrar gira la vista.

const NAVES_VISIBLES := 12
const SOLDADOS_VISIBLES := 16
const FILAS := [1, 3, 4, 4]

var _giro := 0.25
var _tiempo := 0.0


func _init(j: Dictionary) -> void:
	super()
	custom_minimum_size.y = 250
	mouse_default_cursor_shape = Control.CURSOR_DRAG
	tooltip_text = "" if Movil.activo else "Arrastra para girar"
	ambientar(Color("0b0a14"), Color("6aa8ff"), 0.012)
	camara.fov = 36.0
	_crear_suelo()
	var puestas := 0
	for fila in FILAS.size():
		for i in FILAS[fila]:
			if puestas >= mini(j.flota, NAVES_VISIBLES):
				break
			var nave := Modelos.nave(puestas, "imperial", "%d-%d" % [j.seed, puestas])
			nave.scale = Vector3.ONE * (3.2 if fila == 0 else 2.0)
			nave.position = Vector3((i - (FILAS[fila] - 1) / 2.0) * 2.5, 2.0 + fila * 0.45, -0.4 - fila * 1.7)
			espacio.add_child(nave)
			puestas += 1
	# Cada figura representa más tropas cuanto mayor es el ejército.
	var soldados := clampi(roundi(sqrt(j.sold / 1000.0) * 2.5), 1 if j.sold else 0, SOLDADOS_VISIBLES)
	for i in soldados:
		var soldado := Modelos.soldado("imperio-soldado")
		soldado.scale = Vector3.ONE * 0.62
		soldado.position = Vector3((i / 2 + 1) * 0.62 * (1 if i % 2 else -1), 0.0, 1.9 + (i % 4) / 2 * 0.6)
		Modelos.animar(soldado, "Guardia")
		espacio.add_child(soldado)


func _process(delta: float) -> void:
	_tiempo += delta
	var giro := _giro + sin(_tiempo * 0.15) * 0.12
	camara.look_at_from_position(Vector3(sin(giro) * 8.8, 2.7, cos(giro) * 8.8), Vector3(0.0, 1.45, 0.0))


func _gui_input(evento: InputEvent) -> void:
	if evento is InputEventMouseMotion and evento.button_mask & MOUSE_BUTTON_MASK_LEFT:
		_giro = clampf(_giro - evento.relative.x * 0.008, -1.2, 1.2)


func _crear_suelo() -> void:
	var material := StandardMaterial3D.new()
	material.albedo_color = Color("1c1b28")
	material.roughness = 0.8
	var forma := PlaneMesh.new()
	forma.size = Vector2(60, 60)
	forma.material = material
	var suelo := MeshInstance3D.new()
	suelo.mesh = forma
	espacio.add_child(suelo)
