import { SiteFooter } from "@/components/site/footer/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { ClosingSection } from "@/features/home/closing/ClosingSection";
import { Hero } from "@/features/home/Hero";
import { MeasuredSection } from "@/features/home/numbers/MeasuredSection";
import { RecentBoards } from "@/features/home/RecentBoards";
import { StepsSection } from "@/features/home/steps/StepsSection";
import { TemplatesSection } from "@/features/home/templates/TemplatesSection";
import styles from "@/features/home/home.module.css";
import { SITE, siteUrl } from "@/lib/site";

function JsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE.name,
    description: SITE.description,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web",
    url: siteUrl().toString(),
    codeRepository: SITE.repo,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
  // Static, trusted content built from constants above (no user input).
  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />
  );
}

export default function Home() {
  return (
    <div className={styles.page}>
      <JsonLd />
      <SiteHeader />

      <main className={styles.main}>
        <Hero />

        <StepsSection />
        <MeasuredSection />
        <TemplatesSection />
        <RecentBoards />
        <ClosingSection />
      </main>

      <SiteFooter />
    </div>
  );
}
