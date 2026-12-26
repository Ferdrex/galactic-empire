class_name Doctrinas
extends RefCounted
## Doctrinas del trono y crisis.

const ESPERA := 3
const COSTO_INFLUENCIA := 10
const COSTO_RECURSOS := 900
const CRISIS_PROBABILIDAD := 0.05
const CRISIS_AVANCE_MIN := 8
const CRISIS_AVANCE_MAX := 16
const CRISIS_LIMITE := 100


## Multiplicador de la doctrina vigente (1 si no hay).
static func factor(j: Dictionary, clave: String) -> float:
	return Datos.reglas.doctrinas[j.edicto][clave] if j.edicto else 1.0


static func lealtad(j: Dictionary) -> float:
	return Datos.reglas.doctrinas[j.edicto].loyalty if j.edicto else 0.0


## La Cruzada persigue a los pueblos místicos que siguen libres.
static func ofende_a(j: Dictionary, civ: Variant) -> bool:
	return j.edicto == "cruzada" and Civilizaciones.tiene(civ, "mistica")


static func espera_restante(j: Dictionary) -> int:
	return maxi(0, ESPERA - (j.turno - j.edictoTurno)) if j.edicto else 0


## Motivo por el que no se puede promulgar, o "" si se puede.
static func impedimento(j: Dictionary, id: String) -> String:
	if id not in Datos.reglas.doctrinas:
		return "Doctrina desconocida."
	if j.edicto == id:
		return "Ya es la doctrina vigente."
	var espera := espera_restante(j)
	if espera > 0:
		return "La corte necesita %d ciclo%s para otra doctrina." % [espera, "" if espera == 1 else "s"]
	if j.edicto and j.influencia < COSTO_INFLUENCIA and j.rec < COSTO_RECURSOS:
		return "Hace falta 10 influencia o 900 recursos para cambiar la doctrina."
	return ""


static func costo(j: Dictionary) -> String:
	if not j.edicto:
		return "sin costo"
	return "%d influencia" % COSTO_INFLUENCIA if j.influencia >= COSTO_INFLUENCIA else "%d recursos" % COSTO_RECURSOS


static func promulgar(j: Dictionary, id: String) -> void:
	if j.edicto:
		if j.influencia >= COSTO_INFLUENCIA:
			j.influencia -= COSTO_INFLUENCIA
		else:
			j.rec = maxi(0, j.rec - COSTO_RECURSOS)
	j.edicto = id
	j.edictoTurno = j.turno


## Avanza la crisis un turno, o puede iniciar una. Devuelve un aviso o null.
static func avanzar_crisis(j: Dictionary, sistemas: Array, rng: Rng) -> Variant:
	if not j.crisis:
		if rng.suerte(CRISIS_PROBABILIDAD * factor(j, "pirates")):
			return _iniciar(j, "armada", "Armada corsaria", "Una armada corsaria se organiza en el borde. Las rutas ya lo sienten.")
		if rng.suerte(CRISIS_PROBABILIDAD * factor(j, "ia")):
			return _iniciar(j, "cisma", "Cisma de fe", "Predicadores discuten la legitimidad del Trono. Un cisma se abre.")
		return null

	var crisis: Dictionary = j.crisis
	crisis.intensidad = minf(CRISIS_LIMITE, crisis.intensidad + CRISIS_AVANCE_MIN + rng.siguiente() * (CRISIS_AVANCE_MAX - CRISIS_AVANCE_MIN))
	var escala: float = crisis.intensidad / 100.0
	if crisis.id == "armada":
		j.rec = maxi(0, j.rec - floori(200 + escala * 900))
	else:
		j.rep = maxi(0, j.rep - floori(1 + escala * 5))
		var debil: Variant = _menos_leal(sistemas)
		if debil:
			debil.lealtad = maxf(0, debil.lealtad - floori(1 + escala * 4))
	if crisis.intensidad < CRISIS_LIMITE:
		return null
	j.crisis = null
	if crisis.id == "armada":
		var perdidas := maxi(1, floori(j.flota * 0.08))
		j.flota = maxi(1, j.flota - perdidas)
		return _aviso(j, "La Armada corsaria golpea a fondo antes de dispersarse: pierdes %d naves." % perdidas)
	j.rep = maxi(0, j.rep - 6)
	return _aviso(j, "El Cisma se resuelve. La corte queda marcada, pero entera.")


static func _iniciar(j: Dictionary, id: String, nombre: String, mensaje: String) -> Dictionary:
	j.crisis = {"id": id, "nombre": nombre, "intensidad": CRISIS_AVANCE_MIN, "turnoInicio": j.turno}
	return _aviso(j, mensaje)


static func _aviso(j: Dictionary, mensaje: String) -> Dictionary:
	return {"tipo": "crisis", "mensaje": mensaje, "turno": j.turno}


static func _menos_leal(sistemas: Array) -> Variant:
	var debil: Variant = null
	for p: Dictionary in Imperio.planetas(sistemas):
		if Imperio.es_propio(p) and not p.esCapital and (debil == null or p.lealtad < debil.lealtad):
			debil = p
	return debil
