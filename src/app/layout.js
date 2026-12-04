import "./globals.css";
import Providers from "@/components/Providers";

export const metadata = {
  title: "ERP DOST — Stitching Unit",
  description: "ERP DOST — Stitching Unit: Garment manufacturing and business operations workspace",
  icons: {
    icon: "/branding/erp-dost-icon.svg",
    shortcut: "/branding/favicon.png",
    apple: "/branding/erp-dost-app-icon.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F3EDFF] text-[#190B3F] antialiased selection:bg-[#7028E4] selection:text-white">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
