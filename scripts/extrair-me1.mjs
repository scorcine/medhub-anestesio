import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

const [source, destination] = process.argv.slice(2);
if (!source || !destination) {
  throw Error("Uso: node scripts/extrair-me1.mjs <pasta P1 a P19> <pasta privada de saída>");
}
const output = resolve(destination);
const workspace = resolve(import.meta.dirname, "..");
const fromWorkspace = relative(workspace, output);
if (!fromWorkspace || (!isAbsolute(fromWorkspace) && !fromWorkspace.startsWith(`..${sep}`) && fromWorkspace !== "..")) {
  throw Error("Guarde o banco extraído fora do repositório público.");
}

const questionStart = /^Quest[aã]o\s+(\d{1,3})(?:\s*[:–-])?(?:\s+(.*))?$/i;
const optionStart = /^([A-E])\s*[).]\s*(.*)$/;
const keyStart = /^(?:gabarito(?:\s+(?:oficial|comentado))?|respostas)\s*:?$/i;
const imageOps = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);

function pageLines(items) {
  const lines = [];
  let text = "", y;
  for (const item of items) {
    if (!("str" in item)) continue;
    const nextY = item.transform[5];
    if (text && Math.abs(nextY - y) > 2.5) {
      lines.push(text.trim().normalize("NFC"));
      text = "";
    }
    text += item.str;
    y = nextY;
    if (item.hasEOL) {
      lines.push(text.trim().normalize("NFC"));
      text = "";
    }
  }
  if (text) lines.push(text.trim().normalize("NFC"));
  return lines.filter(Boolean);
}

function splitQuestion(lines) {
  const markers = lines.flatMap((line, index) => {
    const match = optionStart.exec(line);
    return match ? [{ index, id: match[1], text: match[2] }] : [];
  });
  const start = markers.findLastIndex(marker => marker.id === "A");
  const options = start < 0 ? [] : markers.slice(start);
  if (options.length < 2 || options.some(({ id }, index) => id !== String.fromCharCode(65 + index))) {
    return { enunciado: lines.join("\n"), alternativas: [], revisarFormato: true };
  }
  const enunciado = lines.slice(0, options[0].index).join("\n");
  const alternativas = options.map(({ index, id, text }, i) => ({
    id, texto: [text, ...lines.slice(index + 1, options[i + 1]?.index ?? lines.length)].filter(Boolean).join(" ")
  }));
  return { enunciado, alternativas, revisarFormato: !enunciado || alternativas.some(option => !option.texto) };
}

const questoes = [], report = [];
for (let point = 1; point <= 19; point++) {
  const filename = `P${point}.pdf`;
  const bytes = await readFile(join(source, filename));
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const pdf = await task.promise;
  const numbered = [], imagePages = new Set(), keyPages = [];
  let current, pastQuestions = false, pages = pdf.numPages;
  try {
    for (let number = 1; number <= pages; number++) {
      const page = await pdf.getPage(number);
      const [text, ops] = await Promise.all([page.getTextContent(), page.getOperatorList()]);
      if (ops.fnArray.some(op => imageOps.has(op))) imagePages.add(number);
      for (const line of pageLines(text.items)) {
        if (keyStart.test(line)) {
          keyPages.push(number);
          pastQuestions = true;
          continue;
        }
        if (pastQuestions) continue;
        const match = questionStart.exec(line);
        if (match) {
          current = { number: Number(match[1]), lines: match[2] ? [match[2]] : [], pages: new Set([number]) };
          numbered.push(current);
        } else if (current) {
          current.lines.push(line);
          current.pages.add(number);
        }
      }
      page.cleanup();
    }
  } finally { await task.destroy(); }
  const occurrences = new Map();
  const extracted = numbered.map(({ number, lines, pages: questionPages }, i) => {
    const { enunciado, alternativas, revisarFormato } = splitQuestion(lines);
    const occurrence = (occurrences.get(number) || 0) + 1;
    occurrences.set(number, occurrence);
    return {
      id: `me1-p${point}-q${number}${occurrence > 1 ? `-${occurrence}` : ""}`, nivel: "ME1", ponto: point,
      enunciado, alternativas, gabarito: null, comentario_geral: null, habilitada_para_simulado: false,
      origem: { arquivo_pdf: filename, numero_questao: number, pagina_pdf: [...questionPages][0], paginas_pdf: [...questionPages] },
      revisao: {
        formato: revisarFormato || occurrence > 1 || (i > 0 && number <= numbered[i - 1].number),
        imagem: [...questionPages].filter(page => imagePages.has(page)),
        referencia_a_figura: /\b(?:figura|imagem|gr[aá]fico)\b/i.test([enunciado, ...alternativas.map(a => a.texto)].join(" ")),
        gabarito: true
      }
    };
  });
  questoes.push(...extracted);
  report.push({
    arquivo: filename, paginas: pages, questoes: extracted.length,
    revisarFormato: extracted.filter(q => q.revisao.formato).length,
    conferirFigura: extracted.filter(q => q.revisao.imagem.length || q.revisao.referencia_a_figura).length,
    paginasComGabarito: keyPages
  });
}
await mkdir(output, { recursive: true });
await writeFile(join(output, "ME1-rascunho.json"), JSON.stringify({ questoes }, null, 2));
await writeFile(join(output, "relatorio.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ total: questoes.length, arquivos: report }, null, 2));
