# MedHub-Anestesio

Banco de questões e materiais de estudo para **residência em anestesiologia (R1, R2 e R3)** e para as provas de **TEA** e **TSA**.

App independente dos outros produtos MedHub. O visual segue o padrão MedHub (Space Grotesk + Manrope, teal/navy), com identidade de anestesiologia: monitorização, capnografia e vias aéreas.

- Site: https://medhub-anestesio.vercel.app
- Código: https://github.com/scorcine/medhub-anestesio

## Stack

HTML / CSS / JS estático — deploy na Vercel, no mesmo molde do MedHub R1.

## Rodar local

```bash
npm start
```

Abre em `http://localhost:4174`.

## Estrutura

| Pasta / arquivo | Função |
|-----------------|--------|
| `index.html` | Landing |
| `app.html` | Área de estudo |
| `css/anestesio.css` | Design system |
| `js/app.js` | Shell da área de estudo |
| `js/questions.js` | Banco de questões |
| `js/materials.js` | Materiais |
| `data/curriculum.json` | Pontos do programa teórico: R1 1–19, R2 20–36, R3 37–54 |
| `data/questions.json` | Questões (vazio até o envio do conteúdo) |
| `data/materials.json` | Materiais (vazio até o envio do conteúdo) |
| `materiais/` | Uma pastinha por ponto, pronta para receber os arquivos |

## Conteúdo

O banco e os materiais entram quando os arquivos forem enviados. Cada ponto já tem pastinha em `materiais/r1`, `materiais/r2` e `materiais/r3`.

Em **Provas na íntegra**, abra uma prova e escolha **Modo treino** (sem cronômetro, com comentário após cada resposta) ou **Modo simulado** (duração em minutos definida pelo usuário, com gabarito só na entrega ou no fim do tempo). O simulado mantém a tentativa na mesma aba ao sair da prova ou recarregar a página. Os dois modos preservam a ordem e a numeração originais; questões marcadas para revisão não pontuam.

Ao voltar a um treino com respostas ou a um simulado salvo na aba, o app oferece continuar ou iniciar novamente. Reiniciar não apaga outros treinos nem o desempenho geral. A barra usa a última resposta pontuada de cada questão no navegador e exclui questões em branco e sem pontuação.

Para estudar um pacote local, use **Abrir ZIP de simulados** com `ME1.json`, `ME2.json`, `ME3.json`, `TEA.json` ou `TSA.json` e as figuras referenciadas. O ZIP fica no navegador, sem envio ao servidor. **Trocar ZIP de simulados** substitui o acervo local só depois de validar o novo arquivo.

Os simulados online do ME1 aparecem em **Provas na íntegra → ME1** sem importar arquivo. O site lê o catálogo revisado (v2) quando disponível e só baixa as partes da prova selecionada. Para validar um lote, use `node scripts/publicar-simulados-me1.cjs --check <arquivo.zip>`. A opção `--upload` exige o ambiente Vercel do acervo ME1 e envia os arquivos ao Blob, sem adicioná-los ao Git. O catálogo só fica disponível depois que todos os arquivos forem verificados. Respostas antigas de itens reformulados ou com gabarito corrigido não contam como tentativas da nova versão. O acesso pelo app está aberto temporariamente até a implementação do login.

O acervo **online** por ponto lê `me1-questoes.zip` e acrescenta os itens do Ponto 1 do lote revisado pelo ID. Os itens antigos sem resposta única continuam só para revisão; o lote de provas não fornece uma equivalência de IDs para eles. Para extrair um rascunho dos PDFs, execute `node scripts/extrair-me1.mjs <pasta-dos-pdfs> <pasta-privada-de-saída>` após `npm ci`. O rascunho não é publicado: conserva a numeração e a página de origem, sinaliza figuras para conferir e deixa o gabarito em branco. Um gabarito nulo só é aceito no app se a questão for explicitamente marcada como não pontuável.
