import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface SceneControllerProps {
  scrollProgressRef: React.MutableRefObject<number>;
  theme: 'light' | 'dark';
}

const STORY_NODE_POSITIONS: [number, number, number][] = [
  [-2.6, 1.15, 0.8],
  [2.5, 0.95, -0.6],
  [-2.2, -1.05, -1.2],
  [2.3, -0.9, 0.9],
  [0.0, 1.45, -1.8],
];

function createAuraCoreTexture(isDark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 1024, 1024);

    const bgGrad = ctx.createRadialGradient(512, 512, 60, 512, 512, 460);
    if (isDark) {
      bgGrad.addColorStop(0, 'rgba(52, 56, 50, 0.92)');
      bgGrad.addColorStop(0.55, 'rgba(34, 35, 33, 0.90)');
      bgGrad.addColorStop(1, 'rgba(34, 35, 33, 0.0)');
    } else {
      bgGrad.addColorStop(0, 'rgba(245, 241, 232, 0.95)');
      bgGrad.addColorStop(0.55, 'rgba(232, 223, 208, 0.88)');
      bgGrad.addColorStop(1, 'rgba(245, 241, 232, 0.0)');
    }
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.arc(512, 512, 460, 0, Math.PI * 2);
    ctx.fill();

    // Fine architectural Warm Stone / Graphite ring
    ctx.strokeStyle = isDark ? 'rgba(232, 223, 208, 0.38)' : 'rgba(34, 35, 33, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(512, 512, 332, 0, Math.PI * 2);
    ctx.stroke();

    // Burnt Terracotta precision arc
    ctx.strokeStyle = '#C66B45';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(512, 512, 358, -Math.PI * 0.25, Math.PI * 0.35);
    ctx.stroke();

    // Crisp "AuraAI" architectural wordmark
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 140px "Space Grotesk", "Inter", sans-serif';
    ctx.fillStyle = isDark ? '#F5F1E8' : '#222321';
    ctx.fillText('AuraAI', 512, 502);

    ctx.font = '600 22px "Inter", sans-serif';
    ctx.fillStyle = isDark ? '#E5A77E' : '#C66B45';
    ctx.fillText('INTELLIGENCE CORE', 512, 594);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export const SceneController: React.FC<SceneControllerProps> = ({
  scrollProgressRef,
  theme,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [webglSupported, setWebglSupported] = useState(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isMobile = window.innerWidth < 768;
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isMobile,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglSupported(false);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglSupported(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(isMobile ? 0 : -1.8, 0.1, isMobile ? 10.6 : 8.2);

    // Warm Studio Lighting (Soft Ivory + Restrained Burnt Terracotta + Olive Fill)
    const ambientLight = new THREE.AmbientLight(0xf5f1e8, theme === 'dark' ? 0.65 : 1.0);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xf5f1e8, 2.3);
    keyLight.position.set(5, 6, 8);
    scene.add(keyLight);

    const clayLight = new THREE.PointLight(0xe5a77e, 3.6, 26);
    clayLight.position.set(-4.5, 2.5, 4.5);
    scene.add(clayLight);

    const terracottaLight = new THREE.PointLight(0xc66b45, 3.0, 22);
    terracottaLight.position.set(4.5, -2.5, 3.5);
    scene.add(terracottaLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Smoked Glass Outer Sphere + Brushed Clay-Bronze Bezel + AuraAI Core
    const segs = isMobile ? 32 : 56;
    const outerGlassGeo = new THREE.SphereGeometry(1.42, segs, segs);
    const outerGlassMat = new THREE.MeshPhysicalMaterial({
      color: theme === 'dark' ? 0x343832 : 0xe8dfd0,
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.48,
      reflectivity: 0.9,
      transparent: true,
      opacity: theme === 'dark' ? 0.28 : 0.34,
      depthWrite: false,
    });
    const outerGlassMesh = new THREE.Mesh(outerGlassGeo, outerGlassMat);
    rootGroup.add(outerGlassMesh);

    const bezelGeo = new THREE.TorusGeometry(1.06, 0.036, 20, isMobile ? 64 : 112);
    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0xe5a77e,
      emissive: 0x343832,
      emissiveIntensity: 0.25,
      roughness: 0.26,
      metalness: 0.88,
      transparent: true,
      opacity: 1,
    });
    const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
    rootGroup.add(bezelMesh);

    const darkTex = createAuraCoreTexture(true);
    const lightTex = createAuraCoreTexture(false);
    const emblemGeo = new THREE.PlaneGeometry(1.96, 1.96);
    const emblemMat = new THREE.MeshBasicMaterial({
      map: theme === 'dark' ? darkTex : lightTex,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const emblemMesh = new THREE.Mesh(emblemGeo, emblemMat);
    emblemMesh.position.z = 0.06;
    rootGroup.add(emblemMesh);

    // 2. Three Architectural Rings (Brushed Clay, Burnt Terracotta, Charcoal Olive)
    const ringGeo = new THREE.TorusGeometry(2.6, 0.018, 16, isMobile ? 72 : 128);
    const ringSpecs = [
      { color: 0xe5a77e, emissive: 0x343832, tiltX: 1.08, tiltY: 0.28 },
      { color: 0xc66b45, emissive: 0x7c3aed * 0 + 0x5c2c16, tiltX: -0.96, tiltY: -0.34 },
      { color: 0x8b8579, emissive: 0x222321, tiltX: 0.35, tiltY: 1.15 },
    ];
    const rings: THREE.Mesh[] = [];
    const ringMats: THREE.MeshStandardMaterial[] = [];

    ringSpecs.forEach((spec) => {
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.emissive,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.86,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.set(spec.tiltX, spec.tiltY, 0);
      rootGroup.add(mesh);
      rings.push(mesh);
      ringMats.push(mat);
    });

    // 3. 5 Sculpted Story Nodes inside the Logo (Warm Stone & Terracotta)
    const nodeCoreGeo = new THREE.SphereGeometry(0.18, isMobile ? 16 : 26, isMobile ? 16 : 26);
    const nodeShellGeo = new THREE.SphereGeometry(0.28, isMobile ? 16 : 24, isMobile ? 16 : 24);
    const nodeHaloGeo = new THREE.TorusGeometry(0.38, 0.014, 12, 48);

    const storyNodes: THREE.Group[] = [];
    const storyNodeMats: THREE.MeshStandardMaterial[] = [];
    const storyShellMats: THREE.MeshPhysicalMaterial[] = [];

    STORY_NODE_POSITIONS.forEach((pos, idx) => {
      const group = new THREE.Group();
      group.position.set(pos[0], pos[1], pos[2]);

      const isTerracotta = idx % 2 === 1;
      const coreMat = new THREE.MeshStandardMaterial({
        color: isTerracotta ? 0xc66b45 : 0xe8dfd0,
        emissive: isTerracotta ? 0xc66b45 : 0x5c584e,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.84,
      });
      const core = new THREE.Mesh(nodeCoreGeo, coreMat);
      group.add(core);

      const shellMat = new THREE.MeshPhysicalMaterial({
        color: 0xf5f1e8,
        roughness: 0.08,
        clearcoat: 1,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      const shell = new THREE.Mesh(nodeShellGeo, shellMat);
      group.add(shell);

      const halo = new THREE.Mesh(nodeHaloGeo, coreMat);
      halo.rotation.x = Math.PI * 0.35 + idx * 0.4;
      group.add(halo);

      rootGroup.add(group);
      storyNodes.push(group);
      storyNodeMats.push(coreMat);
      storyShellMats.push(shellMat);
    });

    const linkSegments = STORY_NODE_POSITIONS.length * 2;
    const linkPositions = new Float32Array(linkSegments * 2 * 3);
    const linkGeo = new THREE.BufferGeometry();
    linkGeo.setAttribute('position', new THREE.BufferAttribute(linkPositions, 3));
    const linkMat = new THREE.LineBasicMaterial({
      color: 0xe5a77e,
      transparent: true,
      opacity: 0.3,
    });
    const linkLines = new THREE.LineSegments(linkGeo, linkMat);
    rootGroup.add(linkLines);

    const pulseGeo = new THREE.SphereGeometry(0.052, 10, 10);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xc66b45,
      transparent: true,
      opacity: 0.92,
    });
    const pulses: THREE.Mesh[] = [];
    for (let i = 0; i < STORY_NODE_POSITIONS.length; i++) {
      const pMesh = new THREE.Mesh(pulseGeo, pulseMat);
      rootGroup.add(pMesh);
      pulses.push(pMesh);
    }

    const particleCount = isMobile ? 60 : 120;
    const pPositions = new Float32Array(particleCount * 3);
    const pColors = new Float32Array(particleCount * 3);
    const cStone = new THREE.Color(0xe8dfd0);
    const cTerra = new THREE.Color(0xc66b45);

    for (let i = 0; i < particleCount; i++) {
      const r = 3.2 + Math.random() * 6.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pPositions[i * 3 + 2] = r * Math.cos(phi);

      const pick = i % 5 === 0 ? cTerra : cStone;
      pColors[i * 3] = pick.r;
      pColors[i * 3 + 1] = pick.g;
      pColors[i * 3 + 2] = pick.b;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    const particleMat = new THREE.PointsMaterial({
      size: isMobile ? 0.038 : 0.03,
      vertexColors: true,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e: PointerEvent) => {
      mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    if (!isMobile) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const camWaypoints = [
      new THREE.Vector3(isMobile ? 0 : -1.8, 0.1, isMobile ? 10.6 : 8.2),
      new THREE.Vector3(-1.2, 0.85, 3.3),
      new THREE.Vector3(1.1, 0.75, 2.2),
      new THREE.Vector3(-1.0, -0.75, 1.5),
      new THREE.Vector3(1.15, -0.65, 3.1),
      new THREE.Vector3(0.0, 1.05, 1.4),
      new THREE.Vector3(0, 0.1, isMobile ? 10.0 : 7.4),
    ];

    const lookWaypoints = [
      new THREE.Vector3(isMobile ? 0 : 0.6, 0, 0),
      new THREE.Vector3(-2.1, 1.0, 0.6),
      new THREE.Vector3(2.1, 0.85, -0.5),
      new THREE.Vector3(-1.9, -0.95, -1.0),
      new THREE.Vector3(2.0, -0.8, 0.7),
      new THREE.Vector3(0.0, 1.35, -1.6),
      new THREE.Vector3(0, 0, 0),
    ];

    const desiredCamPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    const currentLook = new THREE.Vector3(0, 0, 0);

    const clock = new THREE.Clock();
    let rafId = 0;
    let lastDark = themeRef.current === 'dark';

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = prefersReducedMotion ? 0 : clock.getElapsedTime();
      const p = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);
      const sceneF = p * 6;

      const isDark = themeRef.current === 'dark';
      if (isDark !== lastDark) {
        lastDark = isDark;
        emblemMat.map = isDark ? darkTex : lightTex;
        emblemMat.needsUpdate = true;
        outerGlassMat.color.setHex(isDark ? 0x343832 : 0xe8dfd0);
      }

      ambientLight.intensity = THREE.MathUtils.lerp(
        ambientLight.intensity,
        isDark ? 0.65 : 1.0,
        0.08
      );

      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;

      const idxA = Math.min(5, Math.floor(sceneF));
      const idxB = Math.min(6, idxA + 1);
      const localT = THREE.MathUtils.smoothstep(sceneF - idxA, 0, 1);

      desiredCamPos.lerpVectors(camWaypoints[idxA], camWaypoints[idxB], localT);
      desiredCamPos.x += mouse.x * 0.3;
      desiredCamPos.y -= mouse.y * 0.22;

      desiredLook.lerpVectors(lookWaypoints[idxA], lookWaypoints[idxB], localT);

      camera.position.lerp(desiredCamPos, 0.065);
      currentLook.lerp(desiredLook, 0.065);
      camera.lookAt(currentLook);

      const insideFactor =
        THREE.MathUtils.smoothstep(sceneF, 0.25, 0.95) *
        (1 - THREE.MathUtils.smoothstep(sceneF, 5.05, 5.75));
      const portalOpacity = 1 - insideFactor * 0.92;
      emblemMat.opacity = portalOpacity;
      bezelMat.opacity = portalOpacity;
      outerGlassMat.opacity = (isDark ? 0.28 : 0.34) * (1 - insideFactor * 0.85);

      const portalScale = 1 + insideFactor * 1.45;
      outerGlassMesh.scale.setScalar(
        THREE.MathUtils.lerp(outerGlassMesh.scale.x, portalScale, 0.08)
      );

      const gentleTilt = Math.sin(elapsed * 0.5) * 0.14 + mouse.x * 0.16;
      emblemMesh.rotation.y = gentleTilt;
      bezelMesh.rotation.y = gentleTilt;

      rings.forEach((ring, idx) => {
        const spec = ringSpecs[idx];
        ring.rotation.x = spec.tiltX + p * Math.PI * (idx % 2 === 0 ? 0.9 : -0.8);
        ring.rotation.y = spec.tiltY + elapsed * (0.12 + idx * 0.04) + p * Math.PI * 1.5;
      });

      const posAttr = linkGeo.getAttribute('position') as THREE.BufferAttribute;
      storyNodes.forEach((nodeGroup, idx) => {
        const base = STORY_NODE_POSITIONS[idx];
        const floatY = Math.sin(elapsed * 1.0 + idx * 1.3) * 0.07;
        nodeGroup.position.set(base[0], base[1] + floatY, base[2]);
        nodeGroup.rotation.y = elapsed * 0.5 + idx;

        const distFromFocus = Math.abs(sceneF - (idx + 1));
        const activeWeight = Math.max(0, 1 - distFromFocus);
        const targetScale = 1 + activeWeight * 0.72;
        nodeGroup.scale.setScalar(
          THREE.MathUtils.lerp(nodeGroup.scale.x, targetScale, 0.08)
        );
        storyNodeMats[idx].emissiveIntensity = 0.5 + activeWeight * 1.1;

        const baseIdx = idx * 6;
        posAttr.array[baseIdx] = 0;
        posAttr.array[baseIdx + 1] = 0;
        posAttr.array[baseIdx + 2] = 0;
        posAttr.array[baseIdx + 3] = nodeGroup.position.x;
        posAttr.array[baseIdx + 4] = nodeGroup.position.y;
        posAttr.array[baseIdx + 5] = nodeGroup.position.z;

        const nextNode = storyNodes[(idx + 1) % storyNodes.length];
        const peerIdx = (storyNodes.length + idx) * 6;
        posAttr.array[peerIdx] = nodeGroup.position.x;
        posAttr.array[peerIdx + 1] = nodeGroup.position.y;
        posAttr.array[peerIdx + 2] = nodeGroup.position.z;
        posAttr.array[peerIdx + 3] = nextNode.position.x;
        posAttr.array[peerIdx + 4] = nextNode.position.y;
        posAttr.array[peerIdx + 5] = nextNode.position.z;

        const tPulse = (elapsed * 0.65 + idx * 0.21) % 1;
        pulses[idx].position.set(
          nodeGroup.position.x * tPulse,
          nodeGroup.position.y * tPulse,
          nodeGroup.position.z * tPulse
        );
      });
      posAttr.needsUpdate = true;

      particles.rotation.y = elapsed * 0.02 + p * 0.45;
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      if (!isMobile) window.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      darkTex.dispose();
      lightTex.dispose();
      outerGlassGeo.dispose();
      outerGlassMat.dispose();
      bezelGeo.dispose();
      bezelMat.dispose();
      emblemGeo.dispose();
      emblemMat.dispose();
      ringGeo.dispose();
      ringMats.forEach((m) => m.dispose());
      nodeCoreGeo.dispose();
      nodeShellGeo.dispose();
      nodeHaloGeo.dispose();
      storyNodeMats.forEach((m) => m.dispose());
      storyShellMats.forEach((m) => m.dispose());
      linkGeo.dispose();
      linkMat.dispose();
      pulseGeo.dispose();
      pulseMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (!webglSupported) {
    return (
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-[#343832]/30 via-[#E5A77E]/15 to-[#C66B45]/20 blur-3xl" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
    />
  );
};

export default SceneController;
