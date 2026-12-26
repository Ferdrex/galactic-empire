class_name Nombres
extends RefCounted
## Nombres de mundos, estrellas y pueblos. Equivale a src/game/names.ts.
## «usados» es un conjunto: las claves son los nombres en minúsculas.

const ANTIGUO := {
	"on": ["v", "th", "s", "l", "n", "m", "r", "k", "t", "h", "y", "z", "sh"],
	"nu": ["ae", "e", "i", "a", "o", "u", "ei", "ia", "au"],
	"co": ["l", "th", "n", "r", "s", "m", "x", ""],
	"raiz": ["lith", "sara", "thes", "vael", "orun", "nym", "ser", "keth", "ael", "mir"],
}
const ALIENIGENA := {
	"on": ["q", "kh", "x", "zh", "v", "t", "k", "n", "r", "g", "z", "tl"],
	"nu": ["e", "a", "u", "o", "y", "ae", "uu"],
	"co": ["l", "n", "r", "k", "th", "x", ""],
}
const TRIBAL := {
	"on": ["t", "n", "m", "l", "s", "k", "v", "r", "h", "w", "y"],
	"nu": ["a", "e", "i", "o", "u", "ai", "oa"],
	"co": ["n", "l", "r", "s", "m", "k", ""],
}
const MILITAR := {
	"on": ["k", "v", "r", "t", "d", "b", "g", "sk", "kr", "th"],
	"nu": ["a", "e", "o", "u", "ae"],
	"co": ["n", "r", "k", "th", "x", "d"],
}
const ROMANOS := ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"]
const DESCRIPTIVOS := {
	"Oceanico": ["Marea", "Abismo", "Atolon", "Deriva", "Sombra Azul"],
	"Desertico": ["Erg", "Sal", "Vidrio", "Ceniza", "Horizonte"],
	"Helado": ["Serac", "Noche Polar", "Crio", "Espejo Blanco", "Fisura"],
	"Volcanico": ["Caldera", "Rift", "Obsidiana", "Brasa", "Columna"],
	"Selvatico": ["Dosel", "Raiz", "Espora", "Canopy", "Verdor"],
	"Gaseoso": ["Ojo", "Banda", "Tormenta", "Corona", "Giro"],
	"Cristalino": ["Prisma", "Geoda", "Resonancia", "Facetas", "Umbral"],
}
const EPITETOS := {
	"Oceanico": ["Mundo de las Mareas", "Cuna de los Nacientes", "Mar Interior"],
	"Desertico": ["Umbral Seco", "Corona de Sal", "Camino de Vidrio"],
	"Helado": ["Velo Blanco", "Noche Larga", "Corazon de Hielo"],
	"Volcanico": ["Yunque de Fuego", "Trono de Magma", "Herida Roja"],
	"Selvatico": ["Jardin Profundo", "Raiz Primera", "Dosel Eterno"],
	"Gaseoso": ["Ojo Eterno", "Tormenta Mayor", "Giro Soberano"],
	"Cristalino": ["Resonancia", "Espejo Primero", "Catedral Viva"],
}

static var _repetidas := RegEx.create_from_string("(.)\\1{2,}")
static var _guiones := RegEx.create_from_string("-{2,}")
static var _apostrofos := RegEx.create_from_string("'{2,}")
static var _espacios := RegEx.create_from_string("\\s+")


static func de_planeta(rng: Rng, usados: Dictionary, tipo: String, super_tipo: String, con_civ: bool, bioma: String, estrella: String, ruina: bool) -> Dictionary:
	var familia := _familia(rng, tipo, super_tipo, con_civ, ruina)
	var catalogo := _unico(usados, _astronomico(rng, estrella))
	var origen_palabra := familia
	if familia in ["astronomical", "scientific"]:
		origen_palabra = rng.elegir(["ancient", "tribal", "alien"])
	var nativo := _unico(usados, _palabra(rng, origen_palabra, tipo, bioma, estrella))
	var epitetos: Array = EPITETOS[tipo]
	var epico := _unico(usados, "%s, %s" % [nativo, epitetos[nativo.length() % epitetos.size()]])
	return {
		"catalogo": catalogo,
		"nativo": nativo,
		"epico": epico,
		"familia": familia,
		"origen": Datos.reglas.origen_por_familia[familia],
	}


static func de_estrella(rng: Rng, usados: Dictionary) -> Dictionary:
	var familia := "astronomical"
	if not rng.suerte(0.4):
		familia = "ancient" if rng.suerte(0.5) else rng.elegir(["colonial", "alien", "scientific"])
	var catalogo := _unico(usados, _astronomico(rng))
	var nombre := ""
	if familia in ["astronomical", "scientific"]:
		nombre = "%s %s" % [catalogo.get_slice("-", 0), rng.elegir(["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Prime"])]
	elif familia == "colonial":
		var raiz := _antigua(rng)
		nombre = "%s %s" % [raiz, rng.elegir(["I", "II", "III", "Reach", "Marca"])]
	else:
		nombre = _palabra(rng, familia)
	return {"nombre": _unico(usados, nombre), "catalogo": catalogo}


static func de_civilizacion(rng: Rng, familia: String, usados: Dictionary) -> String:
	var origen := familia
	if familia in ["scientific", "astronomical"]:
		origen = "alien"
	elif familia == "colonial":
		origen = "ancient"
	var n := _palabra(rng, origen)
	var formas: Array
	match familia:
		"tribal":
			formas = ["Los " + n, "Pueblo " + n, "Nacion " + n]
		"ancient":
			formas = ["Casa " + n, "Los " + n + "i", "Linaje " + n]
		"alien":
			formas = ["Los " + n, n + " Collective", "Enjambre " + n]
		"religious":
			formas = ["Orden de " + n, "Los Cantores de " + n, "Fe " + n]
		"military":
			formas = ["Legion " + n, "Alto Mando " + n, "Falange " + n]
		"commercial":
			formas = ["Liga " + n, "Sindicato " + n, "Casa Mercantil " + n]
		"cyber":
			formas = ["Red " + n, "Nodos " + n, "Sincronia " + n]
		"inherited":
			formas = ["Los que recuerdan a " + n, "Eco-" + n, "Restos de " + n]
		_:
			formas = ["Los " + n, "Alianza " + n, "Pueblo " + n]
	return _unico(usados, rng.elegir(formas))


static func de_cultura(rng: Rng, familia: String) -> String:
	var origen := familia
	if familia == "cyber":
		origen = "alien"
	elif familia == "scientific":
		origen = "ancient"
	var n := _palabra(rng, origen)
	return rng.elegir(["Cultura " + n, n + "a", "Via " + n, "Rito " + n])


## El nombre visible depende de cuánto se ha estudiado el mundo.
static func segun_conocimiento(p: Dictionary, conocimiento: String, xenolinguistica: bool) -> String:
	var completo := "%s — %s" % [p.catalogo, p.nombreNativo]
	match conocimiento:
		"desconocido", "detectado":
			return p.catalogo
		"explorado":
			return completo if xenolinguistica else p.catalogo
		"estudiado":
			return completo if p.nombreNativo and p.nombreNativo != p.catalogo else p.catalogo
	for nombre: String in [p.nombreEpico, p.nombreNativo]:
		if nombre:
			return nombre
	return p.catalogo


static func _familia(rng: Rng, tipo: String, super_tipo: String, con_civ: bool, ruina: bool) -> String:
	if super_tipo:
		return Datos.reglas.familia_super[super_tipo]
	if ruina and rng.suerte(0.6):
		return rng.elegir(["inherited", "astronomical", "scientific"])
	if not con_civ and rng.suerte(0.55):
		return rng.elegir(["astronomical", "scientific", "descriptive", "colonial"])
	if rng.suerte(0.72):
		return rng.elegir(Datos.reglas.familias_por_tipo[tipo])
	return rng.elegir(["ancient", "alien", "tribal", "colonial", "scientific", "descriptive", "religious", "military"])


static func _palabra(rng: Rng, familia: String, tipo := "Oceanico", bioma := "", estrella := "") -> String:
	match familia:
		"alien":
			return _alienigena(rng)
		"tribal":
			return _tribal(rng)
		"military":
			return _militar(rng)
		"scientific":
			return _cientifico(rng)
		"astronomical":
			return _astronomico(rng, estrella)
		"colonial":
			return _colonial(rng)
		"religious":
			return _religioso(rng)
		"commercial":
			return _comercial(rng)
		"cyber":
			return _cibernetico(rng)
		"inherited":
			return _heredado(rng)
		"descriptive":
			return _descriptivo(rng, tipo, bioma)
	return _antigua(rng)


static func _silaba(rng: Rng, on: Array, nu: Array, co: Array, p_on := 0.85, p_co := 0.55) -> String:
	var inicio: String = rng.elegir(on) if rng.siguiente() < p_on else ""
	var nucleo: String = rng.elegir(nu)
	var coda: String = rng.elegir(co) if rng.siguiente() < p_co else ""
	return inicio + nucleo + coda


static func _sin_repetir(texto: String) -> String:
	texto = _repetidas.sub(texto, "$1$1", true)
	texto = _guiones.sub(texto, "-", true)
	return _apostrofos.sub(texto, "'", true)


static func _unico(usados: Dictionary, nombre: String) -> String:
	var base := _espacios.sub(nombre.strip_edges(), " ", true)
	var candidato := base
	var i := 0
	while usados.has(candidato.to_lower()) and i < ROMANOS.size():
		candidato = "%s %s" % [base, ROMANOS[i]]
		i += 1
	if usados.has(candidato.to_lower()):
		candidato = "%s-%d" % [base, usados.size() % 997]
	usados[candidato.to_lower()] = true
	return candidato


static func _antigua(rng: Rng) -> String:
	if rng.suerte(0.35):
		var raiz: String = rng.elegir(ANTIGUO.raiz)
		return Util.mayuscula(_sin_repetir(raiz + _silaba(rng, ANTIGUO.on, ANTIGUO.nu, ANTIGUO.co, 0.7, 0.4)))
	var n := rng.entero(2, 3)
	var s := ""
	for i in n:
		s += _silaba(rng, ANTIGUO.on, ANTIGUO.nu, ANTIGUO.co, 0.9 if i == 0 else 0.55, 0.7 if i == n - 1 else 0.35)
	return Util.mayuscula(_sin_repetir(s))


static func _alienigena(rng: Rng) -> String:
	var a := _silaba(rng, ALIENIGENA.on, ALIENIGENA.nu, ALIENIGENA.co, 0.95, 0.7)
	if rng.suerte(0.45):
		return Util.mayuscula(a) + "'" + Util.mayuscula(_silaba(rng, ALIENIGENA.on, ALIENIGENA.nu, ALIENIGENA.co, 0.9, 0.5))
	if rng.suerte(0.3):
		return Util.mayuscula(a + "-" + _silaba(rng, ALIENIGENA.on, ALIENIGENA.nu, ["n", "k", "r", ""], 0.8, 0.4))
	return Util.mayuscula(_sin_repetir(a + _silaba(rng, ALIENIGENA.on, ALIENIGENA.nu, ALIENIGENA.co, 0.4, 0.6)))


static func _tribal(rng: Rng) -> String:
	var n := rng.entero(2, 3)
	var s := ""
	for i in n:
		s += _silaba(rng, TRIBAL.on, TRIBAL.nu, TRIBAL.co, 0.85, 0.5 if i == n - 1 else 0.3)
	var palabra := Util.mayuscula(_sin_repetir(s))
	if rng.suerte(0.18):
		return palabra + "-" + Util.mayuscula(_silaba(rng, TRIBAL.on, ["ai", "a", "u"], ["n", ""], 0.9, 0.4))
	return palabra


static func _militar(rng: Rng) -> String:
	var primera := _silaba(rng, MILITAR.on, MILITAR.nu, MILITAR.co)
	var raiz := Util.mayuscula(primera + _silaba(rng, MILITAR.on, MILITAR.nu, ["n", "r", "k", ""], 0.4, 0.6))
	var puesto: String = rng.elegir(["Bastion", "Reducto", "Atalaya", "Ciudadela", "Puesto", "Faro"])
	if rng.suerte(0.5):
		return puesto + " " + raiz
	return raiz + " " + rng.elegir(["IX", "IV", "Prime", "Norte", "Alto"])


static func _cientifico(rng: Rng) -> String:
	var a := Rng.LETRAS[rng.entero(0, Rng.LETRAS.length() - 1)]
	var b := Rng.LETRAS[rng.entero(0, Rng.LETRAS.length() - 1)]
	return "%s%s-%d" % [a, b, rng.entero(12, 980)]


static func _astronomico(rng: Rng, estrella := "") -> String:
	var catalogo: String = rng.elegir(["HR", "VX", "IC", "NG", "KSI", "OR"])
	var n := rng.entero(18, 8900)
	var letra: String = rng.elegir(["b", "c", "d", "e", "f"])
	if estrella and rng.suerte(0.4):
		return estrella + " " + letra.to_upper()
	return "%s-%d%s" % [catalogo, n, letra]


static func _antigua_o_tribal(rng: Rng) -> String:
	return _antigua(rng) if rng.suerte(0.5) else _tribal(rng)


static func _colonial(rng: Rng) -> String:
	var n := _antigua_o_tribal(rng)
	return rng.elegir(["Nuevo " + n, n + " Reach", "Puerto " + n, n + " Major", "Colonia " + n, n + " del Sur"])


static func _religioso(rng: Rng) -> String:
	var n := _antigua(rng)
	return rng.elegir(["El Umbral de " + n, "Santuario " + n, "Velo de " + n, "Altar " + n, n + " Sagrada", "Los Cantos de " + n])


static func _comercial(rng: Rng) -> String:
	var n := _tribal(rng) if rng.suerte(0.5) else _antigua(rng)
	return rng.elegir(["Emporio " + n, "Ruta de " + n, "Puerto " + n, n + " Exchange", "Muelle " + n, "Aduana " + n])


static func _cibernetico(rng: Rng) -> String:
	var n := Util.mayuscula(_silaba(rng, ["h", "n", "k", "v", "s", "r"], ["a", "e", "i", "o"], ["x", "n", "l", ""], 0.9, 0.6))
	# Los tres números se sortean siempre, aunque solo se use una forma.
	return rng.elegir([
		"IX-%d" % rng.entero(11, 99),
		"Nodo " + n,
		"Core %s-%d" % [n, rng.entero(2, 9)],
		"%s-%d" % [n.to_upper(), rng.entero(10, 70)],
		"Red " + n,
	])


static func _heredado(rng: Rng) -> String:
	var n := _antigua(rng)
	return rng.elegir([n + " Residual", "Eco de " + n, n + "-que-fue", "Los de " + n, "Memoria " + n])


static func _descriptivo(rng: Rng, tipo: String, bioma: String) -> String:
	var cabeza: String = rng.elegir(DESCRIPTIVOS[tipo])
	var cola := _antigua(rng)
	if bioma:
		cola = rng.elegir([bioma.get_slice(" ", bioma.get_slice_count(" ") - 1), cola])
	return cabeza + (" de " if rng.suerte(0.45) else " ") + Util.mayuscula(cola)
