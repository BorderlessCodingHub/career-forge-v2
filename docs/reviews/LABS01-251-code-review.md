# LABS01-251: code review e triple QA gate

- **Data:** 2026-12-27
- **Branch:** `LABS01-251-estudio-privacy`, commit `d893184`, comparada com `5364b444` (merge-base com `main`)
- **Spec:** [ESTUDIO-BORDERLESS.md](../product/ESTUDIO-BORDERLESS.md)
- **Situação em 2026-12-28:** 40 itens corrigidos, em commits locais de `ba359d0` em diante. Restam 16 menores, sem caixa marcada, para uma issue própria.

## Segunda rodada dos gates (2026-12-28)

| Gate | Veredito | Prova |
|---|---|---|
| A: código | **SHIP** | Releitura parcial, feita por quem escreveu as correções: rotas, avaliação, assistentes, permissões e link de retomada. Sem revisor independente nesta rodada; tipos e lint limpos; 1.091 testes de backend e 471 de frontend |
| B: interface | **PASS** | Navegador, 1440 e 390 px, português e inglês, com a API e o banco reais |
| C: `make agent-verify` | **VERIFIED** (265/265) | Agora cobre as migrações e rotas da branch |

**Não testado:** diagnóstico e forja com o modelo real. A pilha de teste não tinha `OPENAI_API_KEY`; sem ela, a entrevista responde 503 e a forja termina com o evento `error`. Também não testados: Borderless, Stripe, e-mail e os dados de produção na migração 048.

**Achados novos.** N2 já existe na `main`. N1 já estava no STATUS como limite conhecido, mas não foi medido na `main`:

- [ ] **N1.** 100 pedidos simultâneos com login travam a API por 30 s, inclusive o `/health`, e parte recebe 500 (medido: 21 e 36 de 100). Causa provável, deduzida do código e do erro `QueuePool limit` no log, não provada: cada pedido segura a sua conexão até a resposta ser montada. As 40 threads ficam ocupadas esperando uma das 15 conexões, e nenhuma sobra para montar a resposta. Com 20 pedidos tudo passa em 0,5 s.
- [ ] **N2.** `DiagnosisProfile.track_id` tem o valor padrão `backend-beginner`, que não tem catálogo. Um diagnóstico confirmado sem a trilha faz o mapa e o Relatório responderem 500. `B/schemas/diagnosis.py:17`

## Primeira rodada (2026-12-27)

| Gate | Veredito | Motivo |
|---|---|---|
| A: código | **FIX** | 30 correções necessárias, nenhum bloqueador |
| B: interface | **FAIL** | Fluxos principais funcionam; há defeitos confirmados no navegador |
| C: `make agent-verify` | **VERIFIED** (219/219) | Quase não cobre o que a branch criou (ver S4) |

Também passaram: 1.052 testes de backend, 448 de frontend, tipos, lint, `next build` e `make smoke`.

**Prova:** **R** = reproduzido; **C** = conferido no código; **V** = só o revisor apontou, conferir antes de corrigir.

**Caminhos:** `B/` = `apps/backend/src/career_forge/`; `F/` = `apps/frontend/src/`.

## Ordem sugerida

1. Spec: P1 a P12.
2. Backend: S1 a S3.
3. Demais itens de Standards: S4 a S18.
4. Menores.
5. Repetir os gates A e B, e o C no fim.

## Standards: a corrigir (18)

### Backend

- [x] **S1. A nota oficial ignora a troca de provedor (C).** `B/services/provider_switch.py:64`, `B/ai/tools/assessment_evaluator.py:70`
  - Falta `"validation"` em `_MODEL_CHAT_GRAPHS`. Com a OpenAI fora do ar, as avaliações param mesmo com o OpenRouter ligado. Sem `OPENAI_API_KEY`, a nota sai por palavras-chave e vale como domínio.
  - Correção: incluir `"validation"`, atualizar ADR-009, `CONTEXT.md` e a docstring, e permitir palavras-chave só fora de produção.
- [x] **S2. Conexão do banco presa enquanto o modelo responde (C; travamento não reproduzido).** `B/api/deps.py:36`, `B/services/assistant_flow.py` (`_run`), `B/services/assessment_flow.py`
  - O pool é o padrão (5 + 10). Cerca de 15 usos simultâneos podem travar a API, porque `store.save` pede outra conexão no event loop.
  - Correção: checar conta fechada em sessão curta, dar `db.rollback()` antes de esperar o modelo e rodar `store.save` em threadpool.
- [x] **S3. Espera por trava de linha no event loop (C em parte).** `B/services/conversations.py:82` (`record_exchange`), `B/services/assessment_persistence.py` (`record_official_attempt`)
  - Um envio de e-mail lento que segure a mesma linha pode parar a API inteira.
  - Correção: gravar em threadpool; em `email_resume_link`, não enviar com a trava, se possível.
- [x] **S4. `scripts/agent-verify.sh` não cobre o comportamento novo (V).** Regra: `docs/AGENT-DELIVERY.md:81`
  - Faltam migrações 042 a 047, `/study`, `/me/privacy`, `/me/export`, `/me/shares`, `/billing/summary`, `/validation/attempt` e `complete_deletion.py`.
- [x] **S5. `ASSESSMENT_MODEL` não está declarado (C).** `B/ai/tools/assessment_evaluator.py:75`
  - Falta no `.env.example` e nos dois arquivos compose. Definir no `.env` não tem efeito.
- [x] **S6. Regra de negócio na rota (C).** `B/api/roadmap.py:37` (`sync_roadmap`)
  - Correção: mover para um serviço a recusa de sobrescrita, `without_mastery` e a junção de vídeos.

### Frontend

- [x] **S7. Links de uma trilha não ativa abrem a ativa (C).** `F/components/validation/InterviewLoop.tsx:99`, `ValidationResult.tsx:76-78,101`, `AssessmentChooser.tsx:77`, `F/app/(artifact)/reference/ReferenceViewerContent.tsx:131,146`
  - Correção: uma função comum com a regra de `StudyDeskContent.tsx:178-179` (ir para `/forges`). Mesmo defeito de P6.
- [x] **S8. Mensagem que falha apaga o texto digitado depois (C).** `F/components/assistant/AssistantDrawer.tsx:275`
  - Correção: restaurar só se o campo estiver vazio.
- [x] **S9. "Editar" uma evidência descarta o rascunho (R).** `F/components/study/EvidencePanel.tsx:117-121`
  - Correção: perguntar ou guardar o rascunho; desativar os campos ao salvar.
- [x] **S10. Fechar o assistente ou trocar de contexto perde o rascunho (C).** `F/components/assistant/AssistantDrawer.tsx:151,188`
  - Correção: guardar rascunhos por contexto no componente pai, em memória.
- [x] **S11. Falha ao carregar aparece como "você não tem nada" (R no Relatório, V na Conta).** `F/components/mentor-report/MentorReportView.tsx:434`, `MentorReportContent.tsx:40-42`, `F/components/account/AccountPage.tsx:44,70`
  - Correção: separar "não carregou" de "vazio".
- [x] **S12. Falha ao marcar uma atividade não avisa (R).** `F/app/(artifact)/study/StudyDeskContent.tsx:399-404`
  - Correção: mensagem com `role="alert"`.
- [x] **S13. Falha ao repetir o simulado traz de volta a entrevista encerrada (V).** `F/components/validation/InterviewLoop.tsx:118-147`
  - Correção: limpar as perguntas antes de carregar e oferecer nova tentativa.
- [x] **S14. O foco do teclado sai do painel modal (R no mapa, V no assistente).** `F/components/roadmap/NodeDrawer.tsx:52-60,96-103`, `F/components/assistant/AssistantDrawer.tsx`
  - No mapa em 390 px, 22 de 30 Tabs caíram fora do painel.
  - Correção: fundo `inert` ou `<dialog>` nativo.
- [x] **S15. O mapa reabre etapas recolhidas e rola sozinho (C).** `F/components/roadmap/SkillMap.tsx:39-45`
  - Correção: rodar o efeito só quando `selectedNodeId` mudar.
- [x] **S16. No celular some o rótulo "Exemplo ilustrativo" (R).** `F/app/studio-screens.css:1534`
  - Regra: ADR-017 §7. Correção: apagar `.st-mini .studio-tag { display: none; }`.
- [x] **S17. Os blocos do mapa não mostram o progresso (C).** `F/components/roadmap/SkillNode.tsx:40-66`
  - `x/y` só existe no `aria-label`; no desktop também falta do que o módulo depende. Regra: ADR-017 §5.
  - Correção: mostrar os dois, ou corrigir os documentos se o desenho atual for a decisão.
- [x] **S18. Dois botões preenchidos ao confirmar uma exclusão (R nas evidências, V no resto).** `F/components/ui/InlineConfirm.tsx:47`
  - Também em `forges/page.tsx:336`, `InterviewLoop.tsx:404-413`, `AssistantDrawer.tsx:366` e `CodingAgentPage.tsx:239`. Regra: ADR-017 §6.
  - Correção: botão de confirmação com contorno, dentro de `InlineConfirm`.

## Standards: menores (20)

Todos V, exceto onde indicado.

- [x] **S19.** Dois cliques rápidos na primeira marcação podem dar 500. `B/services/roadmap/commands.py:132`
- [x] **S20.** O simulado é consumido antes de validar o módulo, e guarda o `roadmap_id` pedido, não o resolvido (C na ordem). `B/services/assessment_flow.py` (`run_mock_interview`)
- [ ] **S21.** `NodePatch` e `GraphPatch` sem uso. `B/schemas/forge.py:18,28`
- [x] **S22.** Imports errados: `LearnerNode` anotado sem import. `B/services/validation.py:25-29`
- [ ] **S23.** O trace da avaliação é sempre `None`. `B/ai/graphs/validation.py:94`, `B/services/assessment_flow.py` (`_execute_graph`)
- [ ] **S24.** Cálculo do próximo módulo duplicado. `B/services/teach_next_node.py:44`, `B/services/continuity.py`
- [ ] **S25.** Criação do cliente de modelo duplicada. `B/ai/tools/assistant_llm.py`, `assessment_evaluator.py:70`
- [ ] **S26.** `X.artifact.public_id if X.artifact else None` repetido: criar `public_id` em `LearnerRoadmap`.
- [ ] **S27.** Ler ou apagar uma conversa carrega todas as mensagens. `B/services/conversations.py:198,208`
- [x] **S28.** Desistir enquanto a avaliação carrega pode deixar a tentativa aberta. `F/components/validation/InterviewLoop.tsx:118-152,249-254`
- [ ] **S29.** Se a conversa não carrega, Enviar fica desativado sem nova tentativa. `F/components/assistant/AssistantDrawer.tsx`
- [x] **S30.** Preferências pode dizer "Salvo" para o que não foi enviado. `F/components/account/PreferencesPage.tsx:76-102`
- [ ] **S31.** Botões do Stripe podem ficar desativados ao voltar no navegador. `F/components/account/SubscriptionPage.tsx:102-109`, `F/components/billing/PaywallPanel.tsx:19-29`
- [ ] **S32.** A trilha compartilhada pisca em branco ao voltar. `F/app/(artifact)/share/[token]/page.tsx:37-68,100-107`
- [ ] **S33.** Textos fora dos catálogos, e `err.message` da API na tela. `CodingAgentPage.tsx:43,63`, `F/lib/user-session.ts:17`, `PasswordIdentityGate.tsx:83,104`
- [ ] **S34.** Duplicação: `Points`, `handleReforgeFromProfile` e o fluxo de `ConfirmAction`.
- [x] **S35.** `setStudyReminders` e `updateStudyReminders` fazem o mesmo PATCH. `F/lib/api-client.ts`
- [ ] **S36.** `forgotPasswordUrl` e `signupUrl` nunca lidos. `F/components/auth/PasswordIdentityGate.tsx:25-26`
- [ ] **S37.** Textos sem uso: `roadmap.assessCta`, `roadmap.resumeStudy`, `roadmap.module` (há candidatos antigos).
- [ ] **S38.** Exports sem uso em produção: `getCanonicalContent`, `updateMyEmail`, `getEmailIdentityExternalId`, `buildLearnHref`, `learnAssetSrc`.

## Spec: a corrigir (12)

### Avaliações e estudo

- [x] **P1. A forja de outra aluna pode bloquear um módulo meu (R).** `B/services/roadmap/assembler.py:172-174`, `B/services/roadmap/repository.py:64-81`
  - Spec: ADR-013 §4. Sem pré-requisitos na trilha, o código usa a linha compartilhada `skill_nodes`, que cada forja reescreve.
  - Correção: usar a linha compartilhada só se a chave `prerequisites` não existir no snapshot; ler `key_concepts` do snapshot; teste com duas alunas.
- [x] **P2. O simulado pode mudar os critérios da avaliação oficial (R, com a tarefa do simulado inserida à mão no snapshot).** `B/services/forge_artifacts.py:44-68`, `B/services/roadmap/assembler.py:185-194`, `B/services/validation.py:69-80`
  - Spec: ADR-013 §2. Tarefas `gap-rem-*` entram no snapshot ao trocar de trilha. Afeta módulos com menos de 3 tarefas.
  - Correção: excluir `source == "gap"` em `live_user_skill_nodes` e em `_source_node_from_snapshot`.
- [x] **P3. Conta nova vê no Relatório o perfil e as lacunas da aluna de demonstração (R).** `B/services/mentor_report.py:175`
  - Correção: `load_demo_diagnosis()` só para `DEMO_ANA_EXTERNAL_ID`; campos vazios para as demais.
- [x] **P4. O Mentor entrega sugestões durante a avaliação oficial (R).** `B/api/mentor.py:27-34,46-55`, `F/components/assistant/AssistantDrawer.tsx:225-229,341-349`
  - Spec: ADR-014 §5. `/mentor/context` respondeu 200 com uma avaliação aberta.
  - Correção: `require_assistance` nas duas rotas e esconder o contexto na pausa.
- [x] **P5. Módulo sem tarefas não mostra a frase para o editor (C).** `F/app/(artifact)/study/StudyDeskContent.tsx:483`
  - Spec: ADR-011, emenda de 2026-12-26. Correção: remover a condição `node.tasks.length > 0`.
- [x] **P6. Depois de uma avaliação em trilha não ativa, os links abrem a ativa (C).** Mesmos arquivos e correção de S7.

### Privacidade e conta

- [x] **P7. Currículo sem palavra-chave técnica é tratado como "removido" (R na causa).** `B/services/cv_data.py:52`, `B/services/diagnosis_session.py:94-99,285`
  - Spec: ADR-015 §1. As perguntas viram só o nome da dimensão. Remover o currículo com a entrevista aberta tem o mesmo efeito nas perguntas seguintes.
  - Correção: marca explícita de remoção; apagar só os turnos que já existiam.
- [x] **P8. Texto privado pode ir para logs e Sentry em erros do banco (R na mensagem de erro).** `B/db/session.py:19`, `B/schemas/study.py` (`EvidenceDraft`)
  - Spec: ADR-015 §6. Um caractere NUL na evidência é aceito e causa o erro.
  - Correção: `hide_parameters=True` e recusar `\x00` nos textos livres.
- [x] **P9. A entrevista privada registra em log trechos da resposta do modelo (C).** `B/ai/llm/client.py:122,127`; nome do arquivo do currículo em `B/services/cv.py:79-85`
  - Correção: registrar só o schema e o tipo do erro; tirar o nome do arquivo.
- [x] **P10. A exclusão da conta deixa texto da aluna em `skill_nodes` (C).** `B/services/roadmap/repository.py:69,88`, `B/services/account_erasure.py`
  - Correção: não gravar a justificativa na linha compartilhada e limpar as existentes de `track_id='ai-generated'`.
- [x] **P11. Quem acabou de virar BASE pode ser mandada para a tela de pagamento (C).** `F/components/diagnosis/GoalPicker.tsx:71-79`, `B/services/billing_summary.py`, `B/services/entitlement.py`
  - O resumo não sincroniza a assinatura; a regra da forja sincroniza.
  - Correção: sincronizar também no resumo, ou não redirecionar quando houver vínculo Borderless.
- [x] **P12. Salvar Preferências numa aba antiga pode religar os lembretes (C).** `F/components/account/PreferencesPage.tsx:93`
  - Spec: ADR-018 §4. Correção: enviar os lembretes só quando mudarem no formulário.

## Spec: menores (6)

- [x] **P13.** A especialização se perde depois do cadastro, mesmo na mesma aba (C na tela de confirmação). `F/app/(setup)/account/confirm/page.tsx`
- [x] **P14.** Anotações com nomes não importados (V). `B/services/validation.py:128,163`, `B/services/mentor_report.py:162`
- [ ] **P15.** Membro BASE/PSP que já pagou não vê os recibos antigos (V). `B/services/billing_summary.py`
- [ ] **P16.** Aluna da lista piloto com assinatura cancelada pode ver "renova em" (V). `B/services/billing_summary.py`
- [x] **P17.** Tokens de compartilhamento e retomada nas URLs enviadas ao Sentry (V). `F/lib/sentry-init.ts:20`, `B/sentry_setup.py`
- [x] **P18.** Um registro ruim pode parar o envio de todos os lembretes (V). `B/services/continuity.py`

## Decisões em aberto

- As ferramentas MCP `teach_next_node` e `read_roadmap` continuam funcionando durante a avaliação oficial. A ADR-014 só pausa Tutor e Mentor. Se a pausa vale para o MCP, a ADR precisa dizer isso.
- S17: mudar os blocos do mapa ou corrigir os documentos.

## Não testado

- Qualidade das respostas do modelo real, Stripe, e-mail e Sentry reais.
- Diagnóstico, forja e telas de resultado foram vistos com API simulada. A avaliação oficial rodou de verdade pela API, com nota por palavras-chave.
