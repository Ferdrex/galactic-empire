class_name Modelos
extends RefCounted
## Naves y soldados listos para poner en escena, con los colores de su pueblo.

const NAVES := "res://assets/models/ships/"
const TROPAS := "res://assets/models/troops/"
## Naves de cada estilo, de la más a la menos importante.
const FLOTAS := {
	"imperial": ["imperial_acorazado", "imperial_crucero", "imperial_fragata", "imperial_transporte", "imperial_caza"],
	"alienigena": ["alien_manta", "alien_creciente"],
	"pirata": ["pirata_ariete", "pirata_asaltante"],
	"corporativo": ["civil_carguero", "civil_lanzadera"],
	"civil": ["civil_lanzadera", "civil_carguero"],
	"rebelde": ["rebelde_corbeta", "rebelde_corsario"],
}
enum Parte { CASCO, PANEL, DETALLE, MOTOR, ESTELA }
## El cristal de las cabinas no está aquí: conserva su propio material.
const PARTES := {
	"GenHull": Parte.CASCO,
	"GenPanel": Parte.PANEL,
	"GenAccent": Parte.DETALLE,
	"GenEngine": Parte.MOTOR,
	"GenEstela": Parte.ESTELA,
}
## Las texturas del casco solo oscurecen; esto lo compensa sin quemar los colores claros.
const REALCE := 1.7
const CLARO_MAXIMO := 1.05

static var _escenas := {}
static var _materiales := {}
static var _malla_sombra: PlaneMesh


## Nave de tamaño 1 centrada en su nodo, con la proa hacia +Z. La clave decide la
## variante de color: la misma clave da siempre la misma nave.
static func nave(tipo: int, faccion: String, clave: String) -> Node3D:
	var flota: Array = FLOTAS[faccion]
	var nombre: String = flota[tipo % flota.size()]
	var modelo := _crear(NAVES + nombre + ".gltf")
	var paletas: Array = Datos.colores.naves[faccion]
	_pintar(modelo, nombre, faccion, Rng.hash_texto(clave) % paletas.size())
	var caja := _caja(modelo)
	var raiz := Node3D.new()
	raiz.add_child(modelo)
	modelo.scale = Vector3.ONE / caja.get_longest_axis_size()
	modelo.position = -caja.get_center() * modelo.scale
	animar(modelo, "Idle")
	return raiz


## Soldado a tamaño real, con los pies en el suelo y mirando hacia +Z.
static func soldado(nombre: String) -> Node3D:
	var modelo := _crear(TROPAS + nombre + ".gltf")
	modelo.add_child(_sombra())
	return modelo


## Mancha oscura bajo los pies: apoya al soldado en el suelo sin el coste de una sombra real.
static func _sombra() -> MeshInstance3D:
	if not _malla_sombra:
		var tonos := Gradient.new()
		tonos.colors = PackedColorArray([Color(0, 0, 0, 0.6), Color(0, 0, 0, 0)])
		var textura := GradientTexture2D.new()
		textura.gradient = tonos
		textura.fill = GradientTexture2D.FILL_RADIAL
		textura.fill_from = Vector2(0.5, 0.5)
		textura.fill_to = Vector2(0.5, 0.0)
		var material := StandardMaterial3D.new()
		material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		material.albedo_texture = textura
		_malla_sombra = PlaneMesh.new()
		_malla_sombra.size = Vector2(1.1, 1.3)
		_malla_sombra.material = material
	var sombra := MeshInstance3D.new()
	sombra.mesh = _malla_sombra
	sombra.position.y = 0.012
	return sombra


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


static func _pintar(modelo: Node3D, nombre: String, faccion_nave: String, variante: int) -> void:
	for malla: MeshInstance3D in modelo.find_children("*", "MeshInstance3D", true, false):
		for i in malla.mesh.get_surface_count():
			var original: BaseMaterial3D = malla.mesh.surface_get_material(i)
			if original.resource_name in PARTES:
				malla.set_surface_override_material(i, _material(original, nombre, faccion_nave, variante, PARTES[original.resource_name]))


static func _material(original: BaseMaterial3D, nombre: String, faccion_nave: String, variante: int, parte: Parte) -> BaseMaterial3D:
	var clave := "%s/%s/%d/%d" % [nombre, faccion_nave, variante, parte]
	if clave in _materiales:
		return _materiales[clave]
	var colores: Array = Datos.colores.naves[faccion_nave][variante]
	var material: BaseMaterial3D
	if parte == Parte.ESTELA:
		material = _estela(Color(colores[Parte.MOTOR]))
	else:
		material = original.duplicate()
		var color := Color(colores[parte])
		var realce := minf(REALCE, CLARO_MAXIMO / maxf(color.r, maxf(color.g, color.b)))
		material.albedo_color = Color(color.r * realce, color.g * realce, color.b * realce)
		if parte == Parte.MOTOR:
			material.emission_enabled = true
			material.emission_texture = null
			material.emission = color
			material.emission_energy_multiplier = 2.2
	_materiales[clave] = material
	return material


## Llama que se apaga hacia la punta y se suma a lo que tiene detrás.
static func _estela(color: Color) -> StandardMaterial3D:
	var tonos := Gradient.new()
	tonos.offsets = PackedFloat32Array([0.0, 0.25, 1.0])
	tonos.colors = PackedColorArray([Color(0.75, 0.75, 0.75), Color(0.3, 0.3, 0.3), Color.BLACK])
	var textura := GradientTexture2D.new()
	textura.gradient = tonos
	textura.width = 4
	textura.height = 64
	textura.fill_to = Vector2(0, 1)
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.disable_fog = true
	material.albedo_color = color
	material.albedo_texture = textura
	return material


## Caja que ocupa el modelo, sin las llamas, en su propio espacio.
static func _caja(modelo: Node3D) -> AABB:
	var total := AABB()
	for malla: MeshInstance3D in modelo.find_children("*", "MeshInstance3D", true, false):
		if malla.name == "Estela":
			continue
		var lugar := Transform3D.IDENTITY
		var nodo: Node = malla
		while nodo != modelo:
			if nodo is Node3D:
				lugar = (nodo as Node3D).transform * lugar
			nodo = nodo.get_parent()
		var caja := lugar * malla.get_aabb()
		total = caja if total.size == Vector3.ZERO else total.merge(caja)
	return total
