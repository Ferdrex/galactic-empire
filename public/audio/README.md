# Pistas de audio generadas

Este juego es 100% sonido sintetizado en vivo por defecto — nada acá es obligatorio.
Si soltás un archivo `.mp3` con uno de estos nombres exactos, el juego lo usa
automáticamente en vez de (o encima de) la versión sintetizada. Si el archivo no
existe todavía, no pasa nada — sigue sonando la versión procedural, sin errores.

| Archivo | Reemplaza | Loop | Prompt |
|---|---|---|---|
| `espacio-ambiente.mp3` | El ruido blanco de fondo durante la exploración normal | Sí, sin costuras | "Prompt: Ambiente espacial" |
| `victoria.mp3` | El tema al ganar la partida | No (pero suena en loop de fondo si termina antes de cerrar la pantalla) | "Prompt: Tema de Victoria" |
| `derrota.mp3` | El tema al caer el imperio | Igual que victoria | "Prompt: Caída del Imperio / Derrota" |
| `asedio-capital.mp3` | Se suma quando la amenaza sobre la capital pasa 40% | Sí, sin costuras | "Prompt: Asedio a la Capital" |
| `menu.mp3` | Todo el pad sintetizado del menu principal (tema de introducción) | Sí, sin costuras | "Prompt: Tema de Menu / Introducción" |

No hace falta tocar código para activarlos — solo poner el archivo acá con el
nombre exacto.
