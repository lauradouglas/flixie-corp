import { useEffect } from "react";
import { useSession } from "./auth";
import type { MediaKind } from "./models";

// Only mounted detail pages opt in. Search, credits, prefetch and static
// snapshots must never import items just because a member is signed in.
export function useCatalogueVisit(kind: MediaKind | "person", id: number, preview: boolean) {
  const { api, identity, user } = useSession();
  const uid = user?.externalId === identity?.uid ? identity?.uid : undefined;
  useEffect(() => {
    if (!preview || !uid || !Number.isInteger(id) || id < 1 || id > 2147483647) return;
    const controller = new AbortController();
    void api.importViewedItem(uid, kind, id, controller.signal).catch(() => {
      // The public page remains usable. A later visit or save can retry.
    });
    return () => controller.abort();
  }, [api, uid, kind, id, preview]);
}
