import "./globals.css";
import Providers from "@/components/Providers";

export const metadata = {
  title: "ERP DOST — Stitching Unit",
  description: "ERP DOST — Stitching Unit: Garment manufacturing and business operations workspace",
  icons: {
    icon: "/branding/erp-dost-icon.svg",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#EEF2FF] text-[#1E293B] antialiased selection:bg-indigo-500 selection:text-white">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
