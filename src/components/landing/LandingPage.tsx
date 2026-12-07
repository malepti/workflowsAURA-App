import React, { Suspense, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { useApp } from '../../context/AppContext';
import { LandingNavbar } from './LandingNavbar';
import { HeroSection } from './HeroSection';
import { FeatureCoverflowSection } from './FeatureCoverflowSection';
import { EnterpriseSection } from './EnterpriseSection';
import { FinalRevealSection } from './FinalRevealSection';
import { LandingFooter } from './LandingFooter';

const SceneController = React.lazy(() => import('../3d/SceneController'));

gsap.registerPlugin(ScrollTrigger);

export interface LandingPageProps {
  onGetStarted: (mode?: 'login' | 'signup') => void;
  isAuthenticated?: boolean;
  onEnterWorkspace?: () => void;
  onNavigateToView?: (view: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  isAuthenticated,
  onEnterWorkspace,
  onNavigateToView,
}) => {
  const { theme, toggleTheme } = useApp();
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollProgressRef = useRef(0);
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const lenis = new Lenis({
      duration: prefersReducedMotion ? 0 : 1.15,
      smoothWheel: !prefersReducedMotion,
      touchMultiplier: 1.5,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: rootRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.4,
        onUpdate: (self) => {
          scrollProgressRef.current = self.progress;
        },
      });

      if (!prefersReducedMotion) {
        gsap.from('.hero-stagger > *', {
          y: 26,
          opacity: 0,
          duration: 0.8,
          stagger: 0.1,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });

        gsap.utils.toArray<HTMLElement>('.scene-reveal').forEach((el) => {
          gsap.fromTo(
            el,
            { y: 40, opacity: 0.15, scale: 0.98 },
            {
              y: 0,
              opacity: 1,
              scale: 1,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: el,
                start: 'top 90%',
                end: 'top 42%',
                scrub: 0.65,
              },
            }
          );
        });
      }
    }, rootRef);

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const scrollToSection = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset: 0 });
    } else {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen w-full overflow-x-clip bg-[#F5F1E8] text-[#222321] dark:bg-[#222321] dark:text-[#F5F1E8] transition-colors duration-300"
      style={{ fontFamily: "'Inter', 'Plus Jakarta Sans', sans-serif" }}
    >
      <Suspense fallback={null}>
        <SceneController scrollProgressRef={scrollProgressRef} theme={theme} />
      </Suspense>

      <LandingNavbar
        theme={theme}
        toggleTheme={toggleTheme}
        isAuthenticated={isAuthenticated}
        onGetStarted={onGetStarted}
        onEnterWorkspace={onEnterWorkspace}
        onScrollTo={scrollToSection}
      />

      <main className="relative z-10">
        <HeroSection
          isAuthenticated={isAuthenticated}
          onGetStarted={onGetStarted}
          onEnterWorkspace={onEnterWorkspace}
          onExplore={() => scrollToSection('scene-showcase')}
        />
        <FeatureCoverflowSection />
        <EnterpriseSection />
        <FinalRevealSection
          isAuthenticated={isAuthenticated}
          onGetStarted={onGetStarted}
          onEnterWorkspace={onEnterWorkspace}
          onExploreTop={() => scrollToSection('scene-hero')}
        />
      </main>

      <LandingFooter
        onScrollTo={scrollToSection}
        onGetStarted={onGetStarted}
        onNavigateToView={onNavigateToView}
      />
    </div>
  );
};

export default LandingPage;
