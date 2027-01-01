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

Em **Provas na íntegra → Abrir ZIP de simulados**, selecione um ZIP com `ME1.json`, `ME2.json`, `ME3.json`, `TEA.json` ou `TSA.json` e as figuras referenciadas. O app agrupa as questões por prova e mantém a numeração original. Exibe os comentários depois de responder; questões marcadas para revisão não pontuam. O ZIP fica no navegador, sem envio ao servidor. A opção **Trocar ZIP de simulados** substitui o acervo local só depois de validar o novo arquivo.

Os simulados online do ME1 aparecem em **Provas na íntegra → ME1** sem importar arquivo. O site baixa apenas o catálogo e, ao abrir um simulado, as partes daquela prova. Para validar um lote, use `node scripts/publicar-simulados-me1.cjs --check <arquivo.zip>`. A opção `--upload` exige o ambiente Vercel do acervo ME1 e envia os arquivos ao Blob, sem adicioná-los ao Git. O catálogo só fica disponível depois que todas as partes forem verificadas. O acesso pelo app está aberto temporariamente até a implementação do login.

O acervo **online** do ME1 lê `me1-questoes.zip` pelo endpoint do app. Esse pacote é separado dos simulados importados no navegador. Para extrair um rascunho dos PDFs, execute `node scripts/extrair-me1.mjs <pasta-dos-pdfs> <pasta-privada-de-saída>` após `npm ci`. O rascunho não é publicado: conserva a numeração e a página de origem, sinaliza figuras para conferir e deixa o gabarito em branco. Um gabarito nulo só é aceito no app se a questão for explicitamente marcada como não pontuável.
