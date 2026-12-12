package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.Perfil;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.jornada.Escala;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

/**
 * Importação de colaboradores por planilha (CSV com ";" ou ",", como o Excel salva). Primeiro simula e mostra linha
 * a linha o que vai acontecer; só grava se não houver erro, e grava tudo ou nada.
 *
 * <p>Colunas (cabeçalho obrigatório, ordem livre, maiúsculas e acentos ignorados): nome, email, matricula,
 * admissao (dd/mm/aaaa ou aaaa-mm-dd), e opcionais cpf, cargo, escala, entrada (hh:mm), inicio_ciclo, perfil
 * (colaborador, gestor, rh) e gestor (matrícula do gestor, na planilha ou já cadastrado).
 */
@Service
public class ImportacaoService {

    public static final int MAXIMO_LINHAS = 2000;
    public static final String MODELO = "nome;email;matricula;admissao;cpf;cargo;escala;entrada;inicio_ciclo;perfil;gestor\r\n"
            + "Ana de Souza;ana@empresa.com.br;1001;05/01/2026;529.982.247-25;Gerente;8h 5x2;08:00;;gestor;\r\n"
            + "Bruno Lima;bruno@empresa.com.br;1002;02/03/2026;;Vendedor;6x1;09:00;;colaborador;1001\r\n"
            + "Carla Dias;carla@empresa.com.br;1003;10/03/2026;;Enfermeira;12x36;07:00;11/03/2026;colaborador;1001\r\n";

    public enum Situacao { OK, ERRO }

    public record Linha(int numero, String matricula, String nome, Situacao situacao, List<String> mensagens) {
    }

    public record Resultado(boolean gravado, int validas, int comErro, List<Linha> linhas) {
    }

    private static final DateTimeFormatter BR = DateTimeFormatter.ofPattern("dd/MM/uuuu");

    private final CadastroService cadastro;
    private final ColaboradorRepository colaboradores;
    private final UsuarioRepository usuarios;

    public ImportacaoService(CadastroService cadastro, ColaboradorRepository colaboradores, UsuarioRepository usuarios) {
        this.cadastro = cadastro;
        this.colaboradores = colaboradores;
        this.usuarios = usuarios;
    }

    private record Pessoa(int numero, CadastroService.NovoColaborador dados, String gestor) {
    }

    @Transactional
    public Resultado importar(UUID empresaId, String csv, boolean gravar) {
        List<List<String>> tabela = lerCsv(csv);
        if (tabela.isEmpty()) {
            throw ErroApi.invalido("A planilha está vazia");
        }
        Map<String, Integer> col = new HashMap<>();
        List<String> cabecalho = tabela.get(0);
        for (int i = 0; i < cabecalho.size(); i++) {
            col.put(chave(cabecalho.get(i)), i);
        }
        for (String obrigatoria : List.of("nome", "email", "matricula", "admissao")) {
            if (!col.containsKey(obrigatoria)) {
                throw ErroApi.invalido("Falta a coluna \"" + obrigatoria + "\" no cabeçalho. Baixe o modelo.");
            }
        }
        if (tabela.size() - 1 > MAXIMO_LINHAS) {
            throw ErroApi.invalido("No máximo " + MAXIMO_LINHAS + " pessoas por planilha");
        }

        List<Linha> linhas = new ArrayList<>();
        List<Pessoa> validas = new ArrayList<>();
        Set<String> matriculas = new HashSet<>();
        Set<String> emails = new HashSet<>();
        Map<String, Perfil> perfilNaPlanilha = new HashMap<>();
        for (int n = 1; n < tabela.size(); n++) {
            List<String> l = tabela.get(n);
            if (l.stream().allMatch(String::isBlank)) {
                continue;
            }
            List<String> erros = new ArrayList<>();
            String nome = valor(l, col, "nome");
            String email = valor(l, col, "email").toLowerCase(Locale.ROOT);
            String matricula = valor(l, col, "matricula");
            if (nome.isBlank() || nome.length() > 200) erros.add("nome vazio ou longo demais");
            if (!email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) erros.add("e-mail inválido");
            else if (!emails.add(email)) erros.add("e-mail repetido na planilha");
            else if (usuarios.existsByEmailIgnoreCase(email)) erros.add("já existe uma conta com este e-mail");
            if (matricula.isBlank() || matricula.length() > 30) erros.add("matrícula vazia ou longa demais");
            else if (!matriculas.add(matricula)) erros.add("matrícula repetida na planilha");
            else if (colaboradores.existsByEmpresaIdAndMatricula(empresaId, matricula)) erros.add("matrícula já cadastrada");
            LocalDate admissao = data(valor(l, col, "admissao"), "admissão", erros, true);
            String cpf = valor(l, col, "cpf").replaceAll("\\D", "");
            if (!cpf.isEmpty() && !Documentos.cpfValido(cpf)) erros.add("CPF inválido");
            Escala escala = escala(valor(l, col, "escala"), erros);
            LocalTime entrada = null;
            String textoEntrada = valor(l, col, "entrada");
            if (!textoEntrada.isBlank()) {
                try {
                    entrada = LocalTime.parse(textoEntrada.length() == 4 ? "0" + textoEntrada : textoEntrada);
                } catch (DateTimeParseException e) {
                    erros.add("entrada inválida (use hh:mm)");
                }
            }
            LocalDate inicioCiclo = data(valor(l, col, "inicio_ciclo"), "início do ciclo", erros, false);
            if (escala != null && escala.porCiclo() && inicioCiclo == null) erros.add("12x36 precisa do início do ciclo");
            Perfil perfil = perfil(valor(l, col, "perfil"), erros);
            String cargo = valor(l, col, "cargo");
            String gestor = valor(l, col, "gestor");
            perfilNaPlanilha.put(matricula, perfil);

            if (erros.isEmpty()) {
                validas.add(new Pessoa(n + 1, new CadastroService.NovoColaborador(nome, email, null, perfil, matricula,
                        cargo.isBlank() ? null : cargo, admissao, entrada, cpf.isEmpty() ? null : cpf, escala,
                        inicioCiclo), gestor));
            }
            linhas.add(new Linha(n + 1, matricula, nome, erros.isEmpty() ? Situacao.OK : Situacao.ERRO, erros));
        }
        // Gestor: precisa existir (na planilha ou cadastrado) e ter perfil de gestor.
        for (Pessoa p : validas) {
            if (p.gestor().isBlank()) continue;
            Perfil doGestor = perfilNaPlanilha.containsKey(p.gestor()) ? perfilNaPlanilha.get(p.gestor())
                    : colaboradores.findByEmpresaIdAndMatricula(empresaId, p.gestor())
                    .flatMap(c -> usuarios.findById(c.getUsuarioId())).map(u -> u.getPerfil()).orElse(null);
            String erro = doGestor == null ? "gestor " + p.gestor() + " não encontrado"
                    : doGestor != Perfil.GESTOR ? "a pessoa " + p.gestor() + " não tem perfil de gestor"
                    : p.gestor().equals(p.dados().matricula()) ? "ninguém é gestor de si mesmo" : null;
            if (erro != null) {
                linhas.replaceAll(x -> x.numero() == p.numero()
                        ? new Linha(x.numero(), x.matricula(), x.nome(), Situacao.ERRO, List.of(erro)) : x);
            }
        }
        int comErro = (int) linhas.stream().filter(x -> x.situacao() == Situacao.ERRO).count();
        int ok = linhas.size() - comErro;
        if (!gravar || comErro > 0 || ok == 0) {
            return new Resultado(false, ok, comErro, linhas);
        }

        Map<String, UUID> criados = new HashMap<>();
        try {
            for (Pessoa p : validas) {
                criados.put(p.dados().matricula(), cadastro.criarColaborador(empresaId, p.dados()).colaborador().getId());
            }
            for (Pessoa p : validas) {
                if (!p.gestor().isBlank()) {
                    UUID gestorId = criados.containsKey(p.gestor()) ? criados.get(p.gestor())
                            : colaboradores.findByEmpresaIdAndMatricula(empresaId, p.gestor()).map(Colaborador::getId).orElseThrow();
                    colaboradores.flush();
                    cadastro.definirGestor(empresaId, criados.get(p.dados().matricula()), gestorId);
                }
            }
        } catch (ErroApi e) {
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            throw ErroApi.invalido("Nada foi gravado: " + e.getMessage());
        }
        return new Resultado(true, ok, 0, linhas);
    }

    // ---- leitura ----

    /** CSV simples com aspas: separador ";" (Excel em português) ou "," se o cabeçalho não tiver ";". BOM ignorado. */
    static List<List<String>> lerCsv(String csv) {
        String texto = csv.startsWith("﻿") ? csv.substring(1) : csv;
        int fimCabecalho = texto.indexOf('\n');
        String primeira = fimCabecalho < 0 ? texto : texto.substring(0, fimCabecalho);
        char sep = primeira.contains(";") ? ';' : primeira.contains("\t") ? '\t' : ',';
        List<List<String>> linhas = new ArrayList<>();
        List<String> atual = new ArrayList<>();
        StringBuilder campo = new StringBuilder();
        boolean aspas = false;
        for (int i = 0; i < texto.length(); i++) {
            char c = texto.charAt(i);
            if (aspas) {
                if (c == '"' && i + 1 < texto.length() && texto.charAt(i + 1) == '"') { campo.append('"'); i++; }
                else if (c == '"') aspas = false;
                else campo.append(c);
            } else if (c == '"') {
                aspas = true;
            } else if (c == sep) {
                atual.add(campo.toString().trim());
                campo.setLength(0);
            } else if (c == '\n' || c == '\r') {
                if (c == '\r' && i + 1 < texto.length() && texto.charAt(i + 1) == '\n') i++;
                atual.add(campo.toString().trim());
                campo.setLength(0);
                linhas.add(atual);
                atual = new ArrayList<>();
            } else {
                campo.append(c);
            }
        }
        if (campo.length() > 0 || !atual.isEmpty()) {
            atual.add(campo.toString().trim());
            linhas.add(atual);
        }
        return linhas;
    }

    static String chave(String coluna) {
        String s = java.text.Normalizer.normalize(coluna, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).trim().replaceAll("[\\s-]+", "_");
        return switch (s) {
            case "e_mail", "mail" -> "email";
            case "data_de_admissao", "data_admissao" -> "admissao";
            case "horario_de_entrada", "entrada_prevista" -> "entrada";
            case "matricula_do_gestor", "gestor_matricula" -> "gestor";
            case "inicio_do_ciclo", "primeiro_plantao" -> "inicio_ciclo";
            default -> s;
        };
    }

    private static String valor(List<String> linha, Map<String, Integer> col, String nome) {
        Integer i = col.get(nome);
        return i == null || i >= linha.size() ? "" : linha.get(i).trim();
    }

    private static LocalDate data(String texto, String rotulo, List<String> erros, boolean obrigatoria) {
        if (texto.isBlank()) {
            if (obrigatoria) erros.add(rotulo + " vazia");
            return null;
        }
        try {
            return texto.contains("/") ? LocalDate.parse(texto, BR) : LocalDate.parse(texto);
        } catch (DateTimeParseException e) {
            erros.add(rotulo + " inválida (use dd/mm/aaaa)");
            return null;
        }
    }

    static Escala escala(String texto, List<String> erros) {
        String t = chave(texto).replace("_", "");
        if (t.isBlank()) return Escala.PADRAO_8H_5X2;
        for (Escala e : Escala.values()) {
            if (e.name().replace("_", "").equalsIgnoreCase(t)) return e;
        }
        if (t.contains("12x36")) return Escala.DOZE_POR_TRINTA_E_SEIS;
        if (t.contains("6x1")) return Escala.SEIS_POR_UM;
        if (t.contains("notur")) return Escala.NOTURNO_5X2;
        if (t.startsWith("6h") || t.contains("30h")) return Escala.MEIO_PERIODO_6H;
        if (t.startsWith("4h") || t.contains("20h")) return Escala.MEIO_PERIODO_4H;
        if (t.contains("5x2") || t.startsWith("8h") || t.contains("padrao")) return Escala.PADRAO_8H_5X2;
        erros.add("escala desconhecida: " + texto);
        return null;
    }

    private static Perfil perfil(String texto, List<String> erros) {
        String t = chave(texto);
        if (t.isBlank() || t.equals("colaborador")) return Perfil.COLABORADOR;
        if (t.startsWith("gestor")) return Perfil.GESTOR;
        if (t.equals("rh")) return Perfil.RH;
        erros.add("perfil desconhecido: " + texto + " (use colaborador, gestor ou rh)");
        return Perfil.COLABORADOR;
    }
}
