import { MotionConfig } from "framer-motion";

import { Capabilities } from "@/components/landing/capabilities";
import { Faq } from "@/components/landing/faq";
import { Hero } from "@/components/landing/hero";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { PlanSection } from "@/components/landing/plan-section";

export default function Home() {
  return (
    <MotionConfig reducedMotion="user">
      <main id="inicio" className="min-h-screen w-full bg-void-black">
        <LandingHeader />
        <Hero />
        <Capabilities />
        <PlanSection />
        <Faq />
        <LandingFooter />
      </main>
    </MotionConfig>
  );
}
