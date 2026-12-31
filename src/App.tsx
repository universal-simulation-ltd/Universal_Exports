import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nRoot, useI18n } from "@/lib/i18n";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { BASE_PATH } from "@/lib/basePath";
import { UniversalAppsNavBar, type AboutAppConfig } from "@unisim/sdk";
// Generated — `npm run credits` after any dependency change. Never edit it by
// hand: it is read off the installed tree, so a hand-kept list drifts from the
// lockfile the first time anyone upgrades anything, and a credits list naming a
// package we removed is worse than no list at all.
import credits from "./generated/credits.json";
import { CONTAINER } from "@/lib/layout";
import ProductLogo from "@/components/ProductLogo";
import { SignatureModePreference } from "@/components/SignatureModePreference";
import { useThemeStore } from "@/stores/themeStore";
import Landing from "./pages/Landing.tsx";
import NotFound from "./pages/NotFound.tsx";

// Every page but the landing page loads on demand. The editor (Index →
// MainContent and the PDF builders) is most of the app's code, and the people
// opening a /sign or /view link from an email or a QR code never need it.
const Index = lazy(() => import("./pages/Index.tsx"));
const Auth = lazy(() => import("./pages/Auth.tsx"));
const Sign = lazy(() => import("./pages/Sign.tsx"));
const SignMobile = lazy(() => import("./pages/SignMobile.tsx"));
const AgreementView = lazy(() => import("./pages/AgreementView.tsx"));
const Verify = lazy(() => import("./pages/Verify.tsx"));
import { KNOWLEDGE_BASE } from './knowledge'

// "About this app". Since SDK 0.161 the SDK draws the row at the foot of "Tune
// this app" and opens its own AboutAppDialog; it used to be FileMenu's
// Advanced section.
//
// ⚠ privacy={false} on purpose. Universal Exports keeps agreements in a
// database so the other side of a trade can reach them — "never leaves this
// computer" would be false, and false in the one dialog somebody opens to check.
const ABOUT: AboutAppConfig = {
  repo:    "https://github.com/universal-simulation-ltd/Universal_Exports",
  privacy: false,
  credits,
  noticesHref: "https://github.com/universal-simulation-ltd/Universal_Exports/blob/main/THIRD-PARTY-NOTICES.md",
};

const queryClient = new QueryClient();

// The editor needs no account (James, 2026-11-10: "make drafting local"):
// signed out, deals are kept in this browser (lib/guestStore.ts) and move into
// the account at the first sign-in. Only sending an agreement for signing
// online, and the online copies, ask for a Universal ID.

// Hidden demo entry — opensource.unisim.co.uk/exports/demo: straight into the
// pre-filled example project.
function DemoEntry() {
  return <Navigate to="/app" replace state={{ loadDemo: true }} />;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  // Once sign-in succeeds this redirect can win the race against Auth's own
  // navigate — forward the stashed pre-gate state so it isn't dropped.
  const appState = (location.state as { appState?: unknown } | null)?.appState;
  return user ? <Navigate to="/app" replace state={appState} /> : <>{children}</>;
}

function AppShell() {
  const { pathname } = useLocation();
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const theme = useThemeStore((s) => s.effective);
  const signedOutEditor = !loading && !user && pathname === "/app";
  // Language is the SDK's (2026-09-29): App preferences / Global preferences in
  // the profile menu set it, and `useI18n()` translates this app from the same
  // value. The old Actions rows in the profile pill were only Exports' own
  // Language picker (FileMenu.tsx), with `showLanguageSelector={false}` keeping
  // the SDK's out — both went, so there is one Language, and it works.
  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <UniversalAppsNavBar
        // Signed in, the bar says whose it is: "Bradley’s Exports" ("James’ Exports",
        // "My Exports" with no name), and Tune this app gets the account area (James, 2026-11-10 rollout).
        // In the app's language; only English says “’s”, and a name ending in s takes the apostrophe alone.
        personalTitle={(name) => {
          if (!name) return t("app.personalTitleMine");
          const title = t("app.personalTitle").replace("{name}", name);
          return /s$/i.test(name.trim()) ? title.replace(`${name}’s`, `${name}’`) : title;
        }}
        product="exports"
        productLogo={<ProductLogo />}
        productHomeHref={`${BASE_PATH}/`}
        // Profile menu ▸ Advanced ▸ Knowledge base (SDK 0.163.0): this app's own
        // articles, bundled from ./knowledge so they read offline.
        knowledgeBase={KNOWLEDGE_BASE}
        about={ABOUT}
        // Tune this app ▸ "Signature opens on": the signature pad's
        // double-tapped default, as a row (2026-09-30). No onResetDefaults —
        // Exports keeps no preferences of its own; the SDK's Reset clears the
        // default view and the language.
        appPreferences={<SignatureModePreference />}
        // Tune this app ▸ colour scheme (Follow global / Light / Dark / Match my
        // device). Light until somebody chooses otherwise; `theme` is the
        // RESOLVED value the bar paints with.
        theme={theme}
        themeStore={useThemeStore}
        suiteSwitcherIconSrc={`${BASE_PATH}/unisim-icon.png`}
        contentClassName={CONTAINER}
      />
      {signedOutEditor && (
        <div className="shrink-0 border-b border-border bg-secondary/60 px-4 py-1.5 text-center text-xs text-muted-foreground">
          {t("app.demoBanner")}{" "}
          <Link to="/auth" className="font-medium text-orange-700 dark:text-primary underline-offset-2 hover:underline">
            {t("auth.signIn")}
          </Link>
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-auto">
        <Suspense fallback={null}>
          <Routes>
            <Route path="/auth" element={<PublicRoute><Auth /></PublicRoute>} />
            <Route path="/" element={<Landing />} />
            <Route path="/app" element={<Index />} />
            {/* Hidden gate bypass for demos — not linked from anywhere. */}
            <Route path="/demo" element={<DemoEntry />} />
            {/* Public counter-sign route — no auth gate. The uuid token
                in the URL is the bearer credential and the row is RLS-
                readable only when the caller knows it. */}
            <Route path="/sign/:token" element={<Sign />} />
            {/* Mobile-signature handoff — desktop SignaturePad shows a
                QR that opens this page on the user's phone. Public,
                no auth needed (demo-only, same-device localStorage
                handoff for now). */}
            <Route path="/sign-mobile/:token" element={<SignMobile />} />
            {/* Public read-only agreement view — the QR stamped on every
                generated PDF opens here. Token-gated like /sign. */}
            <Route path="/view/:token" element={<AgreementView />} />
            {/* Public check of a signed copy — the address and QR on every
                audit page. The file is hashed in the browser, never sent. */}
            <Route path="/verify" element={<Verify />} />
            <Route path="/verify/:auditId" element={<Verify />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </div>
    </div>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <I18nRoot>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter basename={BASE_PATH}>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </I18nRoot>
  </QueryClientProvider>
);

export default App;
