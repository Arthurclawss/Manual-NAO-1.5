"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig } from "framer-motion";
import AccessibilityPanel from "@/components/AccessibilityPanel";
import AppSidebar from "@/components/AppSidebar";
import { DEFAULT_AVATAR_RAW } from "@/data/profileAvatars";

const A11Y_STORAGE_KEY = "manual-nao-a11y";

const defaultAccessibility = {
  textScale: 0,
  highContrast: false,
  readingFocus: false,
  readingRuler: false,
  rulerPosition: "middle",
  reduceMotion: false,
  screenReader: false,
  captions: false,
  textOnly: false,
};

const SIDEBAR_HIDDEN_ROUTES = new Set(["/", "/projeto", "/login", "/cadastro"]);
const TEXT_SCALE_PERCENTS = [100, 108, 116, 125];
const RULER_POSITIONS = { top: 28, middle: 46, bottom: 68 };

const AppShellContext = createContext(null);

export function useAppShell() {
  const context = useContext(AppShellContext);
  if (!context) throw new Error("useAppShell deve ser usado dentro de AppShell.");
  return context;
}

export default function AppShell({
  children,
  viewerId = null,
  viewerName,
  isAdmin,
  initialProgress = null,
  initialAvatarRaw = null,
}) {
  const pathname = usePathname();
  const [darkMode, setDarkMode] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [accessibilityOpen, setAccessibilityOpen] = useState(false);
  const [vlibrasOpen, setVlibrasOpen] = useState(false);
  const [accessibility, setAccessibilityState] = useState(defaultAccessibility);
  const [rulerY, setRulerY] = useState(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [progressByModule, setProgressByModule] = useState(() => initialProgress ?? {});
  const [avatarRaw, setAvatarRaw] = useState(() => initialAvatarRaw || DEFAULT_AVATAR_RAW);
  const previousPath = useRef(pathname);

  const saveModuleProgress = useCallback(async (moduleId, progress, quizScore) => {
    if (!viewerId) return false;
    let previousState;
    setProgressByModule((current) => {
      previousState = current;
      return {
        ...current,
        [moduleId]: {
          progress,
          quizScore: quizScore === null || quizScore === undefined ? undefined : quizScore,
        },
      };
    });

    try {
      const response = await fetch("/api/user-state/progress", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId, progress, quizScore }),
      });
      if (!response.ok) {
        if (previousState) setProgressByModule(previousState);
        return false;
      }
      return true;
    } catch {
      if (previousState) setProgressByModule(previousState);
      return false;
    }
  }, [viewerId]);

  const saveAvatar = useCallback(async (value) => {
    const nextRaw = JSON.stringify(value);
    if (!viewerId) {
      setAvatarRaw(nextRaw);
      return true;
    }

    let previousRaw;
    setAvatarRaw((current) => {
      previousRaw = current;
      return nextRaw;
    });

    try {
      const response = await fetch("/api/user-state/avatar", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar: value }),
      });
      if (!response.ok) {
        if (previousRaw !== undefined) setAvatarRaw(previousRaw);
        return false;
      }
      const data = await response.json();
      if (data?.avatarRaw) setAvatarRaw(data.avatarRaw);
      return true;
    } catch {
      if (previousRaw !== undefined) setAvatarRaw(previousRaw);
      return false;
    }
  }, [viewerId]);

  const showSidebar = !SIDEBAR_HIDDEN_ROUTES.has(pathname);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;

    if (accessibility.reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const content = document.querySelector("#conteudo-principal, main");
    const animation = content?.animate?.(
      [{ opacity: 0.94 }, { opacity: 1 }],
      { duration: 180, easing: "ease-out" },
    );
    return () => animation?.cancel();
  }, [pathname, accessibility.reduceMotion]);

  // Carrega preferencias salvas no dispositivo apos hidratacao
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(A11Y_STORAGE_KEY);
        if (saved) {
          setAccessibilityState((prev) => ({ ...prev, ...JSON.parse(saved) }));
        }
      } catch {
        // Ignora erro de leitura do localStorage
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const setAccessibility = useCallback((updater) => {
    setAccessibilityState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      try {
        window.localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignora erro de escrita no localStorage
      }
      return next;
    });
  }, []);

  // Escala real de fonte na raiz (rem) + classes globais no html
  useEffect(() => {
    const root = document.documentElement;
    const percent = TEXT_SCALE_PERCENTS[accessibility.textScale] || 100;
    root.style.fontSize = `${percent}%`;
    root.classList.toggle("a11y-reduce-motion", accessibility.reduceMotion);
    root.classList.toggle("a11y-text-only", accessibility.textOnly);

    return () => {
      root.style.fontSize = "";
      root.classList.remove("a11y-reduce-motion", "a11y-text-only");
    };
  }, [accessibility.textScale, accessibility.reduceMotion, accessibility.textOnly]);

  // Regua de leitura interativa (segue o ponteiro quando modo 'cursor' esta ativo)
  useEffect(() => {
    if (!accessibility.readingRuler || accessibility.rulerPosition !== "cursor") {
      return;
    }

    const handlePointerMove = (event) => {
      setRulerY(Math.max(36, Math.min(window.innerHeight - 36, event.clientY)));
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, [accessibility.readingRuler, accessibility.rulerPosition]);

  // Leitor de tela real com Web Speech API (pt-BR)
  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakText = useCallback((text) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const clean = (text || "").replace(/\s+/g, " ").trim();
    if (!clean) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = "pt-BR";
    utterance.rate = 1.0;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  // Le automaticamente elementos focados via teclado ou clicados dentro de <main> quando o leitor esta ativo
  useEffect(() => {
    if (!accessibility.screenReader) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }

    const extractReadableText = (target) => {
      if (!(target instanceof Element)) return "";
      if (target.closest(".accessibility-panel, .vlibras-card")) return "";
      const label =
        target.getAttribute("aria-label") ||
        target.textContent ||
        "";
      return label.trim().slice(0, 350);
    };

    const handleFocusIn = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.matches("button, a, input, select, textarea, [tabindex]")) {
        const text = extractReadableText(target);
        if (text) speakText(text);
      }
    };

    const handleMainClick = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const block = target.closest("main h1, main h2, main h3, main p, main li");
      if (block) {
        const text = extractReadableText(block);
        if (text) speakText(text);
      }
    };

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("click", handleMainClick);
    return () => {
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("click", handleMainClick);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [accessibility.screenReader, speakText]);

  // Legendas automaticas abaixo de imagens/iframes dentro de <main> quando 'captions' esta ativo
  useEffect(() => {
    if (!accessibility.captions) {
      document.querySelectorAll(".a11y-auto-caption").forEach((el) => el.remove());
      return;
    }

    const mediaItems = document.querySelectorAll(
      'main img[alt]:not([data-no-caption="true"]), main iframe[title]'
    );
    mediaItems.forEach((el) => {
      const text = el.getAttribute("alt") || el.getAttribute("title") || "";
      if (!text.trim()) return;
      if (el.parentElement?.querySelector(".a11y-auto-caption")) return;

      const caption = document.createElement("span");
      caption.className = "a11y-auto-caption";
      caption.textContent = `Descrição: ${text.trim()}`;
      el.insertAdjacentElement("afterend", caption);
    });

    return () => {
      document.querySelectorAll(".a11y-auto-caption").forEach((el) => el.remove());
    };
  }, [accessibility.captions, pathname]);

  const accessibilityClassName = [
    "accessibility-shell",
    showSidebar ? "has-sidebar" : "",
    showSidebar && isSidebarOpen ? "sidebar-expanded" : "",
    darkMode ? "dark" : "",
    accessibility.textScale > 0 ? `a11y-text-scale-${accessibility.textScale}` : "",
    accessibility.highContrast ? "a11y-high-contrast" : "",
    accessibility.readingFocus ? "a11y-reading-focus" : "",
    accessibility.reduceMotion ? "a11y-reduce-motion" : "",
    accessibility.screenReader ? "a11y-screen-reader" : "",
    accessibility.captions ? "a11y-captions" : "",
    accessibility.textOnly ? "a11y-text-only" : "",
  ].filter(Boolean).join(" ");

  const toggleAccessibilityPanel = useCallback(() => {
    setAccessibilityOpen((prev) => {
      const next = !prev;
      if (next) setVlibrasOpen(false);
      return next;
    });
  }, []);

  const toggleVlibras = useCallback(() => {
    setVlibrasOpen((prev) => {
      const next = !prev;
      if (next) setAccessibilityOpen(false);
      return next;
    });
  }, []);

  const activeSpeaking = accessibility.screenReader && isSpeaking;

  const contextValue = useMemo(() => ({
    darkMode,
    setDarkMode,
    toggleDarkMode: () => setDarkMode((current) => !current),
    isAdmin: Boolean(isAdmin),
    accessibility,
    accessibilityOpen,
    setAccessibilityOpen,
    toggleAccessibilityPanel,
    vlibrasOpen,
    setVlibrasOpen,
    toggleVlibras,
    speakText,
    stopSpeaking,
    isSpeaking: activeSpeaking,
    progressByModule,
    saveModuleProgress,
    avatarRaw,
    saveAvatar,
  }), [
    darkMode,
    isAdmin,
    accessibility,
    accessibilityOpen,
    vlibrasOpen,
    toggleAccessibilityPanel,
    toggleVlibras,
    speakText,
    stopSpeaking,
    activeSpeaking,
    progressByModule,
    saveModuleProgress,
    avatarRaw,
    saveAvatar,
  ]);

  const rulerTopStyle =
    accessibility.rulerPosition === "cursor" && rulerY !== null
      ? { top: `${rulerY}px`, transform: "translateY(-50%)" }
      : { top: `${RULER_POSITIONS[accessibility.rulerPosition] || 46}%` };

  return (
    <AppShellContext.Provider value={contextValue}>
      <MotionConfig
        reducedMotion={accessibility.reduceMotion ? "always" : "user"}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className={accessibilityClassName}>
          <a className="skip-link" href="#conteudo-principal">
            Pular para o conteúdo principal
          </a>

          {accessibility.readingRuler && (
            <div
              className="a11y-reading-ruler-bar"
              style={rulerTopStyle}
              aria-hidden="true"
            />
          )}

          {showSidebar ? (
            <div className="flex flex-col md:flex-row min-h-screen relative">
              <AppSidebar
                viewerName={viewerName}
                isAdmin={isAdmin}
                isSidebarOpen={isSidebarOpen}
                setIsSidebarOpen={setIsSidebarOpen}
                darkMode={darkMode}
                toggleDarkMode={() => setDarkMode((current) => !current)}
                textScale={accessibility.textScale}
                onChangeTextScale={(next) =>
                  setAccessibility((current) => ({
                    ...current,
                    textScale: Math.min(3, Math.max(0, next)),
                  }))
                }
              />
              <div
                className={`flex-1 flex flex-col min-w-0 motion-safe:transition-[margin] duration-300 ${
                  isSidebarOpen ? "md:ml-64 lg:ml-72" : "md:ml-20"
                }`}
              >
                {children}
              </div>
            </div>
          ) : (
            children
          )}

          <AccessibilityPanel
            preferences={accessibility}
            setPreferences={setAccessibility}
            open={accessibilityOpen}
            setOpen={setAccessibilityOpen}
            vlibrasOpen={vlibrasOpen}
            setVlibrasOpen={setVlibrasOpen}
            speakText={speakText}
            stopSpeaking={stopSpeaking}
            isSpeaking={activeSpeaking}
            showSidebar={showSidebar}
            pathname={pathname}
          />
        </div>
      </MotionConfig>
    </AppShellContext.Provider>
  );
}
