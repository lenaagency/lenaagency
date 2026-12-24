import { after } from "next/server";
import { warmRoyaltySnapshot } from "@/lib/royalty-report-sheet";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  after(() => warmRoyaltySnapshot(String(new Date().getFullYear())));
  return children;
}
