package br.com.pontoeletronico.dominio;

/**
 * Sistema do computador autorizado (inventário; tudo roda no navegador, ADR 0011).
 * WINDOWS e UBUNTU são os do piloto (Windows 11 e Ubuntu 24.04) e mantêm o nome por compatibilidade.
 */
public enum SistemaOperacional {
    /** Windows 11. */
    WINDOWS,
    WINDOWS_10,
    /** Ubuntu 24.04 LTS. */
    UBUNTU,
    UBUNTU_22,
    DEBIAN,
    FEDORA,
    LINUX_MINT,
    /** Outra distribuição Linux. */
    LINUX,
    MACOS,
    CHROMEOS
}
