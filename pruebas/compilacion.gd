extends SceneTree
## Mide cuánto tarda la tarjeta gráfica en preparar cada tipo de objeto la primera vez.
## Hay que lanzarla sin la caché de sombreadores (override.cfg con
## rendering/shader_compiler/shader_cache/enabled=false).
##
##   godot --path . --audio-driver Dummy -s pruebas/compilacion.gd

var _total := 0.0


func _initialize() -> void:
	_probar.call_deferred()


func _probar() -> void:
	Ajustes.ruta = "user://prueba_compilacion.cfg"
	Ajustes.cargar()
	await _medir("ventana vacía", root, func() -> Node: return Node.new())
	var escena := Node3D.new()
	root.add_child(escena)
	var camara := Camera3D.new()
	camara.position.z = 6.0
	escena.add_child(camara)
	await _medir("cámara", escena, func() -> Node: return Node3D.new())
	var luz := OmniLight3D.new()
	luz.position = Vector3(3, 3, 3)
	luz.omni_range = 60.0
	var gris := StandardMaterial3D.new()
	await _medir("plano sin luz", escena, func() -> Node: return Mundo.esfera(1.0, Mundo.plano(Color.RED, 1.0)))
	await _medir("plano transparente", escena, func() -> Node: return Mundo.esfera(1.0, Mundo.plano(Color.RED, 0.5)))
	await _medir("estándar sin luces", escena, func() -> Node: return Mundo.esfera(1.0, gris))
	escena.add_child(luz)
	await _medir("estándar con omni", escena, func() -> Node: return Mundo.esfera(1.0, gris))
	for par: Array in [["mundo", Mundo.SOMBREADOR], ["atmósfera", Mundo.SOMBREADOR_ATMOSFERA], ["aro", Mundo.SOMBREADOR_ANILLO],
			["estrella", SistemaSolar.SOMBREADOR_ESTRELLA], ["corona", SistemaSolar.SOMBREADOR_CORONA]]:
		var material := ShaderMaterial.new()
		material.shader = par[1]
		await _medir(par[0], escena, func() -> Node: return Mundo.esfera(1.0, material))
	await _medir("rocas repetidas", escena, _rocas.bind(gris))
	var fuego := StandardMaterial3D.new()
	fuego.emission_enabled = true
	await _medir("brasas repetidas", escena, _rocas.bind(fuego))
	var otra := luz.duplicate()
	escena.add_child(otra)
	await _medir("brasas con dos luces", escena, _rocas.bind(fuego))
	await _medir("nave", escena, func() -> Node: return Modelos.nave(0, "imperial", "a"))
	await _medir("nave alienígena", escena, func() -> Node: return Modelos.nave(0, "alienigena", "a"))
	await _medir("nombre", escena, func() -> Node:
		var nombre := Label3D.new()
		nombre.text = "Trono"
		return nombre)
	await _medir("sistema entero", root, func() -> Node:
		var vista := SistemaSolar.new()
		vista.mostrar.call_deferred(Generador.sistema_inicial(Rng.new(3)), -1)
		return vista)
	await _medir("astillero", root, func() -> Node:
		var hangar := Hangar.new({"flota": 12, "sold": 90000, "seed": 1})
		hangar.size = Vector2(600, 250)
		return hangar)
	await _medir("túnel del salto", root, func() -> Node:
		var cortina := ColorRect.new()
		cortina.size = Vector2(600, 400)
		cortina.material = ShaderMaterial.new()
		(cortina.material as ShaderMaterial).shader = Juego.SALTO
		return cortina)
	print("Total: %.0f ms" % _total)
	quit()


func _rocas(material: Material) -> Node:
	var rocas := MultiMeshInstance3D.new()
	rocas.multimesh = MultiMesh.new()
	rocas.multimesh.transform_format = MultiMesh.TRANSFORM_3D
	rocas.multimesh.mesh = Mundo.roca(material)
	rocas.multimesh.instance_count = 3
	return rocas


func _medir(nombre: String, padre: Node, crear: Callable) -> void:
	var antes := Time.get_ticks_usec()
	var nodo: Node = crear.call()
	padre.add_child(nodo)
	var creado := Time.get_ticks_usec()
	for i in 3:
		await process_frame
		await RenderingServer.frame_post_draw
	var tardo := (Time.get_ticks_usec() - creado) / 1000.0
	_total += tardo
	print("%-22s crear %5.0f ms · dibujar %6.0f ms" % [nombre, (creado - antes) / 1000.0, tardo])
	nodo.queue_free()
	await process_frame
