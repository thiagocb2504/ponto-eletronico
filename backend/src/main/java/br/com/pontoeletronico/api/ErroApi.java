package br.com.pontoeletronico.api;

import org.springframework.http.HttpStatus;

/** Erro de negócio com status HTTP. Vira um ProblemDetail (RFC 9457) no {@link TratadorErros}. */
public class ErroApi extends RuntimeException {

    private final HttpStatus status;

    public ErroApi(HttpStatus status, String mensagem) {
        super(mensagem);
        this.status = status;
    }

    public HttpStatus status() {
        return status;
    }

    public static ErroApi naoEncontrado(String oque) {
        return new ErroApi(HttpStatus.NOT_FOUND, oque + " não encontrado");
    }

    public static ErroApi conflito(String mensagem) {
        return new ErroApi(HttpStatus.CONFLICT, mensagem);
    }

    public static ErroApi invalido(String mensagem) {
        return new ErroApi(HttpStatus.UNPROCESSABLE_ENTITY, mensagem);
    }

    public static ErroApi credenciaisInvalidas() {
        return new ErroApi(HttpStatus.UNAUTHORIZED, "Credenciais inválidas");
    }

    public static ErroApi proibido(String mensagem) {
        return new ErroApi(HttpStatus.FORBIDDEN, mensagem);
    }

    public static ErroApi muitasTentativas() {
        return new ErroApi(HttpStatus.TOO_MANY_REQUESTS, "Muitas tentativas. Aguarde 15 minutos ou procure o RH.");
    }
}
