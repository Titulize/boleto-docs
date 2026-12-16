---
sidebar_position: 3
title: Módulos do backend (C4 nível 3)
---

# Módulos do backend

O backend é um monólito modular organizado por funcionalidade. Cada módulo expõe uma API pública pequena. Dependências proibidas entre módulos viram teste que falha (Spring Modulith e ArchUnit).

```mermaid
flowchart TB
  subgraph fase1["Fase 1"]
    auth["auth<br/>login, JWT, refresh, rate limit, plataforma"]
    usuarios["usuarios<br/>cadastro, convite, perfis, permissões, telas"]
    empresas["empresas<br/>empresa gestora, empresas clientes, tenant"]
    configuracoes["configuracoes<br/>chave e valor, valor sensível cifrado"]
    auditoria["auditoria<br/>revisões do Envers, consulta"]
  end

  subgraph proximas["Próximas fases"]
    titulos["titulos"]
    faturas["faturas"]
    carteira["carteira<br/>bancos, carteiras, contas, caixas"]
    cnab["cnab<br/>remessa e retorno, CNAB 240"]
  end

  auth --> usuarios
  auth --> empresas
  usuarios --> empresas
  auditoria --> usuarios
  faturas --> titulos
  cnab --> faturas
  cnab --> carteira
```

## Estrutura de pacotes

```text
br.com.titulize.boleto
├── auth            módulo
│   ├── api         controllers e DTOs (público)
│   ├── domain      regras e portas
│   └── infra       JPA, Valkey, SMTP (privado)
├── usuarios
├── empresas
├── configuracoes
└── shared          tenant, erros, segurança, observabilidade
```

- O Task 10 acrescenta o evento `TokenDeUsuarioEmitido` (publicado por `usuarios`) e o ouvinte em `auth`, sem dependência de `usuarios` para `auth`. O `ModulosTest` continua com os mesmos cinco módulos até o Task 12.
- O Task 12 acrescenta o módulo `configuracoes` (depende só de `shared`) e o `ModulosTest` passa a verificar seis módulos. As telas, os perfis e as permissões da API ficam em `usuarios` (a entidade `Tela` também), e as empresas clientes no subpacote `empresas.cliente`.
- Depois do Task 8, os módulos `empresas`, `usuarios`, `auditoria` e `shared` têm classes (tabela abaixo) e o `auth` só tem o `package-info.java`. As entidades ficam direto no pacote do módulo, sem as subcamadas `api`, `domain` e `infra`, que entram com os controllers e adaptadores dos Tasks 9 e 10.
- Módulos simples ficam em camadas. Módulos complexos (CNAB e faturas) usam hexagonal leve, com o domínio isolado de framework.
- Pacote raiz confirmado no Task 7: `br.com.titulize.boleto`. Os módulos `auth`, `usuarios`, `empresas`, `auditoria` e `shared` existem no `boleto-backend` com `package-info.java` e `@ApplicationModule`, e o `ModulosTest` (Spring Modulith) verifica as dependências do diagrama acima ([ADR 0032](../adr/0032-esqueleto-do-backend.md)).

## Classes por módulo (Tasks 8 a 12)

| Módulo | Classes | Depende de |
|---|---|---|
| `empresas` | `EmpresaGestora` (`@Audited`, sem `@TenantId`: o `id` é o tenant; isolada só pela RLS), `EmpresaGestoraRepository`. Task 12: contato da empresa, `EmpresaGestoraServico` (criar, atualizar, inativar, reativar, listar), `EmpresaGestoraController` (`/empresa-gestora`), `ValidadorDeCnpj` e `@CnpjValido` (numérico e alfanumérico). Subpacote `cliente`: `EmpresaCliente` (`@TenantId`, `@Audited`), `EmpresaClienteServico`, `EmpresaClienteController` (`/empresas-clientes`) e `SituacaoEmpresaCliente` ([ADR 0070](../adr/0070-empresa-cliente.md)) | `shared` |
| `usuarios` | `Usuario` (`@Audited`, `@TenantId`), `SituacaoUsuario`, `UsuarioRepository`, `UsuarioServico` (`criar`, `renomear`, `alterarSituacao`). Task 10: `cadastrarConvidado`, `aceitarConvite`, `redefinirSenha`, `cpfDe`, `buscarPorCpf`; `Cpf` e `@CpfValido`; `PoliticaDeSenha`; `TokenUsuarioServico` (emitir, consumir, `hash`) e o evento `TokenDeUsuarioEmitido`; `ConviteServico`; `UsuarioController` (`POST /usuarios` e `POST /usuarios/{id}/convite`). Os campos de CPF são `@NotAudited`. Task 12: `Perfil` (ganha `ativo` e `sistema`), `PerfilTelaPermissao`, `UsuarioPerfil`, `Tela` (`@Audited`), `UsuarioAdministracaoServico`, `PerfilAdministracaoServico`, `TelaServico` e `AdministradorDaEmpresaServico` (cria o perfil "Administrador da empresa" e convida o primeiro administrador); controllers `UsuarioController` (lista, detalhe, edição, bloquear, desbloquear, inativar, reativar e perfis), `PerfilController`, `PermissaoController` (`/perfis/{id}/permissoes` e `/permissoes/telas`) e `TelaController` (`/telas` e `/menu`). Regras de proteção do [ADR 0066](../adr/0066-regras-de-protecao.md) | `empresas`, `shared` |
| `configuracoes` | Task 12: `Configuracao` (`@TenantId`, `@Audited`, `valorCifrado` e `chaveVersao` `@NotAudited`), `ConfiguracaoRepository`, `ConfiguracaoServico`, `ConfiguracaoController` (`/configuracoes`) e `LeitorDeConfiguracao`, o único ponto que decifra o valor, para código do servidor ([ADR 0065](../adr/0065-cifragem-das-configuracoes.md)) | `shared` |
| `auditoria` | `RevisaoAuditoria` (`revinfo`), `RevisaoAuditoriaListener`, `ConsultaAuditoria`, `RevisaoAuditada`, `Alteracao`, `DiffAuditoria` | `usuarios`, `shared` |
| `auth` | só `package-info.java` até o Task 8. O Task 9 acrescenta login, refresh, logout, `/auth/me`, assumir empresa, limites, filtro que liga o `ContextoTenant` a partir do JWT e administrador inicial. Task 10: `SenhaController` (`definir-senha` e `esqueci-senha`, públicos), `DefinirSenhaServico`, `RecuperacaoDeSenhaServico` e `RecuperacaoAssincrona`, e o ouvinte `EnvioDeEmailDeSenha` do evento `TokenDeUsuarioEmitido`. Task 12: `PlataformaEmpresasController` (`/plataforma/empresas`) e `ProvisionamentoDeEmpresaServico`, que cria a empresa e liga o contexto da empresa nova para o primeiro acesso ([ADR 0068](../adr/0068-provisionamento-de-empresa-gestora.md)), e `OpenApiConfig` com as tags e o esquema `bearerAuth` ([ADR 0069](../adr/0069-openapi-do-painel.md)). É o único autorizado a ligar o `ContextoTenant` ([Autenticação](./autenticacao.md)) | `usuarios`, `empresas`, `shared` |
| `shared.seguranca` | Task 9: `RequerPermissao`, `Acao` e `Telas` ([ADR 0048](../adr/0048-permissoes-por-anotacao-e-assumir-empresa.md)) | |
| `shared.tenant` | `ContextoTenant`, `ContextoTenantAusenteException`, `TenantIdResolver`, `TenantJpaDialect`, `TenantConfig` | |
| `shared.paginacao` | Task 12: `Pagina<T>` (envelope) e `ParametrosDePagina` (valida `pagina`, `tamanho` e `ordenar` contra uma lista branca, [ADR 0063](../adr/0063-paginacao-filtros-e-ordenacao.md)) | |
| `shared.erro` | `CodigoErro`, `ErroNegocio`, `ManipuladorDeErros` (Task 11: `title` e `detail` dos erros herdados do Spring em português, [ADR 0060](../adr/0060-erros-do-spring-em-portugues.md)) | |
| `shared.log` | `TraceIdFilter` (desde o Task 11 lê o `traceId` do span do Micrometer Tracing em vez de gerar um, [ADR 0057](../adr/0057-instrumentacao-micrometer-tracing-e-otlp.md)). Task 10: `MascaraDeDados` (e-mail, CPF e nome para log, [ADR 0055](../adr/0055-mascara-de-dados-pessoais-nos-logs.md)) | |
| `shared.pii` | Task 10: `CifradorDeCampo` (AES-256-GCM), `IndiceCego` (HMAC-SHA256), `PiiProperties` e `PiiConfig`. Task 12: `AesGcm` (cifra extraída de `CifradorDeCampo`), `CifradorDeConfiguracao`, `ChavesConfiguracao` e `ConfiguracaoProperties` (chaves próprias das configurações, propriedades `boleto.config.*`). Único lugar que usa `javax.crypto` ([ADR 0054](../adr/0054-cpf-criptografado-e-blind-index.md) e [ADR 0065](../adr/0065-cifragem-das-configuracoes.md)) | |
| `shared.email` | Task 10: `EnviadorDeEmail` (interface), `EnviadorSmtp` (JavaMail), `ModeloDeEmail` e `EmailProperties` ([ADR 0053](../adr/0053-email-smtp-link-e-modelos.md)). Task 11: `MetricasDeEmail` (`boleto.email.envio`, [ADR 0058](../adr/0058-metricas-proprias-rotulos-e-dashboard.md)) | |

A regra `contextoTenantSoLigadoPeloAuth` do `ArquiteturaTest` só admite `ContextoTenant.executar` e `chamar` em `..auth..` e `..shared.tenant..`. Detalhes em [Multi-tenancy e auditoria](./multitenancy-e-auditoria.md) e [Erros da API](./erros-da-api.md).
