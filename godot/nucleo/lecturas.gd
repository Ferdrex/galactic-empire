class_name Lecturas
extends RefCounted
## Frases que explican los datos de un mundo. Equivale a src/game/interpret.ts.
## Los textos están en datos/lecturas.json.


## Texto del primer tramo que alcanza el valor.
static func tramo(tabla: String, valor: float) -> String:
	for opcion: Array in Datos.lecturas[tabla]:
		if valor >= opcion[0]:
			return opcion[1]
	return ""


static func importancia(p: Dictionary) -> String:
	if p.esCapital:
		return "Corona del Imperio. Si cae, todo lo demas es rumor."
	if p.superTipo:
		return Datos.lecturas.importancia_super[p.superTipo]
	if p.dna.rareza >= 70:
		return "Mundo raro: su rareza no es cosmética, cambia eventos y botin."
	if p.dna.valorEstrategico >= 75:
		return "Posicion o riqueza que altera el tablero del sistema."
	if Civilizaciones.tiene(p.civ, "comerciante") and p.dna.riqueza >= 60:
		return "Posible centro comercial si se pacta, no si se saquea."
	if p.dna.potencialCientifico >= 70:
		return "Laboratorio natural. La ciencia cambia la partida aqui."
	if p.dna.potencialColonial >= 75:
		return "Frontera fertil: colonizarlo vale la inversion."
	if p.dna.peligrosidad >= 70:
		return "Peligroso. La ocupacion sangra lealtad y naves."
	return "Un mundo mas... hasta que deje de serlo."


static func lealtad(p: Dictionary) -> String:
	return Datos.lecturas.disturbios[p.unrest][1] if p.unrest else tramo("lealtad", p.lealtad)


static func deseos(civ: Dictionary) -> String:
	for rasgo: String in Datos.lecturas.deseos:
		if rasgo in civ.rasgos:
			return Datos.lecturas.deseos[rasgo]
	return "Quieren no ser una estadistica."


## Lo que se lee bajo el nombre de un mundo en las listas.
static func resumen(p: Dictionary) -> String:
	if p.esCapital:
		return "Capital"
	if not Planetas.conoce(p, "explorado"):
		return Util.mayuscula(p.conocimiento)
	if p.superTipo:
		return Datos.textos.supermundos[p.superTipo].capitalize()
	return Util.mayuscula(p.estado) if p.estado else p.tipo


static func nombre_sistema(s: Dictionary) -> String:
	return s.nombre if Planetas.conoce(s, "explorado") else s.catalogo
