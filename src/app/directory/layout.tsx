import type { ReactNode } from "react";
import { GlobalShell } from "@/components/community/Shell";
import { networkViewer } from "../community/member";

/** On the network home the member list is part of the global community. */
export default async function DirectoryLayout({ children }: { children: ReactNode }) {
  return (await networkViewer()) ? <GlobalShell>{children}</GlobalShell> : <>{children}</>;
}
