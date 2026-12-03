<p align="center">
  <img src="assets/banner.svg" alt="engineering-excellence: cada erro do agente vira uma checagem que ele não consegue repetir" width="100%">
</p>

<p align="center">
  <a href="https://github.com/DevKima/engineering-excellence/actions/workflows/validate.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/DevKima/engineering-excellence/validate.yml?branch=main&style=flat-square&label=testes&labelColor=17191B&color=ECEEEA"></a>
  <img alt="Node 18+" src="https://img.shields.io/badge/node-18%2B-ECEEEA?style=flat-square&labelColor=17191B">
  <img alt="zero dependências" src="https://img.shields.io/badge/depend%C3%AAncias-0-ECEEEA?style=flat-square&labelColor=17191B">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-ECEEEA?style=flat-square&labelColor=17191B"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>Português</b></p>

Seu agente escreveu `setTimeout(fn, 0)` para "consertar" uma condição de corrida. Você pediu para não
fazer isso e colocou uma linha no `AGENTS.md`. Duas semanas depois, outro agente copiou a mesma gambiarra
do código, porque o código é o que o agente mais lê. Esta skill corta esse ciclo: cada erro vira uma
checagem que quebra o build, e o agente prova que a checagem funciona antes de dizer que terminou.

> **Isso é comum?** Sorteamos uma regra do `AGENTS.md` / `CLAUDE.md` de cada um dos 100 repositórios mais
> estrelados do GitHub que têm esse arquivo. Das regras que uma ferramenta conseguiria checar, **só 26% são
> cobradas por alguma coisa**. O resto é texto que o agente segue se quiser.
> [O estudo, com cada veredito e a evidência](research/agent-rules-2026-12/) (em inglês).

> A skill em si é escrita em inglês, porque os modelos seguem instruções em inglês com mais precisão. Você
> pode conversar com o agente em português normalmente: ela funciona do mesmo jeito.

## Instalar

```sh
npx skills add DevKima/engineering-excellence --skill engineering-excellence
```

<details>
<summary>Instalação manual (Claude Code, Codex, Cursor e outros agentes)</summary>

```sh
git clone https://github.com/DevKima/engineering-excellence.git
cp -r engineering-excellence/skills/engineering-excellence ~/.claude/skills/   # Claude Code, todos os projetos
cp -r engineering-excellence/skills/engineering-excellence ~/.codex/skills/    # Codex
```

Para um projeto só, copie a pasta para `.claude/skills/` dentro dele (ou para a pasta de skills do seu
agente). A skill entra sozinha quando a situação pede. Para garantir que ela carregue no começo de todo
projeto, coloque esta linha no seu `CLAUDE.md` ou `AGENTS.md` global:

```markdown
- Starting work in a project, or a bug or correction just happened: load the `engineering-excellence` skill.
```
</details>

## Teste em 30 segundos

Sem instalar nada e sem dependências. Aponte para qualquer repositório:

```sh
node ~/.claude/skills/engineering-excellence/scripts/trust-audit.mjs caminho/do/repo
node ~/.claude/skills/engineering-excellence/scripts/rules-audit.mjs caminho/do/repo
```

O primeiro diz quanto dá para confiar num agente naquele código e o que corrigir primeiro. O segundo lê
o seu `AGENTS.md`, `CLAUDE.md` ou `.cursor/rules` e mostra quais regras alguma coisa realmente cobra. Na
maioria dos repositórios, a resposta fica perto de zero.

## O que você pode pedir

Fale do seu jeito, ou escreva o modo depois do nome da skill.

| Você diz | Modo | O que o agente faz |
|---|---|---|
| "Peguei esse repo agora, o que corrigimos primeiro?" | `audit` | Roda a auditoria, confirma cada achado no código, corrige a falha mais barata de maior impacto e mostra o nível antes e depois |
| "Ele fez isso de novo. Faça parar de vez." | `correct` | Acha a causa, escolhe a camada mais alta que consegue bloquear (API, tipo, lint, teste, restrição no banco), prova que a checagem pega o erro original e encurta a regra escrita para apontar para ela |
| "As regras dos agentes são seguidas mesmo?" | `rules` | Classifica cada regra como cobrada, só escrita ou julgamento, e transforma em checagem as que são só escritas |
| "Essa gambiarra está espalhada pelo código" | `garden` | Trava cópias novas hoje com uma catraca e vai reduzindo as antigas com o tempo |
| "Os agentes ficam chutando como testar o app" | `verify-kit` | Escreve uma skill de verificação do projeto: como subir, como diagnosticar, comandos para operar o app, mapa de funcionalidades e evidências |

## Como funciona

<p align="center">
  <img src="assets/pyramid.svg" alt="A pirâmide de confiança: código, análise estática, verificação, texto e revisão humana" width="100%">
</p>

1. **Coloque cada correção o mais alto possível.** Uma API impossível de usar errado vale mais que uma regra de lint. A regra de lint vale mais que um teste. O teste vale mais que uma frase no `AGENTS.md`. E a frase vale mais que torcer para um revisor perceber.
2. **Toda correção vira código.** "Não faça X" é um desejo. Uma checagem que falha com uma mensagem dizendo como corrigir é uma regra.
3. **Checagem que você nunca viu falhar não é checagem.** Injete o defeito, veja falhar, restaure, veja passar.
4. **O código é um jardim.** O agente copia o que já existe. Uma gambiarra deixada ali vira modelo para as próximas dez.
5. **Primeiro bloqueia, depois limpa, só então automatiza.** Automatizar um processo desleixado só produz mais desleixo, mais rápido.

## As ferramentas

Quatro scripts vêm dentro da skill. Node 18+, nenhuma dependência e qualquer linguagem no repositório
analisado. O agente roda por você, e você também pode rodar direto.

| Script | Responde | Escreve no repo? |
|---|---|---|
| `trust-audit.mjs [repo] [--save]` | Quanto dá para confiar num agente aqui? Nível de 0 a 4, nota das proteções, as 3 próximas proteções, padrões ruins que o agente vai copiar, regras só escritas e arquivos corrigidos várias vezes. Com `--save`, guarda o histórico e mostra a evolução. | Só com `--save` |
| `rules-audit.mjs [repo] [--strict]` | Quais regras das instruções do agente alguma coisa cobra? Com `--strict`, quebra o CI enquanto houver regra só escrita. É uma lista de onde olhar, não um veredito: medida em 53 regras reais, concorda com a análise cuidadosa em 74% dos casos ([detalhes](research/agent-rules-2026-12/#how-good-is-rules-audit-at-this)), por isso o agente confirma cada linha lendo a checagem. | Não |
| `ratchet.mjs init / check / update` | Bloqueia ocorrências novas de um padrão enquanto as antigas só podem diminuir. Funciona em qualquer linguagem, sem precisar de linter. | `.ratchet.json` |
| `prove-it-fires.mjs` | Essa checagem pega mesmo o erro? Injeta o defeito, roda a checagem e restaura o arquivo, mesmo se você apertar Ctrl+C. | Temporariamente, sempre restaurado |

```sh
# congela um padrão ruim na contagem de hoje; cópias novas quebram o CI
node ratchet.mjs init --name no-zero-timer --pattern "setTimeout\(.*,\s*0\)" --paths src \
  --message "A zero-delay timer hides an ordering bug. Fix the order in the caller."

# prova que os testes pegam uma regressão de verdade
node prove-it-fires.mjs --run "npm test" --mutate src/pricing.js \
  --find "subtotal - discount" --replace "subtotal + discount"
```

## Funciona mesmo?

Testamos num pequeno sistema de pedidos com problemas plantados: rotas acessando o banco direto, uma
gambiarra com `setTimeout(fn, 0)`, um erro engolido, nenhum CI e um `AGENTS.md` com quatro regras. Cada
tarefa rodou duas vezes a partir do mesmo commit, uma com a skill e outra sem, com o mesmo modelo.

| Tarefa | Sem a skill | Com a skill |
|---|---|---|
| "O que corrigimos primeiro?" | Achou o bug de total negativo, validou a entrada, 11 testes | Achou o mesmo bug **e** pôs uma última trava na gravação, para nenhum código futuro salvar um total inválido. Provou cada trava removendo e vendo os testes falharem. Informou nível de confiança 1/4 e 0% de regras cobradas |
| "Usou setTimeout de novo, faça parar" | Teste que proíbe timer com atraso zero, hook antes do commit | Mesmo tipo de teste e hook, **6 variações da gambiarra injetadas uma a uma com `prove-it-fires`, todas pegas** |
| "Nossas regras são ignoradas, resolva" | Script de checagem, 3 regras cobertas, corrigiu as violações de camada | 3 de 3 regras checáveis cobradas (**de 0% para 100%**, medido pelo `rules-audit`), violações corrigidas, código morto da gambiarra apagado, cada checagem provada |

Leitura honesta: um modelo forte sem a skill já faz um bom trabalho quando o pedido fala em prevenção. A
diferença da skill está no fim do serviço: travas na última porta, checagens provadas em vez de supostas
e números no lugar de "deve funcionar". Esses testes também acharam dois bugs nas próprias ferramentas.
Os dois foram corrigidos e ganharam testes em `scripts/skill-scripts.test.mjs`.

## O que tem dentro

```
skills/engineering-excellence/
  SKILL.md                     o método, carregado quando a skill entra
  scripts/                     trust-audit, rules-audit, ratchet, prove-it-fires
  references/
    project-baseline.md        auditoria da primeira sessão, ferramentas por ecossistema, base para projeto novo
    safeguard-recipes.md       proibições com alternativa, fronteiras, tipos, restrições no banco, testes de regressão
    lint-rule-authoring.md     regras próprias em ast-grep, Semgrep e ESLint, testadas com o erro antigo
    verification-kit.md        mapa de funcionalidades, CLI de operação, testes de propriedade e verificação formal
    domains.md                 checklists de frontend, backend, dados, integrações, IA e DevOps
    sources.md                 a palestra com os minutos de cada ideia, e o que foi acrescentado
  templates/
    verify-skill.template.md   esqueleto de uma skill de verificação do projeto
```

## Comparada com outras skills

| | Esta skill | pstack (pacote da própria Lauren Tan) |
|---|---|---|
| Transforma correções em checagens | sim | `/correct` |
| Entra sozinha quando a situação pede | sim | não, só por comando |
| Mede o repositório (nível de confiança, regras cobradas, evolução) | sim | não |
| Prova que a checagem dispara com uma ferramenta | `prove-it-fires.mjs` | como passo escrito |
| Funciona em | qualquer agente que lê `SKILL.md` | Cursor |

Uma completa a outra. Se você usa Cursor, experimente o pstack também. O `addyosmani/agent-skills` tem
um comando `/constraints` na mesma linha.

Começando um projeto do zero? A [project-brief](https://github.com/DevKima/project-brief) faz cinco perguntas ao
dono uma vez só e deixa a linha de chegada escrita; esta skill transforma cada critério de pronto numa checagem.

## Créditos

O método vem da palestra da Lauren Tan
[All Code Is Slop (Except Mine)](https://www.youtube.com/watch?v=O_zcc6Xl12g) (AI Engineer, 2026). As
ferramentas, receitas e checklists foram acrescentadas aqui; o
[sources.md](skills/engineering-excellence/references/sources.md) separa o que é de cada lugar, com os
minutos da palestra.

## Contribuir

```sh
git config core.hooksPath .githooks      # o validador roda antes de cada commit
node --test scripts/validate-skills.test.mjs scripts/skill-scripts.test.mjs
node scripts/validate-skills.mjs         # formato, links, segredos, caminhos pessoais
```

As imagens do README são geradas por `scripts/build-readme-art.mjs`.

## Licença

[MIT](LICENSE)
