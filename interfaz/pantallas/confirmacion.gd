class_name PantallaConfirmacion
extends Ventana

var _texto: String
var _aviso: String
var _accion: Callable


func _init(dueno: Juego, texto: String, aviso: String, accion: Callable) -> void:
	super(dueno)
	_texto = texto
	_aviso = aviso
	_accion = accion


func _construir() -> void:
	color = Estilo.ROJO
	encabezar(_texto)
	parrafo(_aviso)
	boton("Confirmar", _accion, Estilo.ROJO)
	boton("Cancelar", cerrada.emit, Estilo.APAGADO)
