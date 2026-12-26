# Galactic Empire

Juego de estrategia por turnos para computadora, hecho con Godot 4.8. Diriges un imperio desde el Trono de Nebulae:
exploras sistemas, tratas con otros pueblos y buscas una de las cinco victorias.

## Jugar

1. Instala [Godot 4.8 estable](https://godotengine.org/download/archive/4.8-stable/).
2. En Godot, elige **Importar** y selecciona `project.godot`.
3. Pulsa F5.

Atajos: E explorar, T avanzar turno, M mapa, B astillero, C ciencia, I imperio, 1 a 9 elegir mundo, Esc cerrar o
pausar, F11 pantalla completa. Tab, las flechas e Intro manejan los botones.

En **Opciones** se puede agrandar el texto, subir el contraste y quitar destellos y sacudidas.

## Estructura

- `juego/`: escena principal; une las reglas, la vista 3D y las pantallas. También sonido y ajustes
- `interfaz/`: menú, barra, tutorial, emblemas y una pantalla por archivo en `interfaz/pantallas/`
- `mundo3d/`: sistema solar, naves y soldados (`modelos.gd`), batalla, hangar y sombreadores
- `nucleo/`: reglas del juego, sin escenas. Se empieza por `partida.gd`
- `datos/`: textos, precios, colores y sucesos que se pueden editar sin tocar el código
- `assets/`: modelos, audio, tipografía y cinemática
- `herramientas/sonidos.py`: genera los sonidos de botones y avisos
- `pruebas/`: comprobaciones automáticas
- `originales/`: imágenes y un modelo de la primera versión que el juego todavía no usa; Godot no las importa

Las pantallas piden órdenes a `Juego` y muestran el resultado. Solo `nucleo/` cambia el estado de la partida.

## Pruebas

```
godot --headless --path . --import
godot --headless --path . -s pruebas/comprobar_base.gd
godot --headless --path . -s pruebas/comprobar_reglas.gd
godot --headless --path . -s pruebas/comprobar_interfaz.gd
```

`comprobar_reglas.gd` juega partidas enteras y comprueba que las cinco victorias son posibles, que duran lo previsto y
que no vuelven los errores ya corregidos.

`comprobar_base.gd` revisa los archivos y que los textos lleven sus tildes.

`comprobar_interfaz.gd` sigue el tutorial, gana una partida pulsando los botones y después pulsa al azar por todas las pantallas.

## Equilibrio

Los precios, los requisitos de cada victoria y el resto de cifras están en `datos/reglas.json`. Tras cambiarlos, esta
orden juega 20 partidas por dificultad y estilo, y resume quién gana, cuándo y cómo:

```
godot --headless --path . -s pruebas/equilibrio.gd -- 20 100
```

## Versión web original

El juego empezó como una página web. Su código ya no está aquí, pero sigue en el historial:
`git checkout 0f7eee6` lo recupera entero.
