---
title: 'ADR 0071: A base é o produto'
---

# ADR 0071: A base é o produto

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

O plano original da Fase 1 era a fundação da plataforma e o módulo de Login, seguidos de carteira bancária, remessa, retorno e boleto. Em dezembro de 2026 o dono do produto decidiu usar a fundação como produto próprio: uma base reutilizável para vender projetos avulsos e, no futuro, para servir de monólito de um projeto maior de remessa e retorno de boletos. Esta é uma decisão de produto, não de arquitetura, e aqui fica o registro dela.

## Decisão

1. **A base é o produto.** Os Tasks 1 a 17 formam a base: painel administrativo completo com login, usuários, perfis, permissões por tela e ação, empresas gestoras e clientes, configurações, auditoria e observabilidade.
2. **Fora da base:** carteira bancária (bancos, carteiras, contas e caixas), remessa, retorno e boleto. Entram num segundo projeto, planejado depois da tag da base. O monólito modular ([ADR 0003](./0003-monolito-modular.md)) continua: esse projeto vira módulos novos sobre a base.
3. **Snapshot:** tag `base/v1.0.0` nos quatro repositórios (`boleto-docs`, `boleto-backend`, `boleto-frontend` e `boleto-migrations`), criada no Task 17. Repositórios template no GitHub ficam para depois. A nuvem não é alvo agora, então não se usa ponto de recuperação da AWS.
4. **Plano de tarefas.** Os Tasks 12 a 17 substituem os antigos 12 a 15:

| Task | Entrega |
|---|---|
| 12 | API do painel administrativo (backend e V4) |
| 13 | Esqueleto do frontend |
| 14 | Telas de acesso |
| 15 | Telas do painel |
| 16 | CI/CD e cadeia de suprimentos |
| 17 | Documentação final, onboarding e tags da base |

5. **Fuso.** O usuário usa o fuso do local logado, mas só o Brasil (`America/Sao_Paulo`) é atendido por ora ([ADR 0045](./0045-claims-tempos-e-sessao-diaria.md)). Não há coluna de fuso por usuário nesta fase.

## Consequências

- Cada tabela e cada tela nova do painel precisa servir a mais de um projeto: nada de regra de boleto dentro da base.
- A tela de empresas clientes ([ADR 0070](./0070-empresa-cliente.md)) e as configurações ([ADR 0065](./0065-cifragem-das-configuracoes.md)) são pontos de extensão para os projetos que usarem a base.
- A documentação do Task 17 inclui um guia "criar um projeto a partir da base".
