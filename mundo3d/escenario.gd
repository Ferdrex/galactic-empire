class_name Escenario
extends SubViewportContainer
## Una escena 3D aparte, con su propio espacio y su luz, dentro de la interfaz.

var espacio := SubViewport.new()
var camara := Camera3D.new()


func _init() -> void:
	stretch = true
	espacio.own_world_3d = true
	espacio.msaa_3d = Ajustes.suavizado()
	# Con gráficos ligeros, los modelos pasan antes a sus versiones con menos triángulos.
	espacio.mesh_lod_threshold = 4.0 if Ajustes.valores.graficos_ligeros else 1.0
	add_child(espacio)
	espacio.add_child(camara)


## Color de fondo, niebla del mismo color y luz principal con un contraluz.
func ambientar(fondo: Color, contraluz: Color, niebla: float) -> void:
	var ambiente := Environment.new()
	ambiente.background_mode = Environment.BG_COLOR
	ambiente.background_color = fondo
	ambiente.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	ambiente.ambient_light_color = Color("cfd8ee")
	ambiente.ambient_light_energy = 0.45
	ambiente.glow_enabled = not Ajustes.valores.graficos_ligeros
	ambiente.glow_hdr_threshold = 0.95
	ambiente.fog_enabled = niebla > 0.0
	ambiente.fog_light_color = fondo
	ambiente.fog_density = niebla
	var entorno := WorldEnvironment.new()
	entorno.environment = ambiente
	espacio.add_child(entorno)
	_luz(Vector3(3, 6, 5), Color("fff2da"), 1.5)
	_luz(Vector3(-4, 3, -4), contraluz, 0.8)


func _luz(desde: Vector3, color: Color, fuerza: float) -> void:
	var luz := DirectionalLight3D.new()
	luz.light_color = color
	luz.light_energy = fuerza
	luz.look_at_from_position(desde, Vector3.ZERO)
	espacio.add_child(luz)
