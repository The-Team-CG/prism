"use client";

import { useEffect, useState } from "react";

const WORK_TARGET = "#supplier-work-";

export function supplierWorkTargetHash(id: string) {
  return `${WORK_TARGET}${encodeURIComponent(id)}`;
}

export function useSupplierWorkTarget(ids: string[]) {
  const [openId, setOpenId] = useState<string | null>(null);
  const key = ids.join("|");
  useEffect(() => {
    function reveal() {
      const hash = window.location.hash;
      if (!hash.startsWith(WORK_TARGET)) return;
      const id = decodeURIComponent(hash.slice(WORK_TARGET.length));
      if (key.split("|").includes(id)) setOpenId(id);
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [key]);
  function open(id: string | null) {
    setOpenId(id);
    const url = `${window.location.pathname}${window.location.search}${id ? supplierWorkTargetHash(id) : ""}`;
    window.history.replaceState(null, "", url);
  }
  return { openId, open };
}
