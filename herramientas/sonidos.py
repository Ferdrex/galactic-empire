"""Genera los sonidos de la interfaz en assets/audio/interfaz. Necesita numpy y ffmpeg.

Uso: python3 herramientas/sonidos.py
"""
import pathlib
import subprocess

import numpy as np

RITMO = 44100
DESTINO = pathlib.Path(__file__).parent.parent / "assets/audio/interfaz"


def nota(frecuencia, duracion, caida, armonicos=(1.0, 0.35, 0.12), entrada=0.004):
    t = np.arange(int(RITMO * duracion)) / RITMO
    onda = sum(a * np.sin(2 * np.pi * frecuencia * (i + 1) * t) * np.exp(-t * caida * (1 + i * 0.6))
               for i, a in enumerate(armonicos))
    return onda * np.minimum(t / entrada, 1.0)


def barrido(desde, hasta, duracion, caida):
    t = np.arange(int(RITMO * duracion)) / RITMO
    frecuencia = desde * (hasta / desde) ** (t / duracion)
    return np.sin(2 * np.pi * np.cumsum(frecuencia) / RITMO) * np.exp(-t * caida) * np.minimum(t / 0.004, 1.0)


def soplo(duracion, caida, suavidad, entrada):
    t = np.arange(int(RITMO * duracion)) / RITMO
    ruido = np.random.default_rng(1).normal(size=t.size)
    ruido = np.convolve(ruido, np.hanning(suavidad) / np.hanning(suavidad).sum(), "same")
    return ruido / np.abs(ruido).max() * np.exp(-t * caida) * np.minimum(t / entrada, 1.0)


def mezclar(*partes):
    """Cada parte es (segundo en que empieza, volumen, onda)."""
    largo = max(int(RITMO * inicio) + onda.size for inicio, _, onda in partes)
    total = np.zeros(largo)
    for inicio, volumen, onda in partes:
        desde = int(RITMO * inicio)
        total[desde:desde + onda.size] += onda * volumen
    return total


# Nombre: (volumen máximo, onda)
SONIDOS = {
    "pasar": (0.10, nota(1250, 0.06, 70)),
    "pulsar": (0.32, mezclar((0, 1.0, nota(620, 0.12, 38)), (0, 0.5, soplo(0.03, 120, 9, 0.001)), (0.025, 0.6, nota(930, 0.12, 40)))),
    "abrir": (0.22, mezclar((0, 0.5, soplo(0.28, 11, 41, 0.07)), (0, 0.8, barrido(320, 640, 0.24, 13)))),
    "aviso": (0.30, mezclar((0, 1.0, nota(784, 0.4, 11)), (0.09, 0.8, nota(988, 0.45, 10)))),
    "error": (0.34, mezclar((0, 1.0, nota(233, 0.2, 17, (1.0, 0.6, 0.4))), (0.11, 1.0, nota(185, 0.3, 14, (1.0, 0.6, 0.4))))),
    "logro": (0.42, mezclar(*[(i * 0.1, 1.0, nota(f, 1.1, 4.0)) for i, f in enumerate((523.25, 659.25, 783.99, 1046.5))])),
    "turno": (0.40, mezclar((0, 1.0, nota(146.8, 1.4, 3.2, (1.0, 0.5, 0.3, 0.2))), (0.02, 0.35, nota(587.3, 1.1, 4.5)), (0, 0.3, soplo(0.5, 7, 61, 0.1)))),
    "suceso": (0.36, mezclar((0, 1.0, nota(293.7, 1.0, 4.5)), (0.16, 0.9, nota(349.2, 1.0, 4.5)), (0.32, 0.8, nota(440, 1.1, 4.0)))),
}


def main():
    DESTINO.mkdir(parents=True, exist_ok=True)
    for nombre, (volumen, onda) in SONIDOS.items():
        onda = onda / np.abs(onda).max() * volumen
        cola = min(onda.size, 400)
        onda[-cola:] *= np.linspace(1, 0, cola)
        muestras = (onda * 32767).astype("<i2").tobytes()
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RITMO), "-ac", "1", "-i", "-",
                        "-c:a", "libvorbis", "-q:a", "5", str(DESTINO / f"{nombre}.ogg")], input=muestras, check=True)


if __name__ == "__main__":
    main()
