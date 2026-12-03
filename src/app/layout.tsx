import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Graph Bible | 聖經知識圖譜閱讀器",
  description: "邊讀經邊看關聯：中英和合本/KJV 聖經閱讀與 Neo4j 知識圖譜探索工具",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="bg-stone-50 text-stone-900 antialiased">{children}</body>
    </html>
  );
}
