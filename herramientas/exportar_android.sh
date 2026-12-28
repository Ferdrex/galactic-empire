#!/bin/sh
# Crea la APK de Android en export/. Uso: herramientas/exportar_android.sh [ruta de Godot 4.8].
# Necesita las plantillas de exportación y, en los ajustes del editor, las rutas de Java y del SDK de Android.
# La firma se toma de GODOT_ANDROID_KEYSTORE_RELEASE_PATH, _USER y _PASSWORD: para que una APK
# actualice a la anterior sin perder las partidas, tiene que llevar la misma firma.
set -e
cd "$(dirname "$0")/.."
godot="${1:-godot}"
mkdir -p export
"$godot" --headless --path . --import
"$godot" --headless --path . --export-release Android
ls -l export
