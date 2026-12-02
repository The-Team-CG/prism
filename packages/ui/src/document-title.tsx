"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";

type TitleSetter = (title: string | null) => void;

const DocumentTitleContext = createContext<TitleSetter>(() => undefined);

export function DocumentTitleProvider({ defaultTitle, children }: { defaultTitle: string; children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  return (
    <DocumentTitleContext.Provider value={setTitle}>
      <title>{title ?? defaultTitle}</title>
      {children}
    </DocumentTitleContext.Provider>
  );
}

export function useDocumentTitle(title: string | undefined) {
  const setTitle = useContext(DocumentTitleContext);
  useLayoutEffect(() => {
    if (!title) return;
    setTitle(title);
    return () => setTitle(null);
  }, [setTitle, title]);
}
