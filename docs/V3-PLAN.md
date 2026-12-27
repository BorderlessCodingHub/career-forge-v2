# Career Forge v3 — Plano de execução

> Borderless · labs.borderlesscoding.com/career-forge  
> **Atualizado:** 2026-10-10  
> **Mapa:** [Career Forge V3](https://linear.app/borderless-coding/issue/LABS01-110)  
> Cada decisão mora no ticket. Este arquivo é o corte para construir.

> **Linear (trabalho aberto):** time **Borderless Labs** (`LABS01`), projeto **Career Forge**, workspace [borderless-coding](https://linear.app/borderless-coding). Links `linear.app/career-forge-v2/issue/CAR-*` são o arquivo da entrega antiga. `BOR2-*` foi a chave anterior do mesmo time; o identificador atual é `LABS01` com o mesmo número. Não renumerar.

V3 devolve o learner a um Roadmap que já existe, deixa o `external` forjar uma vez e depois cobra **USD $7/mo**, pendura um Video Reference em cada Node, e abre a interface do learner em pt-BR além do inglês. Não abre mercado, não cria V3b, e não constrói o que está na névoa.

**Público:** BASE e PSP incluídos, com 2 forges concluídos por mês UTC. `external` — membership FREE, ou sem conta na Borderless — tem um forge na vida da conta e depois a assinatura. Welcome não hospeda checkout.

---

## V3a — uma fase

Trilhos **[P]** começam juntos. Sequências **[S]**: o gate freemium depois da leitura do perfil, a copy do paywall depois desse gate, e os emails e o roadmap no idioma depois da interface. A virada live do Stripe também é **[S]** e não segura os demais.

Epic: [V3a](https://linear.app/borderless-coding/issue/LABS01-96).

| Trilho | Classe | Issue |
|--------|--------|-------|
| Continuity email | **Done** | [V3a: Continuity email](https://linear.app/career-forge-v2/issue/CAR-123) — PR #90. Sweep: `apps/backend/scripts/continuity_sweep.py` |
| Video References | **[P]** | [V3a: Video References](https://linear.app/career-forge-v2/issue/CAR-124) |
| Stripe copy | **Done** | [V3a: Welcome and paywall say USD $7/mo](https://linear.app/career-forge-v2/issue/CAR-125) — PR #95. A frase do painel descreve a franquia gasta |
| Portal + Billing email | **Done** | [V3a: Customer Portal and Billing email](https://linear.app/career-forge-v2/issue/CAR-126) — PR #91. Alembic `022_billing_email_spell` |
| Sentry DSN no deploy | **Done** | [V3a: Pass the Sentry frontend DSN in the Labs deploy](https://linear.app/career-forge-v2/issue/CAR-127) — PR #96. O build da imagem passa `NEXT_PUBLIC_SENTRY_DSN` |
| Membership no perfil | **Done** | [V3a: Read membership from the Borderless profile](https://linear.app/career-forge-v2/issue/CAR-128) — PR #97. Alembic `024_borderless_profile_access`. Sem `BORDERLESS_TOKEN_ENCRYPTION_KEY` o processo não sobe no modo senha |
| Freemium | **Done** | [V3a: One forge, then the subscription](https://linear.app/career-forge-v2/issue/CAR-130) — PR #99. Alembic `027_lifetime_forge_started_at` |
| Senha do Career Forge | **Done** | [V3a: Career Forge password](https://linear.app/career-forge-v2/issue/CAR-129) — PR #98. Alembic `025_career_forge_password` e `026_email_confirmed_at`. A sessão abre no link |
| Dual language — interface | **Done** | [pt-BR learner interface (i18n)](https://linear.app/career-forge-v2/issue/CAR-37) — PR #100 (`a088da6`) catálogos do chrome; PR #92 o switch e Alembic `023_ui_locale`. O texto que o modelo devolve está **Done** — [CAR-133](https://linear.app/career-forge-v2/issue/CAR-133) PR #101 (`59e26da`) |
| Emails no idioma | **Done** | [V3a: Learner emails follow the stored locale](https://linear.app/career-forge-v2/issue/CAR-131) — PR #110 (`31722fa`). A cópia pt-BR revisada é enviada quando a conta guarda `pt-BR`. Sem locale gravado, o e-mail sai em inglês. PR #93 ligou o locale |
| Roadmap no idioma | **Done** | [V3a: Forge roadmap in the learner locale](https://linear.app/career-forge-v2/issue/CAR-132) — PR #94. O prompt fica em inglês e, na largada, pede o idioma da conta |
| Chaves live | **[S]** | [Provision Stripe Price and keys for Labs](https://linear.app/career-forge-v2/issue/CAR-121) e um Checkout sandbox. Não bloqueia os trilhos acima. |

Não há **[B]** para começar a V3a.

---

## Continuity email

[Inactivity Continuity email contract](https://linear.app/career-forge-v2/issue/CAR-110) · [Next-Node Continuity email contract](https://linear.app/career-forge-v2/issue/CAR-111)

Um **quiet stretch** são 168 horas UTC desde a última **Roadmap presence** (abrir o Roadmap, marcar checklist, validar, forjar, abrir um Reference). Refresh de token, Welcome, abrir o email e um clique que para no Identity gate não contam.

Um envio aceito por quiet stretch. Envio rejeitado pelo mailer não gasta o stretch. Presença nova recomeça as 168 horas.

**Alterado em 26 e 27/12/2026 (LABS01-251).** O contrato original não tinha opt-out. Agora o e-mail só sai para quem ligou os lembretes, e contas antigas começam com eles desligados ([ADR-015](./decisions/ADR-015-learner-data-control.md)). A pessoa pode escolher os dias e o horário, no fuso dela. Continua um envio por quiet stretch ([ADR-018](./decisions/ADR-018-account-reminders-subscription.md)). O sweep precisa rodar de hora em hora ([DEPLOY-VPS](./engineering/DEPLOY-VPS.md)).

Na hora do envio:

- Existe **next Node** (primeiro Node da spine que não está aprovado nem locked) → o email nomeia esse Node e o link abre nele.
- Não existe → o email de inatividade ainda sai, e o link abre o Roadmap.

Sem Email identity, o link passa pelo Identity gate e segue. Se o Node já não for o next Node na chegada, abre o Roadmap. A copy não diz que o learner está atrasado. O texto exato é do build.

O Billing email não gasta nem pausa o quiet stretch.

---

## Video References

[Video search API options for forge References](https://linear.app/career-forge-v2/issue/CAR-114) · [Where video search sits in the Forge](https://linear.app/career-forge-v2/issue/CAR-115) · [Video Reference quality bar](https://linear.app/career-forge-v2/issue/CAR-116)

Uma passagem YouTube Data API depois de `graph_ready`, fora da timeline. Os vídeos entram nos Nodes mesmo se o Roadmap já estiver aberto. Falha da busca deixa os Nodes só com docs e não tenta de novo.

Um vídeo por Node: 4–20 min, inglês, embeddable, qualquer canal, sem piso de views. Docs oficiais continuam preferidos quando empatam. Anexar antes da allowlist do YouTube. Até o embed funcionar, o **Escape hatch** abre o host. O `no-referrer` de `/reference` quebra o embed do YouTube até esse conserto, que é parte deste trilho.

---

## Stripe

[Stripe Portal and dunning events for current adapter](https://linear.app/career-forge-v2/issue/CAR-113) · [Continuity vs billing email ownership](https://linear.app/career-forge-v2/issue/CAR-119) · [$15 Stripe Price vs Welcome copy lock](https://linear.app/career-forge-v2/issue/CAR-120) · [ADR-005](./decisions/ADR-005-identity-gate-product-entry.md)

### Preço e copy — [P]

Um Price: **USD $7, mensal**. Sem Price em BRL, sem anual, sem trial. Welcome, o paywall e o glossário dizem USD $7/mo. Checkout pode mostrar esse valor em BRL (Adaptive Pricing). Welcome e o paywall ficam em USD. Welcome não hospeda checkout.

O paywall deixa de dizer “Free forge used” e “subscribe to continue”. Ele nomeia USD $7/mo para quem já gastou o forge da vida da conta e não tem assinatura. BASE e PSP não veem o painel. Entregue no PR #95 (`e43d7cd`): “Your included forge is spent. USD $7/mo continues Career Forge.” O gate que torna essa frase verdadeira entrou no PR #99.

Labs usa chaves e Price de teste, no mesmo USD $7/mo, até um Checkout sandbox completar. Aí sim chaves live e o Price live (**[S]**).

### Portal + Billing email — [P]

`past_due` continua entitled. O Portal é `POST /v1/billing_portal/sessions` mais `POST /billing/portal`. Sem ação de Stripe no Operator console.

**Billing email** é outro trilho, não Continuity. Vai para um `external` pagante cujo charge falhou enquanto a Entitlement ainda vale. Um envio aceito por **failed-charge spell** (do charge falho até um charge posterior que sucede). Retry dentro do spell não reenvia. Career Forge envia. O email de failed-payment do Stripe Dashboard fica desligado.

A copy diz que o charge falhou, que dá para continuar usando o Career Forge, e que o link atualiza o cartão. Não nomeia o next Node, não diz que a pessoa está atrasada, e não diz que o acesso acabou.

O link é uma URL do Career Forge. Sem Email identity, passa pelo Identity gate e abre uma sessão nova do Portal na atualização do payment method. Esse clique não é Roadmap presence. Ao sair do Portal, volta ao Roadmap que o produto já abre; sem Roadmap, volta à entrada do produto. Cair no Roadmap começa um quiet stretch novo. Quem abre o Portal pela tela Assinatura, para trocar o cartão ou cancelar, volta a essa tela ([ADR-018](./decisions/ADR-018-account-reminders-subscription.md)).

Sem opt-out, e sem um switch que também cale a Continuity email. Nenhum outro email de billing: nada quando a Entitlement acaba, nada quando o primeiro checkout nunca sucede, nada quando o charge tira a Entitlement no mesmo instante.

---

## Sentry — Done

[Sentry topology for Labs Career Forge](https://linear.app/career-forge-v2/issue/CAR-112) · [Provision Sentry for Career Forge](https://linear.app/career-forge-v2/issue/CAR-118) (Done, PR #88) · [Pass the Sentry frontend DSN in the Labs deploy](https://linear.app/career-forge-v2/issue/CAR-127) (Done, PR #96)

Dois projetos (frontend e backend). DSN no env de Labs. `environment=labs`. Release = git SHA. Email e PII fora do evento. Público é engenheiro. Sem UI de learner e sem faixa de erro no Operator.

O workflow de deploy passa `NEXT_PUBLIC_SENTRY_DSN` como build arg do Next.js. O backend lê `SENTRY_DSN` na subida do container.

---

## Freemium

[V3a: Read membership from the Borderless profile](https://linear.app/career-forge-v2/issue/CAR-128) · [V3a: One forge, then the subscription](https://linear.app/career-forge-v2/issue/CAR-130) · [ADR-005](./decisions/ADR-005-identity-gate-product-entry.md)

`external` é quem tem membership FREE, quem não tem conta na Borderless, ou cujo perfil falta. Pode começar **um forge na vida da conta**, e só se nenhum forge dessa conta foi concluído. Começar gasta a franquia, mesmo se o forge falhar ou a pessoa sair. A diagnosis pode ser refeita até esse começo e faz parte desse forge. Um forge concluído também gasta, inclusive um concluído como BASE ou PSP: virar FREE depois disso leva à assinatura. Um forge de BASE ou PSP que começou e não concluiu não gasta.

Depois da franquia, começar diagnosis ou forge devolve 402 até a assinatura no Checkout do Career Forge, USD $7/mo. Cancelar não devolve outro forge grátis. A franquia é uma por conta, em qualquer goal. O Checkout aparece quando ela acaba.

BASE e PSP não passam pelo Stripe. Podem concluir 2 forges num mês UTC. O terceiro espera o mês seguinte, sem oferta de Stripe. Quem assina fica fora desse teto. O orçamento mensal global da API continua valendo para todo mundo. Um Roadmap que já existe continua aberto.

No modo senha, ter `borderless_user_id` deixa de incluir a pessoa. Só BASE e PSP entram sem cobrança.

## Membership

Cada checagem de entitlement de quem tem conta na Borderless chama `GET /api/users/profile`. O campo `membership` vale BASE, PSP ou FREE. Uma leitura que falha mantém o último rótulo que funcionou. A checagem seguinte, cinco minutos depois da falha, tenta de novo em silêncio. Fora do produto, nada dispara sozinho. O acesso da Borderless que guardamos é renovável, para a nova leitura funcionar sem pedir a senha outra vez. Se não der para renovar, o último rótulo fica até o próximo login com a senha da Borderless.

Conta só no Career Forge não tem perfil para ler e permanece `external` até um login da Borderless no mesmo e-mail.

## Conta só no Career Forge

[V3a: Career Forge password](https://linear.app/career-forge-v2/issue/CAR-129)

O cadastro pede nome, e-mail, senha e confirmação da senha. O Career Forge grava a senha e envia um magic link. A sessão abre quando o link é consumido. Os acessos seguintes usam essa senha. O link de confirmar a conta e o de trocar a senha duram 24 horas, são de uso único, e um reenvio mata o anterior. Essa senha é outra, distinta da senha da Borderless. As duas abrem o mesmo usuário. O OTP do learner não é a porta.

Esquecer a senha do Career Forge pede outro magic link nesse endereço, e o e-mail sai só se a senha já foi confirmada. A resposta é a mesma quando o e-mail não tem essa senha. A senha da Borderless não muda. O mesmo e-mail no login da Borderless é a mesma conta. Se o cadastro ainda estava pendente, esse login confirma o e-mail, apaga a senha pendente e invalida o link. O nome escolhido fica. Uma senha já confirmada permanece. A checagem seguinte lê o perfil, BASE ou PSP entram na regra incluída, FREE continua `external`, e um forge já começado continua gasto. Quem já entra pela Borderless continua por essa porta. Definir a senha do Career Forge dentro da sessão fica para uma issue seguinte.

## Dual language

[pt-BR learner interface (i18n)](https://linear.app/career-forge-v2/issue/CAR-37) · [Learner emails follow the stored locale](https://linear.app/career-forge-v2/issue/CAR-131) · [Forge roadmap in the learner locale](https://linear.app/career-forge-v2/issue/CAR-132)

Inglês é o padrão. pt-BR é opt-in. A URL não muda. `next-intl` escolhe o catálogo pelo cookie. A Welcome indexada continua a inglesa. O controle fica no chrome, Welcome incluída.

Sem login, só o cookie. No login, se a pessoa mexeu no controle, o cookie grava por cima da conta. Logada, o controle grava os dois. Sem escolha gravada, interface e email ficam em inglês.

A interface do learner entra nos catálogos, inclusive a casca de `/learn` e de Reference. O markdown da lição e o corpo de um embed de fora ficam como foram publicados. O Operator console fica em inglês. Uma chave pt-BR vazia cai para o inglês. Os catálogos do chrome entraram no PR #100 (`a088da6`) e a issue está fechada.

O texto que a pessoa lê do modelo (pergunta, nota da barra, validação, mentor, tutor, frase de pesquisa do forge) está entregue em [CAR-133](https://linear.app/career-forge-v2/issue/CAR-133) — PR #101 (`59e26da`). O corpo do prompt continua em inglês, com uma instrução de idioma. Um artefato já gerado não é reescrito. A welcome de retorno e a lista de forges usam os catálogos.

Os emails do learner (código, continuidade, cobrança, resume, confirmar a conta, trocar a senha) usam o idioma gravado na conta. A cópia pt-BR foi revisada e é enviada. Sem locale gravado, o e-mail sai em inglês. O email do Operator fica em inglês.

O prompt do forge continua em inglês e, na largada, pede o roadmap no idioma da conta. Trocar no meio do stream não reescreve esse forge. O próximo usa o idioma novo. Um roadmap já existente não é traduzido. O texto em pt-BR é português do Brasil. Entregue no PR #94 (`151cfe8`).

---

## Fora da V3a

Ficam sem fase até uma decisão futura, não como V3b:

- Cobertura canônica de `/learn` além dos cinco corpos de RAG
- Cadência de mastery (quando validar / mock)
- Continuidade dentro do produto (bell, banner)
- Faixa de erros recentes no Operator

Fora deste plano: Discord, NocoDB, Job-RAG, domínio standalone, certificação, diagnosis hard-block, streaks, badges, checkout na Welcome, corpos de prompt traduzidos, Stripe no Operator console, SSO além da Borderless.

---

## Aberto

[Provision Stripe Price and keys for Labs](https://linear.app/career-forge-v2/issue/CAR-121) — tarefa, não decisão. Price USD $7/mo de teste e depois live, sem trial, sem Price em BRL, Adaptive Pricing no Checkout. Segredos fora do git. É a porta das chaves live. Não segura os outros trilhos da V3a.
