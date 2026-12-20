"use client";

import dynamic from "next/dynamic";
import { ContentSkeleton } from "./components/ContentSkeleton";
const loading = () => <ContentSkeleton label="Loading Partner Portal" />;
const Directory = dynamic(
  () =>
    import("./features/admin/AdminWorkspaces").then((m) => m.AdminWorkspaces),
  { ssr: false, loading },
);
const Detail = dynamic(
  () =>
    import("./features/admin/AdminWorkspaceDetails").then(
      (m) => m.AdminWorkspaceDetails,
    ),
  { loading },
);
export function AdminClient({ email, id }: { email: string; id?: string }) {
  return id ? <Detail email={email} id={id} /> : <Directory email={email} />;
}
