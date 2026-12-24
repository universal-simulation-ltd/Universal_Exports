import { describe, expect, it } from "vitest";
import { de } from "./de";
import { es } from "./es";
import guidesDe from "@/knowledge/de";
import guidesEs from "@/knowledge/es";
import type { Article } from "@/knowledge/types";

// The free Universal Apps speak to people informally in German (du) and
// Spanish (tú): decided 2026-12-23. This fails when formal address (Sie, usted)
// comes back into the app's own strings or its guides.

const DE_FORMAL = /(?<!\p{L})(Sie|Ihr(?:e[mnrs]?)?|Ihnen)(?!\p{L})/gu;
/** What may stand between the start of a sentence and its first word. */
const DE_START = /(?:^|\n|[.!?:]\s+)[-\s\d.*„(>]*$/u;

/**
 * German: a capital Sie / Ihr / Ihnen inside a sentence is always the formal
 * "you". At the start of one it may be she, it, they or their: "Sie" with a
 * singular verb passes ("Sie zeigt ..."), everything else is reported and a
 * real "they" or "their" goes on the allow list.
 */
function formalGerman(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(DE_FORMAL)) {
    const after = text.slice(m.index + m[0].length);
    const starts = DE_START.test(text.slice(0, m.index));
    const verb = /^\s+(\p{L}+)/u.exec(after)?.[1] ?? "";
    if (starts && m[0] === "Sie" && verb && !/(?:en|ern|eln|sind|tun|beide|alle|selbst|bitte)$/u.test(verb)) continue;
    found.push((m[0] + after).slice(0, 60));
  }
  return found;
}

// The imperatives an app uses, in the usted form. Counted only where a clause
// starts, because in the middle of one they are ordinary subjunctives
// ("para que el remitente lo genere").
const ES_IMPERATIVE =
  "abra|active|actualice|agregue|añada|arrastre|busque|cambie|cierre|coloque|compare|comparta|complete|compruebe|confirme|conserve|consulte|copie|cree|deje|descargue|desmarque|dibuje|edite|elija|elimine|envíe|escanee|escriba|espere|exporte|firme|genere|guarde|haga|indique|ingrese|inicie|introduzca|marque|obtenga|pegue|pida|ponga|proporcione|pruebe|pulse|recargue|revise|seleccione|suba|suelte|tome|toque|use|utilice|vaya|vuelva|reduzca|convierta|combine|incluya|siga|mantenga|apunte|rellene|deslice|gire|mueva|quite|mire|recuerde|restaure|asegúrese|regístrese";
const ES_ENCLITIC =
  "ábra|añáda|bórre|cámbie|colóque|compárta|compruébe|confírme|conviérta|cópie|cuíde|descárgue|desmárque|díga|elíja|elimíne|envíe|escríba|fírme|guárde|hága|impórte|inténte|introdúzca|muéva|pída|pruébe|regenére|revíse|súba|úse";
const ES_YOURS =
  "cuenta|datos|dispositivo|navegador|ordenador|contraseña|empresa|proyectos?|cambios|archivos|PDF|Universal ID|firmas guardadas";
const ES_FORMAL = [
  /(?<!\p{L})usted(?:es)?(?!\p{L})/giu,
  new RegExp(`(?:^|[.,:;!?¡¿(]\\s*|\\*\\*|\\n[-\\s\\d.]*|(?<!\\p{L})(?:ahora|primero|después|luego|favor),?\\s+)(?:${ES_IMPERATIVE})(?!\\p{L})`, "giu"),
  new RegExp(`(?<!\\p{L})(?:${ES_ENCLITIC})(?:l[aeo]s?|me|nos|se)(?!\\p{L})`, "giu"),
  new RegExp(`(?<!\\p{L})sus? (?:${ES_YOURS})(?!\\p{L})`, "giu"),
  /(?:^|[.:;!?]\s+)(?:también )?puede \p{L}+[aei]r(?!\p{L})/giu,
  /¿(?:desea|necesita|quiere|tiene)(?!\p{L})/giu,
];

/**
 * Spanish: "usted", the usted imperatives, "su" with things that are the
 * reader's own, and the usual openings. A lone verb ("cuando guarda") looks
 * the same for he, she and usted, so those still need a reader's eye.
 */
function formalSpanish(text: string): string[] {
  return ES_FORMAL.flatMap((re) => [...text.matchAll(re)].map((m) => text.slice(m.index, m.index + 60).trim()));
}

/**
 * What the OTHER party reads: the email asking them to counter-sign, and the
 * pages its link opens. They are business contacts, so it is Sie and usted
 * (James, 2026-12-24). The signature pad and the phone page (pad.*,
 * mobileSign.*) are used by both sides, so those address nobody.
 */
const TO_OTHERS =
  /^(?:cs\.mail|sign\.|view\.|public\.|audit\.|verify\.|together\.(?:senderHere|signerNote|left$|pointedHere))/;
const BOTH_SIDES = /^(?:pad|mobileSign)\./;
const DE_INFORMAL = /(?<!\p{L})(?:du|dich|dir|dein(?:e[mnrs]?)?|euch|eure?[mnrs]?)(?!\p{L})/iu;
const ES_INFORMAL = /(?<!\p{L})(?:tú|tus?|te|ti|contigo|tienes|puedes|has|estás|quieres|necesitas|sigues)(?!\p{L})/iu;

/**
 * Formal-looking wording that is really about someone or something else: where
 * it is, and how the hit begins. Keep each entry to its own key or guide.
 */
const ALLOWED: Record<"de" | "es", [where: string, start: string][]> = {
  de: [
    // the other party while you sign together (die Partei: she, her)
    ["together.fName", "Ihren Namen"],
    ["together.fSignature", "Ihre Unterschrift"],
    ["together.theirName", "Ihr Name, während sie ihn eingibt"],
    ["together.theirSignature", "Ihre Unterschrift, während sie sie zeichnet"],
    // they: the details, the PDFs, the evidence just mentioned
    ["bank.cloudSyncOnHint", "Sie werden in deiner Universal ID gespeichert"],
    ["guide how-universal-exports-works", "Sie werden nicht zur Erstellung an einen anderen Ort"],
    ["guide your-data-and-privacy", "Sie werden nicht in deinem Konto gespeichert."],
    ["guide your-data-and-privacy", "Sie werden nur euch beiden gezeigt"],
  ],
  es: [
    // the other party's browser, in the list of signing evidence
    ["guide your-data-and-privacy", "su navegador, como el texto"],
    // "Oops!", not "go"
    ["notFound.title", "¡Vaya! Página no encontrada"],
  ],
};

type Entry = [where: string, text: string];
const strings = (messages: Record<string, string>): Entry[] =>
  Object.entries(messages).filter(([key]) => !TO_OTHERS.test(key));
const guides = (articles: Article[]): Entry[] =>
  articles.map((a) => [`guide ${a.id}`, [a.title, a.summary, a.group, a.body].join("\n")]);

const check = (lang: "de" | "es", entries: Entry[]): string[] =>
  entries.flatMap(([where, text]) =>
    (lang === "de" ? formalGerman(text) : formalSpanish(text))
      .filter((hit) => !ALLOWED[lang].some(([key, start]) => key === where && hit.startsWith(start)))
      .map((hit) => `${where}: ${hit}`),
  );

describe("the app says du and tú", () => {
  it("German strings and guides", () => {
    expect(check("de", [...strings(de), ...guides(guidesDe)])).toEqual([]);
  });

  it("Spanish strings and guides", () => {
    expect(check("es", [...strings(es), ...guides(guidesEs)])).toEqual([]);
  });

  it("what the other party reads is formal", () => {
    const informal = (messages: Record<string, string>, re: RegExp) =>
      Object.entries(messages).filter(([key, text]) => (TO_OTHERS.test(key) || BOTH_SIDES.test(key)) && re.test(text));
    expect(informal(de, DE_INFORMAL)).toEqual([]);
    expect(informal(es, ES_INFORMAL)).toEqual([]);
    expect(de["cs.mailOpen"]).toContain("Ihrem Telefon");
    expect(es["cs.mailOpen"]).toContain("su teléfono");
    expect(informal({ "sign.planted": "Bitte prüfe deine Angaben." }, DE_INFORMAL)).toHaveLength(1);
    expect(informal({ "sign.planted": "Comprueba tus datos." }, ES_INFORMAL)).toHaveLength(1);
  });

  it("catches formal address when it is planted", () => {
    for (const text of [
      "Wählen Sie links einen Abschnitt aus.",
      "Fertig. Sie können die Seite schließen.",
      "Ihre Daten",
      "Ihre Unterschrift",
      "Sie werden gebeten zu unterschreiben.",
      "Fertig. Sie beide erhalten eine Kopie.",
      "Kopie in Ihrem Konto",
      "Wir senden es Ihnen.",
    ]) {
      expect(check("de", [["planted", text]]), text).not.toEqual([]);
    }
    for (const text of [
      "Seleccione una sección.",
      "No se pudo guardar: inténtelo de nuevo.",
      "Por favor, cree un proyecto",
      "Sus datos",
      "Guardado en su cuenta.",
      "Lo que usted añade",
      "Para continuar, seleccione una sección.",
      "Puede cerrar esta página.",
      "¿Desea guardar?",
    ]) {
      expect(check("es", [["planted", text]]), text).not.toEqual([]);
    }
  });

  it("lets she, they and informal wording through", () => {
    for (const text of ["Wähle links einen Abschnitt aus.", "Sie zeigt das Dokument.", "Wenn sie unterschreibt, ist ihr Name da."]) {
      expect(check("de", [["fine", text]]), text).toEqual([]);
    }
    for (const text of ["Elige una sección.", "Pide al remitente que lo genere.", "Falta su firma.", "Ábrelo y muévelas."]) {
      expect(check("es", [["fine", text]]), text).toEqual([]);
    }
  });
});
