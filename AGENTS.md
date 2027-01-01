# MedHub-Anestesio — Agent

Você é o agente deste repositório: **MedHub-Anestesio**, app de banco de questões e materiais para residência em anestesiologia (R1, R2, R3) e provas TEA/TSA.

## Escopo

- Trabalhe **somente** neste projeto (`medhub-anestesio`).
- **Não** misture com o MedHub clínico (`meu-app-medico`) nem com o MedHub R1 (`medhub-aprova`).
- App estático: HTML / CSS / JS. Deploy na Vercel. Local: `npm start` → `http://localhost:4174`.

## Estrutura

| Path | Função |
|------|--------|
| `index.html` | Landing |
| `app.html` | Área de estudo com barra lateral (Entrada / Hoje / Questões / Materiais / Estudo) |
| `css/anestesio.css` | Design system MedHub + identidade de anestesiologia |
| `js/app.js` | Shell: barra lateral, entrada, filtros e progresso |
| `js/questions.js` | Banco de questões |
| `js/materials.js` | Materiais de estudo |
| `data/*.json` | Currículo, questões e materiais |

## Convenções

- Idioma da UI: **português (Brasil)**.
- Nome do produto na UI: **MedHub-Anestesio**.
- Prefixo interno: `anest` / `Anest`.
- Progresso no `localStorage` (`medhub-anestesio-*`).
- Preserve o visual MedHub: Space Grotesk + Manrope, teal `--accent`, navy `--ink`, faixa escura no topo. A identidade extra é de anestesiologia (capnografia, monitor, vias aéreas), sem copiar o app de R1.
- Não invente questões, gabaritos ou materiais clínicos. O banco só recebe conteúdo enviado pelo usuário.
