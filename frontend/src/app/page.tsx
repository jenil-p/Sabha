"use client";

import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { CategoryGrid } from "@/components/landing/CategoryGrid";
import { CategoryMarquee } from "@/components/landing/CategoryMarquee";
import { ClosingCta } from "@/components/landing/ClosingCta";
import { HeroSection } from "@/components/landing/HeroSection";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { StatementBand } from "@/components/landing/StatementBand";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-cream text-forest flex flex-col overflow-x-hidden">
      <Navbar variant="forest" />
      <main>
        <HeroSection />
        <CategoryMarquee />
        <CategoryGrid />
        <HowItWorks />
        <StatementBand />
        <ClosingCta />
      </main>
      <Footer />
    </div>
  );
}
