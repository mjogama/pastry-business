import type { Metadata, Viewport } from "next";

import { CostingPage } from "@/features/costing/components/costing-page";

export const metadata: Metadata = {
  title: "Costing · Pato's Pâtisserie",
  description: "Ingredient notes, prices and margins",
  robots: { index: false },
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#FFF8EC" };

export default function Costing() {
  return <CostingPage showThemeToggle />;
}
