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

Eu começaria pela busca mais barata de explicar. Seguiria os IDs citados e procuraria termos como *inatividade*, *expiração* e *requisição autenticada*. A busca lexical permite mostrar ao revisor exatamente quais palavras levaram ao resultado. No caso da 029, consultar apenas a frase sobre manter a sessão ativa pode esconder o vocabulário da regra antiga. Consultar o documento inteiro recupera contexto, mas também mistura obrigações diferentes.

Indexar cada obrigação com um *embedding*, uma representação numérica do texto, dá outra maneira de procurar. Uma consulta sobre “manter a sessão aberta” pode recuperar um trecho sobre “renovar a autenticação”, mesmo com poucas palavras em comum. Eu guardaria o critério de aceite junto ao trecho e manteria uma referência à spec inteira. Separar uma frase e perder um “somente após o login” pode custar mais do que ganhar algumas posições na busca. Além disso, duas frases podem ficar próximas por falarem de sessão e divergirem precisamente no verbo que interessa.

Usaria a **união dos candidatos** da busca lexical e da semântica. Acrescentaria as regras ligadas por dependências registradas e usaria escopo e vigência para ordenar a leitura. Um filtro que exigisse o mesmo tipo de evento desde a entrada poderia eliminar a 009 por mencionar requisição onde a 029 menciona evento. Um grafo ajuda a alcançar a política que usa o relógio e o aviso que usa a política. Ele também só conhece as relações que alguém registrou. Isso dá à equipe uma fila justificável para revisar e uma pergunta para investigar sobre o que ficou de fora.

| Para responder a quê? | O que consultar ou registrar | Onde exige cuidado |
| --- | --- | --- |
| Qual regra vale hoje? | ID, versão, escopo, início e fim da vigência. | Uma versão aprovada para o futuro pode coexistir com a atual. |
| O que mudou? | Ligar versão nova e anterior. Na substituição, encerrar a anterior no escopo aprovado. Na exceção, registrar a condição e preservar a regra fora dela. | Sobrescrever o texto apaga a resposta que valia ontem. |
| Onde está a regra relacionada? | Buscar termos e IDs, juntar resultados por semelhança e seguir dependências. | Uma relação ausente do índice ainda pode afetar o produto. |
| As duas promessas cabem no mesmo caso? | Fixar entrada, instante e escopo. Comparar os efeitos com uma tabela de estados ou um teste. | Se houver três regras envolvidas, verificar só a dupla pode esconder o impasse. |

Quando duas regras chegam à mesa, muda a natureza do trabalho. Um modelo de linguagem pode sugerir a cena do café e apontar os dois trechos que sustentam a leitura. Para um recorte pequeno, uma tabela de estados permite variar a origem do evento e o resultado da expiração. Em conjuntos maiores de restrições formalizadas, um *solver* SAT ou SMT pode verificar se existe uma atribuição que satisfaça a conjunção, inclusive reaproveitando o modelo quando uma regra muda. O custo está em traduzir “atividade” para uma condição verificável. Se a tradução pressupõe que todo evento equivale a uma requisição, o solver pode responder corretamente a uma pergunta diferente da que o produto precisava fazer.

## Quanto trabalho a busca realmente poupou?

Eu experimentaria primeiro em decisões antigas com os antecedentes relevantes identificados por revisores. Reservaria alguns casos que não entraram no ajuste da busca. Para cada rodada, o índice só poderia consultar o que já existia até ali. Daria o mesmo orçamento de leitura a uma busca por termos, IDs e dependências e a uma segunda estratégia que também usasse embeddings.

Anotaria quantos minutos a revisão consumiu, quais antecedentes apareceram a tempo e se o conjunto das três specs sobre conexões chegou completo. Incluiria um caso parecido mas compatível, como retirar uma entrada do cache e manter a credencial válida. Também examinaria uma amostra dos descartados. Uma fila curta com muitos alertas corretos ainda pode esconder o erro mais caro: a obrigação relevante que ninguém chegou a ler. Esse piloto é uma proposta. A economia de tempo e a taxa de omissões continuam por medir.

Volta para a cozinha. Se produto decidir que só uma requisição autenticada renova a sessão, quem aprovar a mudança pode registrar que a definição da 009 continua vigente e que “evento associado”, na 029, fica limitado a esse caso a partir de determinada versão. Se quiser permitir que certos eventos internos renovem a sessão, precisa dizer quais são, alterar a regra antiga nesse escopo e decidir quando a mudança passa a valer.

Aí eu escreveria dois testes quase iguais. Em um, às 10h14min59s chega uma requisição autenticada. No outro, chega apenas o evento interno. A diferença entre os resultados deve poder ser explicada por uma decisão que alguém assumiu e que a próxima pessoa consiga encontrar. **Quando chegar a próxima spec sobre atividade, onde ela vai procurar a decisão que diz se você continua logado ao voltar do café?**
