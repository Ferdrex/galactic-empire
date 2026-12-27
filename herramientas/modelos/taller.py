"""Piezas, texturas y exportación comunes a naves y soldados.

Las medidas van en los ejes de Godot: x a la derecha, y arriba, z hacia delante.
"""
import math
import pathlib
import random

import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

# Los soldados van en grupo: usan menos lados y dejan los biseles pequeños a la textura.
LIGERO = False
MODELOS = pathlib.Path(__file__).resolve().parents[2] / "assets/models"
A_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def vaciar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    escena = bpy.context.scene
    escena.render.engine = "CYCLES"
    escena.cycles.device = "CPU"
    escena.render.fps = 30


# --- Piezas ---------------------------------------------------------------

def objeto(bm, parte, bisel=0.0, angulo=35, tramos=1, hueso=None):
    """Cierra una pieza: normales hacia fuera, bisel en las aristas vivas y su parte."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    malla = bpy.data.meshes.new("pieza")
    capa = bm.faces.layers.int.get("parte") or bm.faces.layers.int.new("parte")
    for cara in bm.faces:
        cara.smooth = True
        if cara[capa] == 0:
            cara[capa] = parte + 1
    bm.transform(A_BLENDER)
    bm.to_mesh(malla)
    bm.free()
    malla.update()
    ob = bpy.data.objects.new("pieza", malla)
    bpy.context.collection.objects.link(ob)
    if bisel and not (LIGERO and max(ob.dimensions) < 0.16):
        mod = ob.modifiers.new("bisel", "BEVEL")
        mod.width = bisel
        mod.segments = tramos
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(angulo)
        mod.use_clamp_overlap = True
        _aplicar(ob)
    ob.data.set_sharp_from_angle(angle=math.radians(angulo + 5))
    if hueso:
        ob["hueso"] = hueso
    return ob


def _aplicar(ob):
    grafo = bpy.context.evaluated_depsgraph_get()
    nueva = bpy.data.meshes.new_from_object(ob.evaluated_get(grafo))
    ob.modifiers.clear()
    vieja = ob.data
    ob.data = nueva
    bpy.data.meshes.remove(vieja)


def girar(bm, rot=(0, 0, 0), en=(0, 0, 0)):
    m = Matrix.Translation(en) @ Euler([math.radians(a) for a in rot], "XYZ").to_matrix().to_4x4()
    bm.transform(m)
    return bm


def piel(anillos, tapas=True, cerrado=True):
    """Superficie que une una serie de anillos con el mismo número de puntos."""
    bm = bmesh.new()
    filas = [[bm.verts.new(p) for p in a] for a in anillos]
    n = len(filas[0])
    for a, b in zip(filas, filas[1:]):
        for i in range(n if cerrado else n - 1):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if tapas:
        bm.faces.new(filas[0])
        bm.faces.new(filas[-1])
    return bm


def seccion(ancho, arriba, abajo, exp=2.0, lados=24, fase=0.0):
    """Superelipse: exp 2 es un óvalo, valores altos se acercan a una caja."""
    puntos = []
    for i in range(lados):
        a = 2 * math.pi * (i + fase) / lados
        c, s = math.cos(a), math.sin(a)
        x = math.copysign(abs(c) ** (2 / exp), c) * ancho
        y = math.copysign(abs(s) ** (2 / exp), s) * (arriba if s > 0 else abajo)
        puntos.append((x, y))
    return puntos


def casco(secciones, parte, lados=24, exp=2.0, bisel=0.0, angulo=35, fase=0.0, en=(0, 0, 0), rot=(0, 0, 0), hueso=None):
    """Cuerpo a lo largo de z. Cada sección: z, ancho, arriba, abajo y, si hace falta, dy, dx y exp."""
    anillos = []
    for s in secciones:
        z, w, u, d = s[:4]
        dy = s[4] if len(s) > 4 else 0
        dx = s[5] if len(s) > 5 else 0
        e = s[6] if len(s) > 6 else exp
        anillos.append([(x + dx, y + dy, z) for x, y in seccion(w, u, d, e, lados, fase)])
    return objeto(girar(piel(anillos), rot, en), parte, bisel, angulo, hueso=hueso)


def curva(secciones, pasos=4):
    """Suaviza una lista de secciones con Catmull-Rom."""
    largo = max(map(len, secciones))
    s = [tuple(map(float, x)) + (0.0,) * (largo - len(x)) for x in secciones]
    s = [s[0]] + s + [s[-1]]
    fin = []
    pasos = 1 if LIGERO else pasos
    for i in range(1, len(s) - 2):
        p0, p1, p2, p3 = (np.array(s[i + k]) for k in (-1, 0, 1, 2))
        for k in range(pasos):
            t = k / pasos
            fin.append(tuple(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)))
    fin.append(s[-1])
    return fin


def ala(estaciones, parte, bisel=0.004, hueso=None):
    """Ala de varias estaciones: x, y, z del borde de ataque, cuerda y grosor."""
    perfil = [(0, 0.02), (0.18, 0.42), (0.6, 0.5), (1, 0.12), (1, -0.12), (0.6, -0.5), (0.18, -0.42), (0, -0.02)]
    anillos = []
    for i, (x, y, z, cuerda, grosor) in enumerate(estaciones):
        a = estaciones[max(i - 1, 0)]
        b = estaciones[min(i + 1, len(estaciones) - 1)]
        d = Vector((b[0] - a[0], b[1] - a[1], 0)).normalized()
        n = Vector((-d.y, d.x, 0))
        anillos.append([Vector((x, y, z - c * cuerda)) + n * (g * grosor) for c, g in perfil])
    return objeto(piel(anillos), parte, bisel, hueso=hueso)


def caja(en, tam, parte, bisel=0.006, rot=(0, 0, 0), arriba=(1, 1), hueso=None, tramos=1, delante=(1, 1)):
    """Caja biselada. `arriba` estrecha la cara superior y `delante` la frontal, en (x, z) y (x, y)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        if v.co.y > 0:
            v.co.x *= arriba[0]
            v.co.z *= arriba[1]
        if v.co.z > 0:
            v.co.x *= delante[0]
            v.co.y *= delante[1]
        v.co = Vector((v.co.x * tam[0], v.co.y * tam[1], v.co.z * tam[2]))
    return objeto(girar(bm, rot, en), parte, bisel, tramos=tramos, hueso=hueso)


def torno(perfil, parte, en=(0, 0, 0), rot=(0, 0, 0), lados=16, bisel=0.0, angulo=35, tapas=True, hueso=None):
    """Pieza de revolución a lo largo de z. Perfil: lista de (z, radio)."""
    lados = min(lados, 10) if LIGERO else lados
    anillos = [[(math.cos(2 * math.pi * i / lados) * r, math.sin(2 * math.pi * i / lados) * r, z) for i in range(lados)] for z, r in perfil]
    return objeto(girar(piel(anillos, tapas), rot, en), parte, bisel, angulo, hueso=hueso)


def cilindro(en, r, largo, parte, eje="z", r2=None, lados=14, bisel=0.0, hueso=None):
    rot = {"z": (0, 0, 0), "y": (-90, 0, 0), "x": (0, 90, 0)}[eje]
    return torno([(-largo / 2, r), (largo / 2, r if r2 is None else r2)], parte, en, rot, lados, bisel, hueso=hueso)


def esfera(en, radios, parte, lados=20, anillos=12, rot=(0, 0, 0), deformar=None, hueso=None):
    bm = bmesh.new()
    if LIGERO:
        lados, anillos = round(lados * 0.75), round(anillos * 0.75)
    bmesh.ops.create_uvsphere(bm, u_segments=lados, v_segments=anillos, radius=1)
    for v in bm.verts:
        p = Vector((v.co.x, v.co.z, -v.co.y))
        if deformar:
            p = Vector(deformar(p))
        v.co = Vector((p.x * radios[0], p.y * radios[1], p.z * radios[2]))
    return objeto(girar(bm, rot, en), parte, hueso=hueso)


def placa(contorno, grosor, parte, plano="xz", en=(0, 0, 0), rot=(0, 0, 0), bisel=0.006, hueso=None, tramos=1):
    """Lámina con el contorno dado, centrada en su grosor."""
    bm = bmesh.new()
    def punto(a, b, h):
        return {"xz": (a, h, b), "xy": (a, b, h), "zy": (h, b, a)}[plano]
    abajo = [bm.verts.new(punto(a, b, -grosor / 2)) for a, b in contorno]
    arriba = [bm.verts.new(punto(a, b, grosor / 2)) for a, b in contorno]
    bm.faces.new(abajo)
    bm.faces.new(arriba)
    for i in range(len(contorno)):
        j = (i + 1) % len(contorno)
        bm.faces.new((abajo[i], abajo[j], arriba[j], arriba[i]))
    return objeto(girar(bm, rot, en), parte, bisel, tramos=tramos, hueso=hueso)


def tubo(puntos, r, parte, lados=8, r2=None, hueso=None):
    """Cable o conducto que pasa por los puntos."""
    pts = [Vector(p) for p in puntos]
    lados = min(lados, 5) if LIGERO else lados
    anillos = []
    lado = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if lado is None:
            lado = d.orthogonal().normalized()
        lado = (lado - d * lado.dot(d)).normalized()
        otro = d.cross(lado)
        radio = r if r2 is None else r + (r2 - r) * i / (len(pts) - 1)
        anillos.append([p + (lado * math.cos(2 * math.pi * k / lados) + otro * math.sin(2 * math.pi * k / lados)) * radio for k in range(lados)])
    return objeto(piel(anillos), parte, hueso=hueso)


def _marco(p0, p1, frente):
    d = (Vector(p1) - Vector(p0)).normalized()
    f = Vector(frente)
    f = (f - d * f.dot(d)).normalized()
    return d, f, f.cross(d)


def tramo(p0, p1, secciones, parte, exp=2.0, lados=16, frente=(0, 0, 1), bisel=0.0, angulo=35, hueso=None, tapas=True):
    """Volumen de p0 a p1. Sección: avance de 0 a 1, medio ancho, fondo por delante, fondo por detrás y desplazamiento al frente."""
    d, f, lado = _marco(p0, p1, frente)
    a, largo = Vector(p0), (Vector(p1) - Vector(p0)).length
    anillos = []
    for s in secciones:
        centro = a + d * (s[0] * largo) + f * (s[4] if len(s) > 4 else 0)
        anillos.append([centro + lado * x + f * y for x, y in seccion(s[1], s[2], s[3], exp, lados)])
    return objeto(piel(anillos, tapas), parte, bisel, angulo, hueso=hueso)


def cascara(p0, p1, secciones, desde, hasta, grosor, parte, exp=2.0, lados=10, frente=(0, 0, 1), bisel=0.004, hueso=None):
    """Placa curva que cubre un arco del volumen. Los grados se cuentan desde el costado; 90 es el frente."""
    d, f, lado = _marco(p0, p1, frente)
    a, largo = Vector(p0), (Vector(p1) - Vector(p0)).length
    anillos = []
    if LIGERO:
        bisel, lados = 0, max(5, round(lados * 0.6))
    for s in secciones:
        centro = a + d * (s[0] * largo) + f * (s[4] if len(s) > 4 else 0)
        abre = s[5] if len(s) > 5 else 0
        fuera, dentro = [], []
        for i in range(lados + 1):
            g = math.radians(desde + abre + (hasta - desde - 2 * abre) * i / lados)
            c, q = math.cos(g), math.sin(g)
            x, y = math.copysign(abs(c) ** (2 / exp), c), math.copysign(abs(q) ** (2 / exp), q)
            for lista, m in ((fuera, 0), (dentro, grosor)):
                lista.append(centro + lado * (x * (s[1] - m)) + f * (y * ((s[2] if q > 0 else s[3]) - m)))
        anillos.append(fuera + dentro[::-1])
    return objeto(piel(anillos), parte, bisel, 40, hueso=hueso)


def espejo(*obs):
    """Copia al otro lado (x negativa). Un hueso acabado en .L pasa a .R."""
    copias = []
    for ob in obs:
        malla = ob.data.copy()
        malla.transform(Matrix.Scale(-1, 4, (1, 0, 0)))
        malla.flip_normals()
        copia = bpy.data.objects.new("pieza", malla)
        bpy.context.collection.objects.link(copia)
        for clave in ob.keys():
            valor = ob[clave]
            copia[clave] = valor.replace(".L", ".R") if isinstance(valor, str) else valor
        copias.append(copia)
    return copias


def sembrar(soporte, cuantas, zona, parte, semilla, tam=(0.02, 0.06), alto=(0.006, 0.02), desde=(0, 1, 0), simetrico=True):
    """Reparte cajitas técnicas sobre la superficie de otra pieza."""
    azar = random.Random(semilla)
    bm = bmesh.new()
    bm.from_mesh(soporte.data)
    bm.transform(A_BLENDER.inverted())
    arbol = BVHTree.FromBMesh(bm)
    d = Vector(desde)
    (x0, x1), (y0, y1), (z0, z1) = zona
    hechas = []
    for _ in range(cuantas * 4):
        if len(hechas) >= cuantas:
            break
        p = Vector((azar.uniform(x0, x1), azar.uniform(y0, y1), azar.uniform(z0, z1)))
        choque, normal, _, _ = arbol.ray_cast(p + d * 5, -d)
        if choque is None or normal.dot(d) < 0.55:
            continue
        a = [azar.uniform(*tam) for _ in range(2)]
        h = azar.uniform(*alto)
        c = bmesh.new()
        bmesh.ops.create_cube(c, size=1)
        for v in c.verts:
            v.co = Vector((v.co.x * a[0] * 0.7, v.co.y * a[1] * 1.3, v.co.z * h * 2))
            if v.co.z > 0:
                v.co.x *= 0.85
                v.co.y *= 0.9
        adelante = Vector((0, 0, 1))
        eje_y = (adelante - normal * adelante.dot(normal)).normalized()
        base = Matrix((eje_y.cross(normal), eje_y, normal)).transposed().to_4x4()
        c.transform(Matrix.Translation(choque) @ base)
        hechas.append(objeto(c, parte))
    bm.free()
    if simetrico:
        hechas += espejo(*hechas)
    return hechas


def unir(nombre):
    """Junta todas las piezas en una sola malla triangulada y con UV."""
    obs = [o for o in bpy.context.collection.objects if o.type == "MESH" and o.name.startswith("pieza")]
    huesos = {}
    for ob in obs:
        if "hueso" in ob:
            huesos.setdefault(ob["hueso"], None)
            g = ob.vertex_groups.new(name=ob["hueso"])
            g.add(range(len(ob.data.vertices)), 1.0, "REPLACE")
    bpy.ops.object.select_all(action="DESELECT")
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = nombre
    ob.data.name = nombre
    mod = ob.modifiers.new("tri", "TRIANGULATE")
    mod.min_vertices = 4
    bpy.ops.object.modifier_apply(modifier="tri")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003, area_weight=0.3)
    bpy.ops.object.mode_set(mode="OBJECT")
    print(nombre, len(ob.data.polygons), "triángulos")
    return ob


# --- Texturas -------------------------------------------------------------

class Horno:
    """Pasa a textura la posición, la normal, las sombras de contacto y las aristas de una malla."""

    def __init__(self, ob, lado=1024, sombra=0.25, arista=0.012):
        self.ob, self.lado, self.arista = ob, lado, arista
        self.mat = bpy.data.materials.new("horno")
        ob.data.materials.clear()
        ob.data.materials.append(self.mat)
        # Reasignar borra los índices de material de cada pieza.
        ob.data.polygons.foreach_set("material_index", [0] * len(ob.data.polygons))
        self.nodos = self.mat.node_tree.nodes
        self.nodos.clear()
        self.salida = self.nodos.new("ShaderNodeOutputMaterial")
        self.emision = self.nodos.new("ShaderNodeEmission")
        self.imagen = self.nodos.new("ShaderNodeTexImage")
        geo = self.nodos.new("ShaderNodeNewGeometry")
        ao = self.nodos.new("ShaderNodeAmbientOcclusion")
        ao.inputs["Distance"].default_value = sombra
        ao.samples = 8
        self.bisel = self.nodos.new("ShaderNodeBevel")
        self.bisel.samples = 6
        self.bisel.inputs["Radius"].default_value = arista
        punto = self.nodos.new("ShaderNodeVectorMath")
        punto.operation = "DOT_PRODUCT"
        self._une(self.bisel.outputs[0], punto.inputs[0])
        self._une(geo.outputs["Normal"], punto.inputs[1])
        parte = self.nodos.new("ShaderNodeAttribute")
        parte.attribute_name = "parte"
        self._une(self.emision.outputs[0], self.salida.inputs[0])
        g = lambda clave: self._emitir(clave)
        self.pos = g((geo.outputs["Position"], 1))
        self.nor = g((geo.outputs["Normal"], 1))
        self.ao = g((ao.outputs["AO"], 24))[..., 0]
        self.filo = 1 - g((punto.outputs["Value"], 16))[..., 0]
        self.parte = np.rint(g((parte.outputs["Fac"], 1))[..., 0]).astype(int) - 1
        # A los ejes de Godot.
        self.pos = np.stack([self.pos[..., 0], self.pos[..., 2], -self.pos[..., 1]], -1)
        self.nor = np.stack([self.nor[..., 0], self.nor[..., 2], -self.nor[..., 1]], -1)

    def _une(self, a, b):
        self.mat.node_tree.links.new(a, b)

    def _hornear(self, tipo, muestras):
        img = bpy.data.images.new("horno", self.lado, self.lado, float_buffer=True, is_data=True)
        self.imagen.image = img
        self.nodos.active = self.imagen
        bpy.context.scene.cycles.samples = muestras
        bpy.ops.object.select_all(action="DESELECT")
        self.ob.select_set(True)
        bpy.context.view_layer.objects.active = self.ob
        bpy.ops.object.bake(type=tipo, margin=6, use_clear=True)
        datos = np.empty(self.lado * self.lado * 4, np.float32)
        img.pixels.foreach_get(datos)
        bpy.data.images.remove(img)
        return datos.reshape(self.lado, self.lado, 4)[..., :3]

    def _emitir(self, clave):
        self._une(clave[0], self.emision.inputs[0])
        return self._hornear("EMIT", clave[1])

    def normales(self, altura, fuerza):
        """Mapa de normales a partir de una altura en unidades del modelo, con las aristas redondeadas."""
        img = bpy.data.images.new("altura", self.lado, self.lado, float_buffer=True, is_data=True)
        datos = np.ones((self.lado, self.lado, 4), np.float32)
        datos[..., :3] = altura[..., None]
        img.pixels.foreach_set(datos.ravel())
        tex = self.nodos.new("ShaderNodeTexImage")
        tex.image = img
        tex.interpolation = "Cubic"
        relieve = self.nodos.new("ShaderNodeBump")
        relieve.inputs["Strength"].default_value = fuerza
        relieve.inputs["Distance"].default_value = 1.0
        difuso = self.nodos.new("ShaderNodeBsdfDiffuse")
        self._une(tex.outputs[0], relieve.inputs["Height"])
        self._une(self.bisel.outputs[0], relieve.inputs["Normal"])
        self._une(relieve.outputs[0], difuso.inputs["Normal"])
        self._une(difuso.outputs[0], self.salida.inputs[0])
        return self._hornear("NORMAL", 16)


def _azar3(x, y, z, semilla):
    h = (x.astype(np.int64) * 374761393 + y.astype(np.int64) * 668265263 + z.astype(np.int64) * 2147483647 + semilla * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF) / float(0xFFFFFF)


def ruido(p, escala, semilla=0, octavas=4):
    """Ruido suave de 0 a 1 en el espacio del modelo."""
    total, peso, suma = 0, 1.0, 0
    for o in range(octavas):
        q = p * escala * 2 ** o + 100
        i = np.floor(q).astype(np.int64)
        f = q - i
        f = f * f * (3 - 2 * f)
        v = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = np.abs(1 - dx - f[..., 0]) * np.abs(1 - dy - f[..., 1]) * np.abs(1 - dz - f[..., 2])
                    v = v + w * _azar3(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz, semilla + o)
        total = total + v * peso
        suma += peso
        peso *= 0.5
    return total / suma


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def paneles(p, n, alto, largo, junta, semilla=0):
    """Chapas en hileras a lo largo de la pieza. Devuelve junta (0 a 1), azar por chapa y las coordenadas dentro de ella."""
    eje = np.argmax(np.abs(n) * np.array([1.0, 1.0, 0.8]), -1)
    u = np.where(eje == 2, p[..., 0], p[..., 2])
    v = np.where(eje == 1, np.abs(p[..., 0]), p[..., 1])
    fila = np.floor(v / alto)
    cero = np.zeros_like(fila)
    ancho = largo * (0.55 + 0.9 * _azar3(fila + 500, eje, cero, semilla))
    corr = u + _azar3(fila + 500, eje, cero + 1, semilla) * largo
    col = np.floor(corr / ancho)
    au = corr / ancho - col
    av = v / alto - fila
    borde = np.minimum(np.minimum(au, 1 - au) * ancho, np.minimum(av, 1 - av) * alto)
    azar = _azar3(fila + 500, col + 500, eje, semilla + 7)
    return 1 - suave(junta * 0.5, junta * 1.3, borde), azar, au * ancho, av * alto, ancho


def guardar(ruta, datos, calidad=90):
    img = (np.clip(datos, 0, 1) * 255 + 0.5).astype(np.uint8)[::-1]
    Image.fromarray(img).save(ruta, quality=calidad, subsampling=0 if "normal" in str(ruta) else 2)


def a_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hexa(texto):
    """Color hexadecimal a lineal."""
    c = np.array([int(texto.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def material(nombre, base, luz=None, emite=None):
    """Material de glTF con las texturas ya guardadas como `base`_color, _normal y _orm."""
    mat = bpy.data.materials.new(nombre)
    nodos, une = mat.node_tree.nodes, mat.node_tree.links.new
    bsdf = next(x for x in nodos if x.type == "BSDF_PRINCIPLED")

    def tex(sufijo, datos):
        nodo = nodos.new("ShaderNodeTexImage")
        nodo.image = bpy.data.images.load(f"{base}_{sufijo}.jpg", check_existing=True)
        if datos:
            nodo.image.colorspace_settings.name = "Non-Color"
        return nodo
    une(tex("color", False).outputs[0], bsdf.inputs["Base Color"])
    separa = nodos.new("ShaderNodeSeparateColor")
    une(tex("orm", True).outputs[0], separa.inputs[0])
    une(separa.outputs["Green"], bsdf.inputs["Roughness"])
    une(separa.outputs["Blue"], bsdf.inputs["Metallic"])
    normal = nodos.new("ShaderNodeNormalMap")
    une(tex("normal", True).outputs[0], normal.inputs["Color"])
    une(normal.outputs[0], bsdf.inputs["Normal"])
    if luz:
        une(tex(luz, False).outputs[0], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emite or 1.0
    return mat


def exportar(ruta, animado=True):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=str(ruta), export_format="GLTF_SEPARATE", export_texture_dir="", export_keep_originals=True,
                              export_yup=True, export_apply=False, export_tangents=False,
                              export_animations=animado, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
                              export_def_bones=True, export_optimize_animation_size=True, export_skins=True)


# --- Vista previa -----------------------------------------------------------

def retrato(ruta, camara, mira, ancho=900, alto=600, muestras=10, lente=50):
    """Imagen de control con Cycles; el juego no la usa."""
    escena = bpy.context.scene
    mundo = bpy.data.worlds.new("fondo")
    escena.world = mundo
    fondo = next(x for x in mundo.node_tree.nodes if x.type == "BACKGROUND")
    fondo.inputs[0].default_value = (0.05, 0.06, 0.09, 1)
    fondo.inputs[1].default_value = 1.5
    quitar = []

    def mirar(ob, desde, hacia):
        ob.location = A_BLENDER @ Vector(desde)
        ob.rotation_euler = (A_BLENDER @ Vector(hacia) - ob.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(ob)
        quitar.append(ob)
    for desde, color, fuerza in (((3, 6, 5), (1, 0.93, 0.82), 4), ((-4, 3, -4), (0.4, 0.6, 1), 3)):
        luz = bpy.data.lights.new("sol", "SUN")
        luz.energy, luz.color, luz.angle = fuerza, color, 0.1
        mirar(bpy.data.objects.new("sol", luz), desde, (0, 0, 0))
    cam = bpy.data.cameras.new("cam")
    cam.lens = lente
    ob = bpy.data.objects.new("cam", cam)
    mirar(ob, camara, mira)
    escena.camera = ob
    escena.render.resolution_x, escena.render.resolution_y = ancho, alto
    escena.render.resolution_percentage = 100
    escena.cycles.samples = muestras
    escena.cycles.use_denoising = True
    escena.view_settings.view_transform = "Standard"
    escena.render.filepath = str(ruta)
    bpy.ops.render.render(write_still=True)
    for ob in quitar:
        bpy.data.objects.remove(ob)
