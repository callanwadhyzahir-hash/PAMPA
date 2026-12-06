import { MotionConfig } from "framer-motion";

import { AiAssistant } from "@/components/landing/ai-assistant";
import { BarcodeFlow } from "@/components/landing/barcode-flow";
import { Capabilities } from "@/components/landing/capabilities";
import { Faq } from "@/components/landing/faq";
import { FinalCta } from "@/components/landing/final-cta";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { IntegrationsStrip } from "@/components/landing/integrations-strip";
import { InventoryFlow } from "@/components/landing/inventory-flow";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { MacbookShowcase } from "@/components/landing/macbook-showcase";
import { OnlineStore } from "@/components/landing/online-store";
import { PlanSection } from "@/components/landing/plan-section";

export default function Home() {
  return (
    <MotionConfig reducedMotion="user">
      <main id="inicio" className="min-h-screen w-full bg-void-black">
        <LandingHeader />
        <Hero />
        <IntegrationsStrip />
        <MacbookShowcase />
        <Capabilities />
        <OnlineStore />
        <AiAssistant />
        <BarcodeFlow />
        <InventoryFlow />
        <HowItWorks />
        <PlanSection />
        <Faq />
        <FinalCta />
        <LandingFooter />
      </main>
    </MotionConfig>
  );
}
