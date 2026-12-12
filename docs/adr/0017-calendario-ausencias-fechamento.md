# 0017 — Calendário, ausências, fechamento, comprovante e primeiro acesso

- **Status**: Aceita (comprovante pendente de validação jurídica, ver abaixo)
- **Data**: 2026-12-09 (pedido do dono do projeto)

## Decisão
- **Calendário**: feriados nacionais calculados no código (`FeriadosNacionais`, Páscoa por Meeus/Jones/Butcher,
  Consciência Negra desde 2024). Carnaval, Corpus Christi e vésperas são pontos facultativos: aparecem como
  sugestão e o RH adiciona com um clique. Estaduais, municipais e da empresa ficam na tabela `feriado`.
  Feriado tira a jornada prevista (sem falta); trabalho em feriado ou domingo de folga é extra de 100%.
- **Ausências** (`ausencia`): férias, atestado, abono (dias inteiros ou horas num dia) e licença. O colaborador
  pede; RH ou gestor aprova, ou lança já aprovada. Aprovada, entra no cálculo como `DiaEspecial` (código puro em
  `jornada/`). Atestado é dado de saúde: guardamos só período e motivo curto, nunca CID nem arquivo; o espelho
  mostra só "Atestado".
- **Fechamento do mês** (`fechamento`): o RH fecha quem não tem dia inconsistente; a linha guarda a foto dos totais
  e o banco de horas (saldo anterior + saldo do mês). O colaborador dá o "de acordo" ou contesta com motivo.
  Mês fechado trava ajustes e ausências; reabrir marca `REABERTO` (nada é apagado) e só vale do último mês para trás.
- **Comprovante** de cada marcação: NSR sequencial por empresa (`contador_nsr` + `comprovante_registro`, somente
  inserção), gravado na mesma transação da marcação. Código de autenticidade = SHA-256 dos campos. Página
  imprimível (salva em PDF pelo navegador).
- **Primeiro acesso**: o RH gera um código de 8 dígitos (uso único, 48 h, só o hash no banco); no computador
  autorizado, a pessoa cria o próprio PIN e já entra. O colaborador também troca o PIN em "Meu acesso" (pede o
  atual). Fecha a questão em aberto "quem cadastra o PIN": os dois.
- **Lembretes**: para o colaborador, na tela de ponto (sem entrada após o horário previsto + 15 min, intervalo
  acima de 1 h, 8 h completas sem saída, mais de 6 h sem intervalo, dia anterior incompleto), com aviso opcional do
  navegador. Para RH e gestor, "Lembretes da equipe" no quadro Agora. Só sugerem: nada bloqueia o ponto.
- **Folha de pagamento**: CSV (`;`, BOM UTF-8) por competência com horas previstas e trabalhadas, extras 50% e
  100%, faltas, atrasos, férias, atestados, licenças, abonos, saldo do mês e banco de horas. Mês fechado sai com
  os números do fechamento; aberto sai como "PRÉVIA". Campos que começam com `= + - @` são neutralizados.

## Pendências para a fase 7 (jurídico e contador)
- Portaria 671/2021 para REP-P: o comprovante pede o CPF do trabalhador, que hoje é guardado só como hash; AFD e
  AEJ com assinatura digital ICP-Brasil; registro do programa no INPI.
- Regras de banco de horas (prazo de compensação, acordo individual ou coletivo) e adicional noturno.
