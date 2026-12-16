import { BitHero } from "@/components/site/bit/bit-hero";
import { SiteHeader, SiteSections } from "@/components/site/frame";
import { LensRecord } from "@/components/site/lens/lens-record";
import { Switcher } from "@/components/site/switcher";

export default function BitVariant() {
  return (
    <main>
      <SiteHeader />
      <BitHero />
      <LensRecord />
      <SiteSections />
      <Switcher current="/v/bit" />
    </main>
  );
}
