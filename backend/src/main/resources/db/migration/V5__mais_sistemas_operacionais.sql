-- Mais sistemas operacionais para os computadores autorizados (pedido do dono do projeto em 09/12/2026).
-- WINDOWS e UBUNTU continuam valendo e significam Windows 11 e Ubuntu 24.04 (o piloto). Tudo roda no navegador
-- (ADR 0011), então o sistema é só um dado de inventário do computador.
alter table dispositivo drop constraint dispositivo_sistema_check;
alter table dispositivo add constraint dispositivo_sistema_check check (sistema in (
    'WINDOWS', 'WINDOWS_10', 'UBUNTU', 'UBUNTU_22', 'DEBIAN', 'FEDORA', 'LINUX_MINT', 'LINUX', 'MACOS', 'CHROMEOS'));
