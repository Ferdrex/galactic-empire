class_name Ajustes
extends RefCounted
## Opciones del jugador, compartidas por todas las partidas.

static var ruta := "user://ajustes.cfg"
static var valores := {
	"musica": 0.8,
	"efectos": 0.7,
	"silencio": false,
	"pantalla_completa": false,
	"batallas": true,
	"tutorial": true,
	"tamano_texto": 1.0,
	"contraste": false,
	"menos_movimiento": false,
	"graficos_ligeros": false,
}


static func cargar() -> void:
	var archivo := ConfigFile.new()
	if archivo.load(ruta) == OK:
		for clave: String in valores:
			var valor: Variant = archivo.get_value("ajustes", clave, valores[clave])
			# Un archivo tocado a mano puede traer cualquier cosa.
			if typeof(valor) == typeof(valores[clave]):
				valores[clave] = valor
	_aplicar()


static func cambiar(clave: String, valor: Variant) -> void:
	valores[clave] = valor
	_aplicar()
	var archivo := ConfigFile.new()
	for nombre: String in valores:
		archivo.set_value("ajustes", nombre, valores[nombre])
	archivo.save(ruta)


static func suavizado() -> Viewport.MSAA:
	return Viewport.MSAA_DISABLED if valores.graficos_ligeros else Viewport.MSAA_2X


static func _aplicar() -> void:
	Estilo.contrastar(valores.contraste)
	var raiz := (Engine.get_main_loop() as SceneTree).root
	raiz.content_scale_factor = valores.tamano_texto
	raiz.msaa_3d = suavizado()
	AudioServer.set_bus_mute(0, valores.silencio)
	for clave: String in ["musica", "efectos"]:
		var canal := AudioServer.get_bus_index(clave)
		if canal < 0:
			canal = AudioServer.bus_count
			AudioServer.add_bus()
			AudioServer.set_bus_name(canal, clave)
		AudioServer.set_bus_volume_db(canal, linear_to_db(valores[clave]))
	var modo := DisplayServer.WINDOW_MODE_FULLSCREEN if valores.pantalla_completa else DisplayServer.WINDOW_MODE_WINDOWED
	if valores.pantalla_completa != (DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN):
		DisplayServer.window_set_mode(modo)
