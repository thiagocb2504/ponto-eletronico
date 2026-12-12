# 0020 — Ponto pelo celular para quem o RH liberar, com área permitida

- **Status**: Aceita (decisão do dono do projeto em 12/12/2026; exceção à regra "só no computador autorizado" da 0011)
- **Data**: 2026-12-12

## Decisão
- O computador autorizado continua sendo o padrão. O RH pode liberar o ponto pelo celular **pessoa a pessoa**, com
  uma área permitida: centro (latitude e longitude), raio de 50 m a 5 km e nome ("Obra Centro").
- A pessoa entra com e-mail e senha no navegador do celular. A sessão leva `pontoCelular`; a tela de bater ponto abre.
- Na marcação, o navegador lê a localização **só naquele instante** (sem rastreamento contínuo). O servidor calcula a
  distância (haversine) e guarda só **distância, precisão e dentro/fora** (`localizacao_marcacao`, somente inserção).
  As coordenadas da pessoa nunca são gravadas (LGPD, minimização).
- **Nunca bloqueia**: fora da área ou sem localização, a marcação vale, vira origem `CELULAR` e aparece para RH e
  gestor nos "Lembretes da equipe" e no espelho (chip tracejado com a distância). Imprecisão do aparelho conta a favor
  até 200 m.
- No AFD continua coletor "02" (navegador): é o mesmo programa, aberto no navegador do celular.

## Consequências
- `registro_ponto.origem` ganha `CELULAR`. Sem a liberação, a API recusa a marcação sem navegador autorizado (403).
- Liberar ou bloquear vale a partir do próximo login da pessoa (a API confere a cada marcação).
- Pendente: mapa para desenhar a área (hoje: coordenadas ou "usar onde estou agora") e o texto de transparência no
  RIPD sobre a leitura de localização.
