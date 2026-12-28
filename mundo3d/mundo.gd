class_name Mundo
extends Node3D
## Un mundo en órbita. Se rehace con preparar() cuando cambian sus datos.

const TIPOS := ["Oceanico", "Desertico", "Helado", "Volcanico", "Selvatico", "Gaseoso", "Cristalino"]
const SOMBREADOR := preload("res://mundo3d/mundo.gdshader")
const SOMBREADOR_ATMOSFERA := preload("res://mundo3d/atmosfera.gdshader")
const SOMBREADOR_ANILLO := preload("res://mundo3d/anillo.gdshader")
const FUENTE := preload("res://assets/fonts/Cinzel.ttf")
const DORADO := Color("d4b45a")
const CON_FLOTA := ["anexado", "invadido"]
## Técnica a partir de la cual un pueblo tiene naves en órbita.
const TECNICA_ESPACIAL := 4

static var _polvo_lunar: StandardMaterial3D

var datos: Dictionary
var radio := 1.0
var elegido := false:
	set(valor):
		elegido = valor
		_marca.visible = valor

var nombre: Label3D
var nombre_arriba := true:
	set(valor):
		nombre_arriba = valor
		nombre.position.y = radio * (1.45 if valor else -1.3)
		nombre.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM if valor else VERTICAL_ALIGNMENT_TOP

var _cuerpo: MeshInstance3D
var _lunas: Node3D
var _flota: Node3D
var _marca: MeshInstance3D


func _init() -> void:
	_marca = anillo(1.5, 1.6, DORADO, 0.95)
	_marca.visible = false


func preparar(p: Dictionary) -> void:
	datos = p
	for hijo in get_children():
		remove_child(hijo)
		if hijo != _marca:
			hijo.queue_free()
	var explorado := Planetas.conoce(p, "explorado")
	var destruido: bool = p.estado == "destruido"
	var especial: bool = explorado and p.superTipo != ""
	radio = 0.85 + minf(p.radio / 80000.0, 1.0) * 0.45
	if especial:
		radio = 1.55
	elif p.esCapital:
		radio = 1.25
	if destruido:
		radio *= 0.45

	_cuerpo = esfera(radio, _material(p))
	_cuerpo.rotation.z = 0.2
	add_child(_cuerpo)
	_marca.scale = Vector3.ONE * radio
	add_child(_marca)
	_crear_nombre(p, explorado)
	_lunas = Node3D.new()
	add_child(_lunas)
	_flota = Node3D.new()
	add_child(_flota)
	if destruido:
		return

	if p.tipo != "Cristalino":
		var aire := ShaderMaterial.new()
		aire.shader = SOMBREADOR_ATMOSFERA
		aire.set_shader_parameter("color", Color(Datos.colores.mundos[p.tipo][1]))
		add_child(esfera(radio * 1.09, aire))
	var color_halo := DORADO
	if especial:
		color_halo = Color(Datos.colores.supermundos[p.superTipo])
		add_child(_halo(color_halo))
	elif p.anomalia and not explorado:
		add_child(_halo(Color("4ecdc4")))
	if p.tipo == "Gaseoso" or (especial and p.superTipo in ["sagrado", "antiguo"]):
		var aro := anillo(1.45, 2.1, color_halo, 0.4)
		var polvo := ShaderMaterial.new()
		polvo.shader = SOMBREADOR_ANILLO
		polvo.set_shader_parameter("color", color_halo if especial else Color(Datos.colores.mundos[p.tipo][2]))
		polvo.set_shader_parameter("semilla", p.orbitPhase * 10.0)
		aro.material_override = polvo
		aro.scale = Vector3.ONE * radio
		aro.rotation = Vector3(0.3, 0.0, 0.25)
		add_child(aro)
	for i in mini(p.lunas, 3):
		_crear_luna(i)
	if p.esCapital or p.estado in CON_FLOTA:
		_crear_flota("imperial", 3 if p.esCapital else 2)
	elif explorado and p.civ and p.civ.tech >= TECNICA_ESPACIAL:
		_crear_flota(Modelos.faccion(p.civ), 2)


## Coloca el mundo en su órbita. El tiempo es el de la escena, en segundos.
func mover(tiempo: float) -> void:
	var angulo: float = datos.orbitPhase + tiempo * datos.orbitSpeed
	position = Vector3(cos(angulo), 0.0, -sin(angulo)) * datos.orbitRadius
	_cuerpo.rotation.y = tiempo * datos.spin
	_flota.rotation.y = tiempo * 0.55
	for i in _lunas.get_child_count():
		(_lunas.get_child(i) as Node3D).rotation.y = tiempo * (0.35 + i * 0.12) + i * 2.0


## La luz de la estrella tiñe un poco la superficie.
func iluminar(color: Color) -> void:
	((_cuerpo.mesh as SphereMesh).material as ShaderMaterial).set_shader_parameter("luz_estrella", color)


## Grietas de fuego antes de estallar, de 0 a 1.
func agrietar(cuanto: float) -> void:
	((_cuerpo.mesh as SphereMesh).material as ShaderMaterial).set_shader_parameter("fractura", cuanto)


func _material(p: Dictionary) -> ShaderMaterial:
	var material := ShaderMaterial.new()
	material.shader = SOMBREADOR
	var colores := PackedColorArray()
	for color: String in Datos.colores.mundos[p.tipo]:
		colores.append(Color(color))
	material.set_shader_parameter("tipo", TIPOS.find(p.tipo))
	material.set_shader_parameter("colores", colores)
	material.set_shader_parameter("semilla", fmod(p.orbitPhase + p.radio * 0.001, 50.0))
	material.set_shader_parameter("habitado", p.civ != null or p.esCapital)
	material.set_shader_parameter("aliado", p.estado == "aliado" or p.esCapital)
	material.set_shader_parameter("invadido", p.estado == "invadido")
	material.set_shader_parameter("destruido", p.estado == "destruido")
	return material


func _crear_nombre(p: Dictionary, explorado: bool) -> void:
	nombre = Label3D.new()
	nombre.text = p.nombre if explorado else p.catalogo
	nombre.font = FUENTE
	nombre.font_size = 30
	nombre.outline_size = 8
	nombre.outline_modulate = Color("05040a")
	nombre.modulate = Color(Datos.textos.color_estados[p.estado]) if p.estado else Color("efe6d2")
	nombre.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	nombre.fixed_size = true
	nombre.pixel_size = 0.00105 if Movil.activo else 0.0006
	nombre.no_depth_test = true
	add_child(nombre)
	nombre_arriba = true


## Rectángulo que ocupa el nombre en la pantalla.
func sitio_nombre(camara: Camera3D) -> Rect2:
	var alto_vista := camara.get_viewport().get_visible_rect().size.y
	var escala := nombre.pixel_size * alto_vista / (2.0 * tan(deg_to_rad(camara.fov) / 2.0))
	var tamano := FUENTE.get_string_size(nombre.text, HORIZONTAL_ALIGNMENT_LEFT, -1, nombre.font_size) * escala
	var punto := camara.unproject_position(position + Vector3.UP * nombre.position.y)
	return Rect2(punto - Vector2(tamano.x / 2.0, tamano.y if nombre_arriba else 0.0), tamano)


func _crear_luna(i: int) -> void:
	var eje := Node3D.new()
	if not _polvo_lunar:
		_polvo_lunar = StandardMaterial3D.new()
		_polvo_lunar.albedo_color = Color("c8c2b4")
		_polvo_lunar.roughness = 0.9
	var luna := esfera(0.12 + i * 0.03, _polvo_lunar)
	luna.position = Vector3(radio * (1.75 + i * 0.35), 0.1 * i, 0.0)
	eje.add_child(luna)
	_lunas.add_child(eje)


func _crear_flota(faccion: String, cantidad: int) -> void:
	var tipo := Rng.hash_texto(datos.id)
	for i in cantidad:
		var nave := Modelos.nave(tipo % 7 + i, faccion, datos.id)
		var angulo := TAU * i / cantidad
		nave.scale = Vector3.ONE * (0.62 if i == 0 else 0.46)
		nave.position = Vector3(cos(angulo), 0.08 + i * 0.12, sin(angulo)) * radio * 1.5
		nave.rotation.y = PI - angulo
		_flota.add_child(nave)


func _halo(color: Color) -> MeshInstance3D:
	return esfera(radio * 1.3, plano(color, 0.07))


static func esfera(tamano: float, material: Material) -> MeshInstance3D:
	var forma := SphereMesh.new()
	forma.radius = tamano
	forma.height = tamano * 2.0
	# Los sombreadores trabajan con una esfera de radio 1.
	if material is ShaderMaterial:
		forma.radius = 1.0
		forma.height = 2.0
	forma.material = material
	var malla := MeshInstance3D.new()
	malla.mesh = forma
	if material is ShaderMaterial:
		malla.scale = Vector3.ONE * tamano
	return malla


static func plano(color: Color, opacidad: float) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.albedo_color = Color(color, opacidad)
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	if opacidad < 1.0:
		material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	return material


## Piedra irregular de tamaño 1 y pocas caras, para asteroides y fragmentos.
static func roca(material: Material) -> ArrayMesh:
	var forma := SphereMesh.new()
	forma.radial_segments = 7
	forma.rings = 4
	forma.radius = 1.0
	forma.height = 1.7
	var partes := forma.get_mesh_arrays()
	var vertices: PackedVector3Array = partes[Mesh.ARRAY_VERTEX]
	for i in vertices.size():
		# El mismo punto se repite en la costura: el bulto depende solo de su posición.
		var v := vertices[i].snappedf(0.01)
		vertices[i] *= 0.8 + 0.35 * absf(sin(v.x * 5.1 + v.y * 3.7 + v.z * 7.9))
	var malla := SurfaceTool.new()
	malla.begin(Mesh.PRIMITIVE_TRIANGLES)
	malla.set_smooth_group(-1)
	for i: int in partes[Mesh.ARRAY_INDEX]:
		malla.add_vertex(vertices[i])
	malla.generate_normals()
	malla.set_material(material)
	return malla.commit()


## Corona plana sobre el plano XZ.
static func anillo(interior: float, exterior: float, color: Color, opacidad: float) -> MeshInstance3D:
	var vertices := PackedVector3Array()
	for i in 129:
		var direccion := Vector3(cos(TAU * i / 128.0), 0.0, sin(TAU * i / 128.0))
		vertices.append(direccion * interior)
		vertices.append(direccion * exterior)
	var datos_malla := []
	datos_malla.resize(Mesh.ARRAY_MAX)
	datos_malla[Mesh.ARRAY_VERTEX] = vertices
	var forma := ArrayMesh.new()
	forma.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLE_STRIP, datos_malla)
	forma.surface_set_material(0, plano(color, opacidad))
	var malla := MeshInstance3D.new()
	malla.mesh = forma
	return malla
