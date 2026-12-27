class_name PantallaCreditos
extends Ventana


func _construir() -> void:
	encabezar("Créditos", "Versión %s" % ProjectSettings.get_setting("application/config/version"))
	parrafo("Un juego de Ferdrex Games Studios.")
	tarjeta("Naves", func() -> void:
		parrafo("Nueve cascos parten de «3D Spaceships Pack», de mehrasaur.", Estilo.TEXTO, 14)
		nota("Dominio público (CC0), publicado en itch.io."))
	tarjeta("Soldados", func() -> void:
		parrafo("Modelados en Blender con ayuda de Claude.", Estilo.TEXTO, 14))
	tarjeta("Música", func() -> void:
		parrafo("Generada con Gemini, de Google.", Estilo.TEXTO, 14))
	tarjeta("Cinemática", func() -> void:
		parrafo("Creada por Ferdrex Games Studios.", Estilo.TEXTO, 14))
	tarjeta("Tipografía", func() -> void:
		parrafo("Cinzel. Copyright 2020 The Cinzel Project Authors.", Estilo.TEXTO, 14)
		nota("Licencia SIL Open Font 1.1: https://scripts.sil.org/OFL"))
	tarjeta("Motor", func() -> void:
		parrafo("Hecho con Godot Engine.", Estilo.TEXTO, 14)
		# La licencia de Godot pide que este texto acompañe al juego.
		nota(Engine.get_license_text()))
	tarjeta("Componentes de Godot", func() -> void:
		for parte: Dictionary in Engine.get_copyright_info():
			nota("%s: %s" % [parte.name, ", ".join(parte.parts.map(func(p: Dictionary) -> String: return p.license))]))
	boton("Listo", cerrada.emit)
