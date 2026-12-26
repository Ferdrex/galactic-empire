class_name Cronica
extends RefCounted
## Resumen final de una partida.

const FRASES := {
	"conquista": "Los mundos juraron tu corona por la fuerza de las armas.",
	"diplomacia": "Una red de alianzas te coronó sin una sola órbita en llamas.",
	"ciencia": "El Imperio comprendió antes de conquistar, y eso bastó.",
	"economia": "Los peajes sostuvieron la corona; nadie disparo, todos pagaron.",
	"misterio": "Leíste la nota. El Velo dejó de ser un rumor.",
}


static func crear(j: Dictionary) -> Dictionary:
	var titulo := "Crónica en marcha"
	var resumen := "Turno %d. El Imperio aún escribe su propia historia." % j.turno
	if j.victoria:
		titulo = "Crónica de un Emperador"
		resumen = FRASES.get(j.victoriaTipo, resumen)
	elif j.derrota:
		titulo = "Crónica de una Caída"
		resumen = "El Trono se apagó. Sin corona, sin temor, sin mapa."
	return {
		"titulo": titulo,
		"resumen": resumen,
		"cifras": [
			["Turno", j.turno],
			["Mundos", Imperio.total_mundos(j)],
			["Poder", Imperio.poder(j)],
			["Aliados", j.aliados.size()],
			["Anexados", j.anexados.size()],
			["Invasiones", j.invasiones.size()],
			["Mundos destruidos", j.destruidos],
			["Tecnologías", j.techs.size()],
		],
		"hitos": _hitos(j),
		"logros": Datos.reglas.logros.keys().filter(func(id: String) -> bool: return id in j.logros),
	}


## La crónica como texto, para copiarla.
static func como_texto(j: Dictionary) -> String:
	var cronica := crear(j)
	var lineas := ["%s — Universo %s" % [cronica.titulo, j.seedLabel], cronica.resumen, ""]
	for cifra: Array in cronica.cifras:
		lineas.append("%s: %s" % [cifra[0], Util.abreviar(cifra[1])])
	lineas.append_array(["", "Momentos del reinado:"])
	lineas.append_array(cronica.hitos.map(func(hito: String) -> String: return "- " + hito))
	if cronica.logros:
		lineas.append_array(["", "Logros:"])
		lineas.append_array(cronica.logros.map(func(id: String) -> String:
			return "- %s: %s" % [Datos.reglas.logros[id].nombre, Datos.reglas.logros[id].desc]))
	return "\n".join(lineas)


## Los momentos memorables, del primero al último. Las partidas anteriores a la
## crónica no los guardaban: para ellas se usan los últimos sucesos.
static func _hitos(j: Dictionary) -> Array:
	if j.get("hitos"):
		return j.hitos.map(func(h: Dictionary) -> String: return "Turno %d. %s" % [h.turno, h.texto])
	var ultimos := []
	for suceso: String in j.logEventos:
		if suceso not in ultimos and ultimos.size() < 6:
			ultimos.push_front(suceso)
	return ultimos
