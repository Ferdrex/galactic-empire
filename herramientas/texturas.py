"""Genera en assets/texturas el ruido y la nebulosa que leen los sombreadores.

Calcularlos en cada píxel y en cada cuadro era demasiado para las gráficas integradas.
Uso: python3 herramientas/texturas.py. Necesita numpy y Pillow.
"""
import pathlib

import numpy as np
from PIL import Image

DESTINO = pathlib.Path(__file__).resolve().parent.parent / "assets/texturas"
LADO = 64
ANCHO_NEBULOSA = 1024


def ruido(tabla, p):
    """Ruido de valor: mezcla suave de los ocho vecinos de una tabla que se repite."""
    base = np.floor(p).astype(int)
    f = p - base
    f = f * f * (3 - 2 * f)
    total = np.zeros(p.shape[:-1])
    for esquina in np.ndindex(2, 2, 2):
        x, y, z = ((base[..., i] + esquina[i]) % LADO for i in range(3))
        peso = np.prod([f[..., i] if esquina[i] else 1 - f[..., i] for i in range(3)], axis=0)
        total += tabla[z, y, x] * peso
    return total


def nubes(tabla, p):
    return sum(ruido(tabla, p * 2.03 ** i) * 0.5 ** (i + 1) for i in range(5))


def franja(valores, desde, hasta):
    return np.clip((valores - desde) / (hasta - desde), 0, 1)


tabla = np.random.default_rng(7).integers(0, 256, (LADO, LADO, LADO), dtype=np.uint8)
# Las capas de la textura 3D, en una cuadrícula de 8 por 8.
cuadricula = tabla.reshape(8, 8, LADO, LADO).swapaxes(1, 2).reshape(8 * LADO, 8 * LADO)
Image.fromarray(cuadricula).save(DESTINO / "ruido.png")

alto = ANCHO_NEBULOSA // 2
giro = ((np.arange(ANCHO_NEBULOSA) + 0.5) / ANCHO_NEBULOSA - 0.5) * 2 * np.pi
caida = (np.arange(alto) + 0.5) / alto * np.pi
giro, caida = np.meshgrid(giro, caida)
direccion = np.stack([np.sin(giro) * np.sin(caida), np.cos(caida), -np.cos(giro) * np.sin(caida)], axis=-1)
unidad = tabla / 255
# Rojo: gas teñido. Verde: polvo dorado.
gas = franja(nubes(unidad, direccion * 2.4 + 20), 0.42, 0.85)
polvo = franja(nubes(unidad, direccion * 1.7 + 24), 0.52, 0.9)
imagen = np.stack([gas, polvo, np.zeros_like(gas)], axis=-1)
Image.fromarray((imagen * 255).round().astype(np.uint8)).save(DESTINO / "nebulosa.png")
