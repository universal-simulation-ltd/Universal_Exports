import type { Article } from './types'

const articles: Article[] = [
  {
    id: 'what-is-an-export-agreement',
    title: "Was ist eine Exportvereinbarung?",
    summary: "Die schriftliche Vereinbarung zwischen einem Verkäufer und einem Käufer in verschiedenen Ländern.",
    group: "Grundlagen",
    body: `Eine Exportvereinbarung ist die schriftliche Aufzeichnung eines Verkaufs über eine Grenze hinweg. Sie legt fest, wer verkauft, wer kauft, was verkauft wird, was es kostet, wie und wann es versandt wird und wie der Käufer bezahlt.

Alltägliche Verkäufe brauchen selten etwas so Förmliches. Internationale in der Regel schon, denn es kann mehr schiefgehen: Die Ware legt einen weiten Weg zurück, durchläuft den Zoll, kann mehrmals den Besitzer wechseln und wird oft bezahlt, bevor der Käufer sie gesehen hat. Eine klare Vereinbarung bedeutet, dass beide Seiten und jeder, der das Geschäft später prüfen muss, genau sehen können, was zugesagt wurde.

## Was eine gute Vereinbarung abdeckt

- **Die Parteien** — die eingetragenen Namen, Anschriften und Kennnummern von Verkäufer und Käufer, etwa eine Handelsregisternummer, eine Umsatzsteuer-Identifikationsnummer oder eine EORI-Nummer.
- **Die Ware** — was sie ist, wie viel, der Stückpreis und der Gesamtbetrag.
- **Die Lieferung** — wo die Ware abgeht, wohin sie geht und welche Incoterms-Regel gilt, damit alle wissen, wer jede Etappe der Reise bezahlt und dafür verantwortlich ist.
- **Die Zahlung** — die Währung, der Betrag, die Fälligkeit und die Zahlungsweise, zum Beispiel per Banküberweisung oder Akkreditiv.
- **Die Unterschriften** — beide Parteien unterschreiben, um zu zeigen, dass sie die Bedingungen annehmen.

## Wo die anderen Dokumente hingehören

Die Vereinbarung ist das Zentrum einer Reihe von Dokumenten. Angebote und Bestellungen führen zu ihr hin; Rechnungen, Packlisten, Ursprungszeugnisse und Konnossemente setzen sie um. Universal Exports hält sie alle in einem Projekt zusammen, sodass dieselben Angaben von einem Dokument ins nächste übernommen werden, statt erneut eingetippt zu werden.

## Ein Hinweis zur Vorsicht

Universal Exports hilft dir, klare und einheitliche Unterlagen zu erstellen. Es handelt sich nicht um Rechtsberatung. Bei Geschäften mit hohem Wert, ungewöhnlichen Waren oder unbekannten Märkten lohnt es sich, die Bedingungen von einer qualifizierten Person prüfen zu lassen.`,
  },
  {
    id: 'export-documents-explained',
    title: "Die Exportdokumente erklärt",
    summary: "Wofür jedes Dokument in einem Projekt da ist, verständlich erklärt.",
    group: "Grundlagen",
    body: `Ein Export bringt in der Regel einen kleinen Stapel Papierkram mit sich. Jedes Dokument beantwortet eine andere Frage für eine andere Stelle: den Käufer, die Bank, den Frachtführer oder den Zoll. Hier siehst du, wofür jedes Dokument in Universal Exports da ist.

## Vor dem Verkauf

- **Kostenvoranschlag oder Angebot** — was der Verkäufer zu liefern anbietet und zu welchem Preis. Es ist noch keine Verpflichtung.
- **Bestellung** — die förmliche Kaufanfrage des Käufers, die sich meist auf das Angebot bezieht.

## Verkauf und Zahlung

- **Rechnung** — die Zahlungsaufforderung des Verkäufers. Bei Exporten teilt sie dem Zoll außerdem mit, um welche Ware es sich handelt und welchen Wert sie hat, daher müssen Beschreibungen und Werte genau sein.
- **Bankverbindung** — wohin die Zahlung gehen soll.
- **Akkreditiv** — die Zusage der Bank des Käufers, den Verkäufer zu bezahlen, sobald die richtigen Dokumente vorgelegt werden. Es schützt beide Seiten: Der Verkäufer weiß, dass eine Bank hinter der Zahlung steht, und der Käufer weiß, dass das Geld nur gegen Nachweis des Versands freigegeben wird.
- **Quittung** — bestätigt, dass die Zahlung eingegangen ist.
- **Gutschrift** — verringert oder storniert einen bereits in Rechnung gestellten Betrag, zum Beispiel nach einer Rücksendung oder einem Preisfehler.

## Die Ware ans Ziel bringen

- **Versanddetails** — Häfen, Schiff, Termine und die Incoterms-Regel für die Reise.
- **Kommissionierliste** — sagt dem Lager, was für die Bestellung zusammengestellt werden muss.
- **Lieferschein** — reist mit der Ware, damit der Empfänger prüfen kann, ob alles angekommen ist.
- **Ursprungszeugnis** — gibt an, in welchem Land die Ware hergestellt wurde. Der Zoll entscheidet damit, welche Zollsätze und Handelsabkommen gelten.
- **Konnossement** — wird vom Frachtführer für Seefracht ausgestellt. Es dient als Empfangsbestätigung für die Ware, als Nachweis des Frachtvertrags und in vielen Fällen als Traditionspapier: Wer das Original besitzt, kann die Ladung beanspruchen.

## Produkte und Zoll

- **Produkte** — die Ware selbst, mit ihren Warennummern, Preisen und Umsatzsteuer.
- **Zolltarife und Zoll** — die Zölle und sonstigen Maßnahmen, die für jedes Produkt gelten.

Da alle Dokumente eines Projekts auf denselben Angaben beruhen, wird eine Korrektur an einer Stelle von den anderen übernommen. Das verringert die Unstimmigkeiten, die Sendungen häufig aufhalten.`,
  },
  {
    id: 'commodity-codes-and-tariffs',
    title: "Warennummern, Zolltarife und Incoterms",
    summary: "Die Codes und Regeln, die Zoll und Frachtführer verwenden, und wie die App sie nachschlägt.",
    group: "Grundlagen",
    body: `## Warennummern

Fast alles, was international gehandelt wird, ist nach dem Harmonisierten System eingereiht, einem Nummerierungssystem, das von der Weltzollorganisation gepflegt und von Zollbehörden weltweit verwendet wird. Die ersten sechs Stellen sind international einheitlich. Einzelne Länder fügen weitere Stellen für mehr Detail hinzu; das Vereinigte Königreich verwendet längere Codes, die auf denselben ersten sechs Stellen aufbauen.

Die Nummer ist wichtig, weil sie bestimmt, welche Zölle, Steuern, Lizenzen und Beschränkungen gelten. Zwei ähnlich aussehende Produkte können unter verschiedene Nummern fallen und an der Grenze sehr unterschiedlich behandelt werden, daher lohnt es sich, sie richtig zu wählen.

## Zolltarife

Ein Zoll ist eine Abgabe, die bei der Einfuhr von Waren erhoben wird. Der Satz hängt von der Warennummer ab, von der Herkunft der Ware und davon, ob ein Handelsabkommen zwischen den beiden Ländern einen niedrigeren Satz vorsieht. Zusätzlich können Einfuhrumsatzsteuer und weitere Maßnahmen anfallen.

## Wie die App sie nachschlägt

Wenn du für ein Produkt eine Warennummer eingibst, fragt die Zolltarifprüfung beim UK Trade Tariff Service, der öffentlichen Zolltarifdatenbank der britischen Regierung, die Zollsätze, die Umsatzsteuer und weitere Maßnahmen für diese Nummer ab. Dein Browser kontaktiert den Dienst direkt und sendet nur die Nummer und das Ursprungsland der Ware, nicht den Rest deines Projekts. Da es sich um den britischen Zolltarif handelt, ist die Prüfung nur aussagekräftig, wenn eine der Handelsparteien im Vereinigten Königreich ansässig ist.

Betrachte das Ergebnis als hilfreichen Ausgangspunkt, nicht als verbindliche Entscheidung. Wenn du dir bei einer Einreihung unsicher bist, prüfe sie vor dem Versand beim offiziellen Dienst oder mit einer Zollberatung.

## Incoterms

Incoterms sind eine Reihe standardisierter Handelsregeln, die von der Internationalen Handelskammer herausgegeben werden. Jede Regel ist ein kurzer Code wie EXW, FOB, CIF oder DDP, der festlegt, wer Transport, Versicherung und Zollabfertigung organisiert und bezahlt und an welchem Punkt das Risiko vom Verkäufer auf den Käufer übergeht. Wenn du die Regel und den Ort, auf den sie sich bezieht, in den Versanddetails angibst, vermeidest du später lange Diskussionen darüber, wer was hätte bezahlen sollen.`,
  },
  {
    id: 'how-universal-exports-works',
    title: "So funktioniert Universal Exports",
    summary: "Wo deine Dokumente erstellt werden, wo Projekte gespeichert sind und welche Dateien du mitnehmen kannst.",
    group: "So funktioniert es",
    body: `Universal Exports ist eine Web-App, die aus einem einzigen Projekt einen vollständigen Satz Exportdokumente erstellt. Du gibst die Angaben einmal ein, und jedes Dokument verwendet sie wieder.

## Projekte

Ein Projekt enthält alles zu einem Geschäft: deine Angaben, die andere Partei, Produkte, Versand, Zahlung und jeden Dokumentabschnitt. Für Projekte brauchst du kein Konto: Ohne Anmeldung werden sie in diesem Browser gespeichert. Meldest du dich an, werden sie stattdessen in deinem Konto gespeichert, sodass du sie auf einem anderen Computer weiterführen kannst; was du in diesem Browser entworfen hast, zieht bei der ersten Anmeldung dorthin um. Für beides brauchst du keine Unternehmensnummer. Exportvereinbarungen sind jedoch für einen britischen Importeur oder Exporteur, daher trägst du vor dem Generieren deine Companies-House-Nummer in deine Daten ein; die App schlägt sie nach, damit du bestätigen kannst, dass das Unternehmen deines ist.

Wenn du einen Abschnitt fertiggestellt hast, kannst du ihn sperren. Ein gesperrter Abschnitt wird als fertiges Dokument angezeigt, und die Seitenleiste zeigt, in welchen Abschnitten noch Pflichtangaben fehlen.

## Wo die Dokumente erstellt werden

Die PDFs, einschließlich der Exportvereinbarung und jedes einzelnen Dokuments, werden von deinem Browser auf deinem eigenen Computer erzeugt. Sie werden nicht zur Erstellung an einen anderen Ort gesendet.

## Dateien, die du mitnehmen kannst

- **PDFs** der Exportvereinbarung und jedes Dokuments, vor und nach der Unterzeichnung.
- **Deal XML** — die Angaben der Vereinbarung als strukturierte Datei, die andere Handels- oder Zollsoftware lesen kann.
- **Auf dem Computer speichern** — das gesamte bearbeitbare Projekt als Sicherungsdatei. Du kannst sie später wieder öffnen, um weiterzuarbeiten und die Dokumente neu zu erstellen. Deine Unterschrift ist darin nicht enthalten; sie befindet sich nur im unterschriebenen PDF.
- **Kartonetiketten** — ein druckbarer Bogen mit QR-Etiketten zum Aufkleben auf jeden Karton, wenn du der Vereinbarung den QR-Code hinzufügst. Was diese Codes öffnen, erfährst du im Artikel zum Datenschutz.

## Gehostet von UNI SIM

Wenn du lieber eine Kopie der fertigen Vereinbarung online aufbewahren möchtest, kannst du das PDF bei UNI·SIM unter deiner Universal ID speichern. Vereinbarungen online zu speichern ist mit einer Universal ID kostenlos. Kostenlose Konten haben ein großzügiges Limit; solltest du es einmal erreichen, lösche eine Vereinbarung, die du nicht mehr brauchst. Wenn du mehr brauchst, sag es uns unter unisim.co.uk/support.

## Demoprojekt

Das Beispielprojekt zeigt einen vollständig ausgearbeiteten Satz Dokumente. Es existiert nur in der App und wird nie in einem Konto gespeichert, sodass du es frei erkunden kannst.`,
  },
  {
    id: 'signing-and-counter-signing',
    title: "Unterschreiben und Gegenzeichnen",
    summary: "Wie du unterschreibst, wie die andere Partei unterschreibt und wie die Übergabe ans Telefon vertraulich bleibt.",
    group: "So funktioniert es",
    body: `Eine Exportvereinbarung wird zweimal unterschrieben: einmal von dir und einmal von der anderen Partei. Universal Exports übernimmt beides.

## Deine Unterschrift

Du kannst deine Unterschrift mit der Maus oder dem Finger zeichnen, ein Bild davon hochladen oder das Unterschreiben an dein Telefon übergeben. Du kannst außerdem deine Funktion, etwa Geschäftsführer, und optional einen Firmenstempel hinzufügen. Sobald du bestätigst, erstellt die App eine unterschriebene Kopie der Vereinbarung mit deinem Namen, deiner Funktion, deinem Stempel und deiner Unterschrift im Unterschriftenblock.

## Auf dem Telefon unterschreiben

Mit der Maus zu zeichnen ist umständlich, daher kann die App auf einem Computer stattdessen einen QR-Code anzeigen.

1. Scanne den Code mit deinem Telefon. Der Computer zeigt an, dass das Telefon verbunden ist.
2. Gib auf dem Telefon die sechsstellige PIN ein, die auf dem Computerbildschirm angezeigt wird.
3. Zeichne deine Unterschrift auf dem Telefon und sende sie ab.
4. Der Computer prüft die PIN und fügt die Unterschrift nur dann in die Vereinbarung ein, wenn sie übereinstimmt.

Die Unterschrift gelangt als einmalige Live-Nachricht von einem Gerät zum anderen. Sie wird unterwegs nicht in einer Datenbank gespeichert. Die PIN sorgt dafür, dass jemand, der nur den QR-Code gesehen hat, nicht seine eigene Unterschrift in deine Vereinbarung einschleusen kann.

## Die Unterschrift der anderen Partei

Im Bereich für die Gegenzeichnung erstellst du einen Unterschriftslink für das Projekt. Du kannst ihn als QR-Code anzeigen, kopieren oder per E-Mail senden. Wenn deine E-Mail-Adresse bestätigt ist, kann die App die Anfrage für dich senden, mit deiner Adresse als Antwortadresse; andernfalls öffnet sie einen Entwurf in deinem eigenen E-Mail-Programm.

Die andere Partei öffnet den Link, muss das Dokument öffnen, bevor das Unterschriftenfeld freigeschaltet wird, und gibt dann ihren Namen ein und unterschreibt. Das Datum wird automatisch eingetragen. Jeder Link kann nur einmal zum Unterschreiben verwendet werden. Dein Bereich prüft alle paar Sekunden, ob die Unterschrift vorliegt, und zeigt den Namen der unterzeichnenden Person und den Zeitpunkt der Unterschrift an, sobald sie eingeht. Das Dokument, das sie öffnet, ist das neueste Vereinbarungs-PDF, das du für das Projekt erstellt oder unterschrieben hast; solange du keines erstellt hast, bleibt das Unterschriftenfeld gesperrt.

## Was eine elektronische Unterschrift ist und was nicht

Eine auf diese Weise erfasste gezeichnete Unterschrift belegt, dass eine namentlich genannte Person zu einem bestimmten Zeitpunkt unterschrieben hat. Sie ist keine zertifikatsbasierte digitale Signatur. Für die meisten kaufmännischen Unterlagen genügt das, aber manche Banken, Behörden oder Verträge haben eigene Regeln; prüfe das daher, wenn du unsicher bist.`,
  },
  {
    id: 'your-data-and-privacy',
    title: "Was gespeichert wird und wer es sehen kann",
    summary: "Was in deinem Konto gespeichert wird, was in deinem Browser bleibt und was ein Link oder QR-Code öffnet.",
    group: "Datenschutz und Sicherheit",
    body: `Universal Exports ist keine App, die nur auf dem Gerät arbeitet. Handelsunterlagen müssen die andere Seite des Geschäfts erreichen, daher wird ein Teil davon online gespeichert. Hier steht genau, was, und wer darauf zugreifen kann.

## In deinem Konto gespeichert

- Deine Projekte, einschließlich der Angaben jedes Dokuments.
- Die Daten deines Unternehmens, deine gespeicherten Kontakte und dein Produktkatalog.
- Deine Bankdaten, nur wenn du unter Bankdaten **Bankdaten in meinem Konto speichern** ankreuzt. Das Kästchen ist zunächst nicht angekreuzt; es ist bereits angekreuzt, wenn du Bankdaten in deinem Konto gespeichert hattest, bevor es diese Wahl gab. Entferne das Häkchen, um sie nur auf diesem Gerät zu behalten, und lösche die dort gespeicherte Kopie mit **Aus meinem Konto entfernen**.

Diese Daten werden in der Datenbank von UNI·SIM unter deiner Universal ID gespeichert. Die Datenbank erlaubt nur deinem angemeldeten Konto, sie zu lesen oder zu ändern. Alles wird über verschlüsselte Verbindungen übertragen, aber nicht Ende-zu-Ende-verschlüsselt: Die Daten werden aufbewahrt, damit der Dienst sie dir zurückgeben kann, und nicht mit einem Schlüssel verschlossen, den nur du besitzt.

Ohne Anmeldung bleibt alles in dieser Liste stattdessen in diesem Browser auf diesem Computer, und nichts wird an UNI·SIM gesendet. Bei der ersten Anmeldung hier zieht es in dein Konto um.

## Nur in deinem Browser gespeichert

Dein Logo, deine Sprachwahl, der zuletzt gewählte Kontakt und, sofern du sie nicht in deinem Konto speicherst, deine Bankdaten werden von diesem Browser auf diesem Computer gespeichert. Sie werden nicht in deinem Konto gespeichert.

Was du eingegeben, aber nicht gespeichert hast, wird ebenfalls in diesem Browser kopiert, damit es dir wieder angeboten werden kann, wenn die Seite geschlossen wird. Die Kopie wird gelöscht, wenn du die Arbeit speicherst oder verwirfst, wenn du dich abmeldest oder nach 30 Tagen.

## Vereinbarungen, die du erstellst

Das PDF einer Vereinbarung wird in deinem Browser erstellt und bleibt dort, solange du es nicht teilst. Eine Kopie (das PDF und die Angaben darin) wird nur in zwei Fällen online gespeichert:

- **Du kreuzt QR-Code hinzufügen, der eine Online-Kopie öffnet an,** bevor du erstellst oder unterschreibst. Das Kästchen ist zunächst nicht angekreuzt.
- **Du erstellst einen Link zur Gegenzeichnung,** denn die andere Partei muss die Vereinbarung öffnen können. Dann wird die Kopie auf deinem Bildschirm gespeichert. Solange der Link auf eine Unterschrift wartet, wird auch jede neue Version gespeichert, die du erstellst oder unterschreibst, damit die andere Partei immer die neueste öffnet.

## Links und QR-Codes

- **Der QR-Code auf einer Vereinbarung und auf den Kartonetiketten** ist nur vorhanden, wenn du QR-Code hinzufügen angekreuzt hast. Er öffnet eine schreibgeschützte Online-Kopie dieser Vereinbarung, einschließlich des PDFs. Jeder, der den Link hat oder den Code scannen kann, kann sie ansehen; eine Anmeldung ist nicht nötig. Das ist beabsichtigt, damit ein Käufer oder ein Zollbeamter die Unterlagen prüfen kann, bedeutet aber auch, dass du diese Codes nur mit Personen teilen solltest, die das Geschäft sehen sollen. Der Link ist ein langer Zufallscode, der nicht erraten werden kann. Die Online-Kopie kann nur erstellt werden, wenn du angemeldet bist; ohne sie wird die Vereinbarung ohne QR-Code erstellt und die Kartonetiketten werden als Vorschau gekennzeichnet.
- **Ein Link zur Gegenzeichnung** erlaubt jedem, der ihn besitzt, die Anfrage zu öffnen und einmal zu unterschreiben und danach nachzusehen, wer unterschrieben hat. Sende ihn nur an die Person, die unterschreiben soll. Er öffnet außerdem das neueste Vereinbarungs-PDF des Projekts. Wenn du ein Projekt löschst, werden seine Online-Kopien und Links zur Gegenzeichnung mitgelöscht, sodass seine QR-Codes und Unterschriftslinks nicht mehr funktionieren.
- **Die Übergabe der Unterschrift ans Telefon** wird überhaupt nicht gespeichert; siehe den Artikel zum Unterschreiben.

## Nachweise der Unterschrift

Wenn die andere Partei die Vereinbarung über einen Link zur Gegenzeichnung öffnet, und noch einmal, wenn sie unterschreibt, speichert der Server von UNI·SIM:

- die Uhrzeit;
- ihre IP-Adresse;
- ihren Browser, als den User-Agent-Text, den er sendet (Browser, Betriebssystem und deren Versionen);
- ihr Land, das Cloudflare aus der IP-Adresse ermittelt. Es wird kein genauer Standort gespeichert, und der Standort des Geräts wird nie abgefragt.

Außerdem speichert er den SHA-256-Fingerabdruck des geöffneten Dokuments und der unterschriebenen Kopie. Das sind die Nachweise, auf denen eine elektronische Unterschrift beruht, und die andere Partei wird vor dem Unterschreiben darauf hingewiesen. Sie werden nur euch beiden gezeigt: in deinem Bereich zur Gegenzeichnung, jedem, der den Unterschriftslink besitzt, und auf der Prüfseite, die der unterschriebenen Kopie beigefügt wird. Auf der öffentlichen Seite zum Prüfen einer unterschriebenen Kopie erscheinen sie nie. Wenn du dein eigenes Exemplar unterschreibst, wird nichts dergleichen gespeichert.

Nachweise der Unterschrift und die unterschriebene Kopie werden 7 Jahre nach der Unterschrift aufbewahrt und dann gelöscht. Wenn du das Projekt oder dein Konto löschst, werden sie früher gelöscht.

## Dienste, mit denen die App kommuniziert

- **UK Trade Tariff Service**: wenn du eine Warennummer nachschlägst, werden die Nummer und das Ursprungsland dorthin gesendet. Wenn du nach einer Nummer suchst, werden auch deine Suchbegriffe gesendet.
- **Companies-House-Abfrage** — wenn du deine Unternehmensnummer in deinen Daten nachschlägst, wird sie über den Server von UNI·SIM geprüft.
- **E-Mail** — wenn du die App eine Unterschriftsanfrage senden lässt, werden die Adresse des Empfängers, sein Name und der Unterschriftslink an den E-Mail-Anbieter von UNI·SIM übermittelt, um sie zuzustellen.

## Gehostete Sicherungen

Wenn du eine Vereinbarung mit „Gehostet von UNI SIM“ speicherst, wird das PDF in einem privaten Speicher aufbewahrt, der mit deiner Universal ID verknüpft ist. Durch das Löschen wird die Datei entfernt.`,
  },
]

export default articles
