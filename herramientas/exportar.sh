#!/bin/sh
# Crea los ejecutables de Windows, Linux y Mac en export/, listos para repartir.
# Uso: herramientas/exportar.sh [ruta de Godot 4.8]. Necesita sus plantillas de exportación.
set -e
cd "$(dirname "$0")/.."
godot="${1:-godot}"
rm -rf export
mkdir -p export/windows export/linux
"$godot" --headless --path . --import
for sistema in Windows Linux macOS; do
	"$godot" --headless --path . --export-release "$sistema"
done
(cd export/windows && zip -q ../SpaceEmpireOrigins-windows.zip SpaceEmpireOrigins.exe)
(cd export && tar -czf SpaceEmpireOrigins-linux.tar.gz -C linux SpaceEmpireOrigins.x86_64)
ls -l export
