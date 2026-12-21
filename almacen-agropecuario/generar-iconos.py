#!/usr/bin/env python3
"""Arma los íconos de Almacén Agropecuario a partir de logo-icono.png.

El PNG fuente es el engranaje oficial completo (granero y campo), con fondo
transparente. Cada ícono queda centrado sobre el crema de la marca, con margen
suficiente para la máscara redondeada de iOS y para íconos maskable.
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "logo-icono.png"
# Crema del perfil oficial de la marca.
CREMA = (243, 238, 227, 255)


def contenido(im):
    rgba = im.convert("RGBA")
    bbox = rgba.getbbox()
    if not bbox:
        raise SystemExit("No se vio el logo en logo-icono.png")
    return rgba.crop(bbox)


def lienzo(logo, lado, ocupacion):
    """Logo centrado. ocupacion es el ancho máximo del dibujo respecto del lado."""
    canvas = Image.new("RGBA", (lado, lado), CREMA)
    max_w = max(1, int(round(lado * ocupacion)))
    max_h = max(1, int(round(lado * ocupacion)))
    copia = logo.copy()
    copia.thumbnail((max_w, max_h), Image.Resampling.LANCZOS)
    x = (lado - copia.width) // 2
    y = (lado - copia.height) // 2
    canvas.paste(copia, (x, y), copia)
    return canvas.convert("RGB")


def guardar(im, nombre):
    dest = ROOT / nombre
    im.save(dest, "PNG", optimize=True)
    print(nombre, im.size, dest.stat().st_size)


def main():
    logo = contenido(Image.open(SRC))
    # 70% replica el perfil oficial y entra en la máscara de iOS.
    # Maskable usa más aire para la zona segura circular del 80%.
    variantes = (
        (32, "favicon-32.png", 0.78),
        (180, "icon-180.png", 0.70),
        (192, "icon-192.png", 0.70),
        (192, "favicon.png", 0.70),
        (512, "icon-512.png", 0.70),
        (192, "icon-maskable-192.png", 0.62),
        (512, "icon-maskable-512.png", 0.62),
    )
    for lado, nombre, ocupacion in variantes:
        guardar(lienzo(logo, lado, ocupacion), nombre)


if __name__ == "__main__":
    main()
