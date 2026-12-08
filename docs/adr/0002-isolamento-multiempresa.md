# 0002 — Isolamento multiempresa por `empresa_id`

- **Status**: Aceita
- **Data**: 2026-12-07

## Contexto
O sistema atende várias empresas, e os dados de uma nunca podem aparecer para outra.

## Decisão
- Toda tabela de negócio tem `empresa_id`.
- O `empresa_id` vem **sempre** do JWT (`UsuarioAutenticado.empresaId()`), nunca de parâmetro do cliente.
- Repositórios buscam por `id` **e** `empresa_id` (`findByIdAndEmpresaId`). Um id de outra empresa responde 404,
  sem revelar que existe.
- Testes de integração cobrem o acesso cruzado (`rhDeOutraEmpresaNaoEnxergaColaborador`).

## Alternativas consideradas
- **Row Level Security do PostgreSQL**: defesa extra no banco. Fica para depois do piloto, quando houver
  mais de uma empresa real; exige `SET app.empresa_id` por transação.
- **Um banco por empresa**: isolamento máximo, mas custo operacional alto para o MVP.

## Consequências
- Esquecer o filtro numa consulta nova é o principal risco. Mitigação: revisão e teste de acesso cruzado
  para cada endpoint novo do RH.
