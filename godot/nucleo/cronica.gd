class_name Cronica
extends RefCounted
## Resumen final de una partida. Equivale a src/game/chronicle.ts.

const FRASES := {
	"conquista": "Quince mundos juraron tu corona por la fuerza de las armas.",
	"diplomacia": "Una red de alianzas te corono sin una sola orbita en llamas.",
	"ciencia": "El Imperio comprendio antes de conquistar, y eso basto.",
	"economia": "Los peajes sostuvieron la corona; nadie disparo, todos pagaron.",
	"misterio": "Leiste la nota. El Velo dejo de ser un rumor.",
}


static func crear(j: Dictionary) -> Dictionary:
	var titulo := "Cronica en marcha"
	var resumen := "Turno %d. El Imperio aun escribe su propia historia." % j.turno
	if j.victoria:
		titulo = "Cronica de un Emperador"
		resumen = FRASES.get(j.victoriaTipo, resumen)
	elif j.derrota:
		titulo = "Cronica de una Caida"
		resumen = "El Trono se apago. Sin corona, sin temor, sin mapa."
	var hitos := []
	for hito: String in j.logEventos:
		if hito not in hitos:
			hitos.append(hito)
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
			["Tecnologias", j.techs.size()],
		],
		"hitos": hitos.slice(0, 6),
		"logros": Datos.reglas.logros.keys().filter(func(id: String) -> bool: return id in j.logros),
	}
