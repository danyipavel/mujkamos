import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kámoš – najdi si kámoše",
  description: "Aplikace pro hledání přátel podle zájmů. Jen pro dospělé.",
  metadataBase: new URL("https://www.mujkamos.cz"),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return children;
}
