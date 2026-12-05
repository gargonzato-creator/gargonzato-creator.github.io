#!/usr/bin/env python3
"""Arma los íconos de Bazar Ita Kua a partir de logo-fuente.jpg.

Para cambiar el logo: reemplazá logo-fuente.jpg y volvé a correr este archivo.
Genera los PNG y los .png.b64 (el workflow los decodifica al publicar).
Los íconos chicos recortan solo la casa, sin la franja «TIENDA ONLINE».
"""
import base64
import pathlib
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "logo-fuente.jpg"
NARANJA = (255, 90, 10, 255)
# El archivo oficial trae la casa arriba y la franja «TIENDA ONLINE» abajo,
# separadas por una banda blanca.

def es_blanco(rgb):
    r, g, b = rgb[:3]
    return r > 245 and g > 245 and b > 245

def contenido(im):
    w, h = im.size
    px = im.load()
    minx, miny, maxx, maxy = w, h, 0, 0
    filas = []
    for y in range(h):
        nz = 0
        for x in range(w):
            if not es_blanco(px[x, y]):
                nz += 1
                if x < minx:
                    minx = x
                if x > maxx:
                    maxx = x
                if y < miny:
                    miny = y
                if y > maxy:
                    maxy = y
        filas.append(nz)
    return (minx, miny, maxx, maxy), filas

def bloques(filas, umbral=8):
    runs = []
    inicio = None
    for y, c in enumerate(filas):
        if c > umbral and inicio is None:
            inicio = y
        elif c <= umbral and inicio is not None:
            runs.append((inicio, y - 1))
            inicio = None
    if inicio is not None:
        runs.append((inicio, len(filas) - 1))
    return [r for r in runs if r[1] - r[0] > 20]

def recorte(im, box, pad):
    x0, y0, x1, y1 = box
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(im.width - 1, x1 + pad)
    y1 = min(im.height - 1, y1 + pad)
    return im.crop((x0, y0, x1 + 1, y1 + 1))

def cuadrado(im, lado, margen):
    """Casa centrada en un cuadrado blanco. margen es la fracción de aire."""
    lienzo = Image.new("RGBA", (lado, lado), (255, 255, 255, 255))
    caja = int(lado * (1 - 2 * margen))
    copia = im.convert("RGBA")
    copia.thumbnail((caja, caja), Image.Resampling.LANCZOS)
    x = (lado - copia.width) // 2
    y = (lado - copia.height) // 2
    lienzo.paste(copia, (x, y), copia)
    return lienzo

def guardar(im, nombre):
    dest = ROOT / nombre
    im.convert("RGBA").save(dest, "PNG", optimize=True)
    b64 = base64.b64encode(dest.read_bytes()).decode("ascii")
    (ROOT / (nombre + ".b64")).write_text(b64 + "\n", encoding="ascii")
    print(nombre, dest.stat().st_size)

def main():
    im = Image.open(SRC).convert("RGB")
    (x0, y0, x1, y1), filas = contenido(im)
    runs = bloques(filas)
    if not runs:
        raise SystemExit("No se vio el logo")
    # La casa es el bloque alto de arriba. La franja naranja queda abajo.
    casa = runs[0]
    todo = (x0, runs[0][0], x1, runs[-1][1])
    pad = 18
    casa_im = recorte(im, (x0, casa[0], x1, casa[1]), pad)
    full = recorte(im, todo, pad)
    # Logo de la pantalla de entrada: casa + franja, ancho cómodo.
    ancho = 900
    ratio = ancho / full.width
    logo = full.resize((ancho, int(full.height * ratio)), Image.Resampling.LANCZOS)
    guardar(logo, "logo.png")
    for lado, nombre, margen in (
        (180, "icon-180.png", 0.06),
        (192, "icon-192.png", 0.06),
        (512, "icon-512.png", 0.06),
        (192, "icon-maskable-192.png", 0.18),
        (512, "icon-maskable-512.png", 0.18),
    ):
        guardar(cuadrado(casa_im, lado, margen), nombre)
    # Referencia de color pedida por Tomás, por si se redibuja el tema.
    _ = NARANJA

if __name__ == "__main__":
    main()
