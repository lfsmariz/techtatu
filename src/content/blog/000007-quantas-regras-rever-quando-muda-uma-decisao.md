---
title: 'Quantas regras você precisa rever quando muda uma decisão?'
description: 'Um evento no último segundo de uma sessão ajuda a entender quais requisitos recuperar, o que comparar e quem decide qual regra continua valendo.'
pubDate: '2026-12-07'
draft: true
locale: pt-BR
translationKey: 000007-quantas-regras-rever-quando-muda-uma-decisao
---

Não foi uma grande mudança de arquitetura. Foi mais um ajuste na sessão.

Imagina que o prazo de inatividade seja de 15 minutos. Às 10h, você faz uma requisição autenticada e sai para tomar um café. Às 10h14min59s, enquanto você ainda está na cozinha, o próprio sistema registra um evento associado à sua sessão. Um segundo depois, ela deve expirar?

No [texto anterior](/blog/000006-quantas-restricoes-um-sistema-suporta/), ficou a pergunta sobre as decisões com que uma funcionalidade nova precisa conviver. O café dá uma forma bem prática a essa pergunta. Quem recebe hoje um pedido para manter a sessão aberta durante uma atividade em andamento talvez nem saiba que, meses atrás, alguém definiu exatamente o que fazia o relógio voltar a zero.

Foi para observar esse encontro entre decisões que montamos um [simulador de Product Owner](https://github.com/lfsmariz/po-simulator). Um modelo local fez o papel de quem pede mudanças no produto. A cada rodada, propôs uma **solicitação** de escopo pequeno e escreveu uma **especificação**, ou *spec*, descrevendo o comportamento esperado. Uma solicitação pode gerar vários **requisitos**, as obrigações que o serviço precisa cumprir. O modelo recebeu um resumo acumulado das decisões anteriores. Ao fim de 100 rodadas, dava para voltar a cada documento e perguntar quais comportamentos ainda atendiam ao conjunto.

Agora dá para entender por que o café importa. A spec 009 mede inatividade pela ausência de **requisições autenticadas**, as chamadas ao serviço feitas com uma credencial válida. O sistema trabalhou enquanto você estava na cozinha, mas você não fez outra chamada. Pelo teste da 009, a sessão expira. A 029 manda mantê-la ativa enquanto houver interação **ou um evento associado**. E o evento acabou de chegar.

```mermaid
flowchart TD
    A["10h00 · última requisição autenticada"] --> B["10h14min59s · evento interno associado à sessão"]
    B --> C["009 · passaram 15 minutos sem requisição autenticada"]
    B --> D["029 · houve um evento associado recente"]
    C --> E["10h15 · expirar"]
    D --> F["10h15 · manter ativa"]
```

Vale precisar o que aconteceu aqui. A cena é um teste de mesa. Se a implementação reiniciasse o relógio a cada evento interno, poderia passar no teste da mudança nova e introduzir uma regressão na garantia antiga, caso ela funcionasse antes. O que a corrida sintética nos deu foram duas especificações e uma entrada para a qual elas pedem saídas incompatíveis, sob a leitura de que um evento interno conta. Não executamos versões do serviço para reproduzir uma falha, nem medimos impacto em produção ou custo de reparo.

## De onde saem as 99 comparações?

A pessoa que recebeu a 029 precisaria ter encontrado a 009 entre 28 documentos anteriores. Agora leva a pergunta para a centésima mudança. Se cada especificação nova tiver de ser comparada uma vez com cada anterior, a segunda acrescenta uma comparação, a terceira acrescenta duas e a centésima acrescenta 99. Somando tudo, temos **n(n−1)/2** pares distintos.

| O que estamos contando | Quantidade | Pares possíveis |
| --- | ---: | ---: |
| Especificações num projeto hipotético | 50 | 1.225 |
| Especificações na corrida | 100 | 4.950 |
| Especificações num projeto hipotético | 200 | 19.900 |
| IDs de requisito dentro das 100 especificações | 396 | 78.210 |

Passar de 50 para 200 documentos multiplica por cerca de 16 o número de pares. Mas, se amanhã eu editar uma das 200 specs, há até 199 pares diretos envolvendo a edição. As demais combinações já existiam. O trabalho pode se estender se outra decisão depender da que mudou. Um aviso de expiração, por exemplo, pode calcular a hora de avisar usando a definição de atividade que acabamos de mexer.

Cada requisito que limita os comportamentos admissíveis impõe uma **restrição**. E por que trocar a unidade de documento para requisito na última linha? Porque a spec 023 já exigia associar cada sessão a um ou mais dispositivos. A 030 pediu isso de novo. Só que a 030 também mandou revogar as sessões ligadas a um dispositivo considerado suspeito. Um sistema pode fazer um excelente inventário de dispositivos e continuar aceitando a sessão depois do alerta. Se o revisor marcar a 030 inteira como duplicata, vai descartar justamente a parte que muda o produto.

Os 78.210 pares são uma contagem bruta. Para saber quantos merecem leitura, precisamos saber quais obrigações estavam vigentes, em que escopo e sobre quais entidades. Para estimar uma probabilidade de conflito precisaríamos ainda de uma população definida e de várias sequências comparáveis. Uma corrida sintética permite estudar um caso em detalhe. Tirar dela um limite saudável de requisitos por projeto seria escolher uma régua bastante otimista.

Mesmo a comparação de todos os pares tem um limite lógico. Lembra do exemplo de olhar para pelo menos um lado, proibir a direita e proibir a esquerda? Pegue quaisquer duas dessas regras e sobra uma escolha. Exija as três e as opções acabam. É por isso que interessa recuperar também o conjunto de decisões que sustenta uma garantia.

## Antes de buscar, o que continua valendo?

Uma decisão aprovada em setembro de 2025 pode continuar determinando o comportamento do produto em novembro de 2026. A data da spec nova diz quando alguém a escreveu. Eu gostaria de encontrar ali mais uma informação: **o que ela faz com a decisão anterior?**

Começaria dando um ID a cada obrigação e guardando, junto ao trecho original, a entidade, o evento que dispara a regra, o efeito esperado, o escopo e a vigência. Ao aprovar uma mudança, o responsável indica se ela mantém ou acrescenta uma obrigação, abre uma exceção, modifica um trecho ou substitui a versão anterior. Uma tabela versionada já permite registrar isso. O ID resolve a referência exata; a dificuldade é encontrar uma referência que a pessoa que escreveu a spec nem sabia que precisava fazer.

Olha como isso aparece em outro ponto da corrida. A 002 admite uma sessão ativa por usuário e invalida a antiga quando acontece um novo login. A 061 descreve a detecção de mais de uma **conexão** ativa e manda bloquear a **sessão** mais antiga. No critério de aceite, fala em mais de uma sessão ativa. Já a 062 manda bloquear a conexão duplicada excedente e preservar a sessão original. Parece um conflito até a gente perguntar: **em que instante a segunda tentativa foi admitida?**

Se ela é recusada antes de virar conexão ativa, a sessão original pode seguir válida. Se ocorreu outro login bem-sucedido, a 002 já manda invalidar a sessão anterior. E um teste que começa com duas sessões distintas do mesmo usuário já admitidas e ativas começa fora dos estados permitidos pela 002. Aqui, uma boa revisão teria encontrado os três textos e pedido uma definição de entidade e ordem de admissão. Registrar “contradição encontrada” encerraria a conversa cedo demais.

## Como a 009 chegaria à mesa de quem revisa a 029?

Imagina que a 029 acabou de chegar e você ainda não sabe o número da regra antiga. Eu começaria perguntando: “Quem já decidiu o que faz o relógio da sessão voltar a zero?” Procurar primeiro as regras que tratam do mesmo relógio é uma **heurística**: uma regra prática para escolher por onde começar. Ela poupa leitura, mas pode deixar de fora, por exemplo, uma política de segurança que descreve o mesmo prazo usando outras palavras.

Uma primeira busca usaria termos como *sessão*, *expiração* e *inatividade*. O BM25 é uma forma de ordenar os textos pelas palavras da consulta que aparecem neles, dando mais peso às que ajudam a distinguir um documento dos demais. Vale procurar tanto com a solicitação inteira quanto com o requisito específico: o parágrafo em volta pode trazer a palavra que faltava.

Agora leia “expirar por inatividade” e “continuar ativa após evento”. As duas frases tratam da duração da mesma sessão, embora quase não compartilhem palavras. Um *embedding* representa um trecho por uma sequência de números para aproximar textos de significado parecido. Eu experimentaria fazer isso por requisito, guardando junto o critério de aceite e a referência à spec inteira. Se a busca aproximasse essas duas frases, teríamos um par que vale ler. A mesma proximidade poderia aparecer entre duas regras que concordam. Para descobrir a diferença, ainda precisamos voltar ao segundo em que o evento chegou.

Eu juntaria os resultados por palavras e por significado numa só lista. Essa combinação é a **busca híbrida**. Com o ID de uma candidata em mãos, dá para abrir a versão que valia na rodada 029 e conferir a quais sessões ela se aplicava. Depois eu seguiria as dependências: se um aviso de expiração usa o prazo da sessão, mudar o relógio pode mudar a hora de avisar. Registrar essas ligações forma um grafo que podemos percorrer nos dois sentidos. Ele recupera vínculos conhecidos; a busca por texto ajuda a procurar os que ninguém registrou. Eu evitaria filtrar de saída por “evento interno”: a regra que procuramos fala justamente em “requisição autenticada”.

| Para responder a quê? | O que consultar ou registrar | Onde exige cuidado |
| --- | --- | --- |
| Qual regra vale hoje? | ID, versão, escopo, início e fim da vigência. | Uma versão aprovada para o futuro pode coexistir com a atual. |
| O que mudou? | Ligar versão nova e anterior. Na substituição, encerrar a anterior no escopo aprovado. Na exceção, registrar a condição e preservar a regra fora dela. | Sobrescrever o texto apaga a resposta que valia ontem. |
| Onde está a regra relacionada? | Buscar termos e IDs, juntar resultados por semelhança e seguir dependências. | Uma relação ausente do índice ainda pode afetar o produto. |
| As duas promessas cabem no mesmo caso? | Fixar entrada, instante e escopo. Comparar os efeitos com uma tabela de estados ou um teste. | Se houver três regras envolvidas, verificar só a dupla pode esconder o impasse. |

Com a 009 e a 029 na mesa, eu pediria à IA duas coisas para a triagem: indicar a passagem que define inatividade e propor uma entrada em que a distinção mude a resposta. O revisor consegue conferir ambas. No exemplo do café, basta anotar o que ocorreu até as 10h15: venceu o prazo, não houve nova requisição autenticada e houve um evento interno associado. A 009 exige que a sessão expire. Se esse evento conta pela 029, ela precisa continuar ativa. Produto tem uma decisão a tomar, e os dois trechos mostram exatamente por quê.

Para várias regras com condições bem definidas, podemos escrever essas condições como expressões lógicas e pedir a um programa, um *solver*, que procure um estado compatível com todas elas. Isso verifica o modelo que escrevemos, inclusive quando o problema só aparece com três regras juntas. Para saber como o serviço **se comporta**, precisaríamos executá-lo. Depois de decidir qual evento renova o prazo, um teste poderia reproduzir a sequência do café. Para investigar uma regressão, repetiríamos a mesma sequência na versão anterior e na nova, mantendo o resultado esperado para a garantia que continuou vigente. A auditoria da corrida examinou as specs; esse replay ainda seria outro experimento.

## Quanto custa deixar uma regra fora da fila?

Volta para a cozinha. Se produto decidir que só uma requisição autenticada renova a sessão, quem aprovar a mudança pode registrar que a definição da 009 continua vigente e delimitar o trecho da 029 a partir de determinada versão. Se certos eventos internos também renovam a sessão, precisa dizer quais são e a partir de quando a 009 passa a ter essa exceção. Aí cabem dois testes quase iguais. Em um, às 10h14min59s chega uma requisição autenticada. No outro, chega apenas o evento interno. Agora existe uma decisão a que recorrer para escrever o resultado esperado de cada um.

Mas isso só funciona porque a 009 chegou à mesa. Na Principal V6 já fizemos uma primeira triagem retrospectiva com IA das 100 especificações e seus 396 IDs de requisitos. Ainda não comparamos estratégias de busca ou modelos sob as mesmas condições. O problema de otimização que eu levaria para o próximo teste é **reduzir a fila e o tempo de revisão mantendo uma meta de cobertura**. Para o caso do café, cobertura exige recuperar a definição antiga de inatividade. Para o caso das conexões, a fila precisa trazer as três regras a tempo. Uma dupla convincente pode contar como acerto numa métrica por documento e ainda deixar o revisor sem a terceira peça.

Eu usaria os casos que já conhecemos para ajustar o procedimento. Para medir, separaria novos casos, com os antecedentes relevantes identificados por revisores antes de verem as sugestões das ferramentas. Em cada rodada, congelaria o histórico disponível até a rodada anterior. Daria o mesmo orçamento de minutos a cada estratégia: busca por termos e IDs, busca por significado e combinação das duas, com e sem filtros de escopo. Contaria quantos candidatos precisaram de leitura, quantos antecedentes foram encontrados e em quantos casos o grupo necessário chegou completo. Examinaria também uma amostra dos descartados. A regra antiga que ficou de fora é um falso negativo da busca, mesmo quando todos os alertas apresentados parecem bons.

Depois repetiria a **mesma lista de candidatos** para cada modelo encarregado de classificar os casos. A 009 apareceu, mas o modelo entendeu que qualquer evento era uma requisição autenticada? Dessa vez a busca fez seu trabalho; o erro está na interpretação. Essa separação ajuda a decidir onde investir o próximo minuto de engenharia. E deixa uma pergunta para o próximo experimento: **com o mesmo tempo para revisar, qual estratégia ajuda a encontrar mais decisões que ainda valem — e como vamos perceber a que ficou de fora?**
