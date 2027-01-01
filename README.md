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

Para estudar PDFs do ME1 sem armazená-los no Vercel, abra **Questões → Acervo neste navegador**, selecione **Questões do ME1 / R1 (P1 a P19)** e escolha **Vincular arquivos do computador** ou **Importar arquivos de estudo**. Selecione os PDFs `P1.pdf` a `P19.pdf`: eles aparecem em **Questões por tema (PDF)**, no ponto correspondente. O vínculo usa o arquivo original ao abrir; a importação guarda uma cópia no navegador. Nenhuma das opções envia os PDFs ao servidor.

O acervo **online** do ME1 lê o banco privado `me1-questoes.zip`, com `ME1.json` e as figuras referenciadas pelas questões. Para extrair um rascunho dos PDFs, execute `node scripts/extrair-me1.mjs <pasta-dos-pdfs> <pasta-privada-de-saída>` após `npm ci`. O rascunho não é publicado: conserva a numeração e a página de origem, sinaliza figuras para conferir e deixa o gabarito em branco. O arquivo `ME1.json` entregue ao app deve conter o gabarito de cada questão incluída.
