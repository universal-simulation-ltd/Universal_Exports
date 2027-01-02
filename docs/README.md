# Universal Exports — docs

## What this repo is

Universal Exports is an open-source platform for **Export Agreements and trade
finance documents** — generate, sign, and manage export paperwork in the
browser. It can be used two ways: self-host it for free with your own
Supabase, or use UNI·SIM's hosted deployment.

- **Live:** [opensource.unisim.co.uk/exports](https://opensource.unisim.co.uk/exports)
  — served by path via the `opensource-portal` Worker, which proxies
  `/exports` to its Cloudflare Pages project.
- **Stack:** Vite + React + TypeScript, shadcn/ui (Radix primitives),
  Tailwind. Tests run under Vitest, with a Playwright config for end-to-end
  runs.
- **Persistence:** signed out (since 2026-11-10, no account needed to draft),
  projects, your details, contacts, catalogue and bank details are kept in
  this browser (`src/lib/guestStore.ts`; banks and catalogue in their own
  stores). Signed in, they are per-user Supabase rows keyed by user id (see
  the in-repo `supabase/` folder), and whatever the browser held moves into
  the account at the first sign-in. Only sending an agreement for signing
  online (counter-sign links), the QR's online copy and Hosted storage need
  the account.
- **Document PDFs:** the quote, invoice, delivery note and picking list print
  through `@unisim/doc`'s business renderer (the one Universal Invoices
  uses) with a proper line table built from the deal's products
  (`src/lib/businessPdf.ts`; the picking list as a `packing-list`, 0.18.0).
  The rest still print as label/value rows (`src/lib/documentPdf.ts`).
- **The deal's figures (2027-01-02):** `dealFigures` (`src/lib/lineItems.ts`) is
  the one place the products are added up: lines rounded to the currency's
  smallest unit, the order's discount shared over the tax rates, tax rounded
  once per rate, then shipping with no tax. Every screen, PDF, spreadsheet, the
  agreement and its XML read it. An amount typed on a document is never
  replaced; the agreement's checklist says when it differs. A section keeps how
  it was worked out (`calc: "2"`) when it is locked. One locked earlier has no
  mark and keeps the first way, so its PDF does not change until it is opened
  and accepted again.
- **Signatures:** includes a draw-to-sign flow with a mobile hand-off — the
  desktop signature pad can show a QR that opens a `/sign-mobile/<token>`
  route so the signature is drawn on a phone. The drafter's "You sign" block
  captures name, **role/title** (e.g. Director, CEO) and an optional **company
  stamp/seal** upload (`StampUpload.tsx`); both are carried into the signature
  block of the generated PDF (`lib/exportAgreementPdf.ts`) — role beneath the
  signer's name, stamp beside the signature.

Free and open source; the whole editor works without an account (sign-in is
asked for only when sending an agreement to the other side to sign online,
and for the online copies).

## Trade documents produced

Each project builds a full export-document set. Documents are section-driven:
the sidebar (`DocumentSidebar.tsx`) lists them and `MainContent.tsx` renders a
form per section, keyed by section id in `formData`/`allForms`. Required-field
status lives in `docRequiredFields` (sidebar); the demo project
(`lib/demoProject.ts`) seeds a fully-worked, locked example of every one.

- **Documents:** Estimate / Quote, Purchase Order, Invoice
- **Shipment:** Shipment Details, Picking List, Delivery Note,
  **Certificate of Origin (CoO)**, **Bill of Lading (BoL)**, Certificates
- **Payment:** Bank Details, Receipt, Credit Note, Letter of Credit
- **Product / customs:** Products, Country of Origin, Tariffs & Customs

The CoO and BoL forms follow the same locked-view + form + `renderSectionButtons`
pattern as the other sections and prefill from Your Details, the counterparty and
the Shipment section (ports, vessel, goods description, country of origin). This
brings the set in line with IncoDocs / Shipping Solutions.

## Buying in: the importer's side (2026-12-31)

A project's role decides who does what (`lib/docRoles.ts`): the seller is the
exporter and shipper, the buyer the importer and consignee, whichever of them
is using the app. Documents the other side sends (`isReceivedDoc`) are recorded
by reference, date and amount, and have no Download PDF, because they are not
yours to issue.

- **Tariffs** (`components/CustomsLookup.tsx`, `lib/tariff.ts`): asks the UK
  Trade Tariff for each code *with the country of origin*, because the lower
  rate and anti-dumping duties are only returned for a named origin. It opens
  as soon as there are products.
- **`preferentialDuty` in a saved rule means "the lower rate was chosen"**, not
  "there is one". The agreement charges it when it is set, and it needs proof
  of origin, so it is never set by itself.
- **A duty can be charged by weight** ("£85.00 / 100 kg"). `percentOf` returns
  null for those: never take the first number out of a duty.
- **Import VAT** is the measure with no additional code. The ones that carry a
  code are reliefs, and the service lists them in no fixed order.
- **Landed cost** (`lib/importCosts.ts`, `components/LandedCost.tsx`): duty on
  goods, freight and insurance; VAT on that plus the duty and UK costs. The
  GOV.UK pages it follows are linked in the file. HMRC's monthly rate is
  fetched for the current month and kept with the project once rules are
  applied. Only for goods coming into the UK.
  Under DDP the seller pays the duty, so it is left out. The agreement PDF
  works duty out on the goods alone, in the deal currency, so its figure can
  differ from this one.
- **Finding a code** (`components/CommodityFinder.tsx`): by words or first
  digits, declarable codes only. The tariff is searched in English.
- **Pasting a list** (`lib/productPaste.ts`): spreadsheet rows or a CSV file,
  headings in any app language.
- **Saving keeps what the form shows.** Fields shown ready filled in are
  written when the section is saved, locked, or saved from the unsaved changes
  question (`shownRef` in `Index.tsx`, set by `MainContent.tsx`).

## Generate Document and Attach Document (2026-12-31)

Both buttons sit under a document's form (quote, purchase order, invoice,
delivery note, receipt, credit note) and both said "coming soon" until now.

- **Generate Document** downloads the PDF of the open form as it stands,
  ready-filled values included, with no need to save and lock first. It is the
  file the locked view's Download PDF gives: `lib/sectionPdf.ts` is the one
  builder behind both (line items through `@unisim/doc` where the document has
  them, label and value rows otherwise). Built in the browser, so it works
  signed out. Only on documents you issue: a received one has no Generate.
- **Attach Document** (`components/DocAttachments.tsx`, `lib/attachments.ts`)
  is for signed-in people only (James, 2026-12-31): a file is too big for a
  guest's browser storage. A guest who presses it gets the SDK's sign-in
  dialog in place and no file picker. It is on received documents too (the
  supplier's invoice is the usual thing to attach), on the locked view, and
  behind the letter of credit's Upload LC Document.
- **Where the files go: the Hosted by UNI·SIM store, nothing new on the
  server.** `storeHostedFile` with product `exports`, as the agreement backups
  use, at
  `<org_id>/exports/attachments/<user_id>/<project_id>/<doc_id>/<object_id>-<name>`.
  So they count against the company's shared free files pool, need a company
  (a Universal ID with none is told so, with the set-up link), and any member
  of the same company could read one through the API, as with a backup.
  `isAttachmentPath` keeps them out of the Back up dialog's list. Do not give
  them a product code of their own: an unknown product gets one item (0199).
- **Limits:** 10 MB a file; PDF, JPG, PNG, WebP, and since 2027-01-01 Word
  (.docx) and Excel (.xlsx), checked by extension. The stored type comes from
  that list, never from `file.type`. Only those two Office types: no .doc or
  .xls and nothing macro-enabled (.docm, .xlsm). A Word or Excel file gets two
  more checks: the browser must not name it as another type (an empty type is
  fine, browsers often give none), and `attachmentContentFits` reads it on the
  device to see that it is a zip with no `vbaProject.bin` in it. The store has
  to take a type on both backends first: the bucket's list and
  `isAllowedHostedType` in the platform's hosted-files function, widened
  together in platform migration 0431 (applied, with the function and the
  Worker, 2027-01-01).
- **Downloads are always saved, never opened in a tab.** A blob URL of
  somebody else's file opened in a tab would run in this app's origin.
- The first attached file's name is written to the document's
  `attachedFileName`, which the sidebar already read for a received document.
- Deleting a project removes its attached files first (`removeProjectAttachments`).
- The certificate of origin's own attachment is older and unchanged: it still
  keeps the file inside the form, up to 5 MB.

## Spreadsheet out, print pack, quantity checks, certificates (2027-01-01)

Four additions for the people a deal's paperwork goes to next (a freight
forwarder, a customs agent, the border), all built in the browser, so they work
signed out. None of them adds a step for the other party: the single signed
agreement stays the one sign-off.

- **Spreadsheet out** (`lib/spreadsheetOut.ts`, rows from `lib/lineItems.ts`):
  Download CSV and Download Excel on Products and on the Picking List. English
  headings and plain numbers, like the PDFs. The CSV has a byte order mark and
  puts an apostrophe before text that starts `=`, `+`, `-` or `@`, because
  product names come from pasted lists and other people's documents. The .xlsx
  writer is the write half of Universal Invoices' `lib/xlsx.ts`, a second
  copy: keep the two in step. Every line gets a row; one whose product is gone
  reads "Unknown product".
- **Print pack** (`lib/printPack.ts`): on the Export Agreement page, one PDF of
  the documents you issue that have been started, in the sidebar's order
  (`PACK_ORDER`). Each is built as its own Download PDF builds it
  (`buildSectionPdf`) and the pages are joined with pdf-lib, loaded on the
  first pack. A document the other side sends is recorded by reference only,
  so it is not in the pack, and neither are attached files or the signed
  agreement. The certificate of origin's and the bill of lading's rows live in
  `cooPdfFields` / `bolPdfFields` in `MainContent.tsx`, shared by their locked
  views and the pack.
- **Quantity checks** (`quantityFindings` in `lib/lineItems.ts`): the quote,
  invoice, picking list and delivery note all print from the one product list,
  so their quantities cannot disagree and there is nothing to compare line by
  line. The agreement's checklist warns about the two things that can go
  wrong: a line whose product is no longer in the catalogue (it drops out of
  the totals and every PDF without a word), and a picking list left part
  ticked. `pickedItems` is keyed by the line's place, so ticks do not follow a
  line that is moved.
- **Certificates** (`lib/certificates.ts`, `components/ShipmentCertificates.tsx`):
  a section under Shipment Details for the certificates somebody else issues
  for this shipment (health, plant health, conformity, inspection, fumigation,
  dangerous goods, insurance, licence, other). Each has its number, issuer,
  date issued and valid-until date, and its file attached with the existing
  Attach (doc id `certificate-<id>`, so deleting the project removes the files,
  and removing a certificate removes its own). Kept in
  `forms["certificates"].items` as JSON. Recorded ones are listed in the
  agreement's Documents Provided, and the checklist warns when one has expired
  or runs out before the expected arrival. The certificate of origin keeps its
  own section. Certificates that belong to a product and not a shipment (CE and
  the like) are not here: they want a place outside any project.

## Hosted backups — and the `pending` path that broke every one of them

**Back up this agreement → "Hosted by UNI·SIM"** keeps the export-agreement PDF
in the private `hosted-uploads` bucket against the user's Universal ID for one
token, refunded on delete. `src/lib/hostedStore.ts` does the work;
`src/lib/hostedPaths.ts` owns the object names.

### ⚠️ `hosted_uploads` grants members SELECT and nothing else

Migration 0041 enables RLS on `public.hosted_uploads` and creates exactly two
policies: `hosted_uploads_member_read` (`for select`) and a platform-admin
`for all`. There is **no member UPDATE policy in 0041–0127**, on purpose — the
consume/refund RPCs are meant to be the only writers.

The store flow ignored that and was written in three steps:

1. `consumeHostedUpload({ storagePath: "pending" })` — reserve the token,
2. upload the bytes to `<org_id>/exports/<upload_id>-<slug>.pdf`,
3. `UPDATE hosted_uploads SET storage_path = <the real path>`.

**Step 3 matched zero rows on every account that isn't the platform admin**, and
PostgREST reports that as a perfectly ordinary success — no error, just `0`.
The call site never looked at the result. So the ledger kept saying `pending`
for every hosted agreement ever stored: the dialog listed the backup, and Open
asked storage for an object literally named `pending`, which does not exist and
never did — while the real file sat safely in the bucket the whole time.
`pending` also has no org-id first segment, so it fails the bucket's read policy
(`storage.foldername(name)[1]`) as well as being absent.

### What the fix does

* **Name the object before reserving the token.** `hostedExportPath(orgId,
  newObjectId(), fileName)` is computed first and passed to
  `consumeHostedUpload`, so the RPC's own insert records the truth and the
  update that RLS was blocking no longer exists.
* **Recover the rows already filed as `pending`.** The old path was fully
  determined by data still on the row — `<org_id>/exports/<id>-<safeName(file_name)>`
  — so `hostedExportPathCandidates()` rebuilds it and `openHostedExport` tries
  each candidate in turn. Existing broken backups open; nothing has to be
  migrated, re-uploaded or apologised for. ⚠️ **This is why `safeName` must
  never drift.** It is pinned by `npm run test:hosted-paths` (a standalone Node
  script — it needs no jsdom, so it stays out of the vitest suite).
* **Fail honestly when there really is nothing there.** Only then does
  `openHostedExport` throw `HostedObjectMissingError`, and `HostedStoreDialog`
  answers it against the row itself: which file, that the upload never finished,
  and one button to clear the entry and take the token back. A network or
  session failure is deliberately NOT reported that way.
* **Delete every candidate.** `deleteHostedExport` removes all of them, so
  refunding a legacy row cannot orphan its real object in the bucket.

The same landmine was fixed in Universal PDF (`ffae15b`), Images, QR and
Recorder — all five had copies of the identical three-step flow.

## Letter of credit date reminders

`src/lib/lcDates.ts` works them out from the dates typed into the project (the
two ICC sources are linked there). They are reminders, not advice. A new one
needs a source you have read.

## Starting from a Universal Invoices document

Both apps are served from `opensource.unisim.co.uk`, so Invoices leaves the
document in `localStorage` and opens `/exports/app`. The contract is at the top
of `src/lib/invoicesHandoff.ts`; nothing goes to a server. The lines bring
their own products, kept in the project (`forms["product-details"].ownProducts`)
rather than added to the catalogue.

## Colour scheme — Light / Dark / Match my device (2026-11-21)

**Tune this app** offers the colour scheme (the SDK draws the row because the
navbar gets `themeStore`). Light is the default and stays so until somebody
chooses; with no choice made here the app follows the account's Global
preference (`universal:color-scheme`).

* **Store:** `src/stores/themeStore.ts`, `createThemeStore('unisim-exports-theme')`.
  The key is every user's saved choice — never rename it.
* **No light flash:** `index.html` carries a pre-paint script that adds `.dark`
  before the bundle runs. It names the same key; `npm run test:theme` fails if
  the two drift (also run in CI).
* **Palette:** the `.dark` block in `src/index.css` maps the shadcn tokens onto
  the suite's dark theme tokens (ground `#0A0E16`, cards `#121A2A`, fills
  `#182236`, text `#E6EAF2` / `#9FB0C6`, accent `#FF9A1F` under ink, never
  white). Style new UI through those tokens, not raw colours. The signature pad,
  signature previews and QR codes stay white on purpose: dark ink and QR modules
  need a light ground.

## Language — the SDK's, since 2026-09-29

There is one language setting, and it is the suite's: **Tune this app**
(App preferences) and, once they appear, **Global preferences** in the profile
menu. `src/lib/i18n/index.tsx` reads `useLanguage()` from `@unisim/sdk`, so the
navbar, the SDK dialogs, the knowledge base and Exports' own strings always show
the same language, and a change re-renders all of them. With no choice made it
follows the browser, and English of any region is **English (GB)**.

* **Dictionaries:** `src/lib/i18n/<code>.ts` — `en` (the shape; British
  spelling, read by both English (GB) and English (US)), `fr`, `de`, `es`, `it`,
  `pt-BR`, `pt-PT`, `tr`. Each is typed `Messages`, so `tsc` fails on a missing
  or misspelt key, and `t()` only takes real keys. Lookups walk the SDK's
  `languageFallbacks` chain, ending in English. `pt-BR`, `pt-PT` and `tr` (and
  the five Certificate of Origin / Bill of Lading / Download PDF keys in the
  older four) were machine-translated — worth a native speaker's pass.
* **The drafter screens** (2026-10-04) — the landing page, sign-in, the whole
  editor (`MainContent.tsx`, products, the tariff lookup, the back-up dialog,
  the AI import panel) — keep their strings in `src/lib/i18n/drafter/<code>.ts`,
  spread into each main dictionary with one line, so `MessageKey` still covers
  every key. `useDrafterI18n()` (same folder) adds `tf` (fill `{slots}`), `tp`
  (`.one` / `.other` plural pairs via `Intl.PluralRules`), and on-screen
  amounts and dates in the app's language via `Intl`.
* **Deliberately English:** the generated PDFs (agreement, documents, QR
  sheet), so the labels handed to them stay English — `LockedSectionView`
  takes message keys and prints `translate("en", key)` into the PDF while the
  screen shows `t(key)`. Also left as they come: the default Certificate of
  Origin declaration (it is the document's own text), stored values such as
  "Freight Prepaid" (only the dropdown label is translated), names of official
  bodies and services (HMRC, UK Export Finance, Customs Declaration Service,
  UK Trade Tariff), and data from outside — the UK Trade Tariff's commodity and
  measure descriptions, Companies House statuses, Supabase/server error text.
* **What went:** the Language rows Exports put in the profile pill
  (`FileMenu.tsx`, deleted — they were the only `actions` left) and
  `showLanguageSelector={false}`, which had hidden Language from the SDK's
  dialogs because the SDK's value did not translate this app.

### ⚠️ The old `eboxy-lang` key, and Dutch

Before this, Exports kept its own language in localStorage `eboxy-lang`, written
only when somebody picked one. `src/lib/i18n/migrate.ts` runs once from
`main.tsx`, before the provider mounts:

* `en` → `en-gb`; `fr`/`de`/`es`/`it` → the same — written as **this app's
  override** (`universal:language:exports`), never the global
  `universal:language`. The old choice only ever applied to Exports, and every
  Universal App on `opensource.unisim.co.uk` shares that origin's localStorage,
  so writing the global value would re-language the neighbours too.
* **`nl` → no override.** The SDK has no Dutch, so neither dialog could show it.
  Those users follow the suite language — a global choice if one exists, else
  the browser, which for a Dutch browser means English (GB). The Dutch
  dictionary is in git history (`src/lib/i18n.tsx` before this change) for the
  day the SDK adds `nl`.
* An existing override wins; the legacy key is removed either way.

People who never picked (no `eboxy-lang`) used to get English whatever their
browser said; they now get their browser's language, or the global choice made
in another Universal App on the same origin — the suite behaviour.

## Counter-signing: audit trail and verify page

The other party signs at `/sign/<token>` (the token is the credential). Since
2026-10-04 every signing link keeps an audit trail (platform migration 0244):

- **What is recorded:** when the link was made and sent (emailed, copied or a
  mail draft opened), which stored PDF the other party opened and its SHA-256,
  when they opened and signed it, and the IP address, browser and country at
  those two moments only. Signing is refused if the sender generated a newer
  copy after the signer opened theirs: you sign what you were shown.
- **Why IP/browser, and who sees them:** they are the evidence an electronic
  signature's weight rests on (legitimate interests of both parties, UK GDPR
  Art 6(1)(f)). The sign page says so above the Submit button. They appear only
  to the two parties (the drafter's panel and the audit page of the signed copy)
  and never on the public verify page; they go when the project or account is
  deleted.
- **The signed copy:** the `exports-sign` Edge Function (universal-platform)
  builds it with pdf-lib: the original pages, the signature stamped into the
  other party's signing block (the agreement stores where that block is, as
  `counterpartyBox` in the view snapshot), and an appended audit page with a QR
  to `/verify/<audit id>`. The database computes and keeps its SHA-256. Both
  parties can download it.
- **Verify:** `/verify` and `/verify/<audit id>` are public. A dropped PDF is
  hashed in the browser (it is never uploaded) and matched against the signed
  copy, the agreement as signed, or any copy the sender generated.

## Sign together, live

In the They Sign panel, **Start a live session** puts the drafter and the other
party on one Supabase Realtime channel (`src/lib/together.ts`; broadcast and
presence only, nothing is stored). The drafter sees the same document, which
part of the page the other party is on, their name as they type it and their
signature stroke by stroke, and can point them at the document, their name or
their signature; the other party sees the sender's signature arrive and the
part they are pointed at. The other party is told the sender can see what they
type while the sender is present, and can stop sharing. The channel name is a
SHA-256 of the signing token, and everything received is validated before it is
shown. The submitted signature, with its audit trail, is still the only record.

## The agreement side by side, in the other party's language

The sign page shows the agreement's text (overview fields, product and document
names) beside a translation, with the agreement's own language labelled as the
binding one and the translation as for reference only. Two free sources, and
neither sends the agreement anywhere (`src/lib/translation.ts`):

- **The sender's translation.** In the They Sign panel the drafter attaches one
  translation to the link (platform migration 0245), typed by hand or
  pre-filled by their own browser's on-device translator and then checked.
- **The signer's device.** Where the browser has an on-device translator
  (Chrome's built-in Translator API), the signer can translate it there.
  Labelled as a machine translation.

Universal AI's in-browser models were considered and not used: a translation
model is a 100 MB+ download per language pair before the first word, too much
for someone opening a signing link on a phone, and a machine translation of a
contract still cannot be the binding text.

## Suite context

This repo is one part of the **Universal Simulation suite** (the open-source
Universal Apps family). For cross-repo context — how the `@unisim/sdk`, edge
routing, and the suite changelog wire together — see the suite docs repo:
[`universal-simulation-ltd/docs`](https://github.com/universal-simulation-ltd/docs)
(private; checked out at the umbrella root as `Docs_UNI_SIM/` for suite
contributors). Start with `ARCHITECTURE.md` (the cross-repo map).
