class_name Modelos
extends RefCounted
## Naves y soldados listos para poner en escena, con los colores de su pueblo.

const NAVES := "res://assets/models/ships/"
const TROPAS := "res://assets/models/troops/"
const TIPOS_NAVE := ["ship6", "gen-cruiser", "ship1", "gen-interceptor", "ship5", "ship2", "gen-transport", "ship4", "ship7", "ship3", "ship9", "ship8"]
enum Parte { CASCO, PANEL, DETALLE, MOTOR }
const PARTES := {
	"GenHull": Parte.CASCO,
	"GenPanel": Parte.PANEL,
	"GenAccent": Parte.DETALLE,
	"GenEngine": Parte.MOTOR,
}

static var _escenas := {}
static var _materiales := {}


## Nave de tamaño 1 centrada en su nodo, con la proa hacia +Z. La clave decide la
## variante de color: la misma clave da siempre la misma nave.
static func nave(tipo: int, faccion: String, clave: String) -> Node3D:
	var modelo := _crear(NAVES + TIPOS_NAVE[tipo % TIPOS_NAVE.size()] + ".glb")
	var paletas: Array = Datos.colores.naves[faccion]
	_pintar(modelo, faccion, Rng.hash_texto(clave) % paletas.size())
	var caja := _caja(modelo)
	var raiz := Node3D.new()
	raiz.add_child(modelo)
	modelo.scale = Vector3.ONE / caja.get_longest_axis_size()
	modelo.position = -caja.get_center() * modelo.scale
	animar(modelo, "Idle")
	return raiz


## Soldado de 1,7 de alto con los pies en el suelo, mirando hacia +Z.
static func soldado(nombre: String) -> Node3D:
	var modelo := _crear(TROPAS + nombre + ".glb")
	var caja := _caja(modelo)
	var escala := 1.7 / caja.size.y
	var raiz := Node3D.new()
	raiz.add_child(modelo)
	modelo.scale = Vector3.ONE * escala
	modelo.position = Vector3(-caja.get_center().x, -caja.position.y, -caja.get_center().z) * escala
	return raiz


static func animador(nodo: Node) -> AnimationPlayer:
	return nodo.find_children("*", "AnimationPlayer", true, false)[0]


## Repite una animación desde un punto al azar, para que no vayan todas a la vez.
static func animar(nodo: Node, nombre: String) -> void:
	var reproductor := animador(nodo)
	var animacion := reproductor.get_animation(nombre)
	animacion.loop_mode = Animation.LOOP_LINEAR
	reproductor.play(nombre, 0.2)
	reproductor.seek(randf() * animacion.length)


static func faccion(civ: Dictionary) -> String:
	return Datos.colores.estilo_naves.get(civ.rasgos[0], "civil") if civ.rasgos else "civil"


static func _crear(ruta: String) -> Node3D:
	if ruta not in _escenas:
		_escenas[ruta] = load(ruta)
	return (_escenas[ruta] as PackedScene).instantiate()


static func _pintar(modelo: Node3D, faccion_nave: String, variante: int) -> void:
	var sin_nombre := []
	var usadas := {}
	for malla: MeshInstance3D in modelo.find_children("*", "MeshInstance3D", true, false):
		for i in malla.mesh.get_surface_count():
			var nombre := malla.mesh.surface_get_material(i).resource_name
			if nombre in PARTES:
				usadas[PARTES[nombre]] = true
				malla.set_surface_override_material(i, _material(faccion_nave, variante, PARTES[nombre]))
			else:
				sin_nombre.append([malla, i, (malla.mesh as ArrayMesh).surface_get_array_len(i)])
	# Los modelos antiguos no nombran sus piezas: la más grande es el casco.
	sin_nombre.sort_custom(func(a: Array, b: Array) -> bool: return a[2] > b[2])
	var libres := Parte.values().filter(func(parte: int) -> bool: return parte not in usadas)
	for i in sin_nombre.size():
		sin_nombre[i][0].set_surface_override_material(sin_nombre[i][1], _material(faccion_nave, variante, libres[i % libres.size()]))


static func _material(faccion_nave: String, variante: int, parte: Parte) -> StandardMaterial3D:
	var clave := "%s/%d/%d" % [faccion_nave, variante, parte]
	if clave in _materiales:
		return _materiales[clave]
	var material := StandardMaterial3D.new()
	material.albedo_color = Color(Datos.colores.naves[faccion_nave][variante][parte])
	material.metallic = 0.3 if parte in [Parte.CASCO, Parte.PANEL] else 0.1
	material.roughness = 0.45 if parte in [Parte.CASCO, Parte.PANEL] else 0.25
	if parte in [Parte.DETALLE, Parte.MOTOR]:
		material.emission_enabled = true
		material.emission = material.albedo_color
		material.emission_energy_multiplier = 0.35 if parte == Parte.DETALLE else 2.2
	_materiales[clave] = material
	return material


## Caja que ocupa el modelo entero, en su propio espacio.
static func _caja(modelo: Node3D) -> AABB:
	var total := AABB()
	for malla: MeshInstance3D in modelo.find_children("*", "MeshInstance3D", true, false):
		var lugar := Transform3D.IDENTITY
		var nodo: Node = malla
		while nodo != modelo:
			if nodo is Node3D:
				lugar = (nodo as Node3D).transform * lugar
			nodo = nodo.get_parent()
		var caja := lugar * malla.get_aabb()
		total = caja if total.size == Vector3.ZERO else total.merge(caja)
	return total
