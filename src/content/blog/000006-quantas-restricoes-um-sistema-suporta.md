---
title: 'Quantas restrições um sistema suporta?'
description: 'Uma conversa sobre satisfatibilidade, conjuntos e os limites das decisões em software'
pubDate: '2026-11-15'
heroImage: '../../assets/software-develop.webp'
draft: false
locale: pt-BR
translationKey: 000006-quantas-restricoes-um-sistema-suporta
---

Imagina que eu te peça uma coisa relativamente simples: olhe para a direita ou para a esquerda. Não precisa fazer os dois, basta escolher um lado. Até aqui, nenhum grande desafio cognitivo, espero. Agora eu acrescento uma regra: você não pode olhar para a direita. Tudo bem, olhe para a esquerda. Só que eu resolvi complicar um pouco a brincadeira. Também não pode olhar para a esquerda.

A pergunta que me interessa não é exatamente *por que* você não consegue cumprir as três regras. Isso parece evidente. Quero entender **em que momento um conjunto de restrições deixa de admitir uma solução**, e o quanto essa ideia ajuda a pensar nas decisões que tomamos ao desenvolver software. Talvez exista uma forma mais interessante de olhar para a arquitetura de um sistema do que apenas enumerar as funcionalidades que ele oferece. E se começássemos pelas possibilidades que nossas próprias decisões eliminam?

## Quando uma regra deixa de ser só uma regra

Vamos representar as duas ações por variáveis booleanas:

- `D`: olhar para a direita.
- `E`: olhar para a esquerda.

Cada variável tem um domínio de dois valores: verdadeiro e falso. Chamaremos de **configuração** uma atribuição de valores a todas as variáveis do modelo. Temos, portanto, quatro configurações possíveis. Uma **restrição** é uma condição que determina quais configurações são admissíveis. Quando uma configuração satisfaz todas as restrições do conjunto, vamos chamá-la de **solução**. Essa distinção vai ser importante daqui em diante.

A primeira restrição exige olhar para pelo menos um dos lados. Escrevemos `D ∨ E`. O símbolo `∨` significa **OU** lógico, inclusive permitindo os dois lados ao mesmo tempo. A segunda restrição proíbe olhar para a direita: `¬D`. A terceira restrição proíbe olhar para a esquerda: `¬E`. Juntando tudo:

```text
(D ∨ E) ∧ ¬D ∧ ¬E
```

O `∧` é o **E** lógico. Queremos que todas as restrições sejam satisfeitas simultaneamente. E não existe atribuição de valores para `D` e `E` capaz de satisfazer essa expressão. Antes de acrescentar a última restrição, ainda existia uma solução: `D = falso` e `E = verdadeiro`. Depois dela, nenhuma.

```mermaid
flowchart TD
    A["Universo inicial<br/>4 configurações"]
    B["Exigir D ou E<br/>3 soluções"]
    C["Proibir D<br/>1 solução"]
    D["Proibir E<br/>0 soluções"]
    A --> B --> C --> D
```

Esse é um exemplo de **insatisfatibilidade**. Na lógica, dizemos que uma fórmula é satisfatível quando existe pelo menos uma atribuição de valores que a torna verdadeira. Se nenhuma atribuição funciona, ela é insatisfatível. O estudo desses problemas aparece em **SAT** (*Boolean Satisfiability Problem*) e também em **CSP** (*Constraint Satisfaction Problems*), uma família mais ampla de problemas em que variáveis precisam assumir valores respeitando um conjunto de restrições.

E vale uma distinção antes de continuar: estou falando de satisfação de restrições em lógica e computação, não da *Teoria das Restrições* de gestão de operações, associada à identificação de gargalos. Os nomes se parecem, mas as perguntas aqui são outras.

## Um conjunto não fica maior porque você repetiu a mesma coisa

Se temos um conjunto `R = {A, B}` e acrescentamos `A` novamente, continuamos com `{A, B}`. Repetir um elemento não cria um elemento novo. Só que, quando tratamos restrições como expressões lógicas, existe uma sutileza: duas frases diferentes podem expressar restrições logicamente equivalentes. "É proibido olhar para a direita" e "é obrigatório não olhar para a direita" são formulações distintas, mas logicamente equivalentes. Tem também um caso mais curioso:

> É proibido olhar para a direita.

E, depois:

> É proibido olhar para a direita quando estiver chovendo.

Para representar a chuva, precisamos acrescentar ao modelo uma variável booleana que indique se está chovendo. Nesse universo ampliado, a segunda restrição, considerada isoladamente, não é equivalente à primeira. Mas, se já é proibido olhar para a direita em qualquer situação, a chuva não muda nada. A nova restrição não elimina uma única configuração adicional. Isso importa porque **contar documentos, frases ou requisitos não é o mesmo que contar restrições que efetivamente reduzem o espaço de soluções**. Uma especificação pode ter 500 regras e continuar permitindo as mesmas configurações que outra com 20. A quantidade de restrições, sozinha, não determina quantas soluções existem.

Para deixar mais preciso, chamemos de `Ω` (*ômega*) o universo de configurações possíveis, de `R` o conjunto de restrições e de `S(R)` o conjunto de soluções, isto é, as configurações de `Ω` que satisfazem todas as restrições de `R`. Mantendo `Ω` fixo, ao acrescentar uma restrição `r`, temos:

`S(R ∪ {r}) ⊆ S(R)`

Ou seja, **acrescentar uma restrição não aumenta o conjunto de soluções**. Ele pode permanecer igual, diminuir ou ficar vazio. Se a nova restrição não muda `S(R)`, ela é redundante em relação ao conjunto atual, mesmo que não seja uma cópia textual de nenhuma restrição anterior. E aqui aparece algo que acho especialmente interessante: *a redundância não se resume à comparação entre duas regras*. Uma restrição pode ser consequência de várias outras combinadas.

## Existe, então, um limite?

Depende do universo que estamos considerando. Eu sei, "depende" é provavelmente a resposta mais recorrente da engenharia de software. Mas, dessa vez, temos como ser mais específicos. Imagina um modelo de sistema cujo universo contém exatamente 100 configurações. Toda restrição que realmente reduz o espaço de soluções elimina pelo menos uma configuração. Podemos sair de 100 para 70, de 70 para 12, de 12 para uma. Nesse último caso, o conjunto de restrições **admite exatamente uma solução** naquele modelo. O conjunto ainda é satisfatível.

Se acrescentarmos outra restrição que elimina essa última solução, passamos para zero. O conjunto de restrições se torna insatisfatível. Partindo de um universo finito de `N` configurações (`N ≥ 1`), sem restrições, cada redução estrita do conjunto de soluções elimina pelo menos uma configuração. Podemos ter, no máximo, `N` reduções até chegar ao vazio. Para continuar com pelo menos uma solução, são no máximo `N - 1` reduções.

Esse limite vale para reduções efetivas, não para a quantidade de requisitos ou expressões que alguém possa escrever. Agora troca esse modelo por outro, com uma única variável `x` cujo domínio é o conjunto dos números reais. Cada valor de `x` representa uma configuração, e o universo passa a ser infinito. Começamos com `x ≥ 0`. Depois exigimos `x ≥ 1`, `x ≥ 2`, `x ≥ 3`... Para qualquer quantidade **finita** dessas restrições, ainda encontramos uma solução. Basta escolher um valor suficientemente alto.

Mas se exigirmos todas as restrições `x ≥ n` para cada número natural `n`, simultaneamente, não existe número real que satisfaça o conjunto inteiro. Cada etapa finita funciona. O conjunto infinito completo, não.

```mermaid
flowchart LR
    A["x ≥ 0<br/>Há soluções"]
    B["x ≥ 1<br/>Há soluções"]
    C["x ≥ 2<br/>Há soluções"]
    D["...<br/>Toda etapa finita é satisfatível"]
    E["Todas as restrições<br/>x ≥ n, para cada n natural<br/>Insatisfatível nos reais"]
    A --> B --> C --> D
    D -. "Exigir o conjunto infinito" .-> E
```

Não é uma peculiaridade do software. Em um universo finito, se um conjunto de restrições é insatisfatível, algum subconjunto finito dele já é insatisfatível: basta escolher, para cada configuração, uma restrição que a exclua. No exemplo com os reais, isso não acontece. O universo infinito de configurações permite essa situação, mas não a torna inevitável. Mesmo duas restrições, como `x ≥ 1` e `x ≤ 0`, podem ser incompatíveis. Por isso, quando alguém diz que um sistema só aguenta tantas restrições, precisamos perguntar se está contando regras ou reduções efetivas e qual é o universo considerado.

## Quando a matemática encontra a arquitetura

Agora imagina um serviço que começou pequeno, executado numa única instância. Para economizar trabalho, as sessões dos usuários ficam na memória do processo. Nada de errado, necessariamente. Dado aquele contexto, pode ter sido uma escolha razoável. Só que o produto cresce. Surge um novo requisito: precisamos executar várias instâncias atendendo requisições dos mesmos usuários. A feature pode parecer simples numa descrição: "habilitar escalabilidade horizontal". Só colocar mais réplicas, certo? Bom, talvez não.

Se a sessão de um usuário está na memória da instância A, o que acontece quando a próxima requisição chega à instância B? Podemos manter afinidade de sessão, externalizar o estado ou redesenhar o comportamento. Cada alternativa traz custos, garantias e limitações diferentes. Percebe que o novo requisito não exige necessariamente abandonar todo o sistema? Mas ele obriga a revisitar premissas anteriores. A decisão sobre onde armazenar sessão não foi tomada no vácuo.

```mermaid
flowchart TD
    A["Premissa inicial<br/>Uma única instância"]
    B["Decisão<br/>Sessão na memória local"]
    C["Novo requisito<br/>Múltiplas instâncias"]
    D["Reavaliar a decisão<br/>Onde vive o estado da sessão?"]
    E["Alternativas<br/>Afinidade, estado externo ou redesign"]
    A --> B
    B --> D
    C --> D
    D --> E
```

Mas cuidado com a analogia. Na matemática, uma especificação pode ser insatisfatível porque nenhuma solução possível respeita todas as restrições. Na engenharia, uma arquitetura **já implementada** pode simplesmente não atender a um requisito novo, embora outra arquitetura consiga. São situações diferentes. O que podemos aproveitar da analogia é a ideia de representar características das arquiteturas possíveis por variáveis e traduzir requisitos e decisões que precisamos preservar em restrições. Por exemplo, o local de armazenamento das sessões pode ser uma variável, com valores como memória local ou armazenamento externo. Nesse modelo, acrescentar restrições, mantendo o universo de configurações fixo, pode reduzir o conjunto de soluções, não alterá-lo ou esvaziá-lo.

Nem todo trade-off produz uma contradição, mas, quando assumimos uma decisão arquitetural como condição que uma solução precisa respeitar, podemos representá-la por uma ou mais restrições. Uma restrição assim pode eliminar configurações ou ser redundante diante das restrições que já existem. Uma preferência por determinada tecnologia, sem a obrigação de mantê-la, por exemplo, não é uma restrição nesse sentido. E nem toda decisão é fácil de traduzir em uma condição formal. No nosso exemplo, manter as sessões em memória local evita a necessidade de um armazenamento externo de sessões, mas uma instância não tem acesso direto à memória da outra. Nada disso torna o conjunto de restrições automaticamente insatisfatível. A insatisfatibilidade aparece quando nenhuma configuração do universo satisfaz todas as restrições.

E existe outro detalhe: satisfatibilidade não nos diz quanto custa encontrar ou implementar a solução. O conjunto de restrições que representa os requisitos pode ser satisfatível e ainda assim exigir uma mudança economicamente absurda, ou uma busca computacional difícil. A lógica responde se existe solução **dentro do modelo**. Ela não entrega automaticamente uma estimativa de esforço, um diagrama de arquitetura ou um orçamento aprovado.

## O problema talvez não esteja na próxima feature

Voltemos ao serviço com sessões em memória. Se amanhã alguém pedir um endpoint para consultar uma informação já disponível, talvez baste uma rota, alguma validação e testes. Se pedir autenticação compartilhada entre instâncias, talvez estejamos diante de uma mudança bem menos inocente. A diferença não está necessariamente no tamanho do pedido ou no número de linhas de código. Está nas **decisões anteriores com as quais ele precisa conviver**.

Ao longo do tempo, sistemas vão incorporando escolhas que fazem sentido dentro de determinado contexto. E essas escolhas passam a influenciar outras. Uma decisão sobre armazenamento afeta processamento; uma decisão sobre processamento pode afetar consistência; uma decisão sobre consistência muda o que podemos prometer a quem consome a API. Não estou sugerindo que o conjunto de restrições de toda arquitetura envelhecida inevitavelmente se torne insatisfatível. Nem que exista uma fórmula mágica para medir a quantidade ideal de restrições.

A provocação é um pouco diferente: **quando acrescentamos uma funcionalidade, estamos apenas reduzindo o espaço de soluções ou precisamos rever as restrições que definiram esse espaço?** A primeira situação pode representar uma extensão relativamente simples. A segunda talvez explique por que algumas features aparentemente triviais acabam exigindo semanas de discussão, refatoração e decisões que ninguém lembrava ter tomado.

## E o que fazemos com todas essas decisões?

Ainda não tenho uma resposta fechada. Aliás, seria curioso começar um texto sobre satisfatibilidade inventando uma solução universal para um problema que mal delimitamos. Mas há uma pergunta que vale levar adiante: se decisões anteriores estabelecem restrições, **como identificar quando uma nova exigência torna necessário revisá-las?** Não basta contar quantas decisões foram registradas. Uma única restrição pode tornar o conjunto insatisfatível; milhares de restrições redundantes podem não mudar absolutamente nada.

Talvez o que devêssemos acompanhar não seja apenas o volume de decisões, mas as relações entre elas, as premissas que as sustentam e as possibilidades que deixam de existir conforme o software evolui. Isso já nos leva para outro problema, mais próximo da rotina de engenharia. Ele fica especialmente incômodo quando começamos a produzir especificações mais rápido do que conseguimos revisá-las.

Mas essa conversa fica para o próximo texto. Por enquanto, me interessa guardar uma distinção simples: **um conjunto de restrições com uma única solução ainda é satisfatível. Se não há solução, precisamos rever as restrições ou o universo de configurações para voltar a admitir alguma.** E talvez algumas das discussões mais caras em arquitetura comecem quando percebemos essa diferença tarde demais.

---

## Referências para continuar a conversa

- [Z3 Guide: Propositional Logic](https://microsoft.github.io/z3guide/docs/logic/propositional-logic/). Introdução à satisfatibilidade em lógica proposicional e às relações entre validade e satisfatibilidade.
- [Z3 Guide: Introduction](https://microsoft.github.io/z3guide/programming/Z3%20Python/Introduction/). Exemplos de como um *solver* verifica conjuntos de restrições.
- [Harvard CS50 AI: Constraint Satisfaction](https://cs50.harvard.edu/extension/ai/2020/fall/notes/3/). Notas de aula sobre variáveis, domínios e restrições, com exemplos práticos.

