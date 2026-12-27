class_name Combatiente
extends Node3D
## Un soldado en la batalla: avanza, dispara, y al final cae, huye o resiste.

signal disparo
signal caida

const VIDA_FOGONAZO := 0.1
const VIDA_RAYO := 0.28
const VELOCIDAD_RAYO := 16.0
const HUIDA := 1.6
## Lo que tarda en encararse el arma dentro de la animación Atacar.
const APUNTADO := 0.22

enum Estado { AVANCE, LUCHA, HUIDA, CAIDO }

## Sentido en el que mira y avanza: 1 hacia la derecha, -1 hacia la izquierda.
var sentido := 1
var origen: Vector3
var puesto: Vector3
## Segundos en que cae o huye; INF si no ocurre.
var cae := INF
var huye := INF
var llegada := 0.0

var _estado := -1
var _cuerpo: Node3D
## Punta del arma, de donde sale el disparo.
var _boca: Node3D
var _fogonazo := MeshInstance3D.new()
var _rayo := MeshInstance3D.new()
var _siguiente_disparo := 0.0
var _aprieta_gatillo := INF
var _ultimo_disparo := -INF
var _inicio_huida: Vector3


func _init(modelo: String, color_disparo: Color) -> void:
	_cuerpo = Modelos.soldado(modelo)
	add_child(_cuerpo)
	_boca = _cuerpo.find_child("Boca")
	var forma := BoxMesh.new()
	forma.size = Vector3(0.7, 0.035, 0.035)
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.albedo_color = color_disparo
	forma.material = material
	_rayo.mesh = forma
	add_child(_rayo)
	var bola := SphereMesh.new()
	bola.radius = 0.07
	bola.height = 0.14
	bola.radial_segments = 10
	bola.rings = 5
	bola.material = material
	_fogonazo.mesh = bola
	add_child(_fogonazo)


func actualizar(tiempo: float) -> void:
	var estado := Estado.LUCHA
	if tiempo >= cae:
		estado = Estado.CAIDO
	elif tiempo >= huye:
		estado = Estado.HUIDA
	elif tiempo < llegada:
		estado = Estado.AVANCE
	if estado != _estado:
		_estado = estado
		_empezar(tiempo)
	match estado:
		Estado.AVANCE:
			position = origen.lerp(puesto, tiempo / llegada)
		Estado.HUIDA:
			position = _inicio_huida.lerp(origen + (origen - puesto), minf(1.0, (tiempo - huye) / HUIDA))
		Estado.LUCHA:
			if tiempo >= _siguiente_disparo:
				_apuntar(tiempo)
			if tiempo >= _aprieta_gatillo:
				_disparar(tiempo)
	var desde_disparo := tiempo - _ultimo_disparo
	_fogonazo.visible = desde_disparo < VIDA_FOGONAZO
	_rayo.visible = desde_disparo < VIDA_RAYO
	_rayo.position = _fogonazo.position + Vector3(sentido * VELOCIDAD_RAYO * minf(desde_disparo, VIDA_RAYO), 0.0, 0.0)


func _empezar(tiempo: float) -> void:
	_cuerpo.rotation.y = PI / 2.0 * sentido
	_aprieta_gatillo = INF
	match _estado:
		Estado.AVANCE:
			Modelos.animar(_cuerpo, "Caminar")
		Estado.LUCHA:
			Modelos.animar(_cuerpo, "Idle")
			_siguiente_disparo = tiempo + randf() * 0.9
		Estado.HUIDA:
			_inicio_huida = position
			_cuerpo.rotation.y += PI
			Modelos.animar(_cuerpo, "Caminar")
		Estado.CAIDO:
			_ultimo_disparo = -INF
			Modelos.animador(_cuerpo).play("Morir", 0.15)
			caida.emit()


func _apuntar(tiempo: float) -> void:
	var reproductor := Modelos.animador(_cuerpo)
	reproductor.stop()
	reproductor.play("Atacar", 0.1)
	reproductor.queue("Idle")
	_aprieta_gatillo = tiempo + APUNTADO
	_siguiente_disparo = tiempo + reproductor.get_animation("Atacar").length + randf_range(0.5, 1.4)


func _disparar(tiempo: float) -> void:
	_aprieta_gatillo = INF
	_ultimo_disparo = tiempo
	_fogonazo.position = to_local(_boca.global_position)
	disparo.emit()
