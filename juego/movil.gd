class_name Movil
extends RefCounted
## Lo que cambia en un celular o una tableta: medidas, márgenes y toques.
## En la computadora se prueba con «-- --movil».

const ARGUMENTO := "--movil"
## Una unidad de la interfaz mide lo mismo que un dp de Android: 1/160 de pulgada.
const PUNTOS_POR_PULGADA := 160.0
## Alto de la interfaz en dp. En un celular apaisado suele rondar los 400.
const ALTO_MINIMO := 384.0
const ALTO_MAXIMO := 620.0
const ALTO_CON_TEXTO_GRANDE := 324.0
## Lo mínimo que se acierta con el dedo sin apuntar.
const TOQUE := 48.0
## Lo que puede moverse el dedo sin que un toque cuente como arrastre.
const TOLERANCIA := 14.0
## Alto en píxeles a partir del que la escena 3D se dibuja más pequeña y se amplía.
const ALTO_3D := 720.0
const CUADROS_MAXIMOS := 60

static var activo := OS.has_feature("mobile") or ARGUMENTO in OS.get_cmdline_user_args()
## Para las pruebas: densidad de pantalla fingida, en puntos por pulgada.
static var densidad := 0.0


## Escala que hace que la interfaz tenga el mismo tamaño real en cualquier pantalla.
static func escala(raiz: Window, tamano_texto: float) -> float:
	var pixeles := Vector2(raiz.size)
	if pixeles.x <= 0.0 or pixeles.y <= 0.0:
		return 1.0
	var ppp := densidad if densidad > 0.0 else float(DisplayServer.screen_get_dpi())
	var alto := clampf(pixeles.y * PUNTOS_POR_PULGADA / maxf(ppp, 1.0), ALTO_MINIMO, ALTO_MAXIMO)
	# Con los textos grandes en un celular pequeño, hasta donde la interfaz sigue cabiendo.
	alto = maxf(alto / tamano_texto, ALTO_CON_TEXTO_GRANDE)
	# La proporción que Godot ya aplica por el tamaño de referencia del proyecto.
	var base := Vector2(raiz.content_scale_size)
	return pixeles.y / alto / minf(pixeles.x / base.x, pixeles.y / base.y)


static func escala_3d(raiz: Window) -> float:
	return clampf(ALTO_3D / maxf(raiz.size.y, 1.0), 0.5, 1.0)


## Espacio que hay que dejar a los lados por la cámara o las esquinas, en unidades de la
## interfaz. Es igual en ambos lados porque el celular se puede girar.
static func margen(control: Control) -> float:
	if not activo or not control.is_inside_tree():
		return 0.0
	var ventana := DisplayServer.window_get_size()
	var segura := DisplayServer.get_display_safe_area()
	if ventana.x <= 0 or not OS.has_feature("mobile"):
		return 0.0
	var lado := maxf(segura.position.x, ventana.x - segura.end.x)
	return maxf(lado, 0.0) * control.get_viewport_rect().size.x / ventana.x


## Cambia las palabras del ratón por las del dedo en los textos para el jugador.
static func texto(original: String, tactil: String) -> String:
	return tactil if activo else original


## Deja que un arrastre que empieza sobre este control mueva la lista que lo contiene.
static func dejar_arrastrar(nodo: Node) -> void:
	if not activo:
		return
	if nodo is Control and nodo is not Range and nodo is not LineEdit and nodo.mouse_filter == Control.MOUSE_FILTER_STOP:
		nodo.mouse_filter = Control.MOUSE_FILTER_PASS
