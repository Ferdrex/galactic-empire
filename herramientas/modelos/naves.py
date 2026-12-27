"""Modela las naves y las guarda en assets/models/ships.

Uso: python3 herramientas/modelos/naves.py [nombre ...] [--vista carpeta]
Necesita bpy 5.3 (Blender como módulo de Python), numpy y pillow.
La proa mira hacia +z y la eslora ronda las 2 unidades. El juego pone el color de cada pueblo.
"""
import math
import sys

import bpy
import numpy as np

import taller as t
from taller import ala, caja, casco, cilindro, curva, esfera, espejo, placa, sembrar, torno, tubo

CASCO, PANEL, DETALLE, MOTOR, CRISTAL = range(5)
NOMBRES = ["GenHull", "GenPanel", "GenAccent", "GenEngine", "GenGlass"]
DESTINO = t.MODELOS / "ships"
estelas = []


def motor(x, y, z, r, largo, parte=PANEL, lados=20, estela=5.0):
    """Tobera hueca con el fondo encendido. z es la boca."""
    torno([(largo, r * 0.7), (largo * 0.8, r), (largo * 0.35, r * 1.02), (largo * 0.32, r * 0.92), (largo * 0.22, r * 0.92),
           (largo * 0.2, r * 1.0), (0, r * 0.9), (0, r * 0.76), (largo * 0.25, r * 0.66)], parte, (x, y, z), lados=lados)
    torno([(largo * 0.24, r * 0.66), (largo * 0.2, r * 0.3), (largo * 0.12, r * 0.05)], MOTOR, (x, y, z), lados=lados)
    estelas.append((x, y, z + largo * 0.1, r * 0.7, r * estela))


def par(f, *args, **kw):
    """Repite una pieza a los dos lados."""
    ob = f(*args, **kw)
    espejo(*(ob if isinstance(ob, list) else [ob]))
    return ob


def motores(x, y, z, r, largo, **kw):
    motor(x, y, z, r, largo, **kw)
    motor(-x, y, z, r, largo, **kw)


def torreta(x, y, z, e, arriba=1, parte=PANEL):
    s = arriba
    par(cilindro, (x, y + 0.01 * s * e, z), 0.045 * e, 0.03 * e, parte, "y", lados=12, bisel=0.004 * e)
    par(caja, (x, y + 0.045 * s * e, z), (0.07 * e, 0.045 * e, 0.09 * e), parte, 0.008 * e, arriba=(0.7, 0.7) if s > 0 else (1, 1))
    for d in (-0.018, 0.018):
        par(cilindro, (x + d * e, y + 0.045 * s * e, z + 0.1 * e), 0.008 * e, 0.13 * e, parte, lados=8)


def antena(x, y, z, alto, r=0.004, parte=PANEL):
    return cilindro((x, y + alto / 2, z), r, alto, parte, "y", r2=r * 0.3, lados=6)


# --- Imperio: cuñas oscuras, torres y espolones -------------------------------

def imperial_acorazado():
    c = casco([(-0.86, 0.17, 0.1, 0.1), (-0.8, 0.22, 0.13, 0.12), (-0.35, 0.25, 0.14, 0.14), (0.1, 0.19, 0.11, 0.12), (0.45, 0.13, 0.08, 0.09), (0.62, 0.1, 0.06, 0.06)],
              CASCO, 16, 4.5, 0.008, fase=0.5)
    # Dos espolones que abrazan el cañón central.
    for ob in (casco([(-0.3, 0.05, 0.06, 0.07, 0, 0.27), (0.0, 0.075, 0.075, 0.085, 0, 0.26), (0.55, 0.055, 0.055, 0.06, 0, 0.19), (0.98, 0.014, 0.02, 0.05, -0.01, 0.12)], CASCO, 12, 3.5, 0.006, fase=0.5),
               casco([(-0.62, 0.05, 0.03, 0.045, 0.0, 0.33), (-0.5, 0.07, 0.045, 0.06, 0, 0.35), (-0.1, 0.05, 0.035, 0.05, 0, 0.345), (0.2, 0.012, 0.015, 0.03, 0, 0.32)], PANEL, 12, 4, 0.006, fase=0.5),
               placa([(0.1, -0.02), (0.115, 0.5), (0.23, 0.25), (0.26, -0.02)], 0.018, DETALLE, en=(0, 0.078, 0), bisel=0.004)):
        espejo(ob)
    torno([(0.35, 0.05), (0.62, 0.05), (0.63, 0.062), (0.7, 0.062), (0.71, 0.042), (0.86, 0.038), (0.86, 0.026), (0.8, 0.024)], PANEL, lados=16)
    torno([(0.8, 0.026), (0.83, 0.004)], MOTOR, lados=12)
    # Alas cortas en cuchilla con góndolas.
    par(ala, [(0.3, 0.0, -0.18, 0.5, 0.07), (0.52, -0.045, -0.36, 0.38, 0.045), (0.7, -0.09, -0.5, 0.3, 0.02)], CASCO)
    par(ala, [(0.66, -0.2, -0.56, 0.22, 0.015), (0.7, -0.09, -0.42, 0.4, 0.035), (0.68, 0.05, -0.6, 0.2, 0.012)], DETALLE)
    # Superestructura escalonada y torre del trono.
    caja((0, 0.155, -0.42), (0.3, 0.07, 0.62), PANEL, 0.012, arriba=(0.82, 0.92), delante=(0.6, 1))
    caja((0, 0.21, -0.5), (0.2, 0.07, 0.4), CASCO, 0.01, arriba=(0.8, 0.85), delante=(0.6, 0.8))
    caja((0, 0.3, -0.56), (0.075, 0.16, 0.16), CASCO, 0.008, arriba=(0.75, 0.6))
    caja((0, 0.385, -0.54), (0.17, 0.04, 0.1), CASCO, 0.008, arriba=(0.7, 0.8), delante=(0.75, 0.7))
    caja((0, 0.383, -0.49), (0.115, 0.013, 0.02), CRISTAL, 0.002)
    par(placa, [(-0.62, 0.17), (-0.5, 0.17), (-0.56, 0.36), (-0.66, 0.5), (-0.67, 0.36)], 0.014, DETALLE, "zy", (0.085, 0, 0), bisel=0.003)
    antena(0.0, 0.4, -0.57, 0.16)
    par(antena, 0.05, 0.4, -0.56, 0.08, 0.003)
    # Quilla y hangar.
    placa([(-0.75, -0.1), (0.05, -0.1), (-0.2, -0.2), (-0.62, -0.3), (-0.7, -0.24)], 0.03, CASCO, "zy", bisel=0.008)
    caja((0, -0.13, 0.12), (0.17, 0.05, 0.26), PANEL, 0.01, delante=(0.7, 0.7))
    for z in (-0.2, 0.02):
        torreta(0.17, 0.125 - (z + 0.2) * 0.09, z, 0.8)
    torreta(0.4, 0.015, -0.42, 0.7)
    sembrar(c, 26, ((0.02, 0.2), (0, 0), (-0.1, 0.5)), PANEL, 3, (0.015, 0.05), (0.004, 0.012))
    sembrar(c, 14, ((0.02, 0.2), (0, 0), (-0.75, 0.0)), PANEL, 4, (0.02, 0.06), (0.005, 0.014), (0, -1, 0))
    caja((0, 0, -0.84), (0.4, 0.2, 0.06), PANEL, 0.01)
    motores(0.09, 0.0, -0.98, 0.075, 0.16)
    motores(0.35, 0.0, -0.76, 0.045, 0.18)
    motor(0, 0.085, -0.93, 0.035, 0.1)
    motor(0, -0.085, -0.93, 0.035, 0.1)


def imperial_crucero():
    # Cabeza de lanza, cuello y bloque de motores.
    c = casco([(0.12, 0.07, 0.06, 0.06), (0.24, 0.15, 0.075, 0.075), (0.5, 0.16, 0.07, 0.08), (0.8, 0.085, 0.04, 0.055), (1.0, 0.015, 0.012, 0.02, -0.01)], CASCO, 14, 3.6, 0.007, fase=0.5)
    casco([(-0.5, 0.075, 0.07, 0.07), (0.2, 0.06, 0.055, 0.055)], PANEL, 12, 3, 0.005, fase=0.5)
    for z in (-0.32, -0.2, -0.08, 0.04):
        torno([(-0.02, 0.085), (-0.012, 0.1), (0.012, 0.1), (0.02, 0.085)], CASCO, (0, 0, z), lados=16)
    d = casco([(-0.85, 0.17, 0.11, 0.1), (-0.8, 0.19, 0.125, 0.115), (-0.52, 0.17, 0.115, 0.11), (-0.4, 0.09, 0.075, 0.075)], CASCO, 16, 4, 0.008, fase=0.5)
    par(ala, [(0.15, 0.02, -0.42, 0.4, 0.06), (0.33, 0.06, -0.55, 0.34, 0.035), (0.46, 0.17, -0.76, 0.24, 0.012)], CASCO)
    par(ala, [(0.15, -0.03, -0.5, 0.3, 0.05), (0.3, -0.14, -0.62, 0.24, 0.02), (0.36, -0.22, -0.74, 0.16, 0.01)], PANEL)
    placa([(-0.78, 0.1), (-0.42, 0.1), (-0.62, 0.22), (-0.84, 0.42), (-0.9, 0.42), (-0.84, 0.24)], 0.022, CASCO, "zy", bisel=0.006)
    placa([(-0.72, 0.13), (-0.5, 0.125), (-0.64, 0.2), (-0.8, 0.34), (-0.78, 0.22)], 0.03, DETALLE, "zy", bisel=0.004)
    # Aletas doradas de la proa y batería lateral.
    par(ala, [(0.14, 0.0, 0.5, 0.3, 0.035), (0.27, -0.03, 0.3, 0.24, 0.012)], DETALLE)
    par(placa, [(0.02, 0.3), (0.045, 0.72), (0.09, 0.42), (0.1, 0.3)], 0.014, DETALLE, en=(0, 0.07, 0), bisel=0.003)
    caja((0, 0.095, 0.32), (0.09, 0.05, 0.16), CASCO, 0.008, arriba=(0.7, 0.65), delante=(0.6, 0.7))
    caja((0, 0.105, 0.4), (0.05, 0.012, 0.02), CRISTAL, 0.002, rot=(25, 0, 0))
    par(cilindro, (0.13, -0.02, 0.6), 0.013, 0.42, PANEL, lados=10)
    par(cilindro, (0.13, -0.02, 0.8), 0.019, 0.05, PANEL, lados=10, bisel=0.003)
    par(tubo, [(0.05, 0.05, 0.2), (0.075, 0.08, 0.05), (0.075, 0.08, -0.3), (0.05, 0.1, -0.44)], 0.012, PANEL)
    par(tubo, [(0.05, -0.05, 0.2), (0.075, -0.07, 0.05), (0.075, -0.07, -0.3), (0.05, -0.08, -0.44)], 0.012, PANEL)
    torreta(0.0, 0.12, -0.46, 0.8)
    torreta(0.1, -0.08, 0.35, 0.6, -1)
    sembrar(c, 14, ((0.01, 0.13), (0, 0), (0.2, 0.8)), PANEL, 5, (0.012, 0.04), (0.004, 0.01))
    sembrar(d, 14, ((0.02, 0.16), (0, 0), (-0.8, -0.5)), PANEL, 6, (0.015, 0.05), (0.004, 0.014))
    motores(0.095, 0.035, -0.98, 0.07, 0.17)
    motores(0.055, -0.065, -0.95, 0.045, 0.14)


def imperial_fragata():
    c = casco(curva([(-0.7, 0.13, 0.08, 0.07), (-0.5, 0.17, 0.1, 0.08), (-0.1, 0.15, 0.1, 0.075), (0.4, 0.09, 0.06, 0.05), (0.8, 0.035, 0.022, 0.03, -0.01), (0.98, 0.008, 0.008, 0.012, -0.015)], 2), CASCO, 14, 3, 0.005, fase=0.5)
    # Alas caídas en hoz.
    par(ala, [(0.12, 0.02, 0.1, 0.62, 0.06), (0.36, 0.0, -0.12, 0.46, 0.045), (0.6, -0.08, -0.3, 0.32, 0.028), (0.74, -0.2, -0.36, 0.26, 0.016), (0.78, -0.34, -0.3, 0.12, 0.008)], CASCO)
    par(placa, [(0.18, 0.03), (0.34, -0.12), (0.34, -0.3), (0.18, -0.22)], 0.05, PANEL, en=(0, 0.01, 0), bisel=0.006)
    par(ala, [(0.4, 0.0, -0.13, 0.08, 0.05), (0.6, -0.078, -0.29, 0.07, 0.034), (0.75, -0.2, -0.345, 0.06, 0.022)], DETALLE)
    par(placa, [(-0.62, 0.07), (-0.3, 0.09), (-0.52, 0.16), (-0.74, 0.3), (-0.8, 0.3), (-0.74, 0.16)], 0.018, CASCO, "zy", (0.1, 0, 0), (0, 0, -18), 0.005)
    casco([(-0.2, 0.05, 0.03, 0.02), (-0.05, 0.075, 0.055, 0.02), (0.15, 0.06, 0.04, 0.02), (0.28, 0.02, 0.012, 0.01)], PANEL, 12, 2.6, 0.004, en=(0, 0.085, 0), fase=0.5)
    casco([(0.06, 0.045, 0.035, 0.01), (0.14, 0.046, 0.034, 0.01), (0.27, 0.018, 0.012, 0.01)], CRISTAL, 10, 2.4, en=(0, 0.095, 0))
    par(cilindro, (0.36, -0.03, 0.02), 0.014, 0.4, PANEL, lados=10)
    par(cilindro, (0.36, -0.03, 0.2), 0.02, 0.06, PANEL, lados=10, bisel=0.003)
    par(casco, [(-0.55, 0.05, 0.05, 0.05), (-0.4, 0.06, 0.06, 0.06), (-0.05, 0.05, 0.05, 0.05), (0.06, 0.03, 0.03, 0.03)], PANEL, 14, 3, 0.005, en=(0.2, -0.05, 0))
    torreta(0.0, 0.1, -0.35, 0.7)
    sembrar(c, 14, ((0.02, 0.14), (0, 0), (-0.6, 0.5)), PANEL, 7, (0.012, 0.045), (0.004, 0.01))
    motores(0.2, -0.05, -0.68, 0.058, 0.17)
    motor(0, 0.01, -0.84, 0.07, 0.17)


def imperial_caza():
    c = casco(curva([(-0.55, 0.1, 0.07, 0.07), (-0.3, 0.13, 0.1, 0.09), (0.1, 0.11, 0.09, 0.08), (0.5, 0.06, 0.045, 0.05, -0.01), (0.85, 0.02, 0.018, 0.02, -0.02), (0.95, 0.006, 0.006, 0.006, -0.02)], 2), CASCO, 16, 2.6, 0.004)
    casco(curva([(-0.18, 0.02, 0.01, 0.01), (-0.08, 0.05, 0.05, 0.02), (0.12, 0.055, 0.058, 0.02), (0.3, 0.035, 0.03, 0.02), (0.42, 0.01, 0.008, 0.01)], 3), CRISTAL, 14, 2, en=(0, 0.065, 0))
    for z, h in ((-0.02, 0.122), (0.14, 0.12)):
        caja((0, h, z), (0.02, 0.01, 0.014), PANEL, 0.002)
    # Alas en flecha invertida con cañones en la punta.
    par(ala, [(0.09, 0.0, 0.02, 0.5, 0.06), (0.38, -0.03, 0.02, 0.32, 0.035), (0.66, -0.07, 0.16, 0.24, 0.018)], CASCO)
    par(ala, [(0.4, -0.032, -0.21, 0.1, 0.04), (0.65, -0.07, 0.0, 0.08, 0.024)], DETALLE)
    par(placa, [(0.14, -0.05), (0.3, -0.03), (0.3, -0.22), (0.14, -0.32)], 0.05, PANEL, en=(0, -0.008, 0), rot=(0, 0, -5), bisel=0.006)
    par(casco, [(-0.12, 0.02, 0.02, 0.02), (0.0, 0.032, 0.032, 0.032), (0.18, 0.03, 0.03, 0.03), (0.26, 0.016, 0.016, 0.016)], PANEL, 12, 3, en=(0.67, -0.07, 0))
    par(cilindro, (0.67, -0.07, 0.42), 0.011, 0.36, PANEL, lados=8)
    par(cilindro, (0.67, -0.07, 0.58), 0.017, 0.05, DETALLE, lados=8, bisel=0.002)
    par(casco, [(-0.55, 0.075, 0.075, 0.075), (-0.4, 0.085, 0.085, 0.085), (-0.05, 0.07, 0.075, 0.075), (0.04, 0.06, 0.065, 0.065)], PANEL, 14, 3.2, 0.006, en=(0.16, 0.0, 0))
    par(caja, (0.16, 0.0, 0.045), (0.08, 0.09, 0.02), CRISTAL, 0.004)
    par(ala, [(0.17, 0.06, -0.3, 0.28, 0.025), (0.26, 0.2, -0.48, 0.18, 0.014), (0.3, 0.28, -0.6, 0.1, 0.006)], CASCO)
    par(ala, [(0.262, 0.2, -0.47, 0.05, 0.02), (0.302, 0.28, -0.59, 0.035, 0.01)], DETALLE)
    caja((0, 0.1, -0.33), (0.07, 0.03, 0.3), DETALLE, 0.006, arriba=(0.6, 0.9), delante=(0.5, 0.6))
    sembrar(c, 10, ((0.02, 0.1), (0, 0), (-0.5, -0.1)), PANEL, 8, (0.012, 0.035), (0.004, 0.009))
    motores(0.16, 0.0, -0.72, 0.075, 0.2)


def imperial_transporte():
    c = casco([(-0.72, 0.16, 0.12, 0.08), (-0.6, 0.2, 0.15, 0.1), (0.45, 0.2, 0.15, 0.1), (0.62, 0.17, 0.12, 0.09), (0.8, 0.09, 0.04, 0.06, -0.015)], CASCO, 16, 5, 0.01, fase=0.5)
    caja((0, 0.145, 0.55), (0.2, 0.07, 0.2), CASCO, 0.01, arriba=(0.75, 0.6), delante=(0.7, 0.7))
    caja((0, 0.158, 0.63), (0.13, 0.026, 0.02), CRISTAL, 0.003, rot=(-32, 0, 0))
    # Contenedores en dos hileras, sujetos por costillas.
    for i, z in enumerate((-0.42, -0.14, 0.14)):
        par(caja, (0.285, -0.005, z), (0.15, 0.19, 0.25), PANEL if i % 2 else CASCO, 0.012)
        par(caja, (0.363, -0.005, z), (0.01, 0.12, 0.17), DETALLE if i == 1 else PANEL, 0.004)
        for dz in (-0.07, 0.0, 0.07):
            par(caja, (0.285, 0.095, z + dz), (0.13, 0.01, 0.02), PANEL, 0.002)
    for z in (-0.56, -0.28, 0.0, 0.28):
        par(caja, (0.27, 0.0, z), (0.21, 0.23, 0.022), PANEL, 0.006)
        caja((0, 0.155, z), (0.34, 0.02, 0.022), PANEL, 0.004)
    par(ala, [(0.18, 0.12, -0.45, 0.24, 0.03), (0.32, 0.2, -0.56, 0.18, 0.02), (0.44, 0.22, -0.62, 0.14, 0.01)], CASCO)
    par(ala, [(0.43, 0.3, -0.66, 0.1, 0.01), (0.445, 0.22, -0.6, 0.18, 0.02), (0.43, 0.12, -0.64, 0.12, 0.01)], DETALLE)
    caja((0, -0.11, -0.1), (0.24, 0.05, 0.7), PANEL, 0.01)
    # Propulsores verticales de aterrizaje.
    for z in (-0.5, 0.42):
        par(torno, [(0.0, 0.05), (0.03, 0.06), (0.06, 0.055), (0.06, 0.04), (0.04, 0.035)], PANEL, (0.13, -0.1, z), (90, 0, 0), 14)
    torreta(0.0, 0.155, 0.1, 0.8)
    sembrar(c, 22, ((0.02, 0.17), (0, 0), (-0.55, 0.4)), PANEL, 9, (0.02, 0.06), (0.005, 0.018))
    antena(0.07, 0.17, 0.46, 0.14)
    motores(0.09, 0.02, -0.9, 0.08, 0.2)
    motores(0.285, 0.0, -0.72, 0.05, 0.15)


# --- Alienígenas: curvas orgánicas ---------------------------------------------

def alien_manta():
    def alas(p):
        x = abs(p.x)
        return (p.x, p.y * (1 - 0.86 * min(x, 1) ** 0.7) + 0.55 * x ** 2.4, p.z * (1 - 0.25 * x) - 0.55 * x ** 1.7 + 0.25 * (1 - x) ** 3)
    c = esfera((0, 0, 0.05), (0.92, 0.15, 0.55), CASCO, 40, 18, deformar=alas)
    casco(curva([(-0.95, 0.008, 0.008, 0.008, 0.05), (-0.7, 0.03, 0.03, 0.03, 0.02), (-0.4, 0.09, 0.08, 0.06), (0, 0.15, 0.14, 0.08), (0.4, 0.12, 0.12, 0.07), (0.72, 0.03, 0.04, 0.03, 0.02), (0.78, 0.008, 0.01, 0.01, 0.02)], 3), PANEL, 16)
    # Crestas y venas encendidas que siguen el ala.
    for k, (z, r) in enumerate(((0.3, 0.013), (0.12, 0.012), (-0.06, 0.01))):
        pts = []
        for i in range(9):
            x = 0.12 + i * (0.085 - k * 0.012)
            y = 0.15 * math.sqrt(max(0, 1 - x * x / 0.85 - ((z + 0.1) / 0.75) ** 2)) * (1 - 0.86 * x ** 0.7) + 0.082 * (x / 0.92) ** 2.4
            pts.append((x, y + 0.004, z - 0.36 * x ** 1.7))
        par(tubo, pts, r, DETALLE, r2=0.003)
    for i in range(6):
        z = 0.42 - i * 0.16
        esfera((0, 0.13 - abs(i - 2) * 0.016, z), (0.035, 0.035, 0.07), DETALLE if i % 2 else PANEL, 12, 8, (-20, 0, 0))
    par(esfera, (0.075, 0.055, 0.6), (0.026, 0.022, 0.07), CRISTAL, 14, 8, (0, 14, 0))
    par(tubo, [(0.09, 0.0, 0.6), (0.15, -0.01, 0.78), (0.13, -0.01, 0.94), (0.07, 0.0, 1.02)], 0.03, PANEL, 10, r2=0.003)
    par(tubo, [(0.18, 0.0, -0.4), (0.25, 0.04, -0.62), (0.24, 0.1, -0.85), (0.16, 0.13, -1.05)], 0.022, PANEL, 8, r2=0.002)
    motores(0.13, 0.0, -0.58, 0.06, 0.2, parte=PANEL, estela=4)


def alien_creciente():
    # Media luna alrededor de un núcleo vivo.
    pts = []
    for lado in (1,):
        anillos = []
        for i in range(19):
            a = math.radians(-78 + i * 156 / 18)
            g = math.cos(a) ** 0.6 * 0.15 + 0.004
            centro = (math.sin(a) * 0.72, 0.09 * math.sin(a) ** 2, -math.cos(a) * 0.62 + 0.1)
            r = (math.sin(a), 0, -math.cos(a))
            anillos.append([(centro[0] + r[0] * u * g, centro[1] + v * g * 0.55, centro[2] + r[2] * u * g) for u, v in t.seccion(1, 1, 1, 2, 16)])
        c = t.objeto(t.piel(anillos), CASCO)
    esfera((0, 0.0, 0.0), (0.2, 0.17, 0.24), PANEL, 28, 18)
    esfera((0, 0.015, 0.12), (0.12, 0.1, 0.15), CRISTAL, 24, 14)
    for a in (-60, -30, 0, 30, 60):
        s, k = math.sin(math.radians(a)), math.cos(math.radians(a))
        tubo([(s * 0.18, 0.02, -k * 0.18), (s * 0.34, 0.09, -k * 0.3 + 0.03), (s * 0.62, 0.05 + 0.09 * s * s, -k * 0.5 + 0.1)], 0.022, PANEL, 8, r2=0.03)
    # Espinas exteriores y nervio de luz.
    for a in range(-65, 66, 26):
        s, k = math.sin(math.radians(a)), math.cos(math.radians(a))
        tubo([(s * 0.8, 0.09 * s * s, -k * 0.7 + 0.1), (s * 0.95, 0.09 * s * s + 0.03, -k * 0.84 + 0.05), (s * 1.02, 0.09 * s * s + 0.1, -k * 0.9 - 0.08)], 0.04, CASCO, 8, r2=0.002)
    nervio = []
    for i in range(25):
        a = math.radians(-72 + i * 6)
        g = math.cos(a) ** 0.6 * 0.15
        nervio.append((math.sin(a) * 0.72, 0.09 * math.sin(a) ** 2 + g * 0.55, -math.cos(a) * 0.62 + 0.1))
    tubo(nervio, 0.011, DETALLE)
    par(tubo, [(0.69, 0.085, 0.0), (0.72, 0.08, 0.2), (0.62, 0.06, 0.45), (0.45, 0.04, 0.6)], 0.02, DETALLE, 8, r2=0.002)
    motores(0.17, 0.0, -0.76, 0.055, 0.2, parte=PANEL, estela=4)
    motor(0, 0.0, -0.8, 0.07, 0.2, parte=PANEL, estela=4)


# --- Piratas: chapa remendada, púas y motores a la vista -------------------------

def pirata_asaltante():
    c = casco([(-0.6, 0.15, 0.1, 0.1), (-0.5, 0.19, 0.13, 0.12), (0.1, 0.17, 0.12, 0.1), (0.42, 0.13, 0.07, 0.09, -0.01), (0.6, 0.1, 0.03, 0.06, -0.03)], CASCO, 12, 3.6, 0.01, fase=0.5)
    # Mandíbulas de abordaje.
    par(placa, [(0.05, 0.5), (0.17, 0.42), (0.26, 0.62), (0.22, 0.86), (0.08, 1.0), (0.15, 0.82), (0.13, 0.68)], 0.06, PANEL, en=(0, -0.03, 0), bisel=0.012)
    for x, z in ((0.125, 0.72), (0.145, 0.8), (0.13, 0.88)):
        par(cilindro, (x - 0.03, -0.03, z), 0.02, 0.06, DETALLE, "x", r2=0.002, lados=6)
    # Cabina a un lado: nada en esta nave es simétrico.
    casco([(-0.12, 0.06, 0.05, 0.05), (0.0, 0.075, 0.075, 0.05), (0.2, 0.06, 0.055, 0.05), (0.3, 0.035, 0.025, 0.03)], PANEL, 12, 3, 0.006, en=(0.12, 0.12, 0), fase=0.5)
    casco([(0.1, 0.055, 0.055, 0.0), (0.2, 0.05, 0.047, 0.0), (0.31, 0.025, 0.018, 0.0)], CRISTAL, 10, 2.6, en=(0.12, 0.127, 0))
    # Un ala buena y otra remendada.
    ala([(0.15, 0.0, 0.05, 0.5, 0.07), (0.45, -0.05, -0.15, 0.36, 0.04), (0.72, -0.02, -0.3, 0.26, 0.02)], CASCO)
    ala([(-0.15, 0.0, 0.02, 0.46, 0.07), (-0.42, 0.04, -0.1, 0.3, 0.045), (-0.58, 0.1, -0.12, 0.26, 0.03)], PANEL)
    placa([(0.3, -0.1), (0.5, -0.2), (0.52, -0.36), (0.36, -0.4), (0.28, -0.28)], 0.055, DETALLE, en=(0, -0.03, 0), rot=(0, 0, -6), bisel=0.005)
    placa([(-0.3, -0.05), (-0.47, -0.1), (-0.5, -0.3), (-0.33, -0.34)], 0.065, CASCO, en=(0, 0.035, 0), rot=(0, 0, -12), bisel=0.005)
    placa([(-0.12, -0.2), (0.02, -0.12), (0.05, -0.36), (-0.09, -0.42)], 0.02, DETALLE, en=(0, 0.13, 0), rot=(0, 9, 0), bisel=0.004)
    for i, (x, y, z) in enumerate(((0.74, -0.02, -0.35), (0.68, -0.025, -0.45), (-0.6, 0.1, -0.2), (-0.56, 0.09, -0.32))):
        cilindro((x + math.copysign(0.05, x), y, z), 0.018, 0.14, PANEL, "x", r2=0.001 if x > 0 else 0.018, lados=6)
    for z in (-0.44, -0.34, -0.24):
        tubo([(-0.1, 0.1, z), (-0.13, 0.2, z - 0.03), (-0.15, 0.27, z - 0.1)], 0.02, PANEL, 6, r2=0.002)
    # Bloque de motor desnudo, con tubos.
    caja((0, 0.0, -0.62), (0.32, 0.18, 0.14), PANEL, 0.012)
    for i in range(5):
        par(cilindro, (0.17, -0.06 + i * 0.03, -0.62), 0.012, 0.12, DETALLE if i == 2 else PANEL, "x", lados=8)
    par(tubo, [(0.1, 0.09, -0.6), (0.15, 0.17, -0.56), (0.17, 0.15, -0.4), (0.14, 0.1, -0.3)], 0.016, PANEL)
    tubo([(0.0, 0.1, -0.62), (0.03, 0.2, -0.58), (-0.02, 0.2, -0.46), (0.0, 0.12, -0.4)], 0.02, DETALLE)
    par(cilindro, (0.2, -0.08, 0.35), 0.018, 0.5, PANEL, lados=10)
    par(cilindro, (0.2, -0.08, 0.58), 0.027, 0.07, PANEL, lados=10, bisel=0.004)
    sembrar(c, 26, ((-0.16, 0.16), (0, 0), (-0.5, 0.4)), PANEL, 10, (0.02, 0.07), (0.005, 0.02), simetrico=False)
    motor(0.1, 0.0, -0.86, 0.09, 0.2)
    motor(-0.1, 0.02, -0.82, 0.07, 0.16)
    motor(-0.02, -0.1, -0.78, 0.04, 0.12)


def pirata_ariete():
    # Remolcador blindado con espolón.
    c = casco([(-0.55, 0.2, 0.16, 0.13), (-0.42, 0.25, 0.2, 0.16), (0.1, 0.24, 0.18, 0.16), (0.35, 0.17, 0.11, 0.13)], CASCO, 12, 4, 0.014, fase=0.5)
    casco([(0.3, 0.19, 0.12, 0.14), (0.42, 0.2, 0.12, 0.15), (0.62, 0.11, 0.06, 0.1), (0.95, 0.012, 0.012, 0.02, -0.03)], PANEL, 8, 2, 0.01, fase=0.5)
    for s in (-0.06, 0.02, 0.1):
        par(placa, [(0.38, 0.0), (0.56, -0.01), (0.7, 0.06), (0.48, 0.05)], 0.018, DETALLE, "zy", (0.17 - abs(s), s, 0.02), (0, -22, 0), 0.003)
    # Planchas atornilladas.
    for x, z, rot, p in ((0.13, -0.2, 6, PANEL), (-0.11, -0.28, -8, DETALLE), (0.06, 0.1, 3, CASCO), (-0.14, 0.06, 12, PANEL)):
        caja((x, 0.19 - 0.05 * (z > 0), z), (0.2, 0.025, 0.2), p, 0.006, (0, rot, -9 if x > 0 else 9))
        for dx in (-0.08, 0.08):
            for dz in (-0.08, 0.08):
                cilindro((x + dx, 0.205 - 0.05 * (z > 0) - abs(x + dx) * 0.1, z + dz), 0.009, 0.02, PANEL, "y", lados=6)
    caja((0, 0.24, -0.33), (0.18, 0.12, 0.2), CASCO, 0.014, arriba=(0.75, 0.75))
    caja((0, 0.255, -0.232), (0.13, 0.035, 0.012), CRISTAL, 0.003, rot=(-14, 0, 0))
    cilindro((0.07, 0.36, -0.38), 0.022, 0.14, PANEL, "y", lados=10)
    cilindro((-0.06, 0.34, -0.38), 0.018, 0.1, PANEL, "y", lados=10)
    # Brazos con garras.
    par(caja, (0.32, 0.0, -0.1), (0.16, 0.1, 0.2), PANEL, 0.012)
    par(casco, [(-0.45, 0.07, 0.08, 0.08), (-0.35, 0.09, 0.1, 0.1), (0.1, 0.085, 0.09, 0.09), (0.25, 0.05, 0.06, 0.06)], CASCO, 10, 4, 0.01, en=(0.42, 0, 0), fase=0.5)
    par(placa, [(0.36, 0.2), (0.48, 0.2), (0.52, 0.4), (0.46, 0.6), (0.36, 0.7), (0.41, 0.52), (0.41, 0.4)], 0.04, DETALLE, en=(0, 0.045, 0), bisel=0.008)
    par(placa, [(0.36, 0.2), (0.48, 0.2), (0.52, 0.38), (0.46, 0.54), (0.38, 0.62), (0.41, 0.48), (0.41, 0.38)], 0.04, PANEL, en=(0, -0.045, 0), bisel=0.008)
    par(tubo, [(0.24, 0.1, 0.0), (0.33, 0.15, 0.03), (0.42, 0.1, 0.05)], 0.018, PANEL)
    par(tubo, [(0.24, 0.12, -0.25), (0.33, 0.17, -0.22), (0.42, 0.1, -0.2)], 0.018, PANEL)
    for z in (-0.3, -0.16, -0.02):
        par(tubo, [(0.48, 0.05, z), (0.56, 0.08, z - 0.02), (0.63, 0.15, z - 0.08)], 0.02, PANEL, 6, r2=0.001)
    torreta(0.0, 0.17, 0.12, 1.3)
    sembrar(c, 22, ((-0.2, 0.2), (0, 0), (-0.5, 0.3)), PANEL, 11, (0.02, 0.06), (0.006, 0.02), (0, -1, 0), False)
    motores(0.12, 0.05, -0.76, 0.1, 0.22)
    motores(0.42, 0.0, -0.62, 0.065, 0.18)
    motor(0, -0.09, -0.72, 0.055, 0.18)


# --- Civiles y corporaciones: cascos limpios y ventanas ---------------------------

def civil_carguero():
    casco([(-0.6, 0.045, 0.045, 0.045), (0.62, 0.045, 0.045, 0.045)], PANEL, 10, 4, 0.006, fase=0.5)
    c = casco(curva([(0.5, 0.1, 0.09, 0.09), (0.6, 0.17, 0.13, 0.12), (0.74, 0.18, 0.13, 0.12), (0.88, 0.13, 0.08, 0.1), (0.98, 0.05, 0.03, 0.05, -0.02)], 2), CASCO, 20, 3)
    casco([(0.62, 0.09, 0.05, 0.02), (0.74, 0.1, 0.06, 0.02), (0.84, 0.07, 0.025, 0.02)], CASCO, 14, 3, 0.005, en=(0, 0.12, 0), fase=0.5)
    caja((0, 0.15, 0.815), (0.14, 0.022, 0.02), CRISTAL, 0.003, rot=(-35, 0, 0))
    par(placa, [(0.55, -0.02), (0.92, -0.03), (0.86, 0.02), (0.55, 0.03)], 0.02, DETALLE, "zy", (0.175, 0.0, 0), (0, -10, 0), 0.004)
    # Contenedores hexagonales en tres anillos de carga.
    for k, z in enumerate((-0.32, 0.0, 0.32)):
        caja((0, 0, z - 0.15), (0.36, 0.035, 0.03), PANEL, 0.005)
        caja((0, 0, z - 0.15), (0.035, 0.36, 0.03), PANEL, 0.005)
        for i, (x, y) in enumerate(((0.14, 0.1), (-0.14, 0.1), (0.14, -0.1), (-0.14, -0.1))):
            parte = (CASCO, PANEL, DETALLE)[(i + k * 2) % 3]
            torno([(-0.125, 0.07), (-0.11, 0.085), (0.11, 0.085), (0.125, 0.07)], parte, (x, y, z), (0, 0, 30), 6, 0.004)
            torno([(-0.13, 0.04), (0.13, 0.04)], PANEL, (x, y, z), lados=10)
            for dz in (-0.06, 0.06):
                torno([(dz - 0.008, 0.088), (dz + 0.008, 0.088)], PANEL, (x, y, z), (0, 0, 30), 6)
    casco([(-0.82, 0.15, 0.11, 0.11), (-0.74, 0.19, 0.14, 0.14), (-0.56, 0.17, 0.13, 0.13), (-0.5, 0.1, 0.08, 0.08)], CASCO, 18, 3.4, 0.008, fase=0.5)
    par(ala, [(0.16, 0.04, -0.52, 0.28, 0.035), (0.36, 0.1, -0.62, 0.22, 0.02), (0.42, 0.14, -0.68, 0.16, 0.012)], PANEL)
    par(ala, [(0.41, 0.24, -0.74, 0.1, 0.01), (0.425, 0.14, -0.66, 0.2, 0.02), (0.41, 0.06, -0.72, 0.12, 0.01)], DETALLE)
    par(tubo, [(0.045, 0.05, 0.55), (0.05, 0.055, 0.0), (0.045, 0.05, -0.55)], 0.012, DETALLE)
    antena(0.05, 0.18, 0.66, 0.12)
    torno([(0, 0.004), (0.012, 0.03), (0.02, 0.05), (0.022, 0.05), (0.014, 0.028), (0.006, 0.004)], PANEL, (-0.05, 0.19, 0.62), (-60, 20, 0), 14)
    sembrar(c, 10, ((0.02, 0.15), (0, 0), (0.55, 0.8)), PANEL, 12, (0.015, 0.04), (0.004, 0.01), (0, -1, 0))
    motores(0.085, 0.0, -0.95, 0.075, 0.18)
    motor(0, 0.09, -0.92, 0.045, 0.13)
    motor(0, -0.09, -0.92, 0.045, 0.13)


def civil_lanzadera():
    c = casco(curva([(-0.78, 0.1, 0.09, 0.07, 0.02), (-0.6, 0.16, 0.13, 0.1, 0.01), (-0.1, 0.18, 0.15, 0.11), (0.4, 0.15, 0.12, 0.1), (0.75, 0.08, 0.06, 0.07, -0.02), (0.95, 0.02, 0.015, 0.02, -0.035)], 3), CASCO, 24, 2.4)
    casco(curva([(0.3, 0.1, 0.03, 0.02, 0.09), (0.42, 0.1, 0.045, 0.02, 0.08), (0.58, 0.075, 0.035, 0.02, 0.055), (0.72, 0.04, 0.015, 0.01, 0.03)], 2), CRISTAL, 16, 2.2)
    # Costillas en relieve y franja de color.
    for z, w, h, b in ((-0.45, 0.172, 0.14, 0.107), (-0.1, 0.183, 0.153, 0.113), (0.2, 0.171, 0.139, 0.108)):
        casco([(z - 0.012, w, h, b), (z + 0.012, w, h, b)], PANEL, 24, 2.4, 0.002)
    par(casco, curva([(-0.62, 0.012, 0.02, 0.02, 0, 0.165), (-0.1, 0.014, 0.022, 0.022, 0, 0.18), (0.4, 0.012, 0.018, 0.018, -0.005, 0.15), (0.78, 0.006, 0.008, 0.008, -0.02, 0.072)], 3), DETALLE, 8)
    par(ala, [(0.14, -0.04, -0.05, 0.6, 0.05), (0.32, -0.06, -0.28, 0.4, 0.03), (0.56, -0.05, -0.5, 0.24, 0.016), (0.68, 0.0, -0.62, 0.14, 0.008)], CASCO)
    par(ala, [(0.34, -0.06, -0.28, 0.07, 0.034), (0.56, -0.05, -0.49, 0.05, 0.02), (0.68, 0.0, -0.61, 0.035, 0.011)], DETALLE)
    placa([(-0.72, 0.09), (-0.3, 0.13), (-0.5, 0.2), (-0.72, 0.36), (-0.84, 0.38), (-0.8, 0.24)], 0.025, CASCO, "zy", bisel=0.008)
    placa([(-0.76, 0.27), (-0.63, 0.29), (-0.72, 0.36), (-0.84, 0.38)], 0.03, DETALLE, "zy", bisel=0.004)
    par(casco, curva([(-0.7, 0.055, 0.055, 0.055), (-0.5, 0.075, 0.075, 0.075), (-0.2, 0.065, 0.065, 0.065), (-0.1, 0.05, 0.05, 0.05)], 2), PANEL, 16, 2, en=(0.24, 0.02, 0))
    par(torno, [(0.0, 0.05), (0.03, 0.055), (0.03, 0.042), (0.0, 0.03)], CASCO, (0.24, 0.02, -0.12), lados=16)
    sembrar(c, 8, ((0.03, 0.12), (0, 0), (-0.6, 0.0)), PANEL, 13, (0.02, 0.05), (0.003, 0.007))
    motores(0.24, 0.02, -0.82, 0.062, 0.16)
    motor(0, 0.03, -0.9, 0.075, 0.16)


# --- Rebeldes: cazas largos y ligeros ----------------------------------------------

def rebelde_corsario():
    # Dos brazos largos unidos por el ala y la cabina en el centro.
    c = casco(curva([(-0.5, 0.07, 0.06, 0.06), (-0.3, 0.1, 0.09, 0.08), (0.05, 0.095, 0.085, 0.075), (0.35, 0.05, 0.045, 0.05, -0.01), (0.55, 0.015, 0.015, 0.018, -0.02)], 2), CASCO, 16, 2.6)
    casco(curva([(-0.14, 0.02, 0.01, 0.01), (-0.04, 0.05, 0.045, 0.02), (0.14, 0.05, 0.048, 0.02), (0.32, 0.015, 0.012, 0.01)], 3), CRISTAL, 14, en=(0, 0.06, 0))
    ala([(-0.4, 0.0, -0.12, 0.34, 0.03), (0.0, 0.02, 0.0, 0.46, 0.06), (0.4, 0.0, -0.12, 0.34, 0.03)], PANEL)
    par(casco, curva([(-0.72, 0.05, 0.06, 0.06), (-0.55, 0.065, 0.08, 0.075), (-0.1, 0.055, 0.065, 0.065), (0.35, 0.035, 0.04, 0.045), (0.8, 0.02, 0.018, 0.022), (0.96, 0.005, 0.005, 0.005)], 2), CASCO, 14, 3, en=(0.36, 0, 0))
    par(casco, [(0.36, 0.037, 0.043, 0.048), (0.46, 0.034, 0.039, 0.043)], DETALLE, 14, 3, en=(0.36, 0, 0))
    par(casco, [(-0.32, 0.066, 0.078, 0.076), (-0.24, 0.064, 0.076, 0.074)], DETALLE, 14, 3, en=(0.36, 0, 0))
    par(ala, [(0.4, 0.02, -0.25, 0.4, 0.04), (0.6, 0.12, -0.42, 0.26, 0.02), (0.72, 0.2, -0.54, 0.16, 0.008)], CASCO)
    par(ala, [(0.36, -0.05, -0.3, 0.3, 0.03), (0.37, -0.14, -0.44, 0.2, 0.018), (0.38, -0.22, -0.58, 0.1, 0.008)], PANEL)
    par(ala, [(0.6, 0.12, -0.41, 0.06, 0.025), (0.72, 0.2, -0.53, 0.04, 0.012)], DETALLE)
    par(cilindro, (0.72, 0.2, -0.38), 0.01, 0.42, PANEL, lados=8)
    par(caja, (0.3, 0.06, -0.45), (0.05, 0.04, 0.22), PANEL, 0.008, delante=(0.7, 0.5))
    esfera((0, 0.085, -0.25), (0.04, 0.035, 0.04), DETALLE, 16, 10)
    caja((0, 0.08, -0.38), (0.06, 0.04, 0.16), PANEL, 0.008, delante=(0.7, 0.7))
    par(tubo, [(0.09, 0.05, -0.35), (0.16, 0.065, -0.4), (0.3, 0.06, -0.38)], 0.012, PANEL)
    sembrar(c, 8, ((0.02, 0.08), (0, 0), (-0.45, -0.15)), PANEL, 14, (0.012, 0.035), (0.004, 0.009))
    motores(0.36, 0.0, -0.88, 0.065, 0.18)
    motor(0, 0.0, -0.64, 0.05, 0.16)


def rebelde_corbeta():
    c = casco([(-0.62, 0.13, 0.11, 0.09), (-0.5, 0.16, 0.13, 0.11), (-0.1, 0.12, 0.1, 0.09), (0.25, 0.09, 0.075, 0.07), (0.5, 0.075, 0.06, 0.06)], CASCO, 16, 3.2, 0.007, fase=0.5)
    # Proa ancha en forma de martillo redondeado.
    casco(curva([(0.42, 0.09, 0.05, 0.05), (0.56, 0.24, 0.065, 0.065), (0.72, 0.27, 0.06, 0.06), (0.88, 0.2, 0.035, 0.045), (0.96, 0.1, 0.012, 0.02)], 2), CASCO, 22, 2.8)
    par(casco, [(0.5, 0.03, 0.04, 0.04), (0.56, 0.045, 0.06, 0.06), (0.74, 0.045, 0.06, 0.06), (0.84, 0.02, 0.03, 0.03)], PANEL, 12, 3, 0.005, en=(0.27, 0, 0), fase=0.5)
    par(placa, [(0.08, 0.56), (0.12, 0.88), (0.2, 0.82), (0.2, 0.56)], 0.02, DETALLE, en=(0, 0.052, 0), rot=(3, 0, 0), bisel=0.004)
    caja((0, 0.085, 0.62), (0.12, 0.055, 0.16), CASCO, 0.01, arriba=(0.7, 0.6), delante=(0.7, 0.7))
    caja((0, 0.092, 0.69), (0.075, 0.018, 0.02), CRISTAL, 0.003, rot=(-28, 0, 0))
    for z in (-0.02, 0.14, 0.3):
        w = 0.112 - z * 0.08
        casco([(z - 0.02, w + 0.012, w, w * 0.9), (z + 0.02, w + 0.008, w - 0.004, w * 0.87)], PANEL, 16, 3.2, 0.003, fase=0.5)
    # Panel solar y aletas.
    par(caja, (0.2, 0.0, -0.05), (0.18, 0.02, 0.05), PANEL, 0.004)
    par(placa, [(0.26, 0.14), (0.52, 0.02), (0.52, -0.28), (0.26, -0.2)], 0.016, PANEL, en=(0, 0, 0), bisel=0.004)
    for x in (0.32, 0.39, 0.46):
        par(caja, (x, 0.01, -0.08), (0.008, 0.008, 0.28), DETALLE, 0.001)
    placa([(-0.58, 0.1), (-0.2, 0.09), (-0.45, 0.2), (-0.62, 0.32), (-0.7, 0.32), (-0.66, 0.2)], 0.02, CASCO, "zy", bisel=0.006)
    placa([(-0.6, 0.22), (-0.5, 0.22), (-0.62, 0.32), (-0.7, 0.32)], 0.026, DETALLE, "zy", bisel=0.003)
    par(tubo, [(0.07, 0.07, 0.45), (0.1, 0.1, 0.2), (0.1, 0.11, -0.1), (0.1, 0.12, -0.35)], 0.012, DETALLE)
    torreta(0.0, 0.1, 0.05, 0.8)
    torreta(0.0, -0.08, 0.15, 0.7, -1)
    antena(0.06, 0.1, -0.1, 0.16)
    sembrar(c, 16, ((0.02, 0.14), (0, 0), (-0.55, 0.0)), PANEL, 15, (0.015, 0.05), (0.005, 0.014))
    # Racimo de motores.
    for x, y, r in ((0.1, 0.07, 0.062), (0.1, -0.055, 0.062), (0.2, 0.01, 0.05)):
        motores(x, y, -0.86, r, 0.26)
    motor(0, 0.01, -0.9, 0.05, 0.28)


NAVES = [imperial_acorazado, imperial_crucero, imperial_fragata, imperial_caza, imperial_transporte,
         alien_manta, alien_creciente, pirata_asaltante, pirata_ariete, civil_carguero, civil_lanzadera,
         rebelde_corsario, rebelde_corbeta]
GRANDES = {"imperial_acorazado", "imperial_crucero", "imperial_transporte", "civil_carguero", "civil_lanzadera", "rebelde_corbeta", "pirata_ariete"}


def texturas(ob, nombre):
    """Chapas, juntas, desgaste, suciedad y ventanas. El gris multiplica al color de cada pueblo."""
    h = t.Horno(ob, 1024, 0.22, 0.007)
    p, parte = h.pos, h.parte
    organica = nombre.startswith("alien")
    pirata = nombre.startswith("pirata")
    grano = t.ruido(p, 60, 1, 3)
    mancha = t.ruido(p, 5, 2, 5)
    chorro = t.ruido(p * np.array([1, 1, 0.12]), 38, 3, 3)
    metal = np.isin(parte, (CASCO, PANEL))
    if organica:
        celdas = t.ruido(p * np.array([1, 1, 0.5]), 26, 5, 2)
        vetas = np.abs(t.ruido(p * np.array([1, 1, 0.35]), 11, 6, 3) - 0.5) * 2
        surco = 1 - t.suave(0.0, 0.09, vetas)
        altura = 0.004 * celdas - 0.004 * surco
        gris = 0.72 + 0.3 * (celdas - 0.5) - 0.3 * surco + 0.25 * (mancha - 0.5)
        rugoso = 0.34 + 0.2 * (mancha - 0.5) + 0.2 * surco
        met = np.where(metal, 0.25, 0.0)
        junta = surco
    else:
        gruesa, azar, au, av, ancho = t.paneles(p, h.nor, 0.085, 0.26, 0.0026, len(nombre))
        fina, azar2, _, _, _ = t.paneles(p + 0.013, h.nor, 0.0283, 0.075, 0.0018, len(nombre) + 3)
        con_fina = azar > 0.6
        junta = np.maximum(gruesa, np.where(con_fina, fina * 0.8, 0))
        remache = (np.hypot((au % 0.026) - 0.013, np.minimum(av, 0.085 - av) - 0.011) < 0.0026) & (azar < 0.45)
        junta = np.where(metal, junta, gruesa * 0.6 * (parte == DETALLE))
        remache = remache & metal
        altura = -0.0035 * junta + 0.0016 * remache + 0.0014 * (azar > 0.75) + 0.0008 * np.where(con_fina, azar2 > 0.6, 0)
        gris = 0.76 + 0.2 * (azar - 0.5) + np.where(con_fina, 0.14 * (azar2 - 0.5), 0) - 0.42 * junta - 0.12 * remache
        gris += 0.16 * (mancha - 0.5) - (0.5 if pirata else 0.22) * t.suave(0.55, 0.85, chorro) * t.suave(0.35, 0.65, mancha)
        rugoso = 0.42 + 0.22 * (azar - 0.5) + 0.25 * junta + 0.25 * (mancha - 0.5)
        met = np.where(metal, 0.4, 0.15)
    # Aristas gastadas: el metal asoma donde roza.
    filo = t.suave(0.05, 0.3, h.filo) * t.suave(0.35, 0.6, grano * 0.5 + mancha * 0.5 + (0.12 if pirata else 0.03))
    if not organica:
        gris += 0.4 * filo * metal
        rugoso -= 0.12 * filo
        met = met + 0.3 * filo * metal
    gris *= 0.35 + 0.65 * h.ao ** 1.2
    gris *= 1 + 0.08 * (grano - 0.5)
    color = np.repeat(np.clip(gris, 0.02, 1)[..., None], 3, -1)
    # Hollín junto a las toberas.
    cola = 1 - 0.55 * t.suave(-0.6, -0.95, p[..., 2]) * (parte == PANEL)
    color *= cola[..., None]
    if pirata:
        oxido = t.suave(0.56, 0.72, mancha * 0.7 + chorro * 0.3) * metal
        color = color * (1 - oxido[..., None]) + color * np.array([1.0, 0.42, 0.2]) * oxido[..., None]
        rugoso += 0.3 * oxido
    vidrio = parte == CRISTAL
    color[vidrio] = np.array([0.012, 0.03, 0.05]) * (0.6 + 0.8 * mancha[vidrio])[..., None]
    rugoso = np.where(vidrio, 0.08, rugoso)
    met = np.where(vidrio, 0.6, met)
    encendido = parte == MOTOR
    color[encendido] = 1
    luz = np.zeros_like(color)
    luz[vidrio] = np.array([0.05, 0.16, 0.2]) * (0.5 + mancha[vidrio])[..., None]
    if nombre in GRANDES:
        # Hileras de ventanas en los costados.
        fila = np.floor(p[..., 1] / 0.024)
        hueco = np.floor(p[..., 2] / 0.0125)
        dentro = (np.abs(p[..., 1] / 0.024 - fila - 0.5) < 0.16) & (np.abs(p[..., 2] / 0.0125 - hueco - 0.5) < 0.27)
        tira = t._azar3(fila + 90, np.floor(p[..., 2] / 0.15) + 90, fila * 0 + 3, 5) > 0.62
        viva = t._azar3(fila + 90, hueco + 900, np.sign(p[..., 0]) + 5, 9)
        ventana = dentro & tira & (viva > 0.25) & (np.abs(h.nor[..., 0]) > 0.7) & np.isin(parte, (CASCO,)) & (junta < 0.1)
        tono = np.where(viva[..., None] > 0.8, t.hexa("#9fdcff"), t.hexa("#ffd890"))
        luz = np.where(ventana[..., None], tono, luz)
    if organica:
        brillo = junta * t.suave(0.5, 0.75, mancha) * (parte == PANEL)
        luz += brillo[..., None] * 0.35
    normal = h.normales(altura.astype(np.float32), 0.6)
    base = f"{DESTINO}/{nombre}"
    t.guardar(base + "_color.jpg", t.a_srgb(color))
    t.guardar(base + "_normal.jpg", normal, 92)
    t.guardar(base + "_orm.jpg", np.stack([h.ao, np.clip(rugoso, 0.06, 1), np.clip(met, 0, 1)], -1)[::2, ::2])
    t.guardar(base + "_luz.jpg", t.a_srgb(luz), 88)
    return base


def llamas():
    """Conos de los motores; v va de 0 en la tobera a 1 en la punta."""
    import bmesh
    from mathutils import Vector
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    n = 12
    zm = sum(e[2] for e in estelas) / len(estelas)
    for x, y, z, r, largo in estelas:
        pasos = [(0, 0.95), (0.12, 1.0), (0.45, 0.62), (1, 0.05)]
        filas = [[bm.verts.new((x + math.cos(2 * math.pi * i / n) * r * k, y + math.sin(2 * math.pi * i / n) * r * k, z - zm - f * largo)) for i in range(n)] for f, k in pasos]
        for j in range(len(pasos) - 1):
            for i in range(n):
                q = (i + 1) % n
                cara = bm.faces.new((filas[j][i], filas[j][q], filas[j + 1][q], filas[j + 1][i]))
                cara.smooth = True
                for lazo, (u, v) in zip(cara.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                    lazo[uv].uv = (u / n, 1 - pasos[v][0])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.transform(t.A_BLENDER)
    malla = bpy.data.meshes.new("Estela")
    bm.to_mesh(malla)
    ob = bpy.data.objects.new("Estela", malla)
    ob.location = (0, -zm, 0)
    bpy.context.collection.objects.link(ob)
    malla.materials.append(bpy.data.materials.new("GenEstela"))
    return ob


def animar(ob, clave, cuadros):
    for cuadro, valor in cuadros:
        setattr(ob, clave, valor)
        ob.keyframe_insert(clave, frame=cuadro)
    ad = ob.animation_data
    accion = ad.action
    ad.action = None
    pista = ad.nla_tracks.new()
    pista.name = "Idle"
    pista.strips.new("Idle", 0, accion)


def crear(modelar, vista=None):
    nombre = modelar.__name__
    t.vaciar()
    estelas.clear()
    modelar()
    ob = t.unir(nombre)
    base = texturas(ob, nombre)
    usadas = np.empty(len(ob.data.polygons), int)
    ob.data.attributes["parte"].data.foreach_get("value", usadas)
    usadas -= 1
    ob.data.materials.clear()
    lugar = {}
    for i, clave in enumerate(NOMBRES):
        if (usadas == i).any():
            lugar[i] = len(ob.data.materials)
            ob.data.materials.append(t.material(clave, base, "luz"))
    ob.data.polygons.foreach_set("material_index", [lugar[u] for u in usadas])
    ob.data.attributes.remove(ob.data.attributes["parte"])
    if vista:
        paleta = {"imperial": 0, "alien": 1, "pirata": 2, "civil": 3, "rebelde": 4}[nombre.split("_")[0]]
        colores = [("#565c66", "#3a3e45", "#d4b45a", "#4ecdc4"), ("#2a1840", "#4a2a70", "#9a6cff", "#6cf0d0"), ("#5c4630", "#4a3e34", "#c4453c", "#e8a83a"),
                   ("#c8cdd4", "#7d848f", "#4ecdc4", "#8ecae6"), ("#d8d3c4", "#8a8578", "#e0685c", "#4ecdc4")][paleta]
        for mat in ob.data.materials:
            i = NOMBRES.index(mat.name.split(".")[0])
            nodos, une = mat.node_tree.nodes, mat.node_tree.links.new
            bsdf = next(x for x in nodos if x.type == "BSDF_PRINCIPLED")
            if i == CRISTAL:
                continue
            mezcla = nodos.new("ShaderNodeVectorMath")
            mezcla.operation = "MULTIPLY"
            une(bsdf.inputs["Base Color"].links[0].from_socket, mezcla.inputs[0])
            mezcla.inputs[1].default_value = t.hexa(colores[i]) * 1.6
            une(mezcla.outputs[0], bsdf.inputs["Base Color"])
            if i == MOTOR:
                une(mezcla.outputs[0], bsdf.inputs["Emission Color"])
                bsdf.inputs["Emission Strength"].default_value = 3
        t.retrato(f"{vista}/{nombre}.png", (2.0, 1.25, 2.2), (0, 0, 0), lente=55)
        t.retrato(f"{vista}/{nombre}_b.png", (-1.6, 0.9, -2.5), (0, 0, 0), lente=55)
        return
    raiz = bpy.data.objects.new("Nave", None)
    bpy.context.collection.objects.link(raiz)
    llama = llamas()
    ob.parent = llama.parent = raiz
    animar(raiz, "location", [(0, (0, 0, 0)), (30, (0, 0, 0.012)), (60, (0, 0, 0)), (90, (0, 0, -0.012)), (120, (0, 0, 0))])
    animar(llama, "scale", [(0, (1, 1, 1)), (13, (1, 1.18, 1)), (31, (1, 0.9, 1)), (52, (1, 1.12, 1)), (74, (1, 0.94, 1)), (97, (1, 1.2, 1)), (120, (1, 1, 1))])
    t.exportar(DESTINO / f"{nombre}.gltf")


if __name__ == "__main__":
    args = sys.argv[1:]
    vista = None
    if "--vista" in args:
        i = args.index("--vista")
        vista = args[i + 1]
        del args[i:i + 2]
    for modelar in NAVES:
        if not args or modelar.__name__ in args:
            crear(modelar, vista)
