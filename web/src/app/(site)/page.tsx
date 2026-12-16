import { CountingHouse } from "@/components/site/counting-house";
import { SiteHeader, SiteSections } from "@/components/site/frame";

export default function Home() {
  return (
    <main>
      <SiteHeader />
      <CountingHouse />
      <SiteSections />
    </main>
  );
}
