"use client";
import { useEffect } from "react";
import { cacheEdition } from "@/lib/offline";

export function OfflineCache({ edition }: { edition: any }) {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    }
    if (edition?.issue_date) {
      void cacheEdition({
        issue_date: edition.issue_date,
        intro: edition.intro ?? "",
        section_editorials: edition.section_editorials ?? {},
        articles: edition.articles ?? []
      });
    }
  }, [edition]);
  return null;
}
