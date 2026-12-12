package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.FechamentoRepository;
import br.com.pontoeletronico.dominio.FechamentoRepository.Fechamento;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.jornada.FechamentoPeriodo;
import br.com.pontoeletronico.jornada.ResumoPeriodo;
import br.com.pontoeletronico.jornada.TipoDia;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Exportação para a folha de pagamento (CSV para o contador ou o sistema de folha). Separador ";" e BOM UTF-8,
 * para abrir certo no Excel em português. Horas em HH:MM; mês fechado sai com os números do fechamento.
 */
@Service
public class FolhaService {

    static final String CABECALHO = String.join(";", "Matrícula", "Nome", "Competência", "Situação",
            "Horas previstas", "Horas trabalhadas", "Horas extras 50%", "Horas extras 100%", "Faltas (dias)",
            "Atrasos (dias)", "Férias (dias)", "Atestados (dias)", "Licenças (dias)", "Abonos (horas)",
            "Saldo do mês", "Banco de horas");

    private final EquipeService equipe;
    private final JornadaService jornada;
    private final FechamentoService fechamentoService;
    private final FechamentoRepository fechamentos;
    private final UsuarioRepository usuarios;

    public FolhaService(EquipeService equipe, JornadaService jornada, FechamentoService fechamentoService,
                        FechamentoRepository fechamentos, UsuarioRepository usuarios) {
        this.equipe = equipe;
        this.jornada = jornada;
        this.fechamentoService = fechamentoService;
        this.fechamentos = fechamentos;
        this.usuarios = usuarios;
    }

    @Transactional(readOnly = true)
    public String csv(UsuarioAutenticado eu, YearMonth competencia) {
        Map<UUID, String> nomes = usuarios.findByEmpresaId(eu.empresaId()).stream()
                .collect(Collectors.toMap(Usuario::getId, Usuario::getNome));
        Map<UUID, Fechamento> fechados = fechamentos.vigentes(eu.empresaId(), competencia.atDay(1)).stream()
                .collect(Collectors.toMap(Fechamento::colaboradorId, f -> f));
        StringBuilder sb = new StringBuilder("﻿").append(CABECALHO).append("\r\n");
        List<Colaborador> lista = equipe.colaboradores(eu).stream()
                .filter(c -> c.vigenteEntre(competencia.atDay(1), competencia.atEndOfMonth())).toList();
        for (Colaborador c : lista) {
            ResumoPeriodo r = jornada.resumo(eu.empresaId(), c.getId(), competencia.atDay(1), competencia.atEndOfMonth());
            Optional<Fechamento> f = Optional.ofNullable(fechados.get(c.getId()));
            FechamentoPeriodo previa = f.isPresent() ? null : fechamentoService.previa(eu.empresaId(), c.getId(), competencia);
            sb.append(linha(c.getMatricula(), nomes.getOrDefault(c.getUsuarioId(), ""), competencia, r, f.orElse(null),
                    previa)).append("\r\n");
        }
        return sb.toString();
    }

    static String linha(String matricula, String nome, YearMonth competencia, ResumoPeriodo r, Fechamento f,
                        FechamentoPeriodo previa) {
        ResumoPeriodo.Adicionais adicionais = r.adicionais();
        long extras100 = f != null ? f.extras100Min() : adicionais.extras100Min();
        long extras50 = (f != null ? f.extrasMin() : r.extrasMin()) - extras100;
        return String.join(";",
                campo(matricula),
                campo(nome),
                String.format("%02d/%d", competencia.getMonthValue(), competencia.getYear()),
                f != null ? "FECHADO" : (previa.fechavel() ? "PRÉVIA" : "PRÉVIA COM PENDÊNCIAS"),
                hhmm(f != null ? f.previstoMin() : r.previstoMin()),
                hhmm(f != null ? f.trabalhadoMin() : r.trabalhadoMin()),
                hhmm(extras50),
                hhmm(extras100),
                Integer.toString(f != null ? f.faltas() : r.faltas()),
                Integer.toString(f != null ? f.atrasos() : r.atrasos()),
                Long.toString(r.dias(TipoDia.FERIAS)),
                Long.toString(r.dias(TipoDia.ATESTADO)),
                Long.toString(r.dias(TipoDia.LICENCA)),
                hhmm(r.abonadoMin(TipoDia.ABONO)),
                hhmm(f != null ? f.saldoPeriodoMin() : r.saldoMin()),
                hhmm(f != null ? f.saldoFinalMin() : previa.saldoFinalMin()));
    }

    /** Minutos em HH:MM, com sinal quando negativo (ex.: -01:30). */
    static String hhmm(long minutos) {
        long abs = Math.abs(minutos);
        return (minutos < 0 ? "-" : "") + String.format("%02d:%02d", abs / 60, abs % 60);
    }

    /** Campo CSV: aspas se tiver separador, aspas ou quebra; neutraliza fórmula do Excel (=, +, -, @). */
    static String campo(String valor) {
        String v = valor == null ? "" : valor;
        if (!v.isEmpty() && "=+-@".indexOf(v.charAt(0)) >= 0) {
            v = "'" + v;
        }
        if (v.contains(";") || v.contains("\"") || v.contains("\n") || v.contains("\r")) {
            v = "\"" + v.replace("\"", "\"\"") + "\"";
        }
        return v;
    }
}
