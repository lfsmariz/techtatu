---
title: 'Quantas regras você precisa rever quando muda uma decisão?'
description: 'Um evento no último segundo de uma sessão ajuda a entender quais requisitos recuperar, o que comparar e quem decide qual regra continua valendo.'
pubDate: '2026-12-07'
heroImage: '../../assets/software-develop.webp'
draft: false
locale: pt-BR
translationKey: 000007-quantas-regras-rever-quando-muda-uma-decisao
---

Imagina que você está escrevendo o teste de um ajuste na sessão de login. Configura o prazo de inatividade em 15 minutos e faz o relógio do teste marcar 10h. Nesse instante, o usuário abre uma página protegida. É a última requisição autenticada, uma chamada ao serviço com uma credencial válida. O usuário sai para tomar um café. Você avança o relógio até 10h14min59s e introduz um único evento: o sistema registra atividade interna associada à sessão. Do navegador não veio mais nada.

Falta uma linha no teste. Às 10h15, qual estado você coloca como resultado esperado: sessão expirada ou sessão ativa?

No [texto anterior](/blog/000006-quantas-restricoes-um-sistema-suporta/), deixei uma pergunta sobre as decisões com que uma funcionalidade nova precisa conviver. Para investigá-la, montei um [simulador de Product Owner](https://github.com/lfsmariz/po-simulator). Dei a um modelo local o papel de propor mudanças em um serviço de sessões. A cada rodada, ele recebeu um resumo acumulado do produto, fez uma **solicitação** de escopo pequeno e escreveu uma **especificação**, ou *spec*. Dentro de cada spec pode haver vários **requisitos**: obrigações que o serviço deve cumprir.

Chamei de **Principal V6** a corrida sintética de 100 rodadas que examinei para este texto. Guardei as specs em ordem de criação. Depois da centésima, usei IA para uma primeira triagem retrospectiva: confrontar as obrigações novas com as anteriores e procurar situações em que ambas se aplicassem. Foi assim que cheguei a duas respostas para aquela linha do teste.

- **Pela spec 009, sobre expiração por inatividade, a sessão expira.** O administrador define o prazo, e a regra mede a inatividade pela ausência de requisições autenticadas. No teste, os 15 minutos venceram.
- **Pela spec 029, sobre permanência da sessão durante atividade, ela continua ativa se o evento interno contar.** A regra manda conservar a sessão enquanto houver interação ou evento associado. Esse segundo gatilho ocorreu um segundo antes do vencimento.

```mermaid
flowchart TD
    A["10h00 · última requisição autenticada"] --> B["10h14min59s · evento interno associado à sessão"]
    B --> C["009 · passaram 15 minutos sem requisição autenticada"]
    B --> D["029 · houve um evento associado recente"]
    C --> E["10h15 · expirar"]
    D --> F["10h15 · manter ativa"]
```

Por **garantia**, entendo aqui um compromisso observável do serviço, com condição e resultado esperado. A garantia de expiração da 009 permite escrever um teste: vencido o prazo configurado sem requisição autenticada, a sessão deve estar inválida. Uma implementação que reiniciasse o relógio a cada evento interno poderia passar no teste novo e quebrar essa garantia, se ela funcionasse na versão anterior. A cena do café é um teste de mesa. Examinei as especificações; não executei o serviço para reproduzir uma regressão nem medi impacto em produção ou custo de reparo.

## De onde saem as 99 comparações?

Para revisar a proposta de **manter a sessão ativa após um evento** (029), você precisaria encontrar, entre 28 documentos anteriores, a definição de **inatividade como ausência de requisição autenticada** (009). Imagine agora que acabou de chegar a centésima spec. Há 99 anteriores que poderiam ter alguma relação com ela.

E se a pergunta for quantas duplas existem no acervo inteiro? Pegue qualquer uma das *n* specs. Você pode compará-la com as outras *n−1*. Repetindo isso para cada spec, dá *n(n−1)*. Só que a comparação da 009 com a 029 entrou duas vezes: uma quando você partiu da regra de expiração, outra quando partiu da regra de permanência. Cada dupla aparece nessas duas ordens. Dividir por dois dá **n(n−1)/2 pares distintos**.

**Como o acervo cresceria em dois projetos hipotéticos**

| Especificações no projeto | Pares distintos de especificações |
| ---: | ---: |
| 50 | 1.225 |
| 200 | 19.900 |

Quadruplicar o acervo multiplica por cerca de 16 a quantidade de pares. Editar amanhã uma das 200 specs envolve até 199 pares diretos com a edição. O efeito pode chegar mais longe se outra decisão depender da que mudou. Um aviso de expiração, por exemplo, pode usar a definição de atividade para calcular a hora de avisar.

**O mesmo acervo da Principal V6, contado em duas unidades**

| Unidade de comparação | Itens identificados | Pares possíveis nessa unidade |
| --- | ---: | ---: |
| Documento de especificação | 100 | 4.950 |
| Requisito identificado dentro de um documento | 396 | 78.210 |

Por que descer ao nível do requisito? A **spec 023, de rastreamento por dispositivo**, exige que cada sessão esteja associada a um ou mais dispositivos com identificador único, que o vínculo seja registrado e que possa ser consultado. A **spec 030, de revogação por dispositivo suspeito**, volta a exigir a associação. Quem já atendia à 023 já cumpria esse trecho da 030. Mas a 030 também exige revogar as sessões vinculadas a um dispositivo marcado como suspeito e avisar o usuário. Um sistema pode saber exatamente de qual aparelho veio uma sessão e continuar aceitando-a depois do alerta. Descartar a 030 inteira como duplicata eliminaria a mudança que merecia revisão.

Os 78.210 pares são possibilidades de comparação. Essa contagem não diz quantos foram examinados ou quantos requisitos estavam vigentes para a mesma sessão. Também não permite estimar a probabilidade de conflito. Para isso eu precisaria definir quais projetos e mudanças quero representar e observar várias sequências comparáveis.

Há ainda um limite na comparação por pares. Considere três restrições, cada uma delimitando os comportamentos permitidos: escolher pelo menos um lado, proibir a direita e proibir a esquerda. Qualquer dupla ainda admite uma escolha. As três juntas esgotam as opções. Na revisão de uma mudança, isso importa porque um comportamento prometido pelo serviço pode depender de várias regras ao mesmo tempo.

## Antes de buscar, o que continua valendo?

Uma decisão aprovada em setembro de 2025 pode continuar determinando o comportamento do produto em novembro de 2026. A data da spec nova diz quando alguém a escreveu. Eu gostaria de encontrar ali mais uma informação: **o que ela faz com a decisão anterior?**

Eu começaria com uma tabela versionada e três passos:

1. **Identificar a obrigação.** Dar um ID estável ao requisito e ligar cada versão ao trecho da spec que a originou.
2. **Delimitar quando ela vale.** Registrar a entidade, o gatilho, o efeito esperado, o escopo e a vigência. No caso da expiração, a entidade é a sessão, o gatilho é o vencimento do prazo sem requisição autenticada e o efeito é invalidá-la.
3. **Registrar o que muda.** Quem aprova indica se a decisão mantém ou acrescenta uma obrigação, modifica um trecho, abre uma exceção ou substitui a versão anterior. Na exceção, é preciso dizer para quais sessões ela vale e qual regra continua valendo para as demais.

Isso resolve a referência quando alguém já conhece o ID. A parte difícil é encontrar uma obrigação cuja existência a pessoa que escreveu a nova spec desconhecia.

Olha como isso aparece em outro ponto da corrida. A 002 admite uma sessão ativa por usuário e invalida a antiga quando acontece um novo login. A 061 descreve a detecção de mais de uma **conexão** ativa e manda bloquear a **sessão** mais antiga. No critério de aceite, fala em mais de uma sessão ativa. Já a 062 manda bloquear a conexão duplicada excedente e preservar a sessão original. Parece um conflito até a gente perguntar: **em que instante a segunda tentativa foi admitida?**

Se ela é recusada antes de virar conexão ativa, a sessão original pode seguir válida. Se ocorreu outro login bem-sucedido, a 002 já manda invalidar a sessão anterior. E um teste que começa com duas sessões distintas do mesmo usuário já admitidas e ativas começa fora dos estados permitidos pela 002. Aqui, uma boa revisão teria encontrado os três textos e pedido uma definição de entidade e ordem de admissão. Registrar “contradição encontrada” encerraria a conversa cedo demais.

## Como encontrar a regra de expiração ao revisar a de permanência?

### Heurística: começar pelo relógio que mudou

Imagina que a proposta de manter a sessão ativa após um evento acabou de chegar e você ainda não sabe o número da regra antiga. Eu começaria perguntando: “Quem já decidiu o que faz o relógio da sessão voltar a zero?” Procurar primeiro as regras que tratam do mesmo relógio é uma **heurística**: uma regra prática para escolher por onde começar. Ela poupa leitura, mas pode deixar de fora, por exemplo, uma política de segurança que descreve o mesmo prazo usando outras palavras.

### Busca lexical com BM25: procurar as palavras da regra

Uma primeira busca usaria termos como *sessão*, *expiração* e *inatividade*. O BM25 é uma forma de ordenar os textos pelas palavras da consulta que aparecem neles, dando mais peso às que ajudam a distinguir um documento dos demais. Vale procurar tanto com a solicitação inteira quanto com o requisito específico: o parágrafo em volta pode trazer a palavra que faltava.

### Embeddings: procurar o mesmo problema com outras palavras

Agora leia “expirar por inatividade” e “continuar ativa após evento”. As duas frases tratam da duração da mesma sessão, embora quase não compartilhem palavras. Um *embedding* representa um trecho por uma sequência de números para aproximar textos de significado parecido. Eu experimentaria fazer isso por requisito, guardando junto o critério de aceite e a referência à spec inteira. Se a busca aproximasse essas duas frases, teríamos um par que vale ler. A mesma proximidade poderia aparecer entre duas regras que concordam. Para descobrir a diferença, ainda precisamos voltar ao segundo em que o evento chegou.

### Busca híbrida: reunir as candidatas

Eu juntaria os resultados por palavras e por significado numa só lista. Essa combinação é a **busca híbrida**. Com o ID de uma candidata em mãos, dá para abrir a versão que valia na rodada 029 e conferir a quais sessões ela se aplicava.

### Grafo de dependências: seguir quem usa o prazo

Depois eu seguiria as dependências: se um aviso de expiração usa o prazo da sessão, mudar o relógio pode mudar a hora de avisar. Registrar essas ligações forma um grafo que podemos percorrer nos dois sentidos. Ele recupera vínculos conhecidos; a busca por texto ajuda a procurar os que ninguém registrou. Eu evitaria filtrar de saída por “evento interno”: a regra que procuramos fala justamente em “requisição autenticada”.

| Para responder a quê? | O que consultar ou registrar | Onde exige cuidado |
| --- | --- | --- |
| Qual regra vale hoje? | ID, versão, escopo, início e fim da vigência. | Uma versão aprovada para o futuro pode coexistir com a atual. |
| O que mudou? | Ligar versão nova e anterior. Na substituição, encerrar a anterior no escopo aprovado. Na exceção, registrar a condição e preservar a regra fora dela. | Sobrescrever o texto apaga a resposta que valia ontem. |
| Onde está a regra relacionada? | Buscar termos e IDs, juntar resultados por semelhança e seguir dependências. | Uma relação ausente do índice ainda pode afetar o produto. |
| As duas promessas cabem no mesmo caso? | Fixar entrada, instante e escopo. Comparar os efeitos com uma tabela de estados ou um teste. | Se houver três regras envolvidas, verificar só a dupla pode esconder o impasse. |

### Triagem com IA: pedir um cenário que diferencie as regras

Com a regra de expiração sem requisição e a de permanência após evento na mesa, eu pediria à IA duas coisas para a triagem: indicar a passagem que define inatividade e propor uma entrada em que a distinção mude a resposta. O revisor consegue conferir ambas. No exemplo do café, basta anotar o que ocorreu até as 10h15: venceu o prazo, não houve nova requisição autenticada e houve um evento interno associado. A 009 exige que a sessão expire. Se esse evento conta pela 029, ela precisa continuar ativa. Produto tem uma decisão a tomar, e os dois trechos mostram exatamente por quê.

### Verificação formal: conferir as regras no modelo

Para várias regras com condições bem definidas, podemos escrever essas condições como expressões lógicas e pedir a um programa, um *solver*, que procure um estado compatível com todas elas. Isso verifica o modelo que escrevemos, inclusive quando o problema só aparece com três regras juntas.

### Teste e replay: conferir o serviço em execução

Para saber como o serviço **se comporta**, é preciso executá-lo. Depois de decidir qual evento renova o prazo, um teste poderia reproduzir a sequência do café. Para investigar uma regressão, eu repetiria a mesma sequência na versão anterior e na nova, mantendo o resultado esperado para a garantia que continuou vigente. A auditoria da corrida examinou as specs; esse replay ainda seria outro experimento.

## Quanto custa deixar uma regra fora da fila?

Volta à última linha do seu teste. Se produto decidir que só uma requisição autenticada renova a sessão, quem aprovar a mudança pode registrar que a definição da 009 continua vigente e delimitar o trecho da 029 a partir de determinada versão. Se certos eventos internos também renovam a sessão, precisa dizer quais são e a partir de quando a 009 passa a ter essa exceção. Aí cabem dois testes quase iguais. Em um, às 10h14min59s chega uma requisição autenticada. No outro, chega apenas o evento interno. Agora existe uma decisão a que recorrer para escrever o resultado esperado de cada um.

Na análise retrospectiva da Principal V6, eu já tinha em mãos as 100 specs e os 396 requisitos identificados. Consegui voltar ao texto da rodada 009 para conferir como ela definia inatividade. Outra pergunta é se, no momento de revisar a mudança da rodada 029, uma busca teria trazido aquela definição a tempo. A triagem com IA ajudou a examinar os documentos; ainda não comparei estratégias de busca ou modelos sob as mesmas condições. O problema de otimização que eu levaria para o próximo teste é **reduzir a fila e o tempo de revisão mantendo uma meta de cobertura**. Para o caso do café, cobertura exige recuperar a definição antiga de inatividade. Para o caso das conexões, a fila precisa trazer as três regras a tempo. Uma dupla convincente pode contar como acerto numa métrica por documento e ainda deixar o revisor sem a terceira peça.

Eu usaria os casos que já examinei para ajustar o procedimento. Para medir, separaria novos casos, com os antecedentes relevantes identificados por revisores antes de verem as sugestões das ferramentas. Em cada rodada, congelaria o histórico disponível até a rodada anterior. Daria o mesmo orçamento de minutos a cada estratégia: busca por termos e IDs, busca por significado e combinação das duas, com e sem filtros de escopo. Contaria quantos candidatos precisaram de leitura, quantos antecedentes foram encontrados e em quantos casos o grupo necessário chegou completo. Examinaria também uma amostra dos descartados. A regra antiga que ficou de fora é um falso negativo da busca, mesmo quando todos os alertas apresentados parecem bons.

Depois repetiria a **mesma lista de candidatos** para cada modelo encarregado de classificar os casos. A 009 apareceu, mas o modelo entendeu que qualquer evento era uma requisição autenticada? Dessa vez a busca fez seu trabalho; o erro está na interpretação. Essa separação ajuda a decidir onde investir o próximo minuto de engenharia. E deixa uma pergunta para o próximo experimento: **com o mesmo tempo para revisar, qual estratégia ajuda a encontrar mais decisões que ainda valem — e como vamos perceber a que ficou de fora?**
