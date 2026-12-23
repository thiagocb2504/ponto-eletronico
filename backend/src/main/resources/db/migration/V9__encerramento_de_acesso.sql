-- Momento em que a conta perdeu o acesso (desligamento). Marcações feitas antes dele e ainda na fila do navegador
-- continuam sendo aceitas: são obrigação legal. As feitas depois são recusadas (ADR 0025).
alter table usuario add column desativado_em timestamptz;
