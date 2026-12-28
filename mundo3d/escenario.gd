class_name Escenario
extends SubViewportContainer
## Una escena 3D aparte, con su propio espacio y su luz, dentro de la interfaz.

var espacio := SubViewport.new()
var camara := Camera3D.new()

var _iluminacion: Iluminacion


func _init() -> void:
	stretch = not Movil.activo
	espacio.own_world_3d = true
	espacio.msaa_3d = Ajustes.suavizado()
	# Con gráficos ligeros, los modelos pasan antes a sus versiones con menos triángulos.
	espacio.mesh_lod_threshold = 4.0 if Ajustes.valores.graficos_ligeros else 1.0
	if Movil.activo:
		_ampliar()
	else:
		add_child(espacio)
	espacio.add_child(camara)


## En el celular la interfaz mide unos 400 puntos de alto y la escena saldría borrosa: se
## dibuja con más píxeles y se muestra en un recuadro del tamaño de este control.
func _ampliar() -> void:
	# El nodo intermedio evita que el contenedor imponga su tamaño.
	var aparte := Node.new()
	add_child(aparte)
	aparte.add_child(espacio)
	var imagen := TextureRect.new()
	imagen.texture = espacio.get_texture()
	imagen.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	imagen.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(imagen)
	resized.connect(func() -> void:
		var pixeles := get_viewport().get_final_transform().get_scale().y if is_inside_tree() else 1.0
		var factor := minf(pixeles, Movil.ALTO_3D / maxf(size.y, 1.0))
		espacio.size = Vector2i((size * maxf(factor, 0.5)).max(Vector2(2, 2)))
		imagen.size = size)


func _ready() -> void:
	_iluminacion.aplicar(espacio)


## Color de fondo, niebla del mismo color y luz principal con un contraluz.
func ambientar(fondo: Color, contraluz: Color, niebla: float) -> void:
	var ambiente := Environment.new()
	ambiente.background_mode = Environment.BG_COLOR
	ambiente.background_color = fondo
	ambiente.glow_enabled = not Ajustes.valores.graficos_ligeros
	ambiente.glow_hdr_threshold = 0.95
	ambiente.fog_enabled = niebla > 0.0
	ambiente.fog_light_color = fondo
	ambiente.fog_density = niebla
	var entorno := WorldEnvironment.new()
	entorno.environment = ambiente
	espacio.add_child(entorno)
	_iluminacion = Iluminacion.de_escenario(contraluz)
