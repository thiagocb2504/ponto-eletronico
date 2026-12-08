"""Recolore a logo para a paleta do sistema por mapa de luminância (escuro -> claro).
Uso: python3 web/scripts/recolorir-logo.py docs/marca/logo-original.png docs/marca/logo-pistachio.png
"""
import sys
import numpy as np
from PIL import Image

# Paleta Pistachio, do mais escuro ao mais claro, mais o branco para o mostrador.
PALETA = ['#1B3B1A', '#2E5D2C', '#5B8F43', '#8FCF6A', '#C7E9A5', '#F3FBE6', '#FFFFFF']


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def linear(c):
    c = c / 255
    return np.where(c <= 0.03928, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def luminancia(c):
    l = linear(c)
    return 0.2126 * l[..., 0] + 0.7152 * l[..., 1] + 0.0722 * l[..., 2]


cores = np.stack([rgb(h) for h in PALETA])
posicoes = luminancia(cores)
img = Image.open(sys.argv[1]).convert('RGBA')
dados = np.asarray(img).astype(np.float32)
lum = luminancia(dados[..., :3])
# A logo original vai do roxo-escuro (~0,02) ao branco (1): estica para cobrir a paleta inteira.
lum = np.interp(lum, [lum.min(), 1.0], [posicoes[0], 1.0])
saida = np.empty_like(dados)
for canal in range(3):
    saida[..., canal] = np.interp(lum, posicoes, cores[:, canal])
saida[..., 3] = dados[..., 3]
Image.fromarray(saida.clip(0, 255).astype(np.uint8)).convert('RGB').save(sys.argv[2])
print('ok', sys.argv[2])
