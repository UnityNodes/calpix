import { BitHero } from "@/components/site/bit/bit-hero";
import { SiteHeader, SiteSections } from "@/components/site/frame";
import { Record } from "@/components/site/record";

export default function Home() {
  return (
    <main>
      <SiteHeader />
      <BitHero />
      <Record />
      <SiteSections />
    </main>
  );
}
