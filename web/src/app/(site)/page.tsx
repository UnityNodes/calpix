import { BitHero } from "@/components/site/bit/bit-hero";
import { Buyers, SiteHeader, SiteSections } from "@/components/site/frame";
import { Record } from "@/components/site/record";

export default function Home() {
  return (
    <main>
      <SiteHeader />
      <BitHero />
      <Buyers />
      <Record />
      <SiteSections />
    </main>
  );
}
