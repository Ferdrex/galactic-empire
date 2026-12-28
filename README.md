# Trono de Nebulae

Juego de estrategia por turnos para computadora y celulares Android, hecho con Godot 4.8. Diriges un imperio desde el Trono de Nebulae:
exploras sistemas, tratas con otros pueblos y buscas una de las cinco victorias.

## Jugar

1. Instala [Godot 4.8 estable](https://godotengine.org/download/archive/4.8-stable/).
2. En Godot, elige **Importar** y selecciona `project.godot`.
3. Pulsa F5.

Atajos: E explorar, T avanzar turno, M mapa, B astillero, C ciencia, I imperio, 1 a 9 elegir mundo, Esc cerrar o
pausar, F11 pantalla completa. Tab, las flechas e Intro manejan los botones.

En el celular se juega apaisado: un toque elige, arrastrar gira la vista, dos dedos la acercan y el botón Atrás cierra o
pausa. Lo que cambia respecto a la computadora parte de `juego/movil.gd`. Para verlo en la computadora:
`godot --path . --resolution 1200x540 -- --movil`.

En **Opciones** se puede agrandar el texto, subir el contraste y quitar destellos y sacudidas.

## Estructura

- `juego/`: escena principal; une las reglas, la vista 3D y las pantallas. También sonido y ajustes
- `interfaz/`: menú, barra, tutorial, emblemas y una pantalla por archivo en `interfaz/pantallas/`
- `mundo3d/`: sistema solar, naves y soldados (`modelos.gd`), batalla, hangar y sombreadores
- `nucleo/`: reglas del juego, sin escenas. Se empieza por `partida.gd`
- `datos/`: textos, precios, colores y sucesos que se pueden editar sin tocar el código
- `assets/`: modelos, audio, tipografía y cinemática
- `herramientas/sonidos.py`: genera los sonidos de botones y avisos
- `herramientas/texturas.py`: genera el ruido y la nebulosa que leen los sombreadores
- `herramientas/modelos/`: modela, texturiza y anima las naves y los soldados con Blender
- `pruebas/`: comprobaciones automáticas
- `originales/`: imágenes de la primera versión que el juego no usa; Godot no las importa

Las pantallas piden órdenes a `Juego` y muestran el resultado. Solo `nucleo/` cambia el estado de la partida.

## Pruebas

```
godot --headless --path . --import
godot --headless --path . -s pruebas/comprobar_base.gd
godot --headless --path . -s pruebas/comprobar_reglas.gd
godot --headless --path . -s pruebas/comprobar_interfaz.gd
godot --headless --path . -s pruebas/comprobar_movil.gd
```

`comprobar_reglas.gd` juega partidas enteras y comprueba que las cinco victorias son posibles, que duran lo previsto y
que no vuelven los errores ya corregidos.

`comprobar_movil.gd` abre todas las pantallas en tamaño de celular y tableta, mide los botones y simula toques, arrastres,
dos dedos y el botón Atrás.

Para buscar cierres y parones hay otras tres. `mono.gd` pulsa botones y teclas al azar sin esperar a nada. `resistencia.gd`
destruye mundos y ve batallas con el dibujo encendido. `compilacion.gd` mide cuánto tarda la tarjeta gráfica en preparar
cada efecto: los materiales con luces de Godot tardan demasiado en gráficas integradas, así que la luz la pone
`mundo3d/iluminacion.gd` y todo lo que se dibuja pasa antes por `juego/precarga.gd`.

`comprobar_base.gd` revisa los archivos y que los textos lleven sus tildes.

`comprobar_interfaz.gd` sigue el tutorial, gana una partida pulsando los botones y después pulsa al azar por todas las pantallas.

## Crear los ejecutables

Con las plantillas de exportación de Godot 4.8 instaladas (**Editor > Administrar plantillas de exportación**):

```
herramientas/exportar.sh ruta/a/godot
```

Deja en `export/` los archivos para Windows, Linux y Mac. La versión se cambia en `project.godot` y en
`export_presets.cfg`. En cada petición de cambios, GitHub pasa las pruebas, crea los tres y abre los de Windows y Mac.

Los ejecutables no llevan firma de pago, así que Windows y Mac avisan la primera vez que se abren.

### Android

```
herramientas/exportar_android.sh ruta/a/godot
```

Además de las plantillas, Godot 4.8 pide en **Editor > Configuración del editor > Exportar > Android** las rutas de Java y
del SDK de Android, y las variables de entorno que explica el propio guion para la firma. En `export_presets.cfg`, `version/code`
tiene que subir en cada APK nueva.

## Modelos 3D

Naves y soldados salen de guiones de Blender, así que se cambian editando sus medidas o colores y volviendo a crearlos:

```
pip install bpy==5.3.1 numpy pillow
python3 herramientas/modelos/naves.py imperial_acorazado
python3 herramientas/modelos/soldados.py imperio
```

Sin nombre los crean todos. Con `--vista carpeta` guardan imágenes de control en vez de tocar `assets/models/`. Los
colores de las naves están en `datos/colores.json`; los de los soldados, en `soldados.py`.

## Licencias

- Las naves y los soldados se modelaron en Blender con ayuda de Claude (`herramientas/modelos/`)
- La música se generó con Gemini, de Google
- Cinzel, de The Cinzel Project Authors (SIL Open Font 1.1)
- Godot Engine (MIT). El juego muestra su licencia en **Créditos**

## Equilibrio

Los precios, los requisitos de cada victoria y el resto de cifras están en `datos/reglas.json`. Tras cambiarlos, esta
orden juega 20 partidas por dificultad y estilo, y resume quién gana, cuándo y cómo:

```
godot --headless --path . -s pruebas/equilibrio.gd -- 20 100
```

## Versión web original

El juego empezó como una página web. Su código ya no está aquí, pero sigue en el historial:
`git checkout 0f7eee6` lo recupera entero.
