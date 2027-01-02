import { useState, useCallback, useRef, useMemo, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import DocumentSidebar from "@/components/DocumentSidebar";
import { sidebarItemLabel } from "@/lib/sidebarLabels";
import { BottomSheet, useLeaveWarning, useUnfinishedWork } from "@unisim/sdk";
import { ChevronUp, Menu } from "lucide-react";
import MainContent from "@/components/MainContent";
import UnsavedChangesDialog from "@/components/UnsavedChangesDialog";
import UnfinishedWorkBanner from "@/components/UnfinishedWorkBanner";
import { ProjectData, loadProjects, saveProject, createProjectId } from "@/lib/projectStore";
import { calcMark } from "@/lib/lineItems";
import { projectSavedSince, unsavedSections, type ProjectDraft } from "@/lib/unsavedWork";
import { DEMO_PROJECT, DEMO_YOUR_DETAILS, DEMO_OTHER_PARTY } from "@/lib/demoProject";
import { toast } from "sonner";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { useIsMobile } from "@/hooks/use-mobile";
import { loadYourDetails, saveYourDetails, type CompanyDetails } from "@/lib/contactStore";
import type { CatalogueProduct } from "@/lib/productCatalogueStore";
import { receivedDocRecorded } from "@/lib/docRoles";
import { projectFromHandoff, takeHandoff } from "@/lib/invoicesHandoff";
import { useAuth } from "@/contexts/AuthContext";

const NO_PROJECTS: ProjectData[] = [];

const Index = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [projectId, setProjectId] = useState<string>("");
  const [projectName, setProjectName] = useState("");
  const [role, setRole] = useState<"buyer" | "seller" | "">("");
  const [started, setStarted] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<string | null>(null);
  const [showSavedList, setShowSavedList] = useState(false);
  const [loadCounter, setLoadCounter] = useState(0);
  // On a phone the menu is a sheet from the foot of the screen, and it starts
  // shut: the editor comes first, the menu bar under it (`PhoneMenuBar`).
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 768);
  const [accepted, setAccepted] = useState(false);

  // All form data keyed by section: { transaction: { drawer: "..." }, invoice: { ... } }
  const [forms, setForms] = useState<Record<string, Record<string, string>>>({});
  // Snapshot of saved state to detect changes
  const [savedForms, setSavedForms] = useState<Record<string, Record<string, string>>>({});
  // The sections the saved copy has locked: what cancelling an edit goes back to
  const [savedLocks, setSavedLocks] = useState<Set<string>>(new Set());
  // Track sections that have been explicitly saved (even if empty)
  const [savedSections, setSavedSections] = useState<Set<string>>(new Set());
  // Track sections that have been accepted & locked
  const [lockedSections, setLockedSections] = useState<Set<string>>(new Set());
  // Track sections currently being re-edited (were locked, then unlocked)
  const [editingSections, setEditingSections] = useState<Set<string>>(new Set());
  // Track if eboxy has been generated
  const [eboxyGenerated, setEboxyGenerated] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [demoParties, setDemoParties] = useState<{ yourDetails: CompanyDetails; otherParty: CompanyDetails } | null>(null);
  const [demoExpand, setDemoExpand] = useState(false);
  // Whether the demo's "AI import" has been run (PDFs uploaded & extracted)
  const [demoImported, setDemoImported] = useState(false);
  // Saved projects list (loaded async)
  const [loadedProjects, setLoadedProjects] = useState<ProjectData[]>([]);

  // Unsaved changes dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const pendingAction = useRef<() => void>(() => {});
  // True when the question is about the whole project, not just the open section
  const pendingLeavesProject = useRef(false);

  const { t } = useI18n();
  const isMobile = useIsMobile();

  // On mobile, collapse the menu after a selection so the content takes over the screen
  const closeMenuOnMobile = useCallback(() => {
    if (isMobile) setSidebarOpen(false);
  }, [isMobile]);
  // A window narrowed to a phone's width shuts the menu rather than opening
  // its sheet over the editor.
  useEffect(() => {
    if (isMobile) setSidebarOpen(false);
  }, [isMobile]);

  // Saved projects: this browser's signed out, the account's signed in —
  // read again when that changes (a sign-in from Tune this app moves this
  // browser's deals into the account; lib/guestStore.ts).
  const { user, loading: authLoading } = useAuth();
  // Whose projects those are. An anonymous session is nobody, as in the stores.
  const ownerId = user && user.is_anonymous !== true ? user.id : null;
  const [projectsOf, setProjectsOf] = useState<string | null | undefined>(undefined);
  const projectsKnown = projectsOf === ownerId;
  const savedProjects = projectsKnown ? loadedProjects : NO_PROJECTS;
  const [failedLoads, setFailedLoads] = useState(0);
  const owner = useRef(ownerId);
  owner.current = ownerId;
  const lastLoad = useRef(0);
  // A list that could not be read changes nothing: it is not an empty one.
  const refreshSavedProjects = useCallback(async () => {
    const load = ++lastLoad.current;
    const wanted = owner.current;
    const projects = await loadProjects(wanted).catch(() => null);
    if (load !== lastLoad.current) return;
    if (!projects) {
      setFailedLoads((n) => n + 1);
      return;
    }
    setLoadedProjects(projects);
    setProjectsOf(wanted);
    setFailedLoads(0);
  }, []);
  useEffect(() => {
    void refreshSavedProjects();
  }, [ownerId, refreshSavedProjects]);
  // Until they have been read once, try again: after 3 seconds, then less often.
  useEffect(() => {
    if (projectsKnown || !failedLoads) return;
    const timer = setTimeout(() => void refreshSavedProjects(), Math.min(3000 * failedLoads, 30_000));
    return () => clearTimeout(timer);
  }, [projectsKnown, failedLoads, refreshSavedProjects]);

  // Handle navigation state from the landing page (preset project name or demo load)
  useEffect(() => {
    const state = location.state as { projectName?: string; loadDemo?: boolean } | null;
    if (!state) return;
    if (state.loadDemo) {
      handleLoadDemo();
    } else if (state.projectName) {
      setProjectName(state.projectName);
      setResetKey((k) => k + 1);
    }
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentFormData = selectedDoc ? (forms[selectedDoc] || {}) : {};

  // The whole editable project, assembled for the "Save to desktop" backup in
  // the agreement's Back-up dialog (mirrors the ProjectData built on Save).
  const currentProject: ProjectData = useMemo(
    () => ({
      id: projectId,
      name: projectName,
      createdAt: new Date().toISOString(),
      role,
      forms,
      lockedSections: Array.from(lockedSections),
      savedSections: Array.from(savedSections),
      eboxyGenerated,
    }),
    [projectId, projectName, role, forms, lockedSections, savedSections, eboxyGenerated],
  );

  // Every section, not only the open one: Your details and Contacts open
  // without asking, and leave typing behind them.
  const unsaved = useMemo(
    // The other party typed during setup is not a project yet: nothing to keep.
    () => unsavedSections(forms, savedForms).filter((id) => projectId || id !== "other-party"),
    [forms, savedForms, projectId],
  );
  const hasUnsavedChanges = unsaved.length > 0;

  useLeaveWarning(hasUnsavedChanges);

  // A copy of unsaved typing on this device, offered after a crash or a closed
  // tab. Signing out clears it (contexts/AuthContext.tsx).
  const found = useUnfinishedWork<ProjectDraft>({
    app: "exports",
    unsaved: hasUnsavedChanges,
    version: currentProject,
    snapshot: () => ({
      project: currentProject,
      section: selectedDoc && unsaved.includes(selectedDoc) ? selectedDoc : unsaved[0] ?? null,
    }),
    savedSince: (value, at) => projectSavedSince(savedProjects, value, at),
    owner: ownerId,
    // Typing is copied even while the saved projects can't be read; an older
    // copy is only offered below, once they have been.
    ready: !authLoading && (projectsKnown || hasUnsavedChanges),
  });
  const draft = found && projectsKnown && !projectSavedSince(savedProjects, found.value, found.savedAt) ? found : null;

  const openProjectId = useRef(projectId);
  openProjectId.current = projectId;

  // Stores the whole project, then marks `sections` saved (and `lock` locked).
  // Nothing is marked, or its unsaved copy dropped, until it really is stored.
  // What a section's form shows ready filled in and nobody typed (MainContent
  // knows): saving keeps it with the rest of the section.
  const shownRef = useRef<(sectionId: string) => Record<string, string>>(() => ({}));

  const store = useCallback(async (sections: string[], message: MessageKey, lock?: string): Promise<boolean> => {
    const shown = sections.map((id) => [id, shownRef.current(id)] as const);
    // A locked section keeps the way its figures were worked out (lib/lineItems.ts).
    const mark = lock ? calcMark(lock, currentProject.forms, (id) => currentProject.lockedSections.includes(id)) : {};
    const withShown = (forms: ProjectData["forms"]) => {
      const all = shown.reduce((all, [id, values]) => {
        const added = Object.entries(values).filter(([key, value]) => value && !all[id]?.[key]);
        return added.length ? { ...all, [id]: { ...all[id], ...Object.fromEntries(added) } } : all;
      }, forms);
      return lock && Object.keys(mark).length ? { ...all, [lock]: { ...all[lock], ...mark } } : all;
    };
    const project: ProjectData = {
      ...currentProject,
      forms: withShown(currentProject.forms),
      lockedSections: Array.from(new Set([...currentProject.lockedSections, ...(lock ? [lock] : [])])),
      savedSections: Array.from(new Set([...currentProject.savedSections, ...sections])),
    };
    if (!(await saveProject(project).catch(() => false))) {
      toast.error(t("toast.saveFailed"));
      return false;
    }
    void refreshSavedProjects();
    if (openProjectId.current === project.id) {
      setForms(withShown);
      setSavedForms(project.forms);
      setSavedLocks(new Set(project.lockedSections));
      setSavedSections((prev) => new Set([...prev, ...sections]));
      if (lock) {
        setLockedSections((prev) => new Set(prev).add(lock));
        setEditingSections((prev) => {
          const next = new Set(prev);
          next.delete(lock);
          return next;
        });
      }
    }
    toast.success(t(message));
    return true;
  }, [currentProject, refreshSavedProjects, t]);

  const handleSave = useCallback(() => {
    if (selectedDoc) void store([selectedDoc], "toast.saved");
  }, [selectedDoc, store]);

  const tryNavigate = useCallback((action: () => void, leavesProject = false) => {
    if (leavesProject ? hasUnsavedChanges : selectedDoc && unsaved.includes(selectedDoc)) {
      pendingAction.current = action;
      pendingLeavesProject.current = leavesProject;
      // On a phone the question would open under the menu's sheet: shut it.
      closeMenuOnMobile();
      setDialogOpen(true);
    } else {
      action();
    }
  }, [hasUnsavedChanges, unsaved, selectedDoc, closeMenuOnMobile]);

  // On the import page you can't move on until the documents are uploaded —
  // we want the user to confirm the total deal price and import first.
  const importNotDone = selectedDoc === "ai-import" && !!demoParties && !demoImported;

  const handleSelectDoc = useCallback((id: string) => {
    if (importNotDone && id !== "ai-import") {
      toast.info(t("index.confirmFirst"));
      return;
    }
    // Address book items are always accessible
    if (id === "your-details" || id === "contacts") {
      setSelectedDoc(id);
      setShowSavedList(false);
      closeMenuOnMobile();
      return;
    }
    tryNavigate(() => {
      setSelectedDoc(id);
      setShowSavedList(false);
      closeMenuOnMobile();
    });
  }, [tryNavigate, closeMenuOnMobile, importNotDone, t]);

  const handleNewProject = useCallback(() => {
    if (importNotDone) {
      toast.info(t("index.confirmFirst"));
      return;
    }
    tryNavigate(() => {
      setSelectedDoc("new-project");
      setShowSavedList(false);
      closeMenuOnMobile();
    }, true);
  }, [tryNavigate, closeMenuOnMobile, importNotDone, t]);

  const handleConfirmNewProject = useCallback(() => {
    setProjectId("");
    setProjectName("");
    setRole("");
    setStarted(false);
    setAccepted(false);
    setSelectedDoc(null);
    setForms({});
    setSavedForms({});
    setSavedLocks(new Set());
    setSavedSections(new Set());
    setLockedSections(new Set());
    setEditingSections(new Set());
    setEboxyGenerated(false);
    setShowSavedList(false);
    setDemoParties(null);
    setDemoExpand(false);
    setDemoImported(false);
    setResetKey((k) => k + 1);
  }, []);

  const handleLockSection = useCallback((sectionId: string) => {
    void store([sectionId], "lock.accepted", sectionId);
  }, [store]);

  const handleUnlockSection = useCallback((sectionId: string) => {
    setLockedSections((prev) => {
      const next = new Set(prev);
      next.delete(sectionId);
      return next;
    });
    setEditingSections((prev) => new Set(prev).add(sectionId));
    if (eboxyGenerated) {
      toast.warning(t("lock.invalidateWarning"));
      setEboxyGenerated(false);
    }
  }, [eboxyGenerated, t]);

  // A locked document from the other side, whose files were added to or removed.
  // The change to the files is already stored, so what the project says about
  // them is stored with it (and nothing else that is being typed). With its last
  // file gone and no number and date, the document is no longer recorded: it
  // opens again, unlocked.
  const handleReceivedFilesChange = useCallback((sectionId: string, names: string[]) => {
    const withName = (all: ProjectData["forms"]) => ({ ...all, [sectionId]: { ...all[sectionId], attachedFileName: names[0] ?? "" } });
    const unlock = !receivedDocRecorded(withName(forms)[sectionId]);
    const without = (locks: Set<string>) => (unlock ? new Set([...locks].filter((id) => id !== sectionId)) : locks);
    setForms(withName);
    setSavedForms(withName);
    setSavedLocks(without);
    setLockedSections(without);
    const stored = savedProjects.find((p) => p.id === projectId);
    if (!stored) return;
    void saveProject({ ...stored, forms: withName(savedForms), lockedSections: [...without(savedLocks)] })
      .catch(() => false)
      .then((ok) => (ok ? refreshSavedProjects() : void toast.error(t("toast.saveFailed"))));
  }, [forms, savedForms, savedLocks, savedProjects, projectId, refreshSavedProjects, t]);

  const handleCancelEdit = useCallback((sectionId: string) => {
    setForms((prev) => ({ ...prev, [sectionId]: { ...(savedForms[sectionId] || {}) } }));
    if (savedLocks.has(sectionId)) setLockedSections((prev) => new Set(prev).add(sectionId));
    setEditingSections((prev) => {
      const next = new Set(prev);
      next.delete(sectionId);
      return next;
    });
  }, [savedForms, savedLocks]);

  const handleLoadProjects = useCallback(() => {
    tryNavigate(() => {
      void refreshSavedProjects();
      setSelectedDoc(null);
      setShowSavedList(true);
      closeMenuOnMobile();
    }, true);
  }, [tryNavigate, refreshSavedProjects, closeMenuOnMobile]);

  const handleLoadProject = useCallback((project: ProjectData) => {
    setProjectId(project.id);
    setProjectName(project.name);
    setRole((project.role as "buyer" | "seller" | "") ?? "");
    setForms(project.forms);
    setSavedForms(project.forms);
    setSavedLocks(new Set(project.lockedSections ?? []));
    setLockedSections(new Set(project.lockedSections ?? []));
    setSavedSections(new Set(project.savedSections ?? []));
    setEboxyGenerated(project.eboxyGenerated ?? false);
    setStarted(true);
    setAccepted(true);
    setSelectedDoc(null);
    setShowSavedList(false);
    setLoadCounter((c) => c + 1);
  }, []);

  const handleRestoreDraft = useCallback(async () => {
    const found = await draft?.restore();
    if (!found) return;
    const { project, section } = found;
    const stored = savedProjects.find((p) => p.id === project.id);
    handleLoadProject(project);
    // Only what is really stored counts as saved.
    setSavedForms(stored?.forms ?? {});
    setSavedLocks(new Set(stored?.lockedSections ?? []));
    // A section unlocked to be edited keeps its way back to locked.
    setEditingSections(new Set((stored?.lockedSections ?? []).filter((id) => !project.lockedSections.includes(id))));
    const isDemo = project.id === DEMO_PROJECT.id;
    setDemoParties(isDemo ? { yourDetails: DEMO_YOUR_DETAILS as CompanyDetails, otherParty: DEMO_OTHER_PARTY as CompanyDetails } : null);
    setDemoImported(isDemo);
    setSelectedDoc(section);
    closeMenuOnMobile();
  }, [draft, savedProjects, handleLoadProject, closeMenuOnMobile]);

  // A document sent over from Universal Invoices (lib/invoicesHandoff.ts)
  // becomes a new project, saved at once. Taken once, after we know who is here.
  useEffect(() => {
    if (authLoading) return;
    const sent = takeHandoff();
    if (!sent) return;
    if (sent === "unreadable") { toast.error(t("invoices.failed")); return; }
    if (sent.accountId !== ownerId) { toast.error(t("invoices.otherAccount")); return; }
    void (async () => {
      const id = createProjectId();
      const { name, forms: brought, otherParty, issuer } = projectFromHandoff(sent.document, id);
      const project: ProjectData = {
        id,
        name,
        createdAt: new Date().toISOString(),
        role: "seller",
        forms: { ...brought, "other-party": { ...otherParty } as Record<string, string> },
        lockedSections: [],
        savedSections: [],
        eboxyGenerated: false,
      };
      // Your details are only filled where there are none: never overwritten.
      try {
        if (issuer.registeredName && !(await loadYourDetails()).registeredName.trim()) await saveYourDetails(issuer);
      } catch { /* the deal still comes in */ }
      const stored = await saveProject(project).catch(() => false);
      handleLoadProject(project);
      // The editor read your details before they were filled in: mount it again.
      setResetKey((k) => k + 1);
      if (!stored) {
        setSavedForms({});
        toast.error(t("toast.saveFailed"));
        return;
      }
      void refreshSavedProjects();
      toast.success(t("invoices.done").replace("{number}", sent.document.number || name));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when auth is known
  }, [authLoading]);

  // Step 1 — load the demo "shell": parties & catalogue are ready, but no documents
  // have been imported yet. The user clicks "Upload PDFs" on the Universal Exports AI
  // screen to run the (simulated) extraction, which fills every section.
  const handleLoadDemo = useCallback(() => {
    setResetKey((k) => k + 1);
    setProjectId(DEMO_PROJECT.id);
    setProjectName(DEMO_PROJECT.name);
    setRole(DEMO_PROJECT.role as "buyer" | "seller" | "");
    const demoForms = { "other-party": { ...DEMO_OTHER_PARTY } };
    setForms(demoForms);
    setSavedForms(demoForms);
    setSavedLocks(new Set());
    setLockedSections(new Set());
    setSavedSections(new Set());
    setEboxyGenerated(false);
    setEditingSections(new Set());
    setStarted(true);
    setAccepted(true);
    setShowSavedList(false);
    setSelectedDoc("ai-import");
    setDemoParties({ yourDetails: DEMO_YOUR_DETAILS as CompanyDetails, otherParty: DEMO_OTHER_PARTY as CompanyDetails });
    setDemoExpand(false);
    setDemoImported(false);
    setLoadCounter((c) => c + 1);
    toast.success(t("index.exampleReady"));
  }, [t]);

  // Step 2 — simulated AI extraction: fill every section from the demo documents.
  const handleRunDemoImport = useCallback(() => {
    const demoForms = { ...DEMO_PROJECT.forms, "other-party": { ...DEMO_OTHER_PARTY } };
    setForms(demoForms);
    setSavedForms(demoForms);
    setSavedLocks(new Set(DEMO_PROJECT.lockedSections));
    setLockedSections(new Set(DEMO_PROJECT.lockedSections));
    setSavedSections(new Set(DEMO_PROJECT.savedSections));
    setEboxyGenerated(DEMO_PROJECT.eboxyGenerated);
    setEditingSections(new Set());
    setDemoExpand(true);
    setDemoImported(true);
    setLoadCounter((c) => c + 1);
    toast.success(t("index.imported"));
  }, [t]);

  const handleFieldChange = useCallback((field: string, value: string) => {
    if (!selectedDoc) return;
    setForms((prev) => ({
      ...prev,
      [selectedDoc]: { ...(prev[selectedDoc] || {}), [field]: value },
    }));
  }, [selectedDoc]);

  const handleStart = useCallback(() => {
    const id = createProjectId();
    setProjectId(id);
    setStarted(true);
    setSelectedDoc("project-overview");
    setLoadCounter((c) => c + 1);
  }, []);

  const handleBackToSetup = useCallback(() => {
    setStarted(false);
    setAccepted(false);
    setSelectedDoc(null);
  }, []);

  const handleAccept = useCallback(() => {
    setAccepted(true);
    setSelectedDoc(null);
    handleLockSection("project-overview");
  }, [handleLockSection]);

  // Kept in the project's forms, so it is saved, restored and backed up with it.
  const handlePartyChange = useCallback((details: CompanyDetails) => {
    setForms((prev) => ({ ...prev, "other-party": { ...details } as Record<string, string> }));
  }, []);

  // A commodity code chosen on the customs screen, for a product the project carries itself.
  const handleOwnProductsChange = useCallback((products: CatalogueProduct[]) => {
    setForms((prev) => ({ ...prev, "product-details": { ...prev["product-details"], ownProducts: JSON.stringify(products) } }));
  }, []);

  // Check if any basic project data exists (transaction/shipment)
  const hasBasicData = useMemo(() => {
    const hasData = (key: string) => {
      const data = forms[key] || {};
      return Object.values(data).some((v) => v && v.trim() !== "");
    };
    return hasData("transaction") || hasData("shipment") || savedSections.has("transaction") || savedSections.has("shipment");
  }, [forms, savedSections]);

  // Check if product details have been filled in
  const hasProductData = useMemo(() => {
    const data = forms["product-details"] || {};
    return Object.values(data).some((v) => v && v.trim() !== "") || savedSections.has("product-details");
  }, [forms, savedSections]);

  // Check if any document has been filled out
  const documentKeys = ["estimate-quote", "purchase-order", "invoice", "picking-list", "delivery-note"];
  const hasAnyDocFilled = useMemo(() => {
    return documentKeys.some((key) => {
      const data = forms[key] || {};
      return Object.values(data).some((v) => v && v.trim() !== "") || savedSections.has(key);
    });
  }, [forms, savedSections]);

  // Docs that require invoice or PO to have content first
  const lockedDocs = ["picking-list", "delivery-note", "credit-note", "receipt", "letter-of-credit"];
  const hasDocsCreated = useMemo(() => {
    const inv = forms["invoice"] || {};
    const po = forms["purchase-order"] || {};
    const hasInvoice = Object.values(inv).some((v) => v && v.trim() !== "") || savedSections.has("invoice");
    const hasPO = Object.values(po).some((v) => v && v.trim() !== "") || savedSections.has("purchase-order");
    return hasInvoice || hasPO;
  }, [forms, savedSections]);

  // Progressive unlock: build disabled list
  const disabledDocs = useMemo(() => {
    const disabled: string[] = [];
    if (!hasBasicData) {
      disabled.push("product-details", "coo");
    }
    if (!hasProductData) {
      disabled.push("estimate-quote", "purchase-order", "invoice", "picking-list", "delivery-note", "certificate-of-origin", "bill-of-lading", "certificates", "shipment", "customs");
    }
    if (!hasDocsCreated) {
      disabled.push(...lockedDocs);
    }
    if (!hasAnyDocFilled) {
      disabled.push("eboxy");
    }
    return [...new Set(disabled)];
  }, [hasBasicData, hasProductData, hasDocsCreated, hasAnyDocFilled]);

  // Why each disabled item is waiting, shown under it in the sidebar (2026-11-10
  // redesign: documents showed greyed out with no reason given).
  const disabledReasons = useMemo(() => {
    const why: Record<string, string> = {};
    for (const id of disabledDocs) {
      if (!hasBasicData && (id === "product-details" || id === "coo")) why[id] = t("sidebar.needsTransaction");
      else if (!hasProductData && ["estimate-quote", "purchase-order", "invoice", "picking-list", "delivery-note", "certificate-of-origin", "bill-of-lading", "certificates", "shipment", "customs"].includes(id)) why[id] = t("sidebar.needsProducts");
      else if (!hasDocsCreated && lockedDocs.includes(id)) why[id] = t("sidebar.needsInvoiceOrPo");
      else if (!hasAnyDocFilled && id === "eboxy") why[id] = t("sidebar.needsDocument");
    }
    return why;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lockedDocs is a constant list
  }, [disabledDocs, hasBasicData, hasProductData, hasDocsCreated, hasAnyDocFilled, t]);

  // Compute which project detail sections have data — only show pulsing for unblocked items
  const incompleteSections = useMemo(() => {
    const check = (key: string) => {
      const data = forms[key] || {};
      return !Object.values(data).some((v) => v && v.trim() !== "");
    };
    const result: string[] = [];
    if (check("transaction")) result.push("transaction");
    if (check("shipment")) result.push("shipment");
    if (hasBasicData && check("product-details")) result.push("product-details");
    return result;
  }, [forms, hasBasicData]);

  return (
    // The workspace sits in the middle of the screen at the navbar's width
    // (max-w-7xl, md:px-6 — the same as CONTAINER), so its edges line up with
    // the logo and the profile button; full height, the sidebar on its left
    // edge. On a phone it fills the screen (James, 2026-11-10).
    <div className="h-full w-full max-w-7xl mx-auto flex flex-col bg-background md:px-6 md:py-4">
      {draft && (
        <UnfinishedWorkBanner
          name={draft.value.project.name}
          savedAt={draft.savedAt}
          onRestore={() => void handleRestoreDraft()}
          onDiscard={draft.dismiss}
        />
      )}
      <div className="flex w-full flex-1 min-h-0 bg-card overflow-hidden relative md:rounded-lg md:border md:border-border md:shadow-xs">
        {/* Wider screens: the sidebar on the workspace's left edge, folding
            to a rail. A phone: the same list in a sheet from the foot of the
            screen, opened from the menu bar at the bottom (owner rule
            2026-11-19, BRANDING.md → "On a phone, navigation sits at the
            bottom"), so the editor keeps the whole width. */}
        {!isMobile && (
        <DocumentSidebar
          key={`${projectId}-${loadCounter}`}
          selected={showSavedList ? "saved-projects" : selectedDoc}
          onSelect={handleSelectDoc}
          disabled={!started || !accepted}
          disabledDocs={disabledDocs}
          incompleteSections={started ? incompleteSections : []}
          projectStarted={started}
          accepted={accepted}
          hasDocsCreated={hasDocsCreated}
          hasProductData={hasProductData}
          hasAnyDocFilled={hasAnyDocFilled}
          onNewProject={handleNewProject}
          onLoadProjects={handleLoadProjects}
          allForms={forms}
          role={role}
          collapsed={!sidebarOpen}
          onToggleCollapse={() => setSidebarOpen((v) => !v)}
          lockedSections={lockedSections}
          savedSections={savedSections}
          forceExpandSections={demoExpand}
          disabledReasons={disabledReasons}
        />
        )}
        <div className="flex-1 flex min-h-0 min-w-0">
        <MainContent
          key={resetKey}
          projectId={projectId}
          projectName={projectName}
          setProjectName={setProjectName}
          started={started}
          onStart={handleStart}
          onBackToSetup={handleBackToSetup}
          selectedDoc={selectedDoc}
          formData={currentFormData}
          allForms={forms}
          onFieldChange={handleFieldChange}
          onSave={handleSave}
          shownRef={shownRef}
          onOwnProductsChange={handleOwnProductsChange}
          savedProjects={savedProjects}
          onLoadProject={handleLoadProject}
          currentProject={currentProject}
          onProjectDeleted={(id) => { if (draft?.value.project.id === id) draft.dismiss(); }}
          onImportProject={handleLoadProject}
          showSavedList={showSavedList}
          onNavigate={handleSelectDoc}
          role={role}
          setRole={setRole}
          accepted={accepted}
          onAccept={handleAccept}
          onConfirmNewProject={handleConfirmNewProject}
          lockedSections={lockedSections}
          onLockSection={handleLockSection}
          onUnlockSection={handleUnlockSection}
          onReceivedFilesChange={handleReceivedFilesChange}
          editingSections={editingSections}
          onCancelEdit={handleCancelEdit}
          demoParties={demoParties}
          onPartyChange={handlePartyChange}
          onLoadDemo={handleLoadDemo}
          demoImported={demoImported}
          onRunDemoImport={handleRunDemoImport}
        />
        </div>
      </div>

      {isMobile && (
        <PhoneMenuBar
          current={showSavedList ? "saved-projects" : selectedDoc}
          open={sidebarOpen}
          onOpen={() => setSidebarOpen(true)}
        />
      )}
      {isMobile && sidebarOpen && (
        <BottomSheet label={t("nav.menu")} title={t("nav.menu")} onClose={() => setSidebarOpen(false)}>
          <DocumentSidebar
            key={`${projectId}-${loadCounter}`}
            selected={showSavedList ? "saved-projects" : selectedDoc}
            onSelect={handleSelectDoc}
            disabled={!started || !accepted}
            disabledDocs={disabledDocs}
            incompleteSections={started ? incompleteSections : []}
            projectStarted={started}
            accepted={accepted}
            hasDocsCreated={hasDocsCreated}
            hasProductData={hasProductData}
            hasAnyDocFilled={hasAnyDocFilled}
            onNewProject={handleNewProject}
            onLoadProjects={handleLoadProjects}
            allForms={forms}
            role={role}
            lockedSections={lockedSections}
            savedSections={savedSections}
            forceExpandSections={demoExpand}
            disabledReasons={disabledReasons}
            inSheet
          />
        </BottomSheet>
      )}

      <UnsavedChangesDialog
        open={dialogOpen}
        onCancel={() => setDialogOpen(false)}
        onDiscard={() => {
          setDialogOpen(false);
          // Unsaved turns false in the same render the section closes in, or
          // the unsaved copy would be kept as if the page had crashed.
          if (pendingLeavesProject.current) {
            setForms(savedForms);
          } else if (selectedDoc) {
            setForms((prev) => ({
              ...prev,
              [selectedDoc]: { ...(savedForms[selectedDoc] || {}) },
            }));
          }
          pendingAction.current();
        }}
        onSave={async () => {
          const action = pendingAction.current;
          setDialogOpen(false);
          if (await store(unsaved, "toast.saved")) action();
        }}
      />
    </div>
  );
};

export default Index;

/**
 * The phone's way into the menu: a bar across the foot of the editor, in
 * thumb reach, saying where you are. It opens the menu as a sheet from the
 * bottom. Replaces the hamburger rail that sat at the top left and took 48px
 * off the editor's width.
 */
function PhoneMenuBar({ current, open, onOpen }: { current: string | null; open: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  const here = sidebarItemLabel(current, t);
  return (
    <div data-phone-menubar className="shrink-0 border-t border-border bg-card px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t("nav.openMenu")}
        className="flex w-full min-h-12 items-center gap-3 rounded-lg bg-secondary px-4 py-2 text-left text-foreground transition-colors hover:bg-secondary/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Menu className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className={here ? "block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground" : "block text-sm font-medium"}>
            {t("nav.menu")}
          </span>
          {here && <span className="block truncate text-sm font-medium">{here}</span>}
        </span>
        <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </div>
  );
}
