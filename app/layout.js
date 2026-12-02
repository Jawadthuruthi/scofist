import "./globals.css";
import localFont from "next/font/local";
import Providers from "@/components/Providers";
import { Toaster } from "@/components/ui/sonner";
import { Analytics } from "@vercel/analytics/next";

const montserrat = localFont({
  src: "./fonts/montserrat-latin.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-montserrat",
  display: "swap",
});

const playfair = localFont({
  src: "./fonts/playfair-display-latin.woff2",
  weight: "400 900",
  style: "normal",
  variable: "--font-playfair",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});


export const metadata = {
  title: "Sa-adiya Da-awa College - Islamic College Of Integrated Studies",
  description:
    "Sadiya Dawa College (Sa-adiya Da-awa College) offers comprehensive Islamic and integrated studies, promoting academic excellence and spiritual growth. Leading Islamic college for higher education and spiritual development.",
  authors: [{ name: "Jawad TS" }],
  keywords: [
    "Sadiya Dawa College",
    "Sa-adiya Da-awa College",
    "Saadiya Daawa College",
    "Sa adiya Da awa College",
    "Islamic College",
    "Islamic College of Integrated Studies",
    "Integrated Studies College",
    "Islamic University",
    "Islamic Education Institution",
    "Islamic College Kerala",
    "Islamic College India",
    "Sadiya Dawa College Kerala",
    "Islamic Higher Education",
    "Islamic Studies Programs",
    "Da-awa Education",
    "Islamic Academic Excellence",
    "Spiritual Growth Education",
    "Islamic Integrated Learning",
    "Jamia Sa Adiya Arabia",
    "SCOFIST",
    "Sa-adiya College",
    "Dawa College",
    "best islamic college integrated studies",
    "islamic education academic excellence",
    "sadiya dawa college admission",
    "islamic college spiritual growth",
    "integrated studies islamic education",
    "sadiya",
    "sa-adiya",
    "saadiya",
    "sa adiya",
    "daawa",
    "da awa",
    "da-awa",
    "college",
  ].join(", "),

  robots:
    "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1",

  alternates: {
    canonical: "https://www.scofist.com",
  },

  openGraph: {
    title: "Sadiya Dawa College | Islamic College for Integrated Studies",
    description:
      "Join Sadiya Dawa College (Sa-adiya Da-awa College), where Islamic and academic excellence meet. Premier Islamic institution offering comprehensive programs for intellectual and spiritual development.",
    url: "https://www.scofist.com",
    type: "website",
    locale: "en_US",
    siteName: "Sadiya Dawa College",
    images: [
      {
        url: "/logo.svg",
        width: 1200,
        height: 630,
        alt: "Sadiya Dawa College - Islamic College of Integrated Studies",
      },
    ],
  },

  metadataBase: new URL("https://www.scofist.com"),

  other: {
    "DC.title": "Sadiya Dawa College",
    "DC.description":
      "Islamic College of Integrated Studies offering comprehensive education",
    "DC.subject": "Islamic Education, Higher Education, Integrated Studies",
    "DC.language": "en",
    "geo.region": "IN-KL",
    "geo.placename": "Kasaragod",
    ICBM: "Your coordinates",
  },

  icons: {
    icon: [{ url: "/api/app-icon" }],
    apple: [{ url: "/api/app-icon", sizes: "180x180" }],
  },

  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Sadiya Dawa College",
  },

  category: "Education",
  manifest: "/manifest.webmanifest",
};

// Additional JSON-LD structured data for your pages
export const structuredData = {
  "@context": "https://schema.org",
  "@type": "EducationalOrganization",
  name: "Sadiya Dawa College",
  alternateName: [
    "Sa-adiya Da-awa College",
    "Saadiya Daawa College",
    "SCOFIST",
    "Islamic College of Integrated Studies",
  ],
  description:
    "Premier Islamic college offering integrated studies, academic excellence, and spiritual growth",
  url: "https://www.scofist.com",
  logo: "https://www.scofist.com/logo.svg",
  foundingDate: "2006",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Kasaragod",
    addressRegion: "Kerala",
    addressCountry: "IN",
  },
  contactPoint: {
    "@type": "ContactPoint",
    telephone: "8943264498",
    contactType: "customer service",
    email: "ksdjabbu@gmail.com",
  },
  sameAs: [
    "https://instagram.com/jawad_thuruthi",
    // Add other social media URLs
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${montserrat.variable} ${playfair.variable}`} suppressHydrationWarning>
      <body className={`${montserrat.className} font-montserrat`}>
        <Providers>{children}</Providers>
        <Toaster duration={1000} />
        <Analytics />
      </body>
    </html>
  );
}
