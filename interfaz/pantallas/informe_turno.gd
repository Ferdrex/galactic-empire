class_name PantallaInforme
extends Ventana

const PERDIDAS := ["ataque_exitoso", "rebelion", "expansion_super"]


func _construir() -> void:
	var informe: Dictionary = juego.partida.informe
	var grave: bool = informe.ia.any(func(a: Dictionary) -> bool: return a.tipo in PERDIDAS or a.tipo == "asedio")
	color = Estilo.ROJO if grave else Estilo.CIAN
	encabezar("Informe del turno %d" % informe.turno)
	dato("Tributo", "+%s recursos" % Util.abreviar(informe.ingresos), Estilo.DORADO)
	dato("Gastos", "−%s recursos" % Util.abreviar(informe.gastos), Estilo.ROJO if informe.gastos > informe.ingresos else Estilo.TEXTO)
	for nota_edificio: String in informe.edificios:
		nota(nota_edificio)
	for aviso: Dictionary in informe.ia:
		var tono := Estilo.ROJO if aviso.tipo in PERDIDAS else Estilo.VERDE if aviso.tipo == "ataque_repelido" else Estilo.CIAN
		parrafo(aviso.mensaje, tono)
	if informe.evento:
		parrafo(informe.evento.mensaje, Estilo.DORADO)
	elif not informe.ia:
		parrafo("La galaxia permanece en calma relativa.", Estilo.APAGADO)
	if informe.lealtad:
		nota("Lealtad: " + " · ".join(informe.lealtad), Estilo.ROJO)
	if informe.logros:
		var nombres: Array = informe.logros.map(func(id: String) -> String: return Datos.reglas.logros[id].nombre)
		parrafo("Logros: " + ", ".join(nombres), Estilo.DORADO)
	boton("Entendido", cerrada.emit)
