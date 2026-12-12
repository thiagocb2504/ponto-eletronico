package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Empresa;
import br.com.pontoeletronico.dominio.EmpresaRepository;
import br.com.pontoeletronico.rep.RegistradorRep;
import java.time.DateTimeException;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Dados do empregador (assistente de configuração e RH). Cada alteração vira um registro tipo 2 no AFD. */
@Service
public class EmpresaService {

    private final EmpresaRepository empresas;
    private final RegistradorRep rep;

    public EmpresaService(EmpresaRepository empresas, RegistradorRep rep) {
        this.empresas = empresas;
        this.rep = rep;
    }

    @Transactional(readOnly = true)
    public Empresa buscar(UUID empresaId) {
        return empresas.findById(empresaId).orElseThrow(() -> ErroApi.naoEncontrado("Empresa"));
    }

    @Transactional
    public Empresa atualizar(UUID empresaId, String nome, String localPrestacao, String cnoCaepf, String fuso,
                             UUID responsavel) {
        Empresa e = buscar(empresaId);
        String cno = cnoCaepf == null ? "" : cnoCaepf.replaceAll("\\D", "");
        if (!cno.isEmpty() && cno.length() != 12 && cno.length() != 14) {
            throw ErroApi.invalido("CNO tem 12 dígitos e CAEPF, 14");
        }
        String antes = e.getNome() + "|" + e.getLocalPrestacao() + "|" + e.getCnoCaepf();
        try {
            e.atualizar(nome, localPrestacao, cno, fuso);
        } catch (DateTimeException ex) {
            throw ErroApi.invalido("Fuso horário desconhecido");
        }
        String depois = e.getNome() + "|" + e.getLocalPrestacao() + "|" + e.getCnoCaepf();
        if (!Objects.equals(antes, depois)) {
            rep.registrarEmpresa(e, responsavel);
        }
        return e;
    }
}
