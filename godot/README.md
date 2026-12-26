# Galactic Empire en Godot

Traslado del juego web (carpeta `src/`) a Godot 4.8. La versión web queda como referencia.

1. Instala [Godot 4.8 estable](https://godotengine.org/download/archive/4.8-stable/).
2. En Godot, elige **Importar** y selecciona `godot/project.godot`.
3. Pulsa F5 para abrir el visor de recursos.

- `assets/`: modelos, audio, tipografía y cinemática
- `nucleo/`: reglas del juego, sin escenas. Se empieza por `partida.gd`
- `datos/`: textos, precios y sucesos que se pueden editar sin tocar el código
- `visor/`: pantalla provisional para revisar los recursos
- `pruebas/`: comprobaciones automáticas

```
godot --headless --path godot --import
godot --headless --path godot -s res://pruebas/comprobar_base.gd
godot --headless --path godot -s res://pruebas/comprobar_reglas.gd
```

`comprobar_reglas.gd` repite partidas grabadas en la versión web y exige el mismo estado tras cada decisión.
Si se cambia una regla o un dato a propósito, la prueba fallará: hay que cambiarlo también en `src/game/` y volver
a grabar con `pruebas/web/grabar.ts`, o dejar de usar la web como referencia.

Los efectos M4A se convirtieron a OGG y la cinemática MP4 a OGV, porque Godot no abre los originales.
