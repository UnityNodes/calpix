import { SiteHeader, SiteSections } from "@/components/site/frame";
import { LensHero } from "@/components/site/lens/lens-hero";
import { LensRecord } from "@/components/site/lens/lens-record";
import { Switcher } from "@/components/site/switcher";

export default function LensVariant() {
  return (
    <main>
      <SiteHeader />
      <LensHero />
      <LensRecord />
      <SiteSections />
      <Switcher current="/v/lens" />
    </main>
  );
}
