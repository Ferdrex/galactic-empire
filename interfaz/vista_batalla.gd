class_name VistaBatalla
extends Control
## La batalla en 3D a pantalla completa, con los nombres de los dos bandos.
## Termina sola, con un clic o con una tecla.

signal terminada

const CAMBIO_DE_FRASE := 2.6
const FRASES := [
	"Fuego cruzado en el perímetro.",
	"La línea de asalto avanza metro a metro.",
	"Impactos confirmados en las defensas.",
	"Bajas en ambos bandos.",
	"La superficie tiembla bajo el fuego.",
	"Ninguna de las dos líneas retrocede.",
]
const NIVELES := {
	"primitivo": "Milicia primitiva",
	"industrial": "Defensa industrial",
	"avanzado": "Fuerzas avanzadas",
	"elite": "Guardia de élite",
}

var _batalla: Batalla
var _frase := Estilo.etiqueta("", Estilo.TEXTO, 17)


func _init(partida: Partida, p: Dictionary, defensores: Dictionary) -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_batalla = Batalla.new(p, defensores, partida.ultimo_resultado.fuerzaRatio, str(partida.jugador.seed))
	_batalla.set_anchors_preset(Control.PRESET_FULL_RECT)
	_batalla.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_batalla.terminada.connect(terminada.emit)
	add_child(_batalla)

	var arriba := Estilo.columna(4)
	arriba.add_child(_centrar(Estilo.titulo("Batalla por %s" % p.nombre, Estilo.DORADO, 19 if Movil.activo else 26)))
	var bandos := Estilo.fila(20)
	bandos.add_child(_bando("Flota imperial", "Fuerza %.1f a 1" % partida.ultimo_resultado.fuerzaRatio, HORIZONTAL_ALIGNMENT_LEFT))
	bandos.add_child(_bando(defensores.nombre, NIVELES[PlanBatalla.nivel(defensores)], HORIZONTAL_ALIGNMENT_RIGHT))
	arriba.add_child(bandos)
	_franja(arriba, Control.PRESET_TOP_WIDE)

	var abajo := Estilo.columna(4)
	abajo.add_child(_centrar(_frase))
	abajo.add_child(_centrar(Estilo.etiqueta(Movil.texto("Haz clic o pulsa una tecla para saltar", "Toca la pantalla para saltar"), Estilo.APAGADO, 13)))
	_franja(abajo, Control.PRESET_BOTTOM_WIDE)


func _process(_delta: float) -> void:
	var plan := _batalla.plan
	if plan.huye and _batalla.tiempo >= plan.ruptura:
		_frase.text = "Las defensas se quiebran: el enemigo se retira." if plan.huye == "enemigo" else "La línea imperial cede: retirada."
	elif _batalla.tiempo >= plan.avance:
		_frase.text = FRASES[int((_batalla.tiempo - plan.avance) / CAMBIO_DE_FRASE) % FRASES.size()]
	else:
		_frase.text = "Las tropas descienden."


func _gui_input(evento: InputEvent) -> void:
	accept_event()
	if Ventana.es_clic(evento):
		terminada.emit()


func _bando(nombre: String, detalle: String, lado: HorizontalAlignment) -> Control:
	var columna := Estilo.columna(0)
	columna.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for linea: Label in [Estilo.titulo(nombre, Estilo.TEXTO, 18), Estilo.etiqueta(detalle, Estilo.APAGADO, 14)]:
		linea.horizontal_alignment = lado
		columna.add_child(linea)
	return columna


func _centrar(e: Label) -> Label:
	e.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return e


func _franja(contenido: Control, lugar: Control.LayoutPreset) -> void:
	var panel := PanelContainer.new()
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_theme_stylebox_override("panel", Estilo.caja(Color(Estilo.FONDO, 0.6), Color.TRANSPARENT, 0, 0))
	var margen := Estilo.margen(contenido, 56, 5) if Movil.activo else Estilo.margen(contenido, 32, 14)
	panel.add_child(margen)
	for nodo: Control in [margen, contenido]:
		nodo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(panel)
	panel.set_anchors_and_offsets_preset(lugar)
	if lugar == Control.PRESET_BOTTOM_WIDE:
		panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
