# Career Forge · Estúdio Borderless — experiência do aluno e privacidade

## Problem Statement

Ao voltar a uma trilha, o aluno precisa saber onde parou, qual habilidade merece atenção e o que já demonstrou dominar. Hoje essas respostas ficam espalhadas pelo mapa, pelas atividades e pelo relatório. Um simulado pode mudar a nota. Uma tentativa de revisão pode bloquear etapas que o aluno já conquistou. Quando duas trilhas têm uma habilidade em comum, o aluno precisa conseguir distinguir o trabalho feito em cada uma.

Há também uma diferença entre o que o aluno imagina ter compartilhado e o que outra pessoa pode consultar. Os links antigos podem permanecer válidos por tempo indeterminado, e a revogação atual afeta a trilha inteira. O aluno precisa saber quem ainda pode consultar seus dados, o que permanece privado e o que acontece quando ele apaga um registro.

## Solution

O Estúdio é a área de aprendizagem do Career Forge. A referência de experiência é o L2 Borderless aprovado em português e adaptado também para inglês. O Início destaca **Continuar estudando**. O mapa explica pré-requisitos, conquistas e a próxima recomendação. O relatório distingue atividades concluídas de habilidades validadas.

No mesmo ambiente, o aluno encontra a prática, os conceitos, as fontes e o que produziu. Ele pode pedir ajuda durante o estudo e recebe uma avaliação individual quando decide demonstrar domínio. Cada trilha conserva seu próprio histórico. Um relatório compartilhado mostra apenas o recorte aprovado pelo aluno e respeita as exclusões posteriores.

**Limite de escopo.** A numeração abaixo preserva as 42 decisões da entrevista. A pausa posterior sobre cadastro, contratação e liberação de acesso prevalece sobre esses trechos de Q2 e Q3. A especificação registra a intenção visual dessas telas sem autorizar mudanças nas condições de uso.

**Escopo revisto em 27/12/2026.** Pedro aprovou igualar as telas ao protótipo, com dados reais:

- A Bancada abre uma nova trilha e aparece, compacta, na Prática. Leva o aviso "Exemplo ilustrativo", não dá nota e não entra no diagnóstico ([ADR-017](../decisions/ADR-017-studio-identity.md)). É a primeira tela de quem visita `/` sem conta. A conta só é pedida em Criar minha trilha, Pular desafio ou Entrar ([ADR-005](../decisions/ADR-005-identity-gate-product-entry.md), item 7). Quem entra sem trilha vê o Início vazio.
- Minha conta, Preferências e Assinatura passam a existir. A tela de assinatura informa plano, cota e recibos, e não muda quem tem acesso ([ADR-018](../decisions/ADR-018-account-reminders-subscription.md)).
- Os dias e o horário escolhidos definem quando o lembrete pode sair. Continua um só e-mail por pausa de 7 dias.
- Ficam fora "Outros dispositivos conectados" e "Como prefere aprender".

## User Stories

Cada história tem o número da decisão correspondente.

### Identidade e continuidade

1. Como aluno, quero reconhecer a mesma hierarquia visual, ilustrações e navegação do Estúdio no computador e no celular, para mudar de dispositivo sem reaprender a interface.
2. Como aluno, quero consistência visual entre diagnóstico, trilhas, estudo, validação, relatório, conta e agentes, para reconhecer onde estou durante todo o percurso.
3. Como aluno com uma trilha existente, quero que o Início destaque meu trabalho em andamento e preserve minha especialização, para que eu não precise recomeçar a escolha.
4. Como aluno, quero que aquilo que a interface diz ter sido salvo continue disponível quando eu voltar, para confiar no progresso apresentado.
5. Como aluno, quero escolher português ou inglês e conservar essa preferência no tema escuro da Borderless Labs, para estudar no idioma escolhido.
6. Como aluno com histórico anterior ao Estúdio, quero conservar trilhas, avaliações e preferências durante a mudança e uma eventual reversão, para prosseguir sem perder trabalho.

### Diagnóstico, domínio e progressão

7. Como aluno, quero escolher entre um diagnóstico Express e uma entrevista personalizada e revisar o perfil proposto, para corrigir premissas antes de receber o Roadmap.
8. Como aluno, quero distinguir o simulado livre da entrevista técnica e do desafio prático, para saber antes de começar se a tentativa vale nota.
9. Como aluno, quero perguntas e desafios que avaliem a habilidade específica em estudo, para entender quais critérios cumpri e o que ainda preciso praticar.
10. Como aluno, quero ver como cada critério contribuiu para minha nota e conhecer o corte de 70/100, para entender uma aprovação ou uma revisão.
11. Como aluno que já demonstrou domínio, quero registrar uma tentativa posterior abaixo do corte sem perder a conquista, para revisar com segurança.
12. Como aluno, quero ver todas as habilidades cujos pré-requisitos foram satisfeitos e uma recomendação justificada, para escolher por onde continuar.
13. Como aluno experiente, quero demonstrar domínio antecipadamente, para comprovar o que já sei sem receber aprovação automática em outras habilidades.
14. Como aluno, quero ver separadamente a conclusão de atividades e o domínio validado, para identificar quando ainda preciso demonstrar o que aprendi.
15. Como aluno com vários Roadmaps, quero manter histórico, atividades, evidências, conversas e retomada independentes, para distinguir meu trabalho mesmo quando uma habilidade se repete.

### Estudo, orientação e agentes

16. Como aluno, quero alternar entre Prática, Conceitos, Referências e Evidências, usar o modo foco e retomar a seção em outro dispositivo, para preservar o contexto do estudo.
17. Como aluno, quero um experimento pertinente à habilidade ou um exercício contextualizado, para praticar a decisão que o conteúdo ensina.
18. Como aluno, quero encontrar capítulos relevantes de Fundamentos em Conceitos e continuar consultando o guia completo, para relacionar a prática com a leitura.
19. Como aluno, quero registrar explicações, código, resultados e links em evidências opcionais, privadas e editáveis, para decidir o que discutir ou mostrar.
20. Como aluno, quero conversar com o Tutor sobre uma habilidade e com o Mentor sobre o Roadmap, para receber orientação com o contexto adequado a cada pergunta.
21. Como aluno, quero escolher entre pista, exemplo e solução comentada durante o estudo, para controlar o nível de ajuda.
22. Como aluno, quero saber por que o Mentor sugere uma revisão e poder ignorá-la, para manter o controle sobre mudanças no meu percurso.
23. Como aluno em avaliação individual, quero distinguir o período de tentativa do momento de revisão, para saber quando a assistência está disponível.
24. Como aluno, quero identificar cada autorização de agente de código, inclusive quando o mesmo editor aparece duas vezes, para revogar apenas a conexão desejada.
25. Como aluno, quero que as atividades concluídas no editor apareçam no Roadmap correto, para acompanhar o estudo sem conceder ao agente autoridade sobre minhas avaliações ou conversas.
26. Como aluno, quero que a aula preparada no editor corresponda à habilidade disponível que selecionei, para estudar uma alternativa à recomendação principal.

### Privacidade e controle dos dados

27. Como aluno, quero que meu conteúdo permaneça privado por padrão, para decidir quais informações outras pessoas poderão consultar.
28. Como aluno, quero revisar e remover os dados extraídos do currículo, para conservar somente o que confirmei após a análise.
29. Como aluno, quero apagar uma conversa ou todas as conversas com Tutor e Mentor, para limpar meu histórico sem perder notas ou conquistas.
30. Como aluno, quero receber um alerta sobre possíveis segredos ou dados pessoais e poder ocultá-los antes de enviar uma evidência à IA ou compartilhá-la, para evitar exposição acidental.
31. Como aluno, quero revisar uma prévia fiel do relatório selecionado, para conferir o que o destinatário verá antes de confirmar.
32. Como aluno, quero escolher a validade de cada link e poder revogá-lo individualmente, para controlar a duração de cada compartilhamento.
33. Como aluno, quero que uma evidência excluída desapareça das visualizações externas mantidas pelo Career Forge, para que links anteriores respeitem minha decisão.
34. Como aluno, quero escolher se recebo lembretes e recomendações por e-mail e desligá-los quando quiser, para controlar as comunicações opcionais.
35. Como aluno, quero conhecer os efeitos da exclusão da conta antes de confirmar e acompanhar o pedido, para saber quais dados serão removidos ou retidos e por quanto tempo.

### Proteção de dados existentes

36. Como aluno com links antigos sem prazo, quero receber aviso prévio e conhecer a data de vencimento, para revisar os compartilhamentos durante a transição de 30 dias.
37. Como aluno, quero que cada relatório compartilhado conserve o recorte que aprovei, para que estudos e avaliações posteriores permaneçam privados.
38. Como aluno, quero que a IA esqueça informações derivadas exclusivamente de conversas apagadas, para que elas deixem de influenciar respostas futuras.
39. Como aluno, quero exportar perfil, Roadmaps, avaliações, evidências e conversas, para guardar uma cópia pessoal livre de credenciais e segredos de autenticação.
40. Como aluno, quero consultar e revogar autorizações externas individualmente ou em conjunto, para interromper permissões que já não desejo manter.
41. Como aluno que nunca escolheu receber lembretes, quero continuar com as comunicações opcionais desligadas após a mudança, para que meu silêncio não seja interpretado como consentimento.
42. Como aluno que confirmou a exclusão da conta, quero que compartilhamentos, autorizações externas e lembretes sejam interrompidos desde a confirmação, para permanecer protegido durante o processamento.

## Implementation Decisions

### Experiência e linguagem · Q1–Q6

- **Vocabulário.** Career Forge é o produto. Estúdio é a área do aluno. Na interface em português, “trilha” corresponde a Roadmap, “módulo” a Node, “atividade” a Task e “referência” a Reference. O ponto em que o aluno parou, a recomendação do Mentor e o Next Node são conceitos distintos. Next Node preserva a definição do glossário, a primeira habilidade na ordem do Roadmap que ainda não foi aprovada nem está bloqueada.
- **Referência visual.** Usar a composição, navegação móvel, movimento e ilustrações isométricas do L2 Borderless. Aplicar o símbolo Borderless, a assinatura Career Forge e Borderless Labs, Figtree na interface e JetBrains Mono em código. Tema escuro com fundo #0B0A10, texto #F4F2F8, violeta #7C3AED para preenchimentos, lavanda #C4B5FD para links e estado atual, verde #44D5AD para validação e coral #F87171 para revisão. Estados combinam ícone e texto. Manter contraste textual mínimo de 4,5 para 1 e no máximo uma ação principal preenchida por tela.
- **Percurso.** O Início retoma a atividade da trilha ativa. O mapa mostra a estrutura real do Roadmap, inclusive ramificações. Minhas trilhas, Fundamentos e Relatório continuam distinguíveis. Telas de conta não realçam Trilhas como destino atual. A interface reflete a preferência de idioma salva em português do Brasil ou inglês.
- **Continuidade.** A transição é gradual e reversível. Preservar os registros existentes e manter a demonstração separada dos dados reais. Os nomes, exemplos, regras locais, contagens fixas de habilidades e controles de simulação do protótipo ficam fora do produto. As 37 telas são uma referência de estados, sem exigir 37 endereços distintos.

### Aprendizagem e avaliação · Q7–Q15

- **Diagnosis.** O Express reúne objetivo, experiência, disponibilidade e currículo opcional. A IA pode pedir um esclarecimento essencial antes de apresentar o perfil editável. O Personalizado mantém a entrevista adaptativa. A Bancada não atribui nota. Preservar as cinco dimensões do perfil e o papel da IA das ADR-001 e ADR-002. Registrar o Express como extensão do fluxo, sem substituir a entrevista personalizada. O Live Roadmap Forge continua mostrando o progresso real da geração até a revelação do mapa.
- **Avaliação.** O aluno vê a finalidade de cada modalidade antes da tentativa e escolhe uma das duas modalidades oficiais. A recomendação do Estúdio é opcional. O servidor determina o resultado persistido. Toda tentativa oficial concluída conserva a modalidade, os critérios, a pontuação e a devolutiva no Roadmap e Node correspondentes. Resultados oficiais anteriores à mudança conservam seu significado histórico.

| Modalidade | O que o aluno demonstra | Efeito observado |
|---|---|---|
| Simulado | Identifica dificuldades em treino livre | Recebe feedback. Nota oficial, histórico de domínio e progressão ficam intactos. |
| Entrevista técnica | Explica raciocínio, decisão e verificação | A IA considera critérios explícitos da habilidade e admite crédito parcial. |
| Desafio prático | Aplica a habilidade e verifica a solução | Testes verificáveis quando aplicáveis. Só o envio final registra a tentativa. |

- **Critério comum.** A partir de 70/100 há aprovação. Admitir pontuação parcial por critério e mostrar a composição da nota. A contagem binária de três acertos do L2 era uma simplificação da demonstração.

| Situação | Resultado esperado |
|---|---|
| Primeira aprovação | Registrar o domínio e disponibilizar todos os Nodes cujos pré-requisitos estejam satisfeitos. Indicar uma recomendação sem esconder alternativas. |
| Tentativa abaixo de 70 antes de obter domínio | Mostrar o que revisar. Pré-requisitos pendentes continuam valendo. |
| Tentativa abaixo de 70 após aprovação | Registrar a nova tentativa e exibir “Validado · Revisão recomendada”. Conservar a conquista e os Nodes já liberados. |
| Aprovação antecipada | Validar apenas a habilidade avaliada. Recalcular as dependências com base nas aprovações reais, sem marcar os pré-requisitos anteriores como concluídos. |
| Atividade concluída ou Reference marcada | Atualizar o progresso de estudo. A ação isolada não atribui domínio. |

- **Separação por Roadmap.** Conservar tentativas, atividades, evidências, conversas e posição de retomada por aluno e trilha, com o Node correspondente quando aplicável. Habilidades semelhantes em trilhas diferentes não compartilham notas nem sobrescrevem histórico. Conhecimento anterior pode orientar recomendações. Dados legados sem vínculo inequívoco não devem ser duplicados ou atribuídos por semelhança de título.

### Estudo e assistência · Q16–Q26

- **Estudo.** Preservar o modo foco e a retomada do Node, da aba e da Reference consultada. A atividade prática corresponde à habilidade. Conceitos pode indicar uma seção editorial de Fundamentos. O guia completo permanece independente, com seus laboratórios e vídeos. Abrir uma Reference não marca sua conclusão, conforme a ADR-007.
- **Evidência.** O registro é opcional e editável. Salvar não envia o conteúdo ao Tutor, não o publica e não altera a nota. O aluno seleciona o material que deseja discutir ou compartilhar.
- **Assistente.** O Tutor conversa sobre o Node no Roadmap escolhido e oferece pistas, exemplos e solução comentada a pedido explícito. O Mentor considera o Roadmap e recomenda revisões justificadas. O aluno pode ignorar sugestões. Alterações estruturais propostas pelo Mentor dependem de confirmação. A atualização normal do mapa por uma avaliação segue as regras de domínio. Sem histórico, exibir o estado inicial real e excluir exemplos de outros alunos.
- **Ajuda durante a aprendizagem.** Estudo, simulado e revisão permitem assistência. Durante a entrevista e o desafio que valem nota, Tutor e Mentor ficam indisponíveis para aquela avaliação.
- **Agentes de código.** Manter distintos Tutor, Mentor e Coding agent. Os quatro clientes documentados são Cursor, Claude Code, Codex e OpenCode. Uma autorização tem identidade própria, mesmo quando há duas para o mesmo editor. As permissões aprovadas abrangem a lista de Roadmaps, a leitura da trilha ativa, a marcação de Tasks e References disponíveis e a preparação de aulas. A escolha de outro Node liberado para uma aula preserva a recomendação de Next Node. Trocar a trilha ativa, consultar conversas privadas, alterar a assinatura e aprovar habilidades ficam fora dessa autoridade.

### Privacidade e transição · Q27–Q42

- **Currículo e evidências.** Descartar o PDF opcional e o texto bruto após a análise. Só informações confirmadas e removíveis permanecem no perfil. Avisar sobre possíveis credenciais ou dados pessoais e oferecer revisão e ocultação antes de enviar evidências à IA ou incluí-las em um compartilhamento.
- **Conversas e memória.** Permitir exclusão individual ou total. Retirar das recomendações informações derivadas exclusivamente das conversas excluídas. Um resultado validado de forma independente permanece no histórico. Apagar uma conversa não apaga a evidência original salva separadamente.
- **Relatório.** Antes de confirmar, exibir a prévia do conteúdo selecionado. Dados de conta, currículo e conversas privadas ficam excluídos. Cada link de leitura conserva a seleção e o conteúdo aprovados naquele momento. Uma nova avaliação não aparece no link antigo. Exclusões e revogações têm precedência sobre a cópia aprovada. Ao remover uma evidência, retirá-la de todas as visualizações externas sob controle do Career Forge.
- **Validade.** Cada link pode ser revogado individualmente. As durações são 1, 7 ou 30 dias, com 7 dias por padrão. Informar a data de vencimento. Links antigos sem validade recebem aviso prévio e um período de transição de 30 dias. Links já revogados continuam revogados. O link de leitura permanece distinto do link pessoal de retomada.
- **Comunicações.** Lembretes e recomendações por e-mail exigem consentimento explícito. Aplicar o mesmo critério aos registros anteriores à migração. Permitir retirada do consentimento a qualquer momento. Comunicações essenciais de segurança ficam separadas.
- **Portabilidade e permissões.** A exportação inclui perfil, Roadmaps, avaliações, evidências e conversas, sem credenciais ou segredos de autenticação. Permitir consultar e revogar uma ou todas as autorizações de agentes. Encerrar uma sessão do navegador continua sendo uma ação distinta.
- **Exclusão da conta.** Antes da confirmação, informar o que será apagado e o que será retido, com os prazos aplicáveis. Na confirmação, interromper os links públicos, as autorizações externas e os lembretes, inclusive enquanto o pedido estiver em processamento. Informar a situação do pedido até sua conclusão.

## Testing Decisions

O navegador é a principal superfície de aceitação. A API complementa os cenários em que é preciso comprovar persistência, isolamento, vencimento ou revogação. A verificação parte de ações do aluno e de efeitos observáveis, como a mensagem apresentada, o estado após recarregar ou o conteúdo que um destinatário ainda pode consultar. Evitar afirmar detalhes internos de componentes, consultas ao banco ou a redação exata de uma resposta gerada por IA.

### Percursos no navegador

Usar dados fictícios e cenários reproduzíveis em português e inglês. Aproveitar o roteiro Playwright do L2 para as larguras de 320, 390, 768, 1024 e 1440 px. As 37 telas do protótipo são referência visual. Os cenários abaixo descrevem a aceitação proposta para a aplicação oficial.

| Decisões | Cenário e resultado observável |
|---|---|
| Q1–Q6 | Comparar Início, mapa, estudo, relatório e conta nos dois idiomas. Conferir símbolo e assinatura, contraste, navegação por teclado, estados por texto e ícone, ausência de rolagem horizontal e uma ação principal no máximo. Reabrir um perfil existente após a troca de interface e após a reversão. O histórico e a preferência de idioma continuam os mesmos. |
| Q7–Q8 | Comparar um perfil Express completo, um caso com informação essencial ausente e uma entrevista personalizada. A revisão reflete as informações confirmadas. O aluno consegue identificar quais avaliações contam para o domínio antes de escolhê-las. |
| Q9–Q14 | Usar um caso com duas ramificações elegíveis e outra pendente. Uma aprovação libera as duas primeiras. Um simulado deixa o relatório inalterado. Uma revisão posterior mantém a conquista e aparece como tentativa distinta. O mapa continua distinguindo atividades de domínio. |
| Q15–Q19 | Alternar entre dois Roadmaps com um Node semelhante. Voltar em outro dispositivo e conferir a seção, a Reference e a evidência corretas. Consultar Fundamentos e voltar sem trocar a trilha. Abrir uma Reference deixa o indicador de conclusão inalterado. |
| Q20–Q23 | Trocar de Node e de assistente. Conferir a conversa associada a cada contexto. Pedir uma pista e verificar que a solução completa depende de pedido explícito. Recusar uma sugestão do Mentor mantém a estrutura do mapa. Distinguir assistência em treino, tentativa oficial e revisão. |
| Q24–Q26 | Conferir que dois agentes com o mesmo nome aparecem como autorizações distintas. Comparar uma aula para o Next Node com outra para um Node disponível escolhido. O relatório continua separando marcação de atividades e domínio validado. |
| Q27–Q35 | Usar marcadores fictícios distintos em currículo, conversa, evidência e perfil. Verificar alerta antes de envio, possibilidade de ocultação e fidelidade entre prévia e leitura externa. Conferir preferências de comunicação, informações de retenção e situação do pedido de exclusão. |
| Q36–Q42 | Conferir aviso e vencimento de links antigos, retirada de evidência já compartilhada, exportação sem segredos, revogação em conjunto e estado visível durante uma exclusão ainda pendente. |

### Contratos observáveis na API

| Regra | Critério de aceite |
|---|---|
| Corte e retentativa | Com resultados controlados, 69 pede revisão e 70 aprova. Após 90 e depois 55, as duas tentativas permanecem consultáveis, o domínio segue validado e a revisão é sinalizada. Falhar antecipadamente mantém os pré-requisitos pendentes. |
| Isolamento | Comparar dois alunos e dois Roadmaps do mesmo aluno com a mesma habilidade. Após recarregar e alternar trilhas, conferir que atividades, tentativas, evidências e conversas pertencem ao contexto correto. A remoção de uma conversa retira a memória exclusivamente derivada dela e preserva a validação independente. |
| Compartilhamento | Com duas cópias aprovadas em datas diferentes, conferir os campos de cada uma. Uma nota nova não altera a primeira. Excluir uma evidência retira o conteúdo de ambas. Revogar só um link preserva o outro. Validar o instante anterior e o vencimento de 1, 7 e 30 dias, o padrão de 7 e a transição de 30 dias para links antigos. |
| Dados privados | Conferir que o material bruto do currículo e os campos rejeitados não reaparecem nos dados recuperáveis. A exportação inclui os cinco grupos acordados e exclui segredos. O destinatário de um relatório não recebe campos privados ocultos pela interface. |
| Consentimento e interrupção | Cobrir ausência de consentimento em contas antigas, adesão explícita e retirada. Revogar uma de duas permissões afeta apenas aquela, e revogar todas interrompe ambas. Confirmar exclusão da conta interrompe autorizações, compartilhamentos e lembretes antes do fim do processamento. |

**Precedentes do projeto.** O roteiro Playwright do Estúdio já verifica larguras, rotas e retomada. Os testes de ChecklistProgress, TutorDrawer, FundamentalsGuide, ReferenceViewer e CodingAgentPage usam Vitest e Testing Library. A suíte de API com pytest e TestClient cobre cenários de diagnóstico, avaliação, planejamento, relatório, leitura pública e revogação. Os testes de continuidade e credenciais oferecem precedentes para relógio controlado e revogação individual. Esses precedentes orientam os novos cenários e não comprovam sua implementação.

## Out of Scope

- Cadastro, contratação, cobrança e liberação de acesso. A Bancada pública, decidida em 27/12/2026, não libera diagnóstico nem geração. O escopo preserva as condições atuais de elegibilidade. A experiência visual não altera essas condições.
- Redesenho de Welcome, páginas legais ou Operator console. Mudanças na identidade da área do aluno não devem afetar essas superfícies.
- Tema claro, versões descartadas da galeria, personagens de demonstração, respostas simuladas, controles de teste e dados fictícios em produção.
- Migração automática de resultados antigos para novas notas, aprovação por checklist, atribuição de domínio a agentes externos ou publicação automática de evidências.
- Remoção remota de cópias já salvas por terceiros fora do Career Forge. Os controles de exclusão abrangem as visualizações sob responsabilidade do produto.

## Further Notes

**Relação com decisões de arquitetura.** As decisões desta especificação já estão registradas nas ADRs. Onde houver diferença, vale a ADR.

| Decisões | Registro |
|---|---|
| Q1 a Q6, identidade e continuidade | [ADR-017](../decisions/ADR-017-studio-identity.md) |
| Q7, diagnóstico Express | [ADR-016](../decisions/ADR-016-express-diagnosis.md) |
| Q8 a Q15, avaliações e estado por Roadmap | [ADR-013](../decisions/ADR-013-official-assessments-per-roadmap.md) |
| Q16 a Q23, estudo e assistência | [ADR-014](../decisions/ADR-014-study-and-assistance.md) |
| Q24 a Q26 e Q40, agentes de código | [ADR-011](../decisions/ADR-011-learner-agent-credential.md), emendas de 26/12/2026 |
| Q27 a Q42, privacidade | [ADR-015](../decisions/ADR-015-learner-data-control.md) e [ADR-003](../decisions/ADR-003-forge-recovery-auth-scaffold.md), emenda de 26/12/2026 |
| Conta, dias do lembrete e assinatura | [ADR-018](../decisions/ADR-018-account-reminders-subscription.md) |
| Bancada pública e entrada | [ADR-005](../decisions/ADR-005-identity-gate-product-entry.md), item 7 |

O quadro abaixo guarda o que foi proposto para as ADRs anteriores.

| Referência | Continuidade ou mudança proposta |
|---|---|
| ADR-001 e ADR-002 | Manter diagnóstico por IA, perfil de cinco dimensões e currículo opcional. Documentar o caminho Express e a revisão dos dados confirmados. |
| ADR-003 | Manter a separação entre compartilhamento e retomada. Rever a validade indefinida de links de leitura, a revogação por trilha e a preservação do histórico de cada Roadmap. |
| ADR-005, ADR-006 e ADR-012 | Preservar a fronteira de identidade e a separação entre sessão do navegador e autorizações externas. |
| ADR-007 e ADR-010 | Preservar a leitura de References e a independência editorial de Fundamentos. A sugestão de seções em Conceitos altera a decisão anterior de manter o guia sem vínculo direto com o Node. |
| ADR-011 | Preservar os limites de autoridade dos agentes. A seleção de outro Node liberado amplia a decisão anterior de preparar aulas exclusivamente para o Next Node. |

**Pendências da entrevista já resolvidas.** A exportação é um ZIP com JSON e texto legível (ADR-015). Um registro histórico só se liga a um Roadmap quando a habilidade está em um único Roadmap do aluno. Os demais ficam em Histórico anterior (ADR-013).

**Pendências antes da produção.** Dependem de decisão do Pedro e não devem ser preenchidas por suposição:

- prazo de exclusão da conta e quem processa os pedidos;
- retenção das cópias de segurança e categorias de dados que permanecem;
- validade de uma entrevista nunca confirmada;
- texto da Política de Privacidade;
- marco inicial dos 30 dias dos links antigos. O código conta a partir da execução da migration 042.

O alerta de dados sensíveis oferece revisão, sem promessa de detecção integral. Nenhum desses pontos autoriza descartar históricos ou ampliar o conteúdo compartilhado por padrão.
