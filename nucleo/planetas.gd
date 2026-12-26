class_name Planetas
extends RefCounted
## Física, recursos y rareza de los mundos.

const CONOCIMIENTO := ["desconocido", "detectado", "explorado", "estudiado", "conocido"]
const TEMPERATURA_ESTRELLA := {
	"Enana Amarilla": 0,
	"Gigante Roja": 28,
	"Enana Blanca": -18,
	"Pulsar": -40,
	"Supergigante Azul": 12,
}
const TIPOS_INTERIORES := [["Volcanico", 3.2], ["Desertico", 2.6], ["Cristalino", 0.6], ["Helado", 0.3], ["Oceanico", 0.8]]
const TIPOS_MEDIOS := [["Oceanico", 3.1], ["Selvatico", 2.4], ["Desertico", 1.6], ["Cristalino", 0.7], ["Helado", 0.6], ["Volcanico", 0.4]]
const TIPOS_EXTERIORES := [["Helado", 3.2], ["Gaseoso", 2.8], ["Cristalino", 0.8], ["Oceanico", 0.6], ["Desertico", 0.4]]


static func elegir_tipo(rng: Rng, orbita: int, estrella: String) -> String:
	if estrella == "Gigante Roja":
		return rng.elegir(["Volcanico", "Desertico", "Helado", "Gaseoso"])
	if estrella == "Pulsar":
		return rng.elegir(["Cristalino", "Helado", "Gaseoso", "Desertico"])
	var tabla := TIPOS_INTERIORES if orbita <= 1 else TIPOS_MEDIOS if orbita <= 3 else TIPOS_EXTERIORES
	return rng.elegir_con_peso(tabla, tabla[0][0])


static func generar_adn(rng: Rng, tipo: String) -> Dictionary:
	var f: Dictionary = Datos.reglas.fisica[tipo]
	var t := rng.siguiente()
	var rareza := Util.acotar_entero(f.rareza * 100 + rng.rango(-8, 18), 1, 100)
	if tipo == "Cristalino":
		rareza = maxi(rareza, 28)
	var hab := Util.acotar_entero(_entre(f.hab, rng), 0, 100)
	var riqueza := Util.acotar_entero(_entre(f.riqueza, rng), 5, 100)
	var peligro := Util.acotar_entero(_entre(f.peligro, rng), 0, 100)
	var estabilidad := Util.acotar_entero(100 - peligro * 0.55 + rng.rango(-10, 10), 5, 100)
	var colonial := Util.acotar_entero(_entre(f.colonial, rng) * (hab / 80.0), 0, 100)
	var cientifico := Util.acotar_entero(_entre(f.ciencia, rng) + (12 if tipo == "Cristalino" else 0), 0, 100)
	var estrategico := Util.acotar_entero(riqueza * 0.45 + (100 - peligro) * 0.2 + t * 20, 5, 100)
	var calidad := Util.acotar_entero(hab * 0.6 + (100 - peligro) * 0.25 + rng.rango(-8, 8), 0, 100)
	return {
		"habitabilidad": hab,
		"riqueza": riqueza,
		"peligrosidad": peligro,
		"rareza": rareza,
		"estabilidad": estabilidad,
		"potencialColonial": colonial,
		"potencialCientifico": cientifico,
		"valorEstrategico": estrategico,
		"tendenciaCultural": rng.elegir(["cientifica", "militarista", "comerciante", "mistica", "pacifista", "nomada", "cibernetica"]),
		"calidadVida": calidad,
	}


static func generar_fisica(rng: Rng, tipo: String, orbita: int, estrella: String, super_tipo: String) -> Dictionary:
	var f: Dictionary = Datos.reglas.fisica[tipo]
	var radio := Util.redondear(_entre(f.radio, rng))
	if super_tipo and tipo != "Gaseoso":
		radio = maxi(radio, 9000)
	var densidad := 0.0
	match tipo:
		"Gaseoso":
			densidad = rng.rango(0.12, 0.35)
		"Cristalino":
			densidad = rng.rango(0.9, 1.6)
		_:
			densidad = rng.rango(0.7, 1.3)
	var gravedad := Util.redondear(densidad * (radio / 6371.0) * 100) / 100.0
	gravedad = maxf(f.grav[0], minf(f.grav[1] + (0.4 if super_tipo else 0.0), gravedad))
	var ajuste_orbita := (3 - orbita) * 14
	var temperatura := Util.redondear(_entre(f.temp, rng) + TEMPERATURA_ESTRELLA.get(estrella, 0) + ajuste_orbita * 0.35)
	temperatura = maxi(f.temp[0] - 15, mini(f.temp[1] + 20, temperatura))
	var lunas := rng.entero(f.lunas[0], f.lunas[1])
	return {
		"radio": radio,
		"grav": gravedad,
		"temp": temperatura,
		"lunas": maxi(lunas, 3) if tipo == "Gaseoso" else lunas,
		"atmosfera": rng.elegir(Datos.reglas.atmosferas[tipo]),
	}


static func generar_recursos(rng: Rng, tipo: String, adn: Dictionary, super_tipo: String) -> Dictionary:
	var tabla: Dictionary = Datos.reglas.recursos_por_tipo[tipo]
	var primario: String = rng.elegir(tabla.primario)
	var secundario: String = rng.elegir(tabla.secundario)
	if secundario == primario:
		var distintos: Array = tabla.secundario.filter(func(r: String) -> bool: return r != primario)
		secundario = distintos[0] if distintos else rng.elegir(tabla.secundario)
	var extra := 1 if adn.riqueza > 70 else 0
	var recursos := {
		"primario": _veta(primario, Util.acotar_entero(2 + adn.riqueza / 28.0 + extra + rng.siguiente() * 1.2, 1, 5), true),
		"secundario": _veta(secundario, Util.acotar_entero(1 + adn.riqueza / 40.0 + rng.siguiente(), 1, 4), true),
		"oculto": null,
	}
	if rng.suerte(0.28 + adn.rareza / 250.0 + (0.35 if super_tipo else 0.0)):
		var id: String = "artefactos" if super_tipo in ["antiguo", "tumba"] else rng.elegir(tabla.oculto)
		recursos.oculto = _veta(id, Util.acotar_entero(2 + adn.rareza / 30.0, 2, 5), false)
	return {"recursos": recursos, "sabor": rng.elegir(Datos.textos.sabor_recursos[primario])}


static func probabilidad_super(turno: int, dificultad: String, rareza: int) -> float:
	var base := 0.055 if dificultad == "tirano" else 0.03 if dificultad == "pacifista" else 0.042
	return minf(0.14, base + turno * 0.003 + rareza / 900.0)


static func elegir_super(rng: Rng, tipo: String, adn: Dictionary) -> String:
	return rng.elegir_con_peso([
		["fortaleza", 3 if tipo in ["Volcanico", "Desertico"] else 1],
		["mente", 3 if tipo in ["Cristalino", "Oceanico"] else 1],
		["fabrica", 3 if tipo in ["Volcanico", "Gaseoso"] else 1.2],
		["sagrado", 2.4 if tipo in ["Selvatico", "Cristalino", "Oceanico"] else 1],
		["antiguo", 3.2 if tipo in ["Cristalino", "Helado"] else 1.1],
		["nexo", 2.2 if tipo in ["Gaseoso", "Desertico"] else 1],
		["tumba", 2.6 if tipo in ["Helado", "Desertico"] or adn.habitabilidad < 20 else 0.8],
	], "antiguo")


## Probabilidades de que haya vida y de que esa vida sea una civilización.
static func probabilidad_vida(tipo: String, adn: Dictionary, atmosfera: String, super_tipo: String) -> Dictionary:
	if super_tipo == "tumba":
		return {"vida": 0.05, "civ": 0.0}
	if super_tipo == "antiguo":
		return {"vida": 0.95, "civ": 1.0}
	if super_tipo:
		return {"vida": 0.95, "civ": 0.92}
	var f: Dictionary = Datos.reglas.fisica[tipo]
	var vida: float = f.vida * (0.45 + adn.habitabilidad / 140.0)
	if atmosfera in ["respirable", "densa"]:
		vida += 0.12
	if atmosfera in ["ninguna", "corrosiva"]:
		vida -= 0.25
	var civ: float = f.civGivenLife * (0.5 + adn.calidadVida / 160.0)
	return {"vida": clampf(vida, 0.02, 0.95), "civ": clampf(civ, 0.08, 0.9)}


## Cada mundo del imperio encarece la siguiente colonia.
static func costo_colonia(p: Dictionary, j: Dictionary) -> Dictionary:
	var base: Array = {
		"Gaseoso": [1800, 480],
		"Volcanico": [1250, 340],
		"Helado": [1100, 300],
		"Cristalino": [1400, 280],
	}.get(p.tipo, [800, 200])
	var factor := 1.25 if p.dna.potencialColonial < 30 else 0.85 if p.dna.potencialColonial > 70 else 1.0
	factor *= 1.0 + (Imperio.total_mundos(j) - 1) * Datos.reglas.equilibrio.encarecimiento_colonia
	return {"rec": Util.redondear(base[0] * factor), "sold": Util.redondear(base[1] * factor)}


static func ranuras(p: Dictionary) -> int:
	if p.radio < 20000:
		return 3
	if p.radio < 50000:
		return 5
	return 7 if p.radio < 70000 else 10


static func conoce(p: Dictionary, nivel: String) -> bool:
	return CONOCIMIENTO.find(p.conocimiento) >= CONOCIMIENTO.find(nivel)


## Sube el conocimiento de un mundo (nunca lo baja) y actualiza su nombre visible.
static func revelar(p: Dictionary, nivel: String, xenolinguistica: bool) -> void:
	if not conoce(p, nivel):
		p.conocimiento = nivel
	p.nombre = Nombres.segun_conocimiento(p, p.conocimiento, xenolinguistica)


static func _entre(limites: Array, rng: Rng) -> float:
	return limites[0] + (limites[1] - limites[0]) * rng.siguiente()


static func _veta(id: String, riqueza: int, revelado: bool) -> Dictionary:
	return {"id": id, "riqueza": riqueza, "revelado": revelado}
