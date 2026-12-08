-- Jornada única para todos: 8 h por dia, escala 5x2 (segunda a sexta). Decisão do dono do projeto em 07/12/2026.
-- 40 h semanais; 200 h mensais pela convenção da CLT. As colunas ficam para escalas futuras.
update colaborador
set carga_diaria_minutos = 480,
    dias_trabalho = '1,2,3,4,5'
where carga_diaria_minutos <> 480 or dias_trabalho <> '1,2,3,4,5';
