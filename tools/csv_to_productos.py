#!/usr/bin/env python3
"""Convierte un CSV del ERP a productos.json.

Columnas:
  id, codigo, nombre, categoria, unidad, precio_venta_con_iva, hay_stock
  y, si viene, seccion (destacado, oferta, o vacío)

También acepta la columna anterior precio_venta si precio_venta_con_iva
no está. hay_stock: sí/no (también si, true/false, 1/0).
seccion vacío no se escribe. Solo se aceptan destacado y oferta.

Unidades:
  unidad -> unidad (se pide de a 1)
  kg     -> kg     (de a 0,5 kg)
  litro  -> litro  (de a 0,5 L; el precio queda por litro)
  gramo  -> kg si el nombre ya dice que se vende por kg (X KG / POR KG).
            El precio no se multiplica: en este ERP el caso real es un
            queso "X KG" con un precio de kg. Multiplicar por 1000
            inventaría un precio que no está en el archivo.
            Si el nombre no dice kg, queda gramo (de a 100 g, precio por gramo).

Se descartan las filas con precio vacío o 0. No se escribe stock ni costo.
Dentro de cada categoría, primero los que tienen stock.

Uso:
  python3 tools/csv_to_productos.py entrada.csv salida.json
  python3 tools/csv_to_productos.py carnes.csv almacen-de-carnes/productos.json \\
      --mover "SAL GRILL|AGRICULTURA|ALMACÉN"

  python3 tools/csv_to_productos.py --self-test
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import re
import sys
import unicodedata
from pathlib import Path

UNIDADES = {"unidad", "kg", "litro", "gramo"}
CAMPOS = ("id", "codigo", "nombre", "categoria", "unidad", "precio", "disponible")
_KG_EN_NOMBRE = re.compile(r"\bx\s*kg\b|\bpor\s+kg\b", re.IGNORECASE)


def _fold(texto: str) -> str:
    nfkd = unicodedata.normalize("NFKD", texto)
    sin_marcas = "".join(c for c in nfkd if not unicodedata.combining(c))
    return sin_marcas.casefold()


def _espacios(texto: str) -> str:
    return " ".join((texto or "").split())


def _leer_texto(path: Path) -> str:
    raw = path.read_bytes()
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise SystemExit(f"No pude leer {path} como UTF-8 ni como Windows-1252.")


def _delimitador(primera: str) -> str:
    if primera.count(";") > primera.count(","):
        return ";"
    return ","


def _si(valor: str, fila: int) -> bool:
    v = _fold(valor)
    if v in {"si", "s", "yes", "true", "1"}:
        return True
    if v in {"no", "n", "false", "0"}:
        return False
    raise SystemExit(f"Fila {fila}: hay_stock no reconocido ({valor!r}). Usá sí o no.")


def _precio(raw: str, fila: int) -> int | None:
    """Entero en guaraníes. None si viene vacío (la fila se descarta)."""
    texto = raw.strip()
    texto = re.sub(r"(?i)^gs\.?\s*", "", texto)
    texto = texto.replace("\u00a0", "").replace(" ", "")
    if texto == "":
        return None
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", texto):
        return int(texto.replace(".", ""))
    if re.fullmatch(r"\d{1,3}(\.\d{3})*,\d+", texto) or re.fullmatch(r"\d+,\d+", texto):
        entero, frac = texto.split(",")
        if int(frac) != 0:
            raise SystemExit(f"Fila {fila}: el precio tiene centavos ({raw!r}).")
        return int(entero.replace(".", ""))
    if re.fullmatch(r"\d+\.\d+", texto):
        entero, frac = texto.split(".")
        if int(frac) != 0:
            raise SystemExit(f"Fila {fila}: el precio tiene centavos ({raw!r}).")
        return int(entero)
    if re.fullmatch(r"\d+", texto):
        return int(texto)
    if texto.startswith("-"):
        raise SystemExit(f"Fila {fila}: precio negativo ({raw!r}).")
    raise SystemExit(f"Fila {fila}: no entiendo el precio {raw!r}.")


def _unidad(valor: str, nombre: str, fila: int) -> str:
    u = _fold(valor)
    if u in {"unidad", "unidades", "u"}:
        return "unidad"
    if u in {"kg", "kilo", "kilos"}:
        return "kg"
    if u in {"litro", "litros", "lt", "l"}:
        return "litro"
    if u in {"gramo", "gramos", "g", "gr"}:
        if _KG_EN_NOMBRE.search(nombre):
            return "kg"
        return "gramo"
    raise SystemExit(
        f"Fila {fila}: unidad {valor!r} no es unidad, kg, litro ni gramo."
    )


def _reglas(textos: list[str]) -> list[tuple[str, str, str]]:
    reglas = []
    for texto in textos:
        partes = texto.split("|")
        if len(partes) != 3 or not all(p.strip() for p in partes):
            raise SystemExit(
                "Cada --mover tiene que ser TEXTO|CATEGORIA_ACTUAL|CATEGORIA_NUEVA."
            )
        reglas.append(tuple(_espacios(p) for p in partes))
    return reglas


def _aplicar_mover(nombre: str, categoria: str, reglas: list[tuple[str, str, str]]):
    for needle, origen, destino in reglas:
        if _fold(categoria) == _fold(origen) and _fold(needle) in _fold(nombre):
            return destino, True
    return categoria, False


def _seccion(valor: str, fila: int) -> str:
    v = _fold(_espacios(valor or ""))
    if v == "":
        return ""
    if v in {"destacado", "oferta"}:
        return v
    raise SystemExit(
        f"Fila {fila}: seccion {valor!r} no es destacado, oferta ni vacío."
    )


def _columna_precio(campos: list[str]) -> str:
    if "precio_venta_con_iva" in campos:
        return "precio_venta_con_iva"
    if "precio_venta" in campos:
        return "precio_venta"
    raise SystemExit(
        "Falta la columna precio_venta_con_iva (o precio_venta). "
        f"Llegaron: {', '.join(campos)}"
    )


def convertir(texto: str, reglas: list[tuple[str, str, str]] | None = None) -> dict:
    reglas = reglas or []
    lineas = texto.splitlines()
    if not lineas or not lineas[0].strip():
        raise SystemExit("El CSV está vacío.")
    delim = _delimitador(lineas[0])
    reader = csv.DictReader(lineas, delimiter=delim)
    if not reader.fieldnames:
        raise SystemExit("El CSV no tiene encabezado.")
    campos = [c.strip() for c in reader.fieldnames]
    reader.fieldnames = campos
    for necesario in ("id", "codigo", "nombre", "categoria", "unidad", "hay_stock"):
        if necesario not in campos:
            raise SystemExit(f"Falta la columna {necesario}.")
    col_precio = _columna_precio(campos)

    productos = []
    descartados = []
    movidos = []
    for n, row in enumerate(reader, start=2):
        nombre = _espacios(row.get("nombre") or "")
        if not nombre:
            raise SystemExit(f"Fila {n}: el producto no tiene nombre.")
        ident = _espacios(row.get("id") or "")
        if not ident:
            raise SystemExit(f"Fila {n}: falta el id.")
        precio = _precio(row.get(col_precio) or "", n)
        if precio is None or precio <= 0:
            descartados.append(
                {"fila": n, "id": ident, "nombre": nombre, "precio": row.get(col_precio)}
            )
            continue
        categoria = _espacios(row.get("categoria") or "") or "VARIOS"
        categoria, movio = _aplicar_mover(nombre, categoria, reglas)
        if movio:
            movidos.append({"id": ident, "nombre": nombre, "categoria": categoria})
        item = {
            "id": ident,
            "codigo": _espacios(row.get("codigo") or ""),
            "nombre": nombre,
            "categoria": categoria,
            "unidad": _unidad(row.get("unidad") or "", nombre, n),
            "precio": precio,
            "disponible": _si(row.get("hay_stock") or "", n),
        }
        if "seccion" in campos:
            seccion = _seccion(row.get("seccion") or "", n)
            if seccion:
                item["seccion"] = seccion
        productos.append(item)

    productos.sort(
        key=lambda p: (
            _fold(p["categoria"]),
            not p["disponible"],
            _fold(p["nombre"]),
            _fold(p["codigo"]),
        )
    )
    return {
        "productos": productos,
        "descartados": descartados,
        "movidos": movidos,
        "leidas": len(productos) + len(descartados),
    }


def _escribir(path: Path, productos: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(productos, ensure_ascii=False, indent=2)
    path.write_text(payload + "\n", encoding="utf-8")


def _resumen(resultado: dict, destino: str) -> None:
    unidades: dict[str, int] = {}
    for p in resultado["productos"]:
        unidades[p["unidad"]] = unidades.get(p["unidad"], 0) + 1
    print(
        f"{destino}: {len(resultado['productos'])} productos "
        f"({resultado['leidas']} filas, {len(resultado['descartados'])} sin precio)",
        file=sys.stderr,
    )
    print(f"  unidades: {unidades}", file=sys.stderr)
    secciones: dict[str, int] = {}
    for p in resultado["productos"]:
        if p.get("seccion"):
            secciones[p["seccion"]] = secciones.get(p["seccion"], 0) + 1
    if secciones:
        print(f"  secciones: {secciones}", file=sys.stderr)
    for m in resultado["movidos"]:
        print(f"  categoría: {m['nombre']} → {m['categoria']}", file=sys.stderr)
    for d in resultado["descartados"]:
        print(
            f"  descartado fila {d['fila']}: {d['nombre']} (precio {d['precio']!r})",
            file=sys.stderr,
        )


def _self_test() -> None:
    csv_texto = (
        "id;codigo;nombre;categoria;unidad;precio_venta_con_iva;hay_stock\n"
        "2;B;Zanahoria de prueba;VERDURAS;kg;0;sí\n"
        "3;C;Sin precio;VERDURAS;kg;;no\n"
        "1;A;Acelga de prueba;VERDURAS;kg;10000;sí\n"
        "4;D;Poroto de prueba;VERDURAS;kg;20000;no\n"
        "5;E;Aceite de prueba;ALMACÉN;litro;Gs 20.000;sí\n"
        "6;F;Queso de prueba X KG;LACTEOS;gramo;91000;no\n"
        "7;G;Azafrán de prueba;LACTEOS;gramo;500;sí\n"
        "8;H;SAL GRILL TRADICIONAL CAJA;AGRICULTURA;unidad;20000;no\n"
        "9;I;SAL GRILL BBQ;SALSAS;unidad;37000;sí\n"
        '10;J;Salsa "especial" & co;SALSAS;unidad;15000;si\n'
    )
    # El caso real usa coma. Este self-test usa punto y coma a propósito.
    r = convertir(csv_texto, _reglas(["SAL GRILL|AGRICULTURA|ALMACÉN"]))
    nombres = [p["nombre"] for p in r["productos"]]
    assert "Zanahoria de prueba" not in nombres
    assert "Sin precio" not in nombres
    assert len(r["descartados"]) == 2
    por_nombre = {p["nombre"]: p for p in r["productos"]}
    assert por_nombre["Aceite de prueba"]["unidad"] == "litro"
    assert por_nombre["Aceite de prueba"]["precio"] == 20000
    assert por_nombre["Queso de prueba X KG"]["unidad"] == "kg"
    assert por_nombre["Queso de prueba X KG"]["precio"] == 91000
    assert por_nombre["Azafrán de prueba"]["unidad"] == "gramo"
    assert por_nombre["Azafrán de prueba"]["precio"] == 500
    assert por_nombre["SAL GRILL TRADICIONAL CAJA"]["categoria"] == "ALMACÉN"
    assert por_nombre["SAL GRILL BBQ"]["categoria"] == "SALSAS"
    assert por_nombre['Salsa "especial" & co']["disponible"] is True
    verduras = [p for p in r["productos"] if p["categoria"] == "VERDURAS"]
    assert [p["nombre"] for p in verduras] == ["Acelga de prueba", "Poroto de prueba"]
    assert verduras[0]["disponible"] is True and verduras[1]["disponible"] is False
    for p in r["productos"]:
        assert set(p) == set(CAMPOS)
        assert "costo" not in p and "stock" not in p
    # Alias precio_venta y precio con miles.
    alias = (
        "id,codigo,nombre,categoria,unidad,precio_venta,hay_stock\n"
        "1,A,Herbicida REG 1,AGRICULTURA,litro,167.000,no\n"
    )
    a = convertir(alias)
    assert a["productos"][0]["precio"] == 167000
    assert a["productos"][0]["nombre"] == "Herbicida REG 1"
    assert a["productos"][0]["unidad"] == "litro"
    assert a["productos"][0]["disponible"] is False
    sec = (
        "id,codigo,nombre,categoria,unidad,precio_venta_con_iva,hay_stock,seccion\n"
        "1,A,Uno de muestra,AGRICULTURA,unidad,1000,sí,destacado\n"
        "2,B,Dos de muestra,AGRICULTURA,unidad,2000,sí,oferta\n"
        "3,C,Tres de muestra,AGRICULTURA,unidad,3000,sí,\n"
    )
    s = convertir(sec)
    por = {p["nombre"]: p for p in s["productos"]}
    assert por["Uno de muestra"]["seccion"] == "destacado"
    assert por["Dos de muestra"]["seccion"] == "oferta"
    assert "seccion" not in por["Tres de muestra"]
    try:
        convertir(
            "id,codigo,nombre,categoria,unidad,precio_venta_con_iva,hay_stock,seccion\n"
            "1,A,Mal,AGRICULTURA,unidad,1000,sí,otra\n"
        )
    except SystemExit:
        pass
    else:
        raise AssertionError("una sección desconocida tendría que frenar")
    print("self-test ok", file=sys.stderr)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="CSV del ERP → productos.json")
    parser.add_argument("entrada", nargs="?", type=Path)
    parser.add_argument("salida", nargs="?", type=Path)
    parser.add_argument(
        "--mover",
        action="append",
        default=[],
        metavar="TEXTO|ORIGEN|DESTINO",
        help="Si el nombre contiene TEXTO y la categoría es ORIGEN, pasa a DESTINO.",
    )
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(argv)
    if args.self_test:
        _self_test()
        return 0
    if not args.entrada or not args.salida:
        parser.error("pasá entrada.csv y salida.json, o --self-test")
    resultado = convertir(_leer_texto(args.entrada), _reglas(args.mover))
    _escribir(args.salida, resultado["productos"])
    _resumen(resultado, str(args.salida))
    return 0


if __name__ == "__main__":
    sys.exit(main())
