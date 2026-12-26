extends SceneTree
## Uso: godot --headless --path godot -s res://pruebas/comprobar_base.gd

## Resumen de 100.000 valores por semilla, calculado con src/game/rng.ts.
const REFERENCIA_RNG := {1: 2884541485, 12345: 4283084031, 4294967295: 160715765}

var _fallos := 0


func _initialize() -> void:
	_modelos("res://assets/models/ships", 13, ["Idle", "Thrust"])
	_modelos("res://assets/models/troops", 6, ["Idle"])
	var pistas := _listar("res://assets/audio", ["mp3", "ogg"])
	_exigir(pistas.size() == 8, "8 pistas de audio (hay %d)" % pistas.size())
	for ruta in pistas:
		var pista := load(ruta) as AudioStream
		_exigir(pista != null and pista.get_length() > 1.0, "audio %s" % ruta.get_file())
	_exigir(load(Juego.CINEMATICA) is VideoStream, "cinemática")
	_exigir(load("res://assets/fonts/Cinzel.ttf") is Font, "tipografía")
	for semilla: int in REFERENCIA_RNG:
		var rng := Rng.new(semilla)
		var resumen := 0
		for i in 100000:
			resumen = (resumen * 31 + rng.siguiente_u32()) & 0xFFFFFFFF
		_exigir(resumen == REFERENCIA_RNG[semilla], "aleatorio con semilla %d" % semilla)
	print("Todo correcto" if _fallos == 0 else "%d fallos" % _fallos)
	quit(mini(_fallos, 1))


func _listar(carpeta: String, extensiones: Array[String]) -> Array[String]:
	var rutas: Array[String] = []
	for archivo in ResourceLoader.list_directory(carpeta):
		if archivo.get_extension() in extensiones:
			rutas.append(carpeta.path_join(archivo))
	return rutas


func _modelos(carpeta: String, cantidad: int, animaciones: Array[String]) -> void:
	var rutas := _listar(carpeta, ["glb"])
	_exigir(rutas.size() == cantidad, "%d modelos en %s (hay %d)" % [cantidad, carpeta, rutas.size()])
	for ruta in rutas:
		var escena := load(ruta) as PackedScene
		if escena == null:
			_exigir(false, "modelo %s" % ruta.get_file())
			continue
		var modelo := escena.instantiate()
		var animadores := modelo.find_children("*", "AnimationPlayer", true, false)
		var completo := not animadores.is_empty()
		for nombre in animaciones:
			completo = completo and (animadores[0] as AnimationPlayer).has_animation(nombre)
		_exigir(completo, "modelo %s con animaciones" % ruta.get_file())
		modelo.free()


func _exigir(condicion: bool, que: String) -> void:
	print(("ok     " if condicion else "FALLO  ") + que)
	if not condicion:
		_fallos += 1
