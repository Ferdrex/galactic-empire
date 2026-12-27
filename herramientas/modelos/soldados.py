"""Modela los soldados, los anima y los guarda en assets/models/troops.

Uso: python3 herramientas/modelos/soldados.py [nombre ...] [--vista carpeta]
Medidas en metros, con los pies en el suelo y mirando hacia +z. La izquierda del soldado es +x.
"""
import json
import math
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Quaternion, Vector

import taller as t
from taller import caja, cascara, casco, cilindro, curva, esfera, espejo, placa, torno, tramo, tubo

DESTINO = t.MODELOS / "troops"
t.LIGERO = True

# --- Esqueleto --------------------------------------------------------------

PUNTOS = {
    "hips": ((0, 0.98, 0), (0, 1.1, 0)), "spine": ((0, 1.1, 0), (0, 1.27, 0)), "chest": ((0, 1.27, 0), (0, 1.5, -0.01)),
    "neck": ((0, 1.5, -0.01), (0, 1.58, 0)), "head": ((0, 1.58, 0), (0, 1.8, 0)),
    "upper_arm.L": ((0.19, 1.45, -0.01), (0.355, 1.225, -0.02)), "forearm.L": ((0.355, 1.225, -0.02), (0.5, 1.005, 0.01)),
    "hand.L": ((0.5, 1.005, 0.01), (0.555, 0.92, 0.02)),
    "thigh.L": ((0.095, 0.95, 0), (0.115, 0.52, 0.015)), "shin.L": ((0.115, 0.52, 0.015), (0.125, 0.09, -0.02)),
    "foot.L": ((0.125, 0.09, -0.02), (0.13, 0.03, 0.13)),
    "arma": ((0, 0.9, 0.9), (0, 0.9, 1.1)),
}
PADRES = {"hips": None, "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck", "upper_arm.L": "chest", "forearm.L": "upper_arm.L",
          "hand.L": "forearm.L", "thigh.L": "hips", "shin.L": "thigh.L", "foot.L": "shin.L", "arma": "chest"}
for _n in [n for n in PUNTOS if n.endswith(".L")]:
    _r = _n[:-1] + "R"
    PUNTOS[_r] = tuple((-p[0], p[1], p[2]) for p in PUNTOS[_n])
    PADRES[_r] = PADRES[_n].replace(".L", ".R")
P = {n: (Vector(a), Vector(b)) for n, (a, b) in PUNTOS.items()}
ARMA = P["arma"][0]
TRONCO = ["hips", "spine", "chest", "neck", "head"]
HOMBRO, CODO, MUNECA = P["upper_arm.L"][0], P["forearm.L"][0], P["hand.L"][0]
CADERA, RODILLA, TOBILLO = P["thigh.L"][0], P["shin.L"][0], P["foot.L"][0]


def flexible(ob, cadena, margen=0.06):
    """La pieza se dobla con varios huesos seguidos."""
    ob["cadena"] = json.dumps(cadena)
    ob["margen"] = margen
    return ob


def falda(ob, arriba=1.0, abajo=0.5, fuerza=0.8):
    """Tela que cuelga de la cintura y sigue a las piernas."""
    ob["falda"] = json.dumps([arriba, abajo, fuerza])
    return ob


def capa(ob):
    ob["capa"] = 1
    return ob


def pesar():
    """Reparte los vértices de las piezas flexibles entre sus huesos."""
    inv = t.A_BLENDER.inverted()
    for ob in [o for o in bpy.context.collection.objects if o.name.startswith("pieza")]:
        def pon(i, hueso, peso):
            if peso > 0.001:
                (ob.vertex_groups.get(hueso) or ob.vertex_groups.new(name=hueso)).add([i], peso, "REPLACE")
        if "cadena" in ob:
            cadena = json.loads(ob["cadena"])
            m = ob["margen"]
            for v in ob.data.vertices:
                p = inv @ v.co
                mejor = None
                largo = 0
                cortes = []
                for h in cadena:
                    a, b = P[h]
                    d = b - a
                    k = min(max((p - a).dot(d) / d.length_squared, 0), 1)
                    dist = (p - a - d * k).length
                    if mejor is None or dist < mejor[0]:
                        mejor = (dist, largo + k * d.length)
                    largo += d.length
                    cortes.append(largo)
                s, resto = mejor[1], 1.0
                for h, c in zip(cadena, cortes[:-1] + [1e9]):
                    pasa = float(t.suave(c - m, c + m, s)) if c < 1e8 else 0.0
                    pon(v.index, h, resto * (1 - pasa))
                    resto *= pasa
        elif "falda" in ob:
            arriba, abajo, fuerza = json.loads(ob["falda"])
            for v in ob.data.vertices:
                p = inv @ v.co
                k = min(max((arriba - p.y) / (arriba - abajo), 0), 1) ** 0.7 * fuerza
                izq = float(t.suave(-0.09, 0.09, p.x))
                pon(v.index, "hips", 1 - k)
                pon(v.index, "thigh.L", k * izq)
                pon(v.index, "thigh.R", k * (1 - izq))
        elif "capa" in ob:
            for v in ob.data.vertices:
                p = inv @ v.co
                k = float(t.suave(1.35, 0.8, p.y))
                pon(v.index, "chest", 1 - k)
                pon(v.index, "hips", k)


# --- Cuerpo común --------------------------------------------------------------

def par(ob):
    espejo(*(ob if isinstance(ob, list) else [ob]))
    return ob


def cuerpo(torso, brazo, pierna, mano, cuello, grueso=1.0):
    """Traje interior: tronco, brazos, piernas, cuello y manos cerradas."""
    g = grueso
    flexible(tramo((0, 0.9, 0), (0, 1.52, -0.01), curva([(0, 0.1 * g, 0.085 * g, 0.09 * g), (0.12, 0.158 * g, 0.105 * g, 0.12 * g), (0.3, 0.135 * g, 0.098 * g, 0.092 * g),
             (0.5, 0.142 * g, 0.105 * g, 0.092 * g), (0.75, 0.172 * g, 0.125 * g, 0.11 * g), (0.9, 0.165 * g, 0.095 * g, 0.105 * g), (1, 0.075, 0.06, 0.07)], 2), torso, 2.4, 18), ["hips", "spine", "chest"], 0.08)
    flexible(tramo((0, 1.47, -0.01), (0, 1.62, 0.0), [(0, 0.075, 0.07, 0.075), (0.4, 0.068, 0.066, 0.07), (1, 0.064, 0.062, 0.066)], cuello, 2, 12), ["chest", "neck", "head"], 0.03)
    codo = (CODO - HOMBRO).length / ((CODO - HOMBRO).length + (MUNECA - CODO).length)
    par(flexible(tramo(HOMBRO, MUNECA, curva([(-0.05, 0.04, 0.045, 0.045), (0.06, 0.062 * g, 0.066 * g, 0.066 * g), (0.25, 0.052 * g, 0.058 * g, 0.055 * g), (codo, 0.043 * g, 0.044 * g, 0.047 * g),
             (0.64, 0.046 * g, 0.047 * g, 0.046 * g), (1, 0.03, 0.028, 0.028)], 2), brazo, 2, 12), ["upper_arm.L", "forearm.L"], 0.045))
    par(flexible(tramo(CADERA + Vector((0, 0.02, 0)), TOBILLO, curva([(0, 0.082 * g, 0.092 * g, 0.105 * g), (0.15, 0.086 * g, 0.092 * g, 0.095 * g), (0.4, 0.064 * g, 0.068 * g, 0.064 * g), (0.5, 0.055 * g, 0.06 * g, 0.054 * g),
             (0.65, 0.055 * g, 0.05 * g, 0.066 * g), (0.85, 0.041 * g, 0.042 * g, 0.045 * g), (1.0, 0.042, 0.045, 0.05)], 2), pierna, 2, 14), ["thigh.L", "shin.L"], 0.06))
    # Mano cerrada alrededor de la empuñadura.
    d, _, _ = t._marco(MUNECA, P["hand.L"][1], (0, 0, 1))
    f = Vector((0, 0, 1))
    f = (f - d * f.dot(d)).normalized()
    palma = d.cross(f) * -1
    palma = -palma if palma.x > 0 else palma
    base = Matrix((palma, f, d)).transposed()
    def pon(ob):
        ob.data.transform(t.A_BLENDER @ Matrix.Translation(MUNECA) @ base.to_4x4() @ t.A_BLENDER.inverted())
        return ob
    piezas = [pon(caja((-0.004, 0, 0.042), (0.034, 0.078, 0.076), mano, 0.012, hueso="hand.L", tramos=2))]
    for i in range(4):
        y = 0.03 - i * 0.02
        r = 0.0105 - abs(i - 1.2) * 0.0008
        piezas.append(pon(tubo([(-0.006, y, 0.076), (0.008, y, 0.1), (0.032, y, 0.106), (0.05, y, 0.092), (0.05, y, 0.07), (0.036, y, 0.06)], r, mano, 6, hueso="hand.L")))
    piezas.append(pon(tubo([(0.0, 0.036, 0.02), (0.022, 0.052, 0.04), (0.046, 0.05, 0.062), (0.056, 0.032, 0.074)], 0.0125, mano, 7, r2=0.01, hueso="hand.L")))
    if base.determinant() < 0:
        for p in piezas:
            p.data.flip_normals()
    par(piezas)


def bota(parte, suela, alto=0.2, g=1.0):
    par([casco([(-0.105, 0.036 * g, 0.04, 0.045, 0.075, 0.127), (-0.085, 0.046 * g, 0.075, 0.055, 0.075, 0.127), (0.0, 0.05 * g, 0.075, 0.055, 0.075, 0.13), (0.07, 0.052 * g, 0.032, 0.052, 0.072, 0.132),
                (0.14, 0.05 * g, 0.016, 0.045, 0.064, 0.133), (0.185, 0.03 * g, 0.004, 0.035, 0.055, 0.133)], parte, 14, 2.8, hueso="foot.L"),
         casco([(-0.112, 0.04 * g, 0.014, 0.014, 0.014, 0.127), (-0.03, 0.05 * g, 0.014, 0.014, 0.014, 0.129), (0.09, 0.058 * g, 0.014, 0.014, 0.014, 0.133), (0.16, 0.05 * g, 0.014, 0.013, 0.015, 0.134), (0.2, 0.026 * g, 0.01, 0.007, 0.02, 0.134)],
               suela, 14, 4, 0.003, hueso="foot.L"),
         tramo((0.124, 0.1 + alto, 0.0), (0.126, 0.09, -0.02), [(0, 0.062 * g, 0.06 * g, 0.072 * g), (0.08, 0.06 * g, 0.058 * g, 0.07 * g), (1, 0.05 * g, 0.054 * g, 0.058 * g)], parte, 2.3, 14, bisel=0.004, hueso="shin.L")])


def cinturon(parte, hebilla, y=1.03, g=1.0, bolsas=None):
    tramo((0, y - 0.025, 0), (0, y + 0.025, 0), [(0, 0.165 * g, 0.12 * g, 0.127 * g), (1, 0.16 * g, 0.117 * g, 0.122 * g)], parte, 2.5, 20, bisel=0.005, hueso="hips")
    caja((0, y, 0.122 * g), (0.07, 0.06, 0.022), hebilla, 0.007, hueso="hips")
    if bolsas is not None:
        for x, z, giro in ((0.085, 0.112, 18), (0.15, 0.06, 62), (0.15, -0.055, 115)):
            par([caja((x * g, y - 0.028, z * g), (0.06, 0.085, 0.038), bolsas, 0.009, (0, giro, 0), hueso="hips", tramos=2),
                 caja((x * g * 1.03, y - 0.002, z * g * 1.05), (0.064, 0.035, 0.04), bolsas, 0.006, (0, giro, 0), hueso="hips")])


def fusil(parte, detalle, luz, tipo):
    """El arma mira a +z con la empuñadura en el origen. Devuelve la boca del cañón."""
    o = ARMA
    def c(en, tam, p, bisel=0.004, rot=(0, 0, 0), **kw):
        return caja(tuple(o + Vector(en)), tam, p, bisel, rot, hueso="arma", **kw)
    def z(en, r, largo, p, **kw):
        return cilindro(tuple(o + Vector(en)), r, largo, p, hueso="arma", **kw)
    if tipo == "lanza":
        z((0, 0, 0.12), 0.0145, 1.75, parte, lados=8)
        for a in (-0.42, -0.36, 0.2, 0.26, 0.62, 0.66, 0.7):
            z((0, 0, a), 0.019, 0.025, detalle, lados=8, bisel=0.003)
        placa([(-0.02, 0), (-0.055, 0.1), (-0.028, 0.13), (-0.016, 0.3), (0, 0.36), (0.016, 0.3), (0.028, 0.13), (0.055, 0.1), (0.02, 0)], 0.018, detalle, "xz", tuple(o + Vector((0, 0, 0.93))), (0, 0, 90), 0.007, hueso="arma")
        torno([(0, 0.004), (0.045, 0.024), (0.09, 0.018), (0.16, 0.001)], luz, tuple(o + Vector((0, 0, 0.92))), lados=6, hueso="arma")
        for s in (-1, 1):
            tubo([o + Vector((0, 0, 0.88)), o + Vector((s * 0.05, 0.0, 0.92)), o + Vector((s * 0.055, 0, 1.0)), o + Vector((s * 0.02, 0, 1.08))], 0.009, detalle, 6, r2=0.003, hueso="arma")
            placa([(0, 0), (0.05, -0.05), (0.045, -0.2), (0.02, -0.24), (-0.01, -0.12)], 0.005, 7, "xy", tuple(o + Vector((s * 0.018, -0.01, 0.66))), (0, 70 * s, 14 * s), 0.0, hueso="arma")
        return 1.3
    largo = {"imperio": 0.62, "industrial": 0.78, "avanzado": 0.58, "elite": 0.92}[tipo]
    c((0, -0.055, -0.012), (0.03, 0.115, 0.045), parte, 0.008, (-14, 0, 0))
    if tipo in ("imperio", "industrial"):
        c((0, 0.03, 0.06), (0.045, 0.07, 0.3), parte, 0.008)
        c((0, 0.02, -0.17), (0.036, 0.05, 0.2), detalle if tipo == "industrial" else parte, 0.01, (4, 0, 0))
        c((0, 0.0, -0.285), (0.04, 0.125, 0.045), detalle if tipo == "industrial" else parte, 0.01)
        c((0, 0.022, 0.32), (0.05, 0.052, 0.27), detalle, 0.01, arriba=(0.7, 1))
        z((0, 0.036, largo * 0.78), 0.0125, largo * 0.55, parte, lados=10)
        z((0, 0.036, largo + 0.02), 0.021, 0.075, parte, lados=10, bisel=0.004)
        c((0, -0.05, 0.13), (0.03, 0.13, 0.055), parte, 0.006, (12, 0, 0))
        z((0, 0.092, 0.08), 0.02, 0.15, parte, lados=12, bisel=0.003)
        z((0, 0.092, 0.156), 0.016, 0.004, luz, lados=12)
        c((0, 0.072, 0.08), (0.018, 0.03, 0.06), parte, 0.003)
        for k in range(4):
            c((0, 0.052, 0.24 + k * 0.045), (0.028, 0.012, 0.02), parte, 0.002)
        for s in (-1, 1):
            c((s * 0.0245, 0.036, 0.075), (0.004, 0.014, 0.13), luz, 0.001)
        if tipo == "industrial":
            for k in range(5):
                z((0, 0.036, 0.5 + k * 0.045), 0.026, 0.014, detalle if k % 2 else parte, lados=12, bisel=0.002)
            tubo([o + Vector(v) for v in ((0.025, 0.02, 0.0), (0.06, -0.02, 0.06), (0.05, -0.01, 0.2), (0.02, 0.02, 0.3))], 0.007, parte, 6, hueso="arma")
    else:
        cuerpo_arma = [(-0.3, 0.02, 0.03, 0.055), (-0.26, 0.026, 0.035, 0.06), (-0.1, 0.022, 0.035, 0.03), (0.0, 0.028, 0.055, 0.025), (0.2, 0.03, 0.06, 0.03), (0.36, 0.024, 0.045, 0.03), (0.42, 0.016, 0.02, 0.02)]
        ob = casco([(a, w, u, d, 0.02) for a, w, u, d in cuerpo_arma], parte, 12, 3, 0.004, en=tuple(o), hueso="arma")
        for s in (-1, 1):
            c((s * 0.028, 0.03, 0.12), (0.005, 0.016, 0.2), luz, 0.002)
            c((s * 0.016, 0.03, largo * 0.8), (0.01, 0.035, largo * 0.5), detalle, 0.004, delante=(0.8, 0.5))
        z((0, 0.03, largo * 0.8), 0.009, largo * 0.45, luz, lados=8)
        z((0, 0.03, largo + 0.01), 0.022, 0.04, parte, lados=12, bisel=0.004)
        if tipo == "elite":
            for k in range(3):
                z((0, 0.03, 0.5 + k * 0.13), 0.032, 0.022, parte, lados=12, bisel=0.004)
            placa([(0.3, 0.0), (0.86, 0.0), (0.98, -0.03), (0.7, -0.075), (0.36, -0.05)], 0.01, detalle, "zy", tuple(o), bisel=0.003, hueso="arma")
            z((0, 0.105, 0.08), 0.018, 0.2, parte, lados=12, bisel=0.003)
            z((0, 0.105, 0.182), 0.014, 0.004, luz, lados=12)
            c((0, 0.08, 0.08), (0.014, 0.03, 0.1), parte, 0.003)
    return largo + 0.05


def pierna_blindada(parte, borde, rodilla, g=1.0, exp=2.4):
    par([cascara(CADERA, RODILLA, [(0.16, 0.1 * g, 0.108 * g, 0.1 * g, 0, 18), (0.3, 0.102 * g, 0.11 * g, 0.1 * g), (0.7, 0.083 * g, 0.092 * g, 0.08 * g), (0.8, 0.072 * g, 0.082 * g, 0.07 * g, 0, 26)], -50, 165, 0.012, parte, exp, hueso="thigh.L"),
         cascara(RODILLA, TOBILLO, [(0.12, 0.066 * g, 0.074 * g, 0.075 * g, 0, 34), (0.22, 0.07 * g, 0.076 * g, 0.082 * g), (0.6, 0.066 * g, 0.07 * g, 0.076 * g), (0.84, 0.07 * g, 0.082 * g, 0.078 * g, 0, 10)], -38, 218, 0.011, parte, exp, hueso="shin.L"),
         esfera(tuple(RODILLA + Vector((0.002, 0.005, 0.048 * g))), (0.058 * g, 0.075 * g, 0.036 * g), rodilla, 14, 8, hueso="shin.L"),
         placa([(-0.012, -0.3), (0.012, -0.3), (0.016, -0.12), (0, -0.09), (-0.016, -0.12)], 0.012, borde, "xy", tuple(RODILLA + Vector((0.006, 0, 0.062 * g))), (3, 0, 0), 0.003, hueso="shin.L")])


def brazo_blindado(parte, borde, g=1.0, exp=2.4):
    par([cascara(HOMBRO, CODO, [(0.42, 0.062 * g, 0.066 * g, 0.066 * g), (0.8, 0.055 * g, 0.058 * g, 0.058 * g)], -80, 170, 0.01, parte, exp, hueso="upper_arm.L"),
         tramo(CODO, MUNECA, [(0.18, 0.056 * g, 0.062 * g, 0.062 * g), (0.28, 0.06 * g, 0.064 * g, 0.064 * g), (0.8, 0.046 * g, 0.047 * g, 0.047 * g), (0.88, 0.041 * g, 0.042 * g, 0.042 * g)], parte, exp, 14, bisel=0.004, hueso="forearm.L"),
         tramo(CODO, MUNECA, [(0.76, 0.05 * g, 0.051 * g, 0.051 * g), (0.82, 0.049 * g, 0.05 * g, 0.05 * g)], borde, exp, 14, bisel=0.003, hueso="forearm.L"),
         esfera(tuple(CODO + Vector((0.012, 0.004, -0.02))), (0.045 * g, 0.045 * g, 0.045 * g), parte, 12, 8, hueso="forearm.L")])


def hombrera(parte, borde, g=1.0, capas=1, exp=2.2):
    eje0, eje1 = HOMBRO + Vector((-0.035, 0.075, 0)), HOMBRO + Vector((0.105, -0.09, 0))
    for k in range(capas):
        e = 1 + 0.1 * (capas - 1 - k)
        a, b = eje0 + Vector((0.03, -0.045, 0)) * k, eje1 + Vector((0.028, -0.05, 0)) * k
        par([cascara(a, b, [(0.0, 0.03 * g * e, 0.045 * g * e, 0.045 * g * e), (0.16, 0.075 * g * e, 0.085 * g * e, 0.085 * g * e), (0.5, 0.1 * g * e, 0.108 * g * e, 0.108 * g * e), (1.0, 0.098 * g * e, 0.11 * g * e, 0.11 * g * e)],
                     -112, 112, 0.012, parte, exp, 14, hueso="upper_arm.L"),
             cascara(a, b, [(0.93, 0.106 * g * e, 0.117 * g * e, 0.117 * g * e), (1.03, 0.106 * g * e, 0.118 * g * e, 0.118 * g * e)], -113, 113, 0.02, borde, exp, 14, bisel=0.003, hueso="upper_arm.L")])


def peto(parte, borde, g=1.0, exp=2.6, abdomen=True, centro=None):
    a, b = (0, 1.16, 0), (0, 1.5, -0.01)
    cascara(a, b, [(0.0, 0.15 * g, 0.135 * g, 0.12 * g, 0, 14), (0.3, 0.175 * g, 0.158 * g, 0.12 * g, 0, 0), (0.62, 0.19 * g, 0.168 * g, 0.12 * g, 0, 6), (0.86, 0.17 * g, 0.135 * g, 0.12 * g, 0, 20), (1.0, 0.13 * g, 0.105 * g, 0.12 * g, 0, 32)],
            -4, 184, 0.016, parte, exp, 18, hueso="chest")
    cascara(a, b, [(0.1, 0.165 * g, 0.12, 0.14 * g, 0, 10), (0.6, 0.188 * g, 0.12, 0.155 * g), (0.9, 0.165 * g, 0.12, 0.135 * g, 0, 18), (1.02, 0.12 * g, 0.12, 0.11 * g, 0, 30)], 184, 356, 0.016, parte, exp, 14, hueso="chest")
    # Pectorales y filo central.
    par(esfera((0.085 * g, 1.395, 0.122 * g), (0.094 * g, 0.066, 0.024 * g), parte, 14, 8, (6, 17, 0), hueso="chest"))
    tramo((0, 1.475, -0.005), (0, 1.565, -0.002), [(0, 0.11 * g, 0.105, 0.11), (0.4, 0.09, 0.088, 0.092), (1, 0.084, 0.082, 0.088)], borde, 2.2, 18, bisel=0.005, hueso="chest", tapas=True)
    if centro is not None:
        placa([(0, -0.06), (0.03, 0.0), (0.045, 0.06), (0, 0.045), (-0.045, 0.06), (-0.03, 0.0)], 0.016, centro, "xy", (0, 1.37, 0.17 * g), (-4, 0, 0), 0.005, hueso="chest")
    if abdomen:
        for k in range(3):
            y = 1.065 + k * 0.045
            cascara((0, y, 0), (0, y + 0.052, 0), [(0, 0.148 * g, 0.122 * g, 0.12, 0, 6), (1, 0.152 * g, 0.128 * g, 0.12)], 12, 168, 0.014, parte, exp, 12, hueso="spine")


def faldones(parte, borde, g=1.0):
    """Placas que cuelgan del cinturón a los costados."""
    par([cascara((0.02, 1.02, 0), (0.05, 0.82, 0), [(0, 0.155 * g, 0.12 * g, 0.125 * g), (0.8, 0.165 * g, 0.13 * g, 0.135 * g, 0, 4), (1, 0.16 * g, 0.13 * g, 0.135 * g, 0, 14)], -42, 38, 0.012, parte, 2.5, 8, hueso="thigh.L"),
         cascara((0.02, 1.02, 0), (0.05, 0.82, 0), [(0.86, 0.172 * g, 0.137 * g, 0.142 * g, 0, 6), (1.03, 0.166 * g, 0.137 * g, 0.142 * g, 0, 17)], -42, 38, 0.02, borde, 2.5, 8, bisel=0.003, hueso="thigh.L")])


def pano(ancho0, ancho1, y0, y1, z, parte, borde=None, detras=False, peso=falda, pliegues=3, hondo=0.012, arco=0.0):
    """Tela colgante con pliegues y algo de grosor."""
    s = -1 if detras else 1
    n, m = 12, 8
    def fila(dz, sube=0):
        filas = []
        for j in range(m + 1):
            q = j / m
            w = ancho0 + (ancho1 - ancho0) * q
            y = y0 + (y1 - y0) * q
            filas.append([Vector(((i / n - 0.5) * 2 * w, y - (0.02 * math.sin(i / n * 9) * q if sube else 0),
                                  s * (z + dz + 0.05 * q * q + hondo * q * math.sin(i / n * math.pi * 2 * pliegues) - arco * (2 * i / n - 1) ** 2))) for i in range(n + 1)])
        return filas
    bm = bmesh.new()
    capas = []
    for dz in (0.004, -0.004):
        capas.append([[bm.verts.new(p) for p in f] for f in fila(dz, 1)])
    a, b = capas
    capa_parte = bm.faces.layers.int.new("parte")
    for j in range(m):
        for i in range(n):
            for k in (a, b):
                cara = bm.faces.new((k[j][i], k[j][i + 1], k[j + 1][i + 1], k[j + 1][i]))
                if borde is not None and (i in (0, n - 1) or j == m - 1):
                    cara[capa_parte] = borde + 1
        for i in (0, n):
            bm.faces.new((a[j][i], a[j + 1][i], b[j + 1][i], b[j][i]))
    for j in (0, m):
        for i in range(n):
            bm.faces.new((a[j][i], a[j][i + 1], b[j][i + 1], b[j][i]))
    return peso(t.objeto(bm, parte))


# --- Los cinco soldados -----------------------------------------------------------
# Cada parte: color, aspereza, metal y acabado.

def imperio():
    TRAJE, PLACA, ORO, ROJO, NEGRO, VISOR, LUZ = range(1, 8)
    partes = {TRAJE: ("#23242c", 0.8, 0, "tela"), PLACA: ("#cfcabd", 0.38, 0.1, "placa"), ORO: ("#d0a03c", 0.3, 0.75, "metal"), ROJO: ("#9c1f1c", 0.85, 0, "tela"),
              NEGRO: ("#1a1b20", 0.45, 0.4, "metal"), VISOR: ("#ff4a2a", 0.2, 0, "luz"), LUZ: ("#ff7a5c", 0.2, 0, "luz")}
    cuerpo(TRAJE, TRAJE, TRAJE, NEGRO, TRAJE)
    peto(PLACA, ORO, centro=ORO)
    hombrera(PLACA, ORO, 0.93, 2)
    brazo_blindado(PLACA, ORO)
    pierna_blindada(PLACA, ORO, PLACA)
    faldones(PLACA, ORO)
    bota(NEGRO, NEGRO, 0.12)
    cinturon(NEGRO, ORO, bolsas=NEGRO)
    pano(0.07, 0.085, 1.0, 0.56, 0.125, ROJO, ORO)
    pano(0.1, 0.13, 1.0, 0.5, 0.13, ROJO, ORO, True)
    # Casco: cúpula, máscara angulosa, visor estrecho y cresta de la guardia del Trono.
    def bulto(p):
        k = 1 + 0.1 * max(0, -p.z) - 0.1 * max(0, p.z) * max(0, -p.y)
        return (p.x * (1 - 0.18 * max(0, -p.y)), p.y, p.z * k)
    esfera((0, 1.695, 0.0), (0.108, 0.13, 0.125), PLACA, 22, 14, deformar=bulto, hueso="head")
    cascara((0, 1.58, 0.0), (0, 1.72, 0.0), [(0, 0.075, 0.115, 0.1, 0.01, 22), (0.35, 0.103, 0.135, 0.12, 0.008), (0.72, 0.114, 0.134, 0.13)], 0, 180, 0.02, PLACA, 2.1, 18, hueso="head")
    placa([(0.0, -0.05), (0.008, -0.04), (0.012, 0.0), (0, 0.012), (-0.012, 0.0), (-0.008, -0.04)], 0.02, ORO, "xy", (0, 1.668, 0.136), (-4, 0, 0), 0.0, hueso="head")
    cascara((0, 1.686, 0.0), (0, 1.716, 0.0), [(0, 0.111, 0.134, 0.12), (1, 0.113, 0.135, 0.12)], 14, 166, 0.02, NEGRO, 2.1, 18, bisel=0.002, hueso="head")
    cascara((0, 1.694, 0.0), (0, 1.709, 0.0), [(0, 0.114, 0.137, 0.12), (1, 0.1145, 0.1375, 0.12)], 26, 154, 0.018, VISOR, 2.1, 18, bisel=0.001, hueso="head")
    cascara((0, 1.714, 0.0), (0, 1.75, 0.0), [(0, 0.119, 0.145, 0.13), (1, 0.112, 0.13, 0.13, 0, 8)], 4, 176, 0.02, PLACA, 2.1, 18, hueso="head")
    placa([(0.14, 1.735), (0.12, 1.79), (0.05, 1.85), (-0.05, 1.875), (-0.14, 1.84), (-0.175, 1.76), (-0.16, 1.7), (-0.125, 1.76), (-0.05, 1.81), (0.05, 1.8)], 0.022, ROJO, "zy", bisel=0.006, hueso="head")
    placa([(0.15, 1.715), (0.135, 1.765), (0.06, 1.822), (-0.05, 1.838), (-0.12, 1.79), (-0.135, 1.72), (-0.1, 1.72), (0.1, 1.72)], 0.034, ORO, "zy", bisel=0.006, hueso="head")
    par([cilindro((0.112, 1.68, -0.005), 0.034, 0.022, ORO, "x", lados=16, bisel=0.004, hueso="head"),
         caja((0.05, 1.61, 0.108), (0.05, 0.035, 0.02), NEGRO, 0.005, (0, 24, 0), hueso="head")])
    # Mochila de energía.
    caja((0, 1.33, -0.19), (0.2, 0.24, 0.09), PLACA, 0.018, hueso="chest", tramos=2)
    par([cilindro((0.06, 1.33, -0.245), 0.032, 0.2, NEGRO, "y", lados=14, bisel=0.006, hueso="chest"), caja((0.0, 1.4, -0.238), (0.03, 0.05, 0.02), LUZ, 0.004, hueso="chest")][:1])
    caja((0, 1.38, -0.238), (0.02, 0.09, 0.014), LUZ, 0.003, hueso="chest")
    return partes, fusil(NEGRO, PLACA, LUZ, "imperio"), 1.2


def enemigo_primitivo():
    PIEL, CUERO, PELO, HUESO, MADERA, LUZ, PLUMA, PINTURA = 1, 2, 3, 4, 5, 6, 8, 9
    partes = {PIEL: ("#5c8078", 0.6, 0, "piel"), CUERO: ("#5a3a22", 0.75, 0, "cuero"), PELO: ("#6e5738", 0.95, 0, "pelo"), HUESO: ("#d9ccaa", 0.55, 0, "hueso"),
              MADERA: ("#6a4526", 0.7, 0, "madera"), LUZ: ("#7dffa0", 0.15, 0, "luz"), PLUMA: ("#c9b98e", 0.5, 0, "hueso"), PINTURA: ("#c2452c", 0.7, 0, "madera")}
    cuerpo(PIEL, PIEL, PIEL, PIEL, PIEL, 1.06)
    par([esfera((0.082, 1.375, 0.083), (0.088, 0.066, 0.05), PIEL, 16, 10, (4, 12, 0), hueso="chest"),
         esfera(tuple(HOMBRO + Vector((0.018, -0.022, 0))), (0.07, 0.078, 0.076), PIEL, 14, 10, hueso="upper_arm.L")])
    # Taparrabos, faja de piel y pelliza.
    pano(0.1, 0.12, 1.02, 0.6, 0.12, CUERO, PINTURA, pliegues=2)
    pano(0.13, 0.15, 1.02, 0.58, 0.13, CUERO, None, True, pliegues=2)
    par(cascara((0.02, 1.03, 0), (0.05, 0.76, 0), [(0, 0.165, 0.13, 0.135), (1, 0.185, 0.15, 0.15, 0, 6)], -52, 48, 0.014, PELO, 2.5, 8, hueso="thigh.L"))
    cinturon(CUERO, HUESO, 1.035, 1.03)
    for i in range(7):
        a = math.radians(30 + i * 20)
        torno([(0, 0.013), (0.03, 0.015), (0.075, 0.002)], HUESO, (math.cos(a) * 0.17, 1.02, math.sin(a) * 0.13), (90, 0, 0), 7, hueso="hips")
    anillo = [Vector((math.cos(a) * 0.145, 1.475 - 0.055 * max(0, math.sin(a)) + 0.02 * max(0, -math.sin(a)), math.sin(a) * 0.115 - 0.005)) for a in [2 * math.pi * i / 18 for i in range(19)]]
    tubo(anillo, 0.045, PELO, 10, hueso="chest")
    for i in range(5):
        x = (i - 2) * 0.04
        torno([(0, 0.01), (0.02, 0.012), (0.07 - abs(i - 2) * 0.012, 0.001)], HUESO if i % 2 == 0 else LUZ, (x, 1.375 - abs(i - 2) * -0.014, 0.142 - abs(x) * 0.3), (82, 0, 0), 7, hueso="chest")
    tubo([(0.14, 1.46, 0.09), (0.06, 1.3, 0.13), (-0.08, 1.13, 0.125), (-0.15, 1.05, 0.05)], 0.014, CUERO, 6, hueso="spine")
    tubo([(0.14, 1.46, -0.09), (0.05, 1.3, -0.125), (-0.08, 1.13, -0.115), (-0.15, 1.05, -0.05)], 0.014, CUERO, 6, hueso="spine")
    # Hombrera de hueso solo a un lado, con colmillos.
    cascara(HOMBRO + Vector((-0.03, 0.08, 0)), HOMBRO + Vector((0.1, -0.07, 0)), [(0, 0.04, 0.05, 0.05), (0.25, 0.09, 0.09, 0.09), (1, 0.105, 0.115, 0.115)], -105, 105, 0.014, HUESO, 2, 12, hueso="upper_arm.L")
    for dz in (-0.06, 0, 0.06):
        tubo([HOMBRO + Vector((0.07, 0.03, dz)), HOMBRO + Vector((0.13, 0.07, dz * 1.2)), HOMBRO + Vector((0.15, 0.13, dz * 1.3))], 0.018, HUESO, 7, r2=0.002, hueso="upper_arm.L")
    par([tramo(CODO, MUNECA, [(0.35, 0.05, 0.052, 0.052), (0.85, 0.042, 0.043, 0.043)], CUERO, 2, 12, bisel=0.003, hueso="forearm.L"),
         tramo(CODO, MUNECA, [(0.42, 0.054, 0.056, 0.056), (0.47, 0.054, 0.056, 0.056)], PINTURA, 2, 12, bisel=0.003, hueso="forearm.L"),
         tramo(CODO, MUNECA, [(0.7, 0.05, 0.051, 0.051), (0.75, 0.049, 0.05, 0.05)], HUESO, 2, 12, bisel=0.003, hueso="forearm.L"),
         tramo(RODILLA, TOBILLO, [(0.22, 0.075, 0.072, 0.09), (0.3, 0.078, 0.075, 0.093), (0.95, 0.062, 0.066, 0.07)], PELO, 2, 12, hueso="shin.L")])
    for k in (0.4, 0.6, 0.8):
        par(tramo(RODILLA, TOBILLO, [(k, 0.079 - k * 0.014, 0.077 - k * 0.01, 0.094 - k * 0.022), (k + 0.035, 0.0785 - k * 0.014, 0.0765 - k * 0.01, 0.093 - k * 0.022)], CUERO, 2, 12, bisel=0.002, hueso="shin.L"))
    bota(CUERO, CUERO, 0.06, 0.98)
    # Máscara tallada con cuernos y cresta de espinas.
    esfera((0, 1.695, -0.005), (0.095, 0.122, 0.112), PIEL, 18, 12, hueso="head")
    cascara((0, 1.565, 0), (0, 1.86, 0.0), [(0, 0.05, 0.12, 0.1, 0.01, 40), (0.2, 0.088, 0.135, 0.1, 0.006, 14), (0.5, 0.114, 0.138, 0.1), (0.8, 0.108, 0.128, 0.1, 0, 4), (1, 0.085, 0.11, 0.1, 0.005, 24)], 10, 170, 0.022, MADERA, 2.2, 18, bisel=0.005, hueso="head")
    par([torno([(0, 0.026), (0.012, 0.03), (0.016, 0.019)], PINTURA, (0.044, 1.712, 0.124), (0, 18, 0), 12, hueso="head"),
         torno([(0.0, 0.018), (0.017, 0.013), (0.02, 0.003)], LUZ, (0.044, 1.712, 0.124), (0, 18, 0), 10, hueso="head"),
         caja((0.048, 1.76, 0.124), (0.065, 0.02, 0.03), PINTURA, 0.006, (0, 20, -16), hueso="head"),
         tubo([(0.095, 1.78, 0.03), (0.16, 1.82, 0.04), (0.19, 1.9, 0.07), (0.17, 1.97, 0.12)], 0.026, HUESO, 9, r2=0.003, hueso="head"),
         tubo([(0.05, 1.6, 0.115), (0.062, 1.625, 0.16), (0.055, 1.67, 0.175)], 0.013, HUESO, 7, r2=0.002, hueso="head")])
    caja((0, 1.69, 0.14), (0.026, 0.085, 0.03), PINTURA, 0.008, (-6, 0, 0), arriba=(0.6, 0.8), hueso="head")
    caja((0, 1.62, 0.132), (0.075, 0.018, 0.02), CUERO, 0.005, hueso="head")
    # Cresta de espinas óseas a lo largo del cráneo; la central brilla.
    for i in range(6):
        g = math.radians(-10 + i * 27)
        d = Vector((0, math.cos(g), -math.sin(g)))
        raiz = Vector((0, 1.695, -0.01)) + Vector((0, d.y * 0.115, d.z * 0.105))
        largo = 0.15 - abs(i - 1.5) * 0.022
        tubo([raiz, raiz + d * largo * 0.55 + Vector((0, 0, -0.012)), raiz + d * largo + Vector((0, 0.0, -0.045))], 0.02, LUZ if i == 1 else PLUMA, 7, r2=0.002, hueso="head")
        if i < 4:
            par(tubo([raiz + Vector((0.04, -0.012, 0)), raiz + d * largo * 0.4 + Vector((0.065, 0, -0.02)), raiz + d * largo * 0.62 + Vector((0.08, 0, -0.05))], 0.014, PLUMA, 6, r2=0.002, hueso="head"))
    partes[7] = partes[PLUMA]
    return partes, fusil(MADERA, HUESO, LUZ, "lanza"), 0.98


def enemigo_industrial():
    ABRIGO, CUERO, ACERO, LONA, MADERA, LENTE, LATON, LUZ = range(1, 9)
    partes = {ABRIGO: ("#5a5a3c", 0.9, 0, "tela"), CUERO: ("#4a2f1c", 0.6, 0, "cuero"), ACERO: ("#4c5250", 0.45, 0.7, "metal"), LONA: ("#8a7a56", 0.95, 0, "tela"),
              MADERA: ("#6e4526", 0.55, 0, "madera"), LENTE: ("#ffb347", 0.1, 0, "luz"), LATON: ("#a87a34", 0.35, 0.8, "metal"), LUZ: ("#7dffa0", 0.2, 0, "luz")}
    cuerpo(ABRIGO, ABRIGO, LONA, CUERO, ABRIGO, 1.02)
    # Abrigo: cuerpo, solapas, cuello alto y faldones hasta la rodilla.
    flexible(tramo((0, 1.0, 0), (0, 1.5, -0.01), curva([(0, 0.17, 0.128, 0.135), (0.25, 0.158, 0.122, 0.12), (0.65, 0.19, 0.145, 0.135), (0.88, 0.18, 0.115, 0.125), (1.0, 0.1, 0.085, 0.095)], 2), ABRIGO, 2.4, 20), ["hips", "spine", "chest"], 0.07)
    par(falda(cascara((0.0, 1.03, 0), (0.0, 0.52, 0), [(0, 0.182, 0.14, 0.148), (0.25, 0.212, 0.172, 0.18), (0.7, 0.232, 0.2, 0.21), (1, 0.24, 0.21, 0.225)], -88, 84, 0.012, ABRIGO, 2.2, 14, bisel=0.0), 1.02, 0.5, 0.75))
    par([placa([(0.0, 0.0), (0.05, 0.02), (0.1, 0.13), (0.075, 0.165), (0.03, 0.12)], 0.016, ABRIGO, "xy", (0.004, 1.32, 0.133), (-6, 14, 0), 0.004, hueso="chest"),
         *[cilindro((0.045, y, 0.138 - abs(y - 1.3) * 0.12), 0.011, 0.012, LATON, "z", lados=10, bisel=0.002, hueso="chest" if y > 1.25 else "spine") for y in (1.12, 1.2, 1.28)]])
    cascara((0, 1.47, -0.005), (0, 1.58, -0.012), [(0, 0.1, 0.09, 0.1), (1, 0.108, 0.105, 0.11, 0, 6)], -62, 242, 0.014, ABRIGO, 2.1, 18, hueso="chest")
    par([cascara(HOMBRO + Vector((-0.02, 0.06, 0)), CODO, [(0, 0.055, 0.07, 0.07), (0.25, 0.078, 0.085, 0.085), (0.95, 0.065, 0.068, 0.07)], -180, 179, 0.012, ABRIGO, 2, 16, hueso="upper_arm.L"),
         placa([(-0.055, -0.06), (0.055, -0.06), (0.07, 0.04), (0.0, 0.075), (-0.07, 0.04)], 0.014, LATON, "xz", tuple(HOMBRO + Vector((0.005, 0.077, 0))), (0, 90, -22), 0.004, hueso="upper_arm.L"),
         tramo(CODO, MUNECA, [(0.05, 0.058, 0.06, 0.06), (0.6, 0.058, 0.058, 0.058)], ABRIGO, 2, 14, hueso="forearm.L"),
         tramo(CODO, MUNECA, [(0.55, 0.05, 0.05, 0.05), (0.62, 0.064, 0.064, 0.064), (0.95, 0.045, 0.045, 0.045)], CUERO, 2, 14, bisel=0.003, hueso="forearm.L")])
    cinturon(CUERO, LATON, 1.05, 1.08, LONA)
    tubo([(0.15, 1.47, 0.085), (0.06, 1.34, 0.152), (-0.07, 1.17, 0.14), (-0.165, 1.07, 0.06)], 0.012, CUERO, 6, hueso="chest")
    for k in range(4):
        q = k / 3
        caja((0.075 - q * 0.12, 1.355 - q * 0.17, 0.16 - q * 0.012), (0.034, 0.05, 0.026), CUERO, 0.006, (0, 0, -36), hueso="chest")
    # Polainas y botas.
    par([tramo(RODILLA, TOBILLO, [(0.08 + k * 0.135, 0.066 - k * 0.0025, 0.063 - k * 0.002, 0.078 - k * 0.004), (0.12 + k * 0.135, 0.07 - k * 0.0025, 0.067 - k * 0.002, 0.082 - k * 0.004), (0.215 + k * 0.135, 0.066 - k * 0.0025, 0.063 - k * 0.002, 0.077 - k * 0.004)], LONA, 2, 12, hueso="shin.L") for k in range(5)])
    bota(CUERO, CUERO, 0.05, 1.05)
    # Casco de ala, máscara antigás de lentes redondas y filtro con manguera.
    esfera((0, 1.69, 0.0), (0.097, 0.125, 0.113), CUERO, 18, 12, hueso="head")
    tramo((0, 1.725, -0.005), (0, 1.865, -0.012), curva([(0, 0.158, 0.175, 0.17), (0.1, 0.155, 0.17, 0.168), (0.2, 0.122, 0.135, 0.14), (0.55, 0.114, 0.125, 0.132), (0.85, 0.075, 0.085, 0.09), (1, 0.012, 0.015, 0.015)], 2), ACERO, 2, 22, hueso="head")
    placa([(0.12, 1.79), (0.05, 1.885), (-0.06, 1.89), (-0.14, 1.79), (-0.06, 1.84), (0.05, 1.845)], 0.018, LATON, "zy", bisel=0.004, hueso="head")
    esfera((0, 1.66, 0.045), (0.082, 0.085, 0.09), CUERO, 16, 12, hueso="head")
    par([torno([(0, 0.034), (0.024, 0.036), (0.03, 0.03), (0.024, 0.026)], LATON, (0.044, 1.69, 0.098), (0, 20, 0), 16, hueso="head"),
         torno([(0.018, 0.027), (0.026, 0.018), (0.029, 0.004)], LENTE, (0.044, 1.69, 0.098), (0, 20, 0), 14, hueso="head"),
         tubo([(0.08, 1.7, 0.07), (0.1, 1.71, 0.0), (0.09, 1.715, -0.09)], 0.009, LONA, 6, hueso="head")])
    torno([(0, 0.032), (0.05, 0.034), (0.055, 0.042), (0.1, 0.042), (0.106, 0.034)], ACERO, (0, 1.625, 0.09), (28, 0, 0), 16, hueso="head")
    # Mochila con depósito de presión.
    caja((0, 1.3, -0.205), (0.27, 0.3, 0.12), LONA, 0.028, hueso="chest", tramos=2)
    cilindro((0, 1.475, -0.2), 0.052, 0.31, LONA, "x", lados=14, bisel=0.012, hueso="chest")
    par([caja((0.085, 1.33, -0.268), (0.03, 0.27, 0.014), CUERO, 0.004, hueso="chest"),
         torno([(-0.13, 0.02), (-0.115, 0.045), (0.115, 0.045), (0.13, 0.02)], ACERO, (0.17, 1.28, -0.2), (90, 0, 0), 14, hueso="chest"),
         tubo([(0.17, 1.42, -0.2), (0.2, 1.5, -0.12), (0.15, 1.49, 0.02), (0.13, 1.44, 0.1)], 0.012, CUERO, 7, hueso="chest")])
    return partes, fusil(ACERO, MADERA, LUZ, "industrial"), 1.2


def enemigo_avanzado():
    TRAJE, PLACA, CLARA, NEGRO, LUZ = range(1, 6)
    partes = {TRAJE: ("#17151f", 0.6, 0.1, "malla"), PLACA: ("#4c3480", 0.28, 0.45, "liso"), CLARA: ("#9c98b4", 0.3, 0.55, "liso"), NEGRO: ("#14131a", 0.35, 0.5, "metal"), LUZ: ("#4ff0d8", 0.15, 0, "luz")}
    cuerpo(TRAJE, TRAJE, TRAJE, NEGRO, TRAJE, 0.96)
    peto(PLACA, NEGRO, 0.97, 2.1, abdomen=False)
    for k in range(3):
        y = 1.055 + k * 0.045
        cascara((0, y, 0), (0, y + 0.036, 0), [(0, 0.142, 0.115, 0.12, 0, 10), (1, 0.144, 0.12, 0.12, 0, 4)], 20, 160, 0.012, CLARA if k == 1 else PLACA, 2.2, 12, hueso="spine")
    # Núcleo y líneas de energía.
    torno([(0, 0.036), (0.014, 0.036), (0.018, 0.028)], NEGRO, (0, 1.375, 0.146), (-6, 0, 0), 18, bisel=0.002, hueso="chest")
    torno([(0.012, 0.027), (0.023, 0.02), (0.026, 0.004)], LUZ, (0, 1.375, 0.146), (-6, 0, 0), 16, hueso="chest")
    par([tubo([(0.026, 1.39, 0.163), (0.07, 1.435, 0.156), (0.125, 1.455, 0.11), (0.15, 1.46, 0.07)], 0.0055, LUZ, 6, hueso="chest"),
         tubo([(0.022, 1.355, 0.163), (0.06, 1.29, 0.158), (0.1, 1.2, 0.13)], 0.0055, LUZ, 6, hueso="chest")])
    # Hombreras de gota y placas en capas finas.
    par([esfera(tuple(HOMBRO + Vector((0.045, 0.012, 0))), (0.085, 0.1, 0.1), PLACA, 20, 12, (0, 0, 24), lambda p: (p.x + 0.35 * max(0, p.y) ** 2, p.y * (1 + 0.15 * max(0, p.x)), p.z), hueso="upper_arm.L"),
         cascara(HOMBRO, CODO, [(0.36, 0.082, 0.086, 0.086), (0.44, 0.08, 0.084, 0.084)], -85, 95, 0.02, LUZ, 2, 12, bisel=0.002, hueso="upper_arm.L"),
         cascara(HOMBRO, CODO, [(0.46, 0.066, 0.07, 0.068), (0.86, 0.056, 0.058, 0.057, 0, 24)], -95, 175, 0.011, CLARA, 2, 12, hueso="upper_arm.L"),
         tramo(CODO, MUNECA, curva([(0.08, 0.044, 0.046, 0.05), (0.25, 0.057, 0.06, 0.062), (0.6, 0.052, 0.052, 0.053), (0.9, 0.04, 0.04, 0.04)], 2), PLACA, 2, 16, hueso="forearm.L"),
         tubo([CODO.lerp(MUNECA, q) + Vector((0.049 - 0.012 * q, 0.034 - 0.008 * q, 0.012)) for q in (0.25, 0.5, 0.85)], 0.006, LUZ, 6, hueso="forearm.L"),
         cascara(CADERA, RODILLA, curva([(0.14, 0.094, 0.102, 0.1, 0, 30), (0.32, 0.098, 0.106, 0.1, 0, 0), (0.6, 0.084, 0.092, 0.085, 0, 4), (0.86, 0.066, 0.076, 0.068, 0, 44)], 2), -58, 172, 0.012, PLACA, 2, 14, hueso="thigh.L"),
         tubo([CADERA.lerp(RODILLA, q) + Vector((0.1 - 0.03 * (q - 0.2), 0, 0.02)) for q in (0.25, 0.45, 0.68)], 0.006, LUZ, 6, hueso="thigh.L"),
         cascara(RODILLA, TOBILLO, curva([(-0.06, 0.05, 0.075, 0.06, 0, 52), (0.1, 0.064, 0.082, 0.07, 0, 22), (0.4, 0.066, 0.075, 0.08, 0, 0), (0.95, 0.05, 0.062, 0.062, 0, 0)], 2), -45, 225, 0.012, PLACA, 2, 16, hueso="shin.L"),
         tubo([RODILLA.lerp(TOBILLO, q) + Vector((0, 0, 0.078 - 0.014 * q)) for q in (0.12, 0.4, 0.75)], 0.006, LUZ, 6, hueso="shin.L")])
    bota(NEGRO, NEGRO, 0.06, 0.95)
    cinturon(NEGRO, CLARA, 1.02, 0.97)
    par([cascara((0.02, 1.0, 0), (0.05, 0.85, 0), [(0, 0.155, 0.12, 0.125), (1, 0.165, 0.13, 0.135, 0, 22)], -40, 40, 0.012, CLARA, 2.2, 8, hueso="thigh.L")])
    pano(0.055, 0.04, 1.0, 0.68, 0.118, TRAJE, LUZ, pliegues=1, hondo=0.004)
    # Casco alargado hacia atrás con visor en forma de V.
    def craneo(p):
        return (p.x * (1 - 0.32 * max(0, -p.y) - 0.12 * max(0, -p.z)), p.y + 0.35 * max(0, -p.z) ** 1.6 * (p.y > -0.4), p.z * (1 + 0.55 * max(0, -p.z)))
    esfera((0, 1.695, 0.005), (0.104, 0.132, 0.128), PLACA, 26, 18, deformar=craneo, hueso="head")
    par([tubo([(0.004, 1.672, 0.138), (0.045, 1.7, 0.124), (0.085, 1.728, 0.078), (0.103, 1.742, 0.018)], 0.0105, LUZ, 7, r2=0.005, hueso="head"),
         tubo([(0.004, 1.695, 0.139), (0.045, 1.724, 0.124), (0.083, 1.754, 0.075), (0.1, 1.768, 0.005), (0.075, 1.815, -0.1), (0.04, 1.85, -0.18)], 0.012, CLARA, 7, r2=0.006, hueso="head"),
         tubo([(0.03, 1.583, 0.095), (0.068, 1.62, 0.085), (0.092, 1.67, 0.04), (0.096, 1.7, -0.03)], 0.013, CLARA, 7, r2=0.008, hueso="head")])
    caja((0, 1.6, 0.092), (0.045, 0.045, 0.05), NEGRO, 0.01, (12, 0, 0), arriba=(0.7, 0.8), hueso="head")
    # Espina dorsal y dos aletas de refrigeración.
    for k in range(5):
        caja((0, 1.16 + k * 0.07, -0.15 - 0.012 * math.sin(k)), (0.045, 0.052, 0.05), CLARA if k % 2 else NEGRO, 0.012, hueso="chest" if k > 1 else "spine")
    par([placa([(0.0, 0.0), (0.05, 0.05), (0.09, 0.2), (0.06, 0.24), (0.0, 0.1)], 0.016, PLACA, "xy", (0.045, 1.33, -0.165), (12, 24, 0), 0.006, hueso="chest"),
         tubo([(0.06, 1.35, -0.18), (0.1, 1.42, -0.195), (0.125, 1.53, -0.205)], 0.0055, LUZ, 6, hueso="chest")])
    return partes, fusil(NEGRO, CLARA, LUZ, "avanzado"), 1.2


def enemigo_elite():
    TRAJE, PLACA, ORO, CAPA, NEGRO, LUZ, JOYA = range(1, 8)
    partes = {TRAJE: ("#15131a", 0.65, 0.1, "malla"), PLACA: ("#43366a", 0.3, 0.55, "placa"), ORO: ("#c99a45", 0.28, 0.8, "metal"), CAPA: ("#3d1466", 0.9, 0, "tela"),
              NEGRO: ("#121116", 0.35, 0.5, "metal"), LUZ: ("#c77bff", 0.15, 0, "luz"), JOYA: ("#7dffa0", 0.15, 0, "luz")}
    cuerpo(TRAJE, TRAJE, TRAJE, NEGRO, TRAJE, 1.08)
    peto(PLACA, ORO, 1.12, 2.4)
    torno([(0, 0.05), (0.018, 0.048), (0.022, 0.034)], ORO, (0, 1.37, 0.17), (-6, 0, 45), 8, bisel=0.003, hueso="chest")
    torno([(0.014, 0.033), (0.034, 0.018), (0.04, 0.002)], LUZ, (0, 1.37, 0.17), (-6, 0, 45), 8, hueso="chest")
    par(tubo([(0.045, 1.38, 0.187), (0.11, 1.43, 0.165), (0.17, 1.46, 0.09)], 0.011, ORO, 6, hueso="chest"))
    hombrera(PLACA, ORO, 1.08, 3)
    par([tubo([HOMBRO + Vector((0.0, 0.11, z)), HOMBRO + Vector((0.07, 0.17, z * 1.1)), HOMBRO + Vector((0.1, 0.27, z * 1.2 - 0.02))], 0.022, ORO, 7, r2=0.002, hueso="upper_arm.L") for z in (-0.06, 0.05)])
    brazo_blindado(PLACA, ORO, 1.12)
    par(placa([(-0.02, 0.0), (0.03, 0.0), (0.06, -0.12), (0.03, -0.2), (0.0, -0.1)], 0.014, ORO, "zy", tuple(CODO + Vector((0.075, 0.03, 0))), (0, 0, 34), 0.004, hueso="forearm.L"))
    pierna_blindada(PLACA, ORO, ORO, 1.1)
    faldones(PLACA, ORO, 1.1)
    bota(PLACA, NEGRO, 0.1, 1.08)
    cinturon(NEGRO, ORO, 1.03, 1.08)
    caja((0, 1.03, 0.146), (0.03, 0.03, 0.012), LUZ, 0.005, (0, 0, 45), hueso="hips")
    pano(0.08, 0.1, 1.0, 0.45, 0.135, CAPA, ORO)
    pano(0.2, 0.36, 1.5, 0.2, 0.205, CAPA, ORO, True, capa, 4, 0.03, 0.06)
    par(cilindro((0.13, 1.475, 0.075), 0.026, 0.03, ORO, "z", lados=12, bisel=0.005, hueso="chest"))
    # Yelmo cerrado con corona de astas y rendija vertical.
    def yelmo(p):
        return (p.x * (1 - 0.25 * max(0, -p.y)), p.y, p.z * (1 + 0.1 * max(0, p.z)))
    esfera((0, 1.7, 0.0), (0.112, 0.142, 0.13), PLACA, 22, 14, deformar=yelmo, hueso="head")
    par([placa([(0.008, -0.13), (0.06, -0.085), (0.088, 0.0), (0.075, 0.055), (0.014, 0.012), (0.009, -0.05)], 0.022, PLACA, "xy", (0, 1.69, 0.118), (0, 30, 0), 0.006, hueso="head"),
         tubo([(0.012, 1.708, 0.139), (0.05, 1.736, 0.126), (0.082, 1.76, 0.088)], 0.011, LUZ, 7, r2=0.005, hueso="head"),
         tubo([(0.0, 1.745, 0.148), (0.055, 1.775, 0.13), (0.104, 1.79, 0.06), (0.116, 1.785, -0.03)], 0.013, ORO, 7, hueso="head"),
         tubo([(0.1, 1.78, 0.02), (0.155, 1.83, -0.01), (0.17, 1.93, -0.04), (0.13, 2.02, -0.05)], 0.022, ORO, 8, r2=0.002, hueso="head"),
         tubo([(0.06, 1.81, 0.06), (0.09, 1.88, 0.05), (0.085, 1.95, 0.03)], 0.016, ORO, 8, r2=0.002, hueso="head")])
    placa([(0, -0.04), (0.02, 0.0), (0.012, 0.09), (0, 0.15), (-0.012, 0.09), (-0.02, 0.0)], 0.016, ORO, "xy", (0, 1.78, 0.133), (-20, 0, 0), 0.005, hueso="head")
    caja((0, 1.645, 0.139), (0.008, 0.1, 0.01), LUZ, 0.002, (-8, 0, 0), hueso="head")
    par(caja((0.06, 1.6, 0.1), (0.05, 0.03, 0.02), ORO, 0.005, (0, 30, 20), hueso="head"))
    return partes, fusil(NEGRO, ORO, JOYA, "elite"), 1.2


SOLDADOS = [imperio, enemigo_primitivo, enemigo_industrial, enemigo_avanzado, enemigo_elite]
ARCHIVOS = {"imperio": "imperio-soldado"}


# --- Texturas ------------------------------------------------------------------------

def texturas(ob, partes, base):
    h = t.Horno(ob, 1024, 0.14, 0.005)
    p, n = h.pos, h.nor
    grano, mancha = t.ruido(p, 230, 1, 2), t.ruido(p, 9, 2, 5)
    fibra = t.ruido(p * np.array([1, 0.15, 1]), 120, 3, 3)
    arruga = t.ruido(p * np.array([1, 2.2, 1]), 16, 4, 3)
    junta, azar, _, _, _ = t.paneles(p + 0.031, n, 0.17, 0.42, 0.0022, 3)
    rozado = t.suave(0.05, 0.32, h.filo) * t.suave(0.38, 0.62, mancha * 0.6 + grano * 0.4)
    color = np.zeros(p.shape)
    rugoso, met, altura = (np.zeros(h.ao.shape) for _ in range(3))
    luz = np.zeros(p.shape)
    for i, (tono, r, m, tipo) in partes.items():
        s = h.parte == i
        if not s.any():
            continue
        c = np.repeat(t.hexa(tono)[None], s.sum(), 0)
        k = np.ones(s.sum())
        rr, mm, a = np.full(k.shape, r), np.full(k.shape, m, float), np.zeros(k.shape)
        g, ma, fi, ar, ro = grano[s], mancha[s], fibra[s], arruga[s], rozado[s]
        if tipo == "luz":
            luz[s] = c
            color[s], rugoso[s] = c * 0.6, r
            continue
        if tipo in ("placa", "liso", "metal"):
            ju = junta[s] if tipo == "placa" else 0 * k
            k += 0.22 * (ma - 0.5) + (0.12 * (azar[s] - 0.5) if tipo == "placa" else 0) - 0.28 * ju + 0.05 * (g - 0.5)
            a += -0.0016 * ju + 0.0002 * g
            rr += 0.3 * (ma - 0.5) + 0.15 * ju
            # El roce deja ver metal claro en las aristas.
            fuerza = ro * (0.35 if tipo == "liso" else 0.75)
            c = c * (1 - fuerza[:, None]) + (np.array([0.42, 0.41, 0.4]) if tipo != "metal" else c * 2.2) * fuerza[:, None]
            mm += 0.4 * fuerza
            if tipo == "placa":
                barro = t.suave(0.45, 0.0, p[s][:, 1]) * t.suave(0.35, 0.6, ma)
                c = c * (1 - 0.6 * barro[:, None]) + np.array([0.09, 0.06, 0.04]) * 0.6 * barro[:, None]
                rr += 0.4 * barro
        elif tipo in ("tela", "malla"):
            trama = np.sin(p[s][:, 1] * 1400) * np.sin((p[s][:, 0] + p[s][:, 2]) * 1400)
            k += 0.5 * (ar - 0.5) + 0.12 * trama * (tipo == "tela") + 0.2 * (ma - 0.5) + 0.35 * ro
            a += 0.006 * ar
            if tipo == "malla":
                hexagono = np.maximum(np.abs(np.sin(p[s][:, 1] * 190)), np.abs(np.sin((p[s][:, 0] + p[s][:, 2]) * 160)))
                k += 0.5 * (hexagono - 0.75)
                a += 0.0012 * hexagono
        elif tipo == "cuero":
            k += 0.6 * (ma - 0.5) + 0.25 * (g - 0.5) + 0.7 * ro
            a += 0.0008 * g + 0.002 * ar
            rr += 0.3 * (ma - 0.5)
        elif tipo == "piel":
            k += 0.25 * (ma - 0.5) + 0.12 * (g - 0.5)
            a += 0.0004 * g + 0.002 * ar
            # Pintura de guerra en franjas.
            raya = (np.abs((p[s][:, 1] * 11 + 0.4 * ar) % 1 - 0.5) < 0.13) & (np.abs(p[s][:, 0]) > 0.2)
            c = np.where((raya & (ma > 0.4))[:, None], t.hexa("#d8a03c") * 0.8, c)
        elif tipo == "pelo":
            k += 1.1 * (fi - 0.5) + 0.3 * (ma - 0.5)
            a += 0.008 * fi
        elif tipo == "madera":
            veta = t.ruido(p[s] * np.array([1, 0.12, 0.25]), 90, 8, 3)
            k += 0.9 * (veta - 0.5) + 0.3 * ro
            a += 0.0016 * veta
        elif tipo == "hueso":
            k += 0.4 * (ma - 0.5) + 0.35 * (fi - 0.5)
            c = c * np.array([1, 0.97, 0.9])
            a += 0.001 * fi
        color[s] = c * np.clip(k, 0.1, 2)[:, None]
        rugoso[s], met[s], altura[s] = rr, mm, a
    color *= (0.3 + 0.7 * h.ao[..., None] ** 1.3)
    normal = h.normales(altura.astype(np.float32), 0.6)
    t.guardar(base + "_color.jpg", t.a_srgb(color))
    t.guardar(base + "_normal.jpg", normal, 92)
    t.guardar(base + "_orm.jpg", np.stack([h.ao, np.clip(rugoso, 0.08, 1), np.clip(met, 0, 1)], -1)[::2, ::2])
    t.guardar(base + "_luz.jpg", t.a_srgb(luz)[::2, ::2], 88)


# --- Movimiento -------------------------------------------------------------------------

def giro(x=0, y=0, z=0):
    """Grados: x inclina hacia delante, y gira a la izquierda, z ladea."""
    return Matrix.Rotation(math.radians(y), 3, "Y") @ Matrix.Rotation(math.radians(x), 3, "X") @ Matrix.Rotation(math.radians(z), 3, "Z")


def base3(d, f):
    d = d.normalized()
    f = (f - d * f.dot(d)).normalized()
    return Matrix((f.cross(d), d, f)).transposed()


def rigido(hueso, cabeza, rot):
    return Matrix.Translation(cabeza) @ rot.to_4x4() @ Matrix.Translation(-P[hueso][0])


def dos_huesos(a, meta, l1, l2, polo):
    """Punto de la rodilla o el codo para llegar de a a la meta."""
    d = meta - a
    largo = min(d.length, (l1 + l2) * 0.999)
    d.normalize()
    meta = a + d * largo
    x = (l1 * l1 - l2 * l2 + largo * largo) / (2 * largo)
    q = (polo - d * polo.dot(d)).normalized()
    return a + d * x + q * math.sqrt(max(l1 * l1 - x * x, 0)), meta


BASE = dict(cadera=(0, 0, 0), g_cadera=(0, 0, 0), g_columna=(0, 0, 0), g_pecho=(0, 0, 0), g_cabeza=(0, 0, 0),
            pie_i=(0.13, 0, 0.2), pie_d=(-0.14, 0, -0.16), t_pie_i=(0, 6, 0), t_pie_d=(0, -28, 0),
            arma=(-0.1, 1.36, 0.27), g_arma=(0, 0, 0), suelta=0.0, mano_i=(0.6, 0.9, 0.2))


def posar(q, agarre):
    """Transformación de cada hueso respecto al reposo, a partir de una pose descrita con pocos valores."""
    q = {**BASE, **q}
    D = {}
    v = Vector
    cadera = P["hips"][0] + v(q["cadera"])
    rc = giro(*q["g_cadera"])
    D["hips"] = rigido("hips", cadera, rc)
    D["spine"] = rigido("spine", D["hips"] @ P["spine"][0], rc @ giro(*q["g_columna"]))
    rp = rc @ giro(*q["g_columna"]) @ giro(*q["g_pecho"])
    D["chest"] = rigido("chest", D["spine"] @ P["chest"][0], rp)
    rcab = giro(*q["g_cabeza"])
    medio = rp.to_quaternion().slerp(rcab.to_quaternion(), 0.5).to_matrix()
    D["neck"] = rigido("neck", D["chest"] @ P["neck"][0], medio)
    D["head"] = rigido("head", D["neck"] @ P["head"][0], rcab)
    for s, pie, tp in (("L", "pie_i", "t_pie_i"), ("R", "pie_d", "t_pie_d")):
        rp_pie = giro(*q[tp])
        reposo = P["foot." + s][0]
        planta = v((reposo.x, 0, 0.0))
        tobillo = v(q[pie]) + rp_pie @ (reposo - planta)
        a = D["hips"] @ P["thigh." + s][0]
        l1, l2 = (P["thigh." + s][1] - P["thigh." + s][0]).length, (P["shin." + s][1] - P["shin." + s][0]).length
        polo = (rp_pie @ v((0.1 if s == "L" else -0.1, 0.25, 1))) + rc @ v((0, 0.3, 0.8))
        rod, tobillo = dos_huesos(a, tobillo, l1, l2, polo)
        for hueso, x0, x1 in (("thigh." + s, a, rod), ("shin." + s, rod, tobillo)):
            r0 = P[hueso][1] - P[hueso][0]
            f0 = v((0, 0, 1))
            D[hueso] = rigido(hueso, x0, base3(x1 - x0, polo) @ base3(r0, f0).inverted())
        D["foot." + s] = rigido("foot." + s, tobillo, rp_pie)
    ra = giro(*q["g_arma"])
    D["arma"] = rigido("arma", v(q["arma"]), ra)
    for s, punto, eje, direccion, polo in (("R", v((0, -0.05, -0.012)), v((0, 1, 0.2)), v((0.25, 0.35, 1)), v((-0.75, -0.65, -0.35))),
                                           ("L", v((0, agarre[1], agarre[0])), v((0, 0, 1)), v((-0.75, 0.6, 0.25)), v((0.55, -0.85, 0.0)))):
        if agarre[2] and s == "R":
            eje, direccion, punto = v((0, 0, 1)), v((0.6, -0.55, 0.3)), v((0, 0, -0.1))
        e, d = (ra @ eje).normalized(), ra @ direccion
        d = (d - e * d.dot(e)).normalized()
        palma = e.cross(d) if s == "R" else d.cross(e)
        meta = D["arma"] @ (ARMA + punto) - d * 0.078 - palma * 0.03
        if s == "L" and q["suelta"] > 0:
            meta = meta.lerp(v(q["mano_i"]), q["suelta"])
        a = D["chest"] @ P["upper_arm." + s][0]
        l1, l2 = (P["upper_arm." + s][1] - P["upper_arm." + s][0]).length, (P["forearm." + s][1] - P["forearm." + s][0]).length
        cod, mun = dos_huesos(a, meta, l1, l2, rp @ polo)
        for hueso, x0, x1 in (("upper_arm." + s, a, cod), ("forearm." + s, cod, mun)):
            r0 = P[hueso][1] - P[hueso][0]
            ref0 = (cod - a).cross(mun - cod)
            # La cara delantera del brazo queda opuesta al codo.
            giro_total = (P["upper_arm." + s][1] - P["upper_arm." + s][0]).normalized()
            D[hueso] = rigido(hueso, x0, base3(x1 - x0, -(rp @ polo)) @ base3(r0, v((0, 0, 1))).inverted())
        d0 = P["hand." + s][1] - P["hand." + s][0]
        mano = base3(d, e) @ base3(d0, v((0, 0, 1))).inverted()
        if s == "L" and q["suelta"] > 0:
            mano = mano.to_quaternion().slerp((D["forearm.L"].to_3x3()).to_quaternion(), q["suelta"]).to_matrix()
        D["hand." + s] = rigido("hand." + s, mun, mano)
    return D


def mezcla(claves, tiempo):
    """Interpola con suavidad entre poses: lista de (segundo, pose)."""
    if tiempo <= claves[0][0]:
        return {**BASE, **claves[0][1]}
    for (t0, a), (t1, b) in zip(claves, claves[1:]):
        if tiempo <= t1:
            k = (tiempo - t0) / (t1 - t0)
            k = k * k * (3 - 2 * k)
            a, b = {**BASE, **a}, {**BASE, **b}
            return {c: tuple(x + (y - x) * k for x, y in zip(a[c], b[c])) if isinstance(a[c], tuple) else a[c] + (b[c] - a[c]) * k for c in a}
    return {**BASE, **claves[-1][1]}


def clips(alto_arma, lanza):
    """Los movimientos: nombre, duración en segundos y función del tiempo a la pose."""
    x_arma = -0.13 if lanza else -0.1
    z_arma = 0.24 if lanza else 0.2
    punteria = dict(cadera=(-0.01, -0.05, 0.02), g_cadera=(0, -24, 0), g_columna=(4, -6, 0), g_pecho=(5, -6, 0), g_cabeza=(2, 2, -6 if not lanza else 0), arma=(x_arma, alto_arma + 0.14, z_arma + 0.05))
    listo = {**punteria, "arma": (x_arma + 0.02, alto_arma + 0.03, z_arma + 0.03), "g_arma": (13 if not lanza else 4, 6, 0), "g_cabeza": (0, 0, 0)}

    def idle(s):
        a = math.sin(2 * math.pi * s / 2.4)
        b = math.sin(2 * math.pi * s / 2.4 - 0.7)
        q = dict(listo)
        q["cadera"] = (-0.01 + 0.006 * a, -0.05 + 0.005 * b, 0.02)
        q["g_pecho"] = (5 + 1.4 * a, -6, 0)
        q["arma"] = tuple(x + y for x, y in zip(listo["arma"], (0, 0.007 * a, 0)))
        q["g_arma"] = (listo["g_arma"][0] + 0.9 * b, 6, 0)
        q["g_cabeza"] = (0, 5 * math.sin(2 * math.pi * s / 2.4), 0)
        return q

    retro = {**punteria, "arma": (x_arma, alto_arma + 0.165, z_arma - 0.03), "g_arma": (-6, 0, 0), "g_pecho": (-2, -11, 0), "cadera": (-0.01, -0.055, -0.005)}
    if lanza:
        retro = {**punteria, "arma": (x_arma, alto_arma + 0.1, z_arma + 0.24), "g_pecho": (9, 10, 0), "g_cadera": (0, -14, 0), "cadera": (0, -0.08, 0.1)}
    def atacar(s):
        return mezcla([(0, listo), (0.16, punteria), (0.21, punteria), (0.26, retro), (0.45, punteria), (0.62, punteria), (0.9, listo)], s)

    def caminar(s):
        f = s / 0.667
        q = {}
        def paso(fase, x):
            u = (f + fase) % 1
            if u < 0.5:
                k = u / 0.5
                return (x, 0.0, 0.36 - 0.76 * k), (max(0, (k - 0.6) / 0.4) * 42 - max(0, 0.25 - k) * 60, 4 if x > 0 else -4, 0)
            k = (u - 0.5) / 0.5
            alza = math.sin(math.pi * k)
            return (x, 0.2 * alza + 0.05 * (1 - k), -0.4 + 0.76 * (k * k * (3 - 2 * k))), (55 * (1 - k) ** 1.2 - 15 * k, 4 if x > 0 else -4, 0)
        q["pie_i"], q["t_pie_i"] = paso(0, 0.085)
        q["pie_d"], q["t_pie_d"] = paso(0.5, -0.085)
        w = 2 * math.pi * f
        bote = math.cos(2 * w - 0.9)
        q["cadera"] = (0.012 * math.sin(w), -0.085 - 0.022 * bote, 0)
        q["g_cadera"] = (6, 9 * math.cos(w), 3 * math.sin(w))
        q["g_columna"] = (6, -8 * math.cos(w), 0)
        q["g_pecho"] = (6, -8 * math.cos(w) - 8, 0)
        q["g_cabeza"] = (4, 0, 0)
        q["arma"] = (-0.1 + 0.014 * math.sin(w), alto_arma - (0.02 if lanza else 0.05) - 0.03 * bote, 0.27)
        q["g_arma"] = (14 if not lanza else 0, 30 if not lanza else 10, 4 * math.sin(w))
        return q

    suelo = dict(cadera=(0.05, -0.86, -0.5), g_cadera=(-86, -14, 8), g_columna=(3, 0, 0), g_pecho=(2, 6, 0), g_cabeza=(-68, 26, 10),
                 pie_i=(0.2, 0.02, 0.32), pie_d=(-0.2, 0.02, 0.02), t_pie_i=(-58, 30, 0), t_pie_d=(-10, -40, 0), arma=(-0.42, 0.09, -0.62), g_arma=(2, -24, 74), suelta=1.0, mano_i=(0.55, 0.07, -0.62))
    def morir(s):
        golpe = {**listo, "g_pecho": (-20, 8, 6), "g_columna": (-9, 0, 0), "g_cabeza": (-22, 10, 8), "cadera": (0.02, -0.07, -0.06), "arma": (-0.08, alto_arma + 0.08, 0.2), "g_arma": (-24, 14, 14), "suelta": 0.0}
        cede = {**golpe, "cadera": (0.03, -0.4, -0.28), "g_cadera": (-34, -10, 6), "g_pecho": (-6, 6, 4), "g_cabeza": (-20, 14, 8), "pie_i": (0.16, 0, 0.26), "pie_d": (-0.17, 0, 0.0), "t_pie_i": (-14, 14, 0), "arma": (-0.2, 0.92, 0.0), "g_arma": (-34, -8, 44), "suelta": 0.7, "mano_i": (0.55, 0.9, -0.2)}
        bote = {**suelo, "cadera": (0.05, -0.8, -0.49), "g_cabeza": (-58, 26, 10)}
        return mezcla([(0, listo), (0.14, golpe), (0.5, cede), (0.86, suelo), (0.96, bote), (1.1, suelo), (1.2, suelo)], s)

    guardia_p = dict(pie_i=(0.13, 0, 0.02), pie_d=(-0.13, 0, 0.0), t_pie_i=(0, 14, 0), t_pie_d=(0, -14, 0), arma=(-0.12, 1.08, 0.27), g_arma=(-66, 30, 0))
    if lanza:
        guardia_p["arma"], guardia_p["g_arma"] = (-0.14, 1.05, 0.22), (-68, 20, 0)
    def guardia(s):
        a = math.sin(2 * math.pi * s / 4)
        return {**guardia_p, "g_pecho": (1.2 * a - 2, 0, 0), "g_cabeza": (0, 9 * math.sin(2 * math.pi * s / 4 + 0.8), 0), "arma": tuple(x + y for x, y in zip(guardia_p["arma"], (0, 0.005 * a, 0)))}
    return [("Idle", 2.4, idle), ("Atacar", 0.9, atacar), ("Caminar", 0.667, caminar), ("Morir", 1.2, morir), ("Guardia", 4.0, guardia)]


def esqueleto(nombre):
    arm = bpy.data.armatures.new(nombre)
    ob = bpy.data.objects.new(nombre, arm)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    for hueso, (a, b) in P.items():
        eb = arm.edit_bones.new(hueso)
        eb.head, eb.tail = t.A_BLENDER @ a, t.A_BLENDER @ b
    for hueso, padre in PADRES.items():
        if padre:
            arm.edit_bones[hueso].parent = arm.edit_bones[padre]
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


def aplicar_pose(rig, D):
    inv = t.A_BLENDER.inverted()
    mundo = {}
    for hueso in P:
        mundo[hueso] = t.A_BLENDER @ D[hueso] @ inv @ rig.data.bones[hueso].matrix_local
    for hueso, padre in PADRES.items():
        reposo = rig.data.bones[hueso].matrix_local
        if padre:
            m = reposo.inverted() @ rig.data.bones[padre].matrix_local @ mundo[padre].inverted() @ mundo[hueso]
        else:
            m = reposo.inverted() @ mundo[hueso]
        pb = rig.pose.bones[hueso]
        pb.rotation_mode = "QUATERNION"
        pb.location = m.to_translation()
        anterior = pb.rotation_quaternion.copy()
        nuevo = m.to_quaternion()
        pb.rotation_quaternion = -nuevo if nuevo.dot(anterior) < 0 else nuevo


def grabar(rig, lista, agarre):
    for nombre, dura, f in lista:
        rig.animation_data_create().action = bpy.data.actions.new(nombre)
        total = round(dura * 30)
        cuadros = list(range(0, total + 1, 2 if nombre not in ("Guardia", "Idle") else 6))
        if cuadros[-1] != total:
            cuadros.append(total)
        for c in cuadros:
            s = c / total * dura
            aplicar_pose(rig, posar(f(s), agarre))
            for hueso in P:
                pb = rig.pose.bones[hueso]
                pb.keyframe_insert("rotation_quaternion", frame=c)
                if hueso in ("hips", "arma"):
                    pb.keyframe_insert("location", frame=c)
        accion = rig.animation_data.action
        rig.animation_data.action = None
        pista = rig.animation_data.nla_tracks.new()
        pista.name = nombre
        pista.strips.new(nombre, 0, accion)


def crear(modelar, vista=None):
    clave = modelar.__name__
    archivo = ARCHIVOS.get(clave, clave.replace("_", "-"))
    t.vaciar()
    partes, boca, alto_arma = modelar()
    lanza = clave == "enemigo_primitivo"
    pesar()
    ob = t.unir(archivo)
    # Las partes empiezan en 1 en estas tablas.
    base = f"{DESTINO}/{archivo}"
    texturas(ob, partes, base)
    ob.data.materials.clear()
    ob.data.materials.append(t.material(archivo, base, "luz", 1.0))
    ob.data.attributes.remove(ob.data.attributes["parte"])
    rig = esqueleto("Esqueleto")
    ob.parent = rig
    ob.modifiers.new("esqueleto", "ARMATURE").object = rig
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    punta = bpy.data.objects.new("Boca", None)
    bpy.context.collection.objects.link(punta)
    punta.parent, punta.parent_type, punta.parent_bone = rig, "BONE", "arma"
    bpy.context.view_layer.update()
    punta.matrix_world = t.A_BLENDER @ Matrix.Translation(ARMA + Vector((0, 0.03 if not lanza else 0, boca)))
    agarre = (0.33, 0.0, True) if lanza else (0.3, 0.0, False)
    lista = clips(alto_arma, lanza)
    if vista:
        t.retrato(f"{vista}/{archivo}_reposo.png", (0.9, 1.4, 4.2), (0, 0.95, 0.2), 600, 800, lente=62)
        for nombre, s, cam in (("Guardia", 0.5, (1.3, 1.5, 3.9)), ("Guardia", 0.5, (-1.6, 1.6, -3.7)), ("Atacar", 0.2, (3.0, 1.5, 2.6)), ("Idle", 0.5, (-3.2, 1.5, 2.2)),
                               ("Caminar", 0.1, (3.6, 1.2, 1.4)), ("Caminar", 0.4, (3.6, 1.2, 1.4)), ("Morir", 0.5, (3.6, 1.6, 1.6)), ("Morir", 1.2, (3.2, 2.0, 2.0))):
            f = next(x for x in lista if x[0] == nombre)[2]
            aplicar_pose(rig, posar(f(s), agarre))
            t.retrato(f"{vista}/{archivo}_{nombre}{s}{'b' if cam[2] < 0 else ''}.png", cam, (0, 0.9, 0), 600, 800, 8, 62)
        return
    grabar(rig, lista, agarre)
    t.exportar(f"{base}.gltf")


if __name__ == "__main__":
    args = sys.argv[1:]
    vista = None
    if "--vista" in args:
        i = args.index("--vista")
        vista = args[i + 1]
        del args[i:i + 2]
    for modelar in SOLDADOS:
        if not args or modelar.__name__ in args:
            crear(modelar, vista)
