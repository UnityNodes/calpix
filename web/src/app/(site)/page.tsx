import { BitHero } from "@/components/site/bit/bit-hero";
import { Buyers, SiteHeader, SiteSections } from "@/components/site/frame";
import { Covenant } from "@/components/site/covenant";
import { Record } from "@/components/site/record";

export default function Home() {
  return (
    <main>
      <SiteHeader />
      <BitHero />
      <Buyers />
      <Record />
      <Covenant />
      <SiteSections />
    </main>
  );
}
