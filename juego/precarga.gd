class_name Precarga
extends Control
## Pantalla de carga: dibuja una vez, tapado, cada tipo de objeto del juego. Así la
## tarjeta gráfica lo prepara aquí y no detiene la partida. La primera vez puede tardar
## unos segundos por paso; después queda guardado y es casi inmediato.

signal terminada

const AVISO_LARGO := 1500
const FACCIONES := ["imperial", "alienigena", "pirata", "corporativo", "civil", "rebelde"]
const VARIANTES := 5

var _vista: SistemaSolar
var _barra := ProgressBar.new()
var _nota := Estilo.etiqueta("", Estilo.APAGADO, 14)


func _init(vista: SistemaSolar) -> void:
	_vista = vista
	set_anchors_preset(Control.PRESET_FULL_RECT)
	var fondo := ColorRect.new()
	fondo.color = Estilo.FONDO
	fondo.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(fondo)
	var centro := CenterContainer.new()
	centro.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(centro)
	var columna := Estilo.columna(14)
	columna.custom_minimum_size.x = 420
	var titulo := Estilo.titulo(ProjectSettings.get_setting("application/config/name"), Estilo.DORADO, 34)
	titulo.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	columna.add_child(titulo)
	_barra.show_percentage = false
	_barra.custom_minimum_size.y = 6
	_barra.add_theme_stylebox_override("background", Estilo.caja(Estilo.BORDE, Estilo.BORDE, 3, 0))
	_barra.add_theme_stylebox_override("fill", Estilo.caja(Estilo.DORADO, Estilo.DORADO, 3, 0))
	columna.add_child(_barra)
	_nota.text = "Preparando el universo"
	_nota.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	columna.add_child(_nota)
	centro.add_child(columna)


func empezar() -> void:
	var antes := Time.get_ticks_msec()
	var sistema := Generador.sistema_inicial(Rng.new(1))
	var pasos: Array[Callable] = [_planos, _mundo, _estrella, _rocas, _nave]
	for faccion: String in FACCIONES:
		pasos.append(_cargar_naves.bind(faccion))
	pasos.append_array([
		func() -> Node:
			_vista.mostrar(sistema, 1)
			_vista.show()
			return null,
		func() -> Node: return _vista.destruir(1, Explosion.GRIETAS),
		_hangar,
		_batalla.bind(sistema.planetas[1]),
		_salto,
	])
	# Primero, solo esta pantalla: que se vea algo antes del primer paso lento.
	get_viewport().disable_3d = true
	await _dibujar()
	get_viewport().disable_3d = false
	await _dibujar()
	for i in pasos.size():
		var nodo: Node = pasos[i].call()
		await _dibujar()
		if nodo:
			nodo.queue_free()
		_barra.value = 100.0 * (i + 1) / pasos.size()
		if Time.get_ticks_msec() - antes > AVISO_LARGO:
			_nota.text = "Preparando los gráficos. La primera vez puede tardar cerca de un minuto."
	print("Carga: %d ms" % (Time.get_ticks_msec() - antes))
	terminada.emit()
	queue_free()


func _dibujar() -> void:
	for i in 2:
		await get_tree().process_frame
		await RenderingServer.frame_post_draw


## Pone unos nodos delante de la cámara del sistema.
func _delante(nodos: Array[Node]) -> Node3D:
	var grupo := Node3D.new()
	for nodo in nodos:
		grupo.add_child(nodo)
	_vista.add_child(grupo)
	_vista.enfocar_para_cargar(grupo)
	return grupo


func _esfera(sombreador: Shader) -> MeshInstance3D:
	var material := ShaderMaterial.new()
	material.shader = sombreador
	return Mundo.esfera(1.0, material)


func _planos() -> Node:
	return _delante([Mundo.anillo(0.5, 1.0, Color.WHITE, 1.0), Mundo.anillo(0.5, 1.0, Color.WHITE, 0.5)])


func _mundo() -> Node:
	return _delante([_esfera(Mundo.SOMBREADOR), _esfera(Mundo.SOMBREADOR_ATMOSFERA), _esfera(Mundo.SOMBREADOR_ANILLO)])


func _estrella() -> Node:
	return _delante([_esfera(SistemaSolar.SOMBREADOR_ESTRELLA), _esfera(SistemaSolar.SOMBREADOR_CORONA)])


## Las rocas se dibujan repetidas, que para la tarjeta gráfica es otra variante.
func _rocas() -> Node:
	var rocas := MultiMeshInstance3D.new()
	rocas.multimesh = MultiMesh.new()
	rocas.multimesh.transform_format = MultiMesh.TRANSFORM_3D
	rocas.multimesh.mesh = Mundo.roca(Iluminacion.de_sistema().material(StandardMaterial3D.new()))
	rocas.multimesh.instance_count = 1
	rocas.multimesh.set_instance_transform(0, Transform3D.IDENTITY)
	return _delante([rocas])


func _nave() -> Node:
	var nave := Modelos.nave(0, "imperial", "")
	Iluminacion.de_sistema().aplicar(nave)
	return _delante([nave])


## Las naves se quedan en memoria: abrirlas en plena partida también la detenía.
func _cargar_naves(faccion: String) -> Node:
	for i in VARIANTES:
		Modelos.nave(i, faccion, "").free()
	return null


func _hangar() -> Node:
	return _debajo(Hangar.new({"flota": 3, "sold": 20000, "seed": 1}))


func _batalla(p: Dictionary) -> Node:
	return _debajo(Batalla.new(p, {"tech": 1, "militarismo": 10, "rasgos": [], "id": "carga"}, 2.0, "carga"))


func _salto() -> Node:
	var tunel := ColorRect.new()
	tunel.material = ShaderMaterial.new()
	(tunel.material as ShaderMaterial).shader = Juego.SALTO
	return _debajo(tunel)


## Lo que se dibuja en 2D queda detrás de esta pantalla, pero se dibuja.
func _debajo(control: Control) -> Control:
	control.size = Vector2(320, 200)
	add_child(control)
	move_child(control, 0)
	return control
