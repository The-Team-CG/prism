"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";

export const DEFAULT_DOCUMENT_TITLE = "P.R.I.S.M";

type TitleSetter = (title: string | null) => void;

const DocumentTitleContext = createContext<TitleSetter>(() => undefined);

export function DocumentTitleProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  return (
    <DocumentTitleContext.Provider value={setTitle}>
      <title>{title ?? DEFAULT_DOCUMENT_TITLE}</title>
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
