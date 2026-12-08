# Uso: python3 web/scripts/gerar-icones.py docs/marca/logo-original.png web/public
"""Recorta a logo, deixa transparente o fundo branco de FORA (o mostrador continua branco) e gera os tamanhos."""
import sys
from collections import deque
import numpy as np
from PIL import Image

origem, destino = sys.argv[1], sys.argv[2]
img = np.asarray(Image.open(origem).convert('RGB')).astype(np.float32)
h, w, _ = img.shape
minimo = img.min(axis=2)
quase_branco = minimo > 238

# Flood fill a partir das bordas: só o branco ligado à borda é fundo.
fora = np.zeros((h, w), bool)
fila = deque([(y, x) for y in range(h) for x in (0, w - 1)] + [(y, x) for x in range(w) for y in (0, h - 1)])
while fila:
    y, x = fila.popleft()
    if 0 <= y < h and 0 <= x < w and not fora[y, x] and quase_branco[y, x]:
        fora[y, x] = True
        fila.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))

# O anel do relógio é aberto onde fica o check: o branco de dentro vaza para o "fora".
# Tudo dentro do círculo do relógio (achado pelos extremos esquerdo, de cima e de baixo) continua opaco.
escuro = minimo < 120  # traço escuro do anel
ys_, xs_ = np.where(escuro)
y_topo, y_base = ys_.min(), ys_.max()
cy_ = (y_topo + y_base) / 2
linha = np.where(escuro[int(cy_)])[0]          # na linha do centro o check não aparece
x_esq, x_dir = linha.min(), linha.max()
cx_ = (x_esq + x_dir) / 2
coluna = np.where(escuro[:, int(cx_)])[0]
cy_ = (coluna.min() + coluna.max()) / 2
raio = min(x_dir - x_esq, coluna.max() - coluna.min()) / 2 - 2
yy, xx = np.mgrid[0:h, 0:w]
dentro = (yy - cy_) ** 2 + (xx - cx_) ** 2 <= (raio - 3) ** 2
fora &= ~dentro
print('círculo', round(cx_), round(cy_), round(raio))
alfa = np.where(fora, 0.0, 1.0)
# Borda suavizada: pixels vizinhos do fundo misturam o contorno escuro com branco.
from PIL import ImageFilter
vizinho = np.asarray(Image.fromarray((fora * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
faixa = vizinho & ~fora
contorno = np.median(img[minimo < 90], axis=0).astype(np.float32)  # cor do traço escuro, lida da própria imagem
a = np.clip((255 - minimo) / (255 - contorno.min()), 0, 1)
alfa[faixa] = a[faixa]
cor = img.copy()
cor[faixa] = contorno
rgba = np.dstack([cor, alfa * 255]).clip(0, 255).astype(np.uint8)

ys, xs = np.where(alfa > 0.05)
y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
lado = max(y1 - y0, x1 - x0) + 16
cy, cx = (y0 + y1) // 2, (x0 + x1) // 2
quadro = Image.fromarray(rgba).crop((cx - lado // 2, cy - lado // 2, cx + lado // 2, cy + lado // 2))
print('recorte', quadro.size)
quadro.resize((256, 256), Image.LANCZOS).quantize(colors=128, method=Image.Quantize.FASTOCTREE).save(f'{destino}/logo.png', optimize=True)
quadro.resize((192, 192), Image.LANCZOS).quantize(colors=128, method=Image.Quantize.FASTOCTREE).save(f'{destino}/icone-192.png', optimize=True)
# apple-touch-icon não aceita transparência bem: fundo lilás claro da paleta
fundo = Image.new('RGBA', quadro.size, (250, 247, 255, 255))
Image.alpha_composite(fundo, quadro).convert('RGB').resize((180, 180), Image.LANCZOS).save(f'{destino}/apple-touch-icon.png', optimize=True)
quadro.resize((256, 256), Image.LANCZOS).save(f'{destino}/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
