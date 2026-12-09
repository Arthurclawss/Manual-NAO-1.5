"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useAppShell } from "@/components/AppShell";
import { getInitialModules, loadModules, MODULE_STORAGE_EVENT, MODULE_STORAGE_KEY } from "@/data/moduleContent";

function subscribe(update) {
  function handleStorage(event) {
    if (event.key === null || event.key === MODULE_STORAGE_KEY) update();
  }
  window.addEventListener("storage", handleStorage);
  window.addEventListener(MODULE_STORAGE_EVENT, update);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(MODULE_STORAGE_EVENT, update);
  };
}

export function useModules() {
  const { progressByModule } = useAppShell();
  const baseModules = useSyncExternalStore(subscribe, loadModules, getInitialModules);

  return useMemo(() => {
    if (!progressByModule) return baseModules;
    return baseModules.map((module) => {
      const entry = progressByModule[module.id];
      if (!entry) return module;
      return {
        ...module,
        progress: entry.progress ?? 0,
        quizScore: entry.quizScore,
      };
    });
  }, [baseModules, progressByModule]);
}
