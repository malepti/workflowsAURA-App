import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface FeatureCardItem {
  id: string;
  tag: string;
  title: string;
  description: string;
  image: string;
  fit: 'cover' | 'contain';
}

const FEATURE_CARDS: FeatureCardItem[] = [
  {
    id: 'models',
    tag: 'MULTI-MODEL & BYOK',
    title: 'Multi-Model Chat & BYOK',
    description:
      'Connect Gemini, GPT-4o, Claude, Grok, DeepSeek, and local Ollama with 1-click encrypted BYOK.',
    image: '/landing/models-chat.png',
    fit: 'cover',
  },
  {
    id: 'evals',
    tag: 'PROMPT STUDIO',
    title: 'Prompt Testing & Evals',
    description:
      'Write, version, test, deploy, and rollback prompts with side-by-side multi-model benchmarks.',
    image: '/landing/prompt-evals.jpg',
    fit: 'contain',
  },
  {
    id: 'code-review',
    tag: 'CODE REVIEW',
    title: 'Code & Branch Review Agent',
    description:
      'Review local code, branches, PRs, and private GitHub & GitLab repos using access keys with security findings.',
    image: '/landing/code-studio.jpg',
    fit: 'cover',
  },
  {
    id: 'slides',
    tag: 'SLIDES & DOCS',
    title: 'AI Slide & Doc Studio',
    description:
      'Turn ideas, documents, and PDFs into structured executive presentations with 1-click PDF & PPTX export.',
    image: '/landing/slide-studio.jpg',
    fit: 'cover',
  },
  {
    id: 'knowledge',
    tag: 'VECTOR & GRAPH RAG',
    title: 'Document Analysis & Graphify',
    description:
      'Index files into FAISS, Qdrant, Pinecone, or pgvector and explore entity graphs for grounded answers.',
    image: '/landing/knowledge-rag.jpg',
    fit: 'cover',
  },
  {
    id: 'workflows',
    tag: 'AUTOMATIONS',
    title: 'workflowsAURA Automations',
    description:
      'Orchestrate visual multi-agent pipelines with parallel LLM fan-out, Python/SQL tools, and human checkpoints.',
    image: '/landing/workflows-aura.jpg',
    fit: 'cover',
  },
];

export const FeatureCoverflowSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  const targetFloatRef = useRef(0);
  const currentFloatRef = useRef(0);
  const hoveredIdxRef = useRef<number | null>(null);
  const tiltRef = useRef({ rx: 0, ry: 0 });
  const manualOverrideRef = useRef(false);
  const lastProgressRef = useRef(0);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();

    mm.add('(min-width: 768px)', () => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top top',
        end: '+=2400',
        pin: true,
        anticipatePin: 1,
        scrub: 0.6,
        onUpdate: (self) => {
          if (Math.abs(self.progress - lastProgressRef.current) > 0.02) {
            manualOverrideRef.current = false;
          }
          lastProgressRef.current = self.progress;
          if (!manualOverrideRef.current) {
            targetFloatRef.current = self.progress * FEATURE_CARDS.length;
          }
        },
      });
    });

    mm.add('(max-width: 767px)', () => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top 65%',
        end: 'bottom 35%',
        scrub: 0.5,
        onUpdate: (self) => {
          if (!manualOverrideRef.current) {
            targetFloatRef.current = self.progress * FEATURE_CARDS.length;
          }
        },
      });
    });

    // 60fps continuous circular lerp loop
    let rafId = 0;
    const isSmall = window.innerWidth < 640;
    const spacing = isSmall ? 230 : 295;
    const total = FEATURE_CARDS.length;

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      currentFloatRef.current += (targetFloatRef.current - currentFloatRef.current) * 0.12;
      const cur = currentFloatRef.current;
      const rounded = ((Math.round(cur) % total) + total) % total;
      setActiveIdx((prev) => (prev === rounded ? prev : rounded));

      for (let i = 0; i < total; i++) {
        const cardEl = cardRefs.current[i];
        if (!cardEl) continue;

        let offset = i - cur;
        while (offset > total / 2) offset -= total;
        while (offset < -total / 2) offset += total;

        const absOffset = Math.abs(offset);
        const isCenter = absOffset < 0.45;
        const isHovered = hoveredIdxRef.current === i && isCenter;

        const tx = offset * spacing;
        const tz = (isHovered ? 65 : 30) - absOffset * 125;
        const ry = offset * -20 + (isHovered ? tiltRef.current.ry : 0);
        const rx = isHovered ? tiltRef.current.rx : 0;
        const sc = (isHovered ? 1.04 : 1) * Math.max(0.68, 1 - absOffset * 0.14);
        const op = absOffset > 2.45 ? 0 : Math.max(0.22, 1 - absOffset * 0.34);

        cardEl.style.transform = `translate3d(${tx}px, 0px, ${tz}px) rotateY(${ry}deg) rotateX(${rx}deg) scale(${sc})`;
        cardEl.style.opacity = String(op);
        cardEl.style.zIndex = String(Math.round(30 - absOffset * 10));
        cardEl.style.pointerEvents = absOffset > 2.2 ? 'none' : 'auto';
      }
    };

    tick();

    return () => {
      cancelAnimationFrame(rafId);
      mm.revert();
    };
  }, []);

  const handleSelect = (idx: number) => {
    manualOverrideRef.current = true;
    const total = FEATURE_CARDS.length;
    let delta = idx - (currentFloatRef.current % total);
    while (delta > total / 2) delta -= total;
    while (delta < -total / 2) delta += total;
    targetFloatRef.current = currentFloatRef.current + delta;
    setActiveIdx(idx);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>, idx: number) => {
    const total = FEATURE_CARDS.length;
    let diff = Math.abs(idx - (currentFloatRef.current % total));
    if (diff > total / 2) diff = total - diff;
    if (diff > 0.45) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    tiltRef.current = { rx: -ny * 8, ry: nx * 10 };
  };

  const resetTilt = () => {
    hoveredIdxRef.current = null;
    tiltRef.current = { rx: 0, ry: 0 };
  };

  return (
    <section
      ref={sectionRef}
      id="scene-showcase"
      className="relative min-h-[100svh] flex flex-col justify-center px-4 sm:px-8 lg:px-12 py-16 overflow-x-clip"
    >
      <div className="max-w-[1380px] mx-auto w-full space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#E8DFD0]/75 dark:bg-[#343832]/80 border border-[#E5A77E]/35 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#222321] dark:text-[#E8DFD0]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C66B45]" />
            <span>
              Platform Capabilities • {activeIdx + 1} / {FEATURE_CARDS.length}
            </span>
          </div>
          <h2
            className="text-3xl sm:text-5xl font-bold tracking-tight text-[#222321] dark:text-[#F5F1E8]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Built for{' '}
            <span className="text-[#C66B45] dark:text-[#E5A77E]">
              Real Intelligence.
            </span>
          </h2>
          <p className="text-sm sm:text-base text-[#343832] dark:text-[#E8DFD0]/80">
            Scroll smoothly through every AuraAI studio, or hover to inspect.
          </p>
        </div>

        {/* Sleek Compact 3D Perspective Stage */}
        <div
          className="relative h-[310px] sm:h-[345px] flex items-center justify-center select-none"
          style={{ perspective: '1400px' }}
        >
          {FEATURE_CARDS.map((card, idx) => {
            const isCenter = idx === activeIdx;
            return (
              <div
                key={card.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                onClick={() => handleSelect(idx)}
                onPointerEnter={() => {
                  hoveredIdxRef.current = idx;
                }}
                onPointerMove={(e) => handlePointerMove(e, idx)}
                onPointerLeave={resetTilt}
                className="absolute w-[280px] sm:w-[370px] lg:w-[410px] h-[270px] sm:h-[310px] rounded-2xl overflow-hidden cursor-pointer border border-[#E8DFD0]/45 dark:border-[#E5A77E]/25 bg-[#222321] shadow-2xl flex flex-col will-change-transform"
              >
                <div className="relative flex-1 min-h-0 bg-[#1a1b19] overflow-hidden">
                  <img
                    src={card.image}
                    alt={card.title}
                    loading="lazy"
                    className={`w-full h-full ${
                      card.fit === 'contain'
                        ? 'object-contain bg-white p-1.5'
                        : 'object-cover'
                    }`}
                  />
                </div>

                <div className="px-4 py-3 bg-[#222321] border-t border-[#343832] text-left space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className="text-sm sm:text-base font-bold text-[#F5F1E8] truncate"
                      style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                    >
                      {card.title}
                    </h3>
                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#343832] border border-[#E5A77E]/30 text-[9px] font-bold tracking-[0.1em] text-[#E5A77E]">
                      {card.tag}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] text-[#E8DFD0]/85 leading-relaxed transition-all duration-300 ${
                      isCenter ? 'opacity-100 max-h-14' : 'opacity-0 max-h-0 overflow-hidden'
                    }`}
                  >
                    {card.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Progress Dots */}
        <div className="flex items-center justify-center gap-2.5">
          {FEATURE_CARDS.map((card, i) => (
            <button
              key={card.id}
              type="button"
              aria-label={card.title}
              onClick={() => handleSelect(i)}
              className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                i === activeIdx
                  ? 'w-8 bg-[#C66B45]'
                  : 'w-2 bg-[#E8DFD0] dark:bg-[#343832] hover:bg-[#E5A77E]'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
