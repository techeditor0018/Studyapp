import type { DerivationDiagramId } from '../types';

interface Props {
  diagramId: DerivationDiagramId;
  activeHighlight?: string;
  isDark: boolean;
  caption?: string;
}

/**
 * Theme-aligned schematic SVG diagrams for CBSE Class 12 Physics & Chemistry derivations.
 * Uses only Warm Ivory / Forest Charcoal surfaces, Forest Green primary strokes, and warm Ochre secondary strokes.
 */
export function DerivationDiagram({ diagramId, activeHighlight = '', isDark, caption }: Props) {
  const bg = isDark ? '#161917' : '#F1ECE3';
  const surface = isDark ? '#232A25' : '#E5E0D5';
  const ink = isDark ? '#EFECE6' : '#232624';
  const muted = isDark ? '#989C95' : '#6D746F';
  const green = isDark ? '#4E8B6B' : '#2E5A44';
  const ochre = isDark ? '#D8A657' : '#C88F3B';
  const line = isDark ? '#4A524C' : '#9B9486';

  const hi = (key: string) => activeHighlight.toLowerCase().includes(key.toLowerCase());

  const renderGraphic = () => {
    switch (diagramId) {
      case 'dipole_axial':
        return (
          <>
            <line x1="30" y1="100" x2="330" y2="100" stroke={line} strokeDasharray="4 4" strokeWidth="1.2" />
            <line x1="80" y1="100" x2="170" y2="100" stroke={hi('dipole') ? ochre : green} strokeWidth="2.5" />
            <circle cx="80" cy="100" r="10" fill={surface} stroke={green} strokeWidth="2" />
            <text x="80" y="104" textAnchor="middle" fill={ink} fontSize="11" fontWeight="600">−q</text>
            <circle cx="170" cy="100" r="10" fill={surface} stroke={ochre} strokeWidth="2" />
            <text x="170" y="104" textAnchor="middle" fill={ink} fontSize="11" fontWeight="600">+q</text>
            <circle cx="125" cy="100" r="3" fill={ink} />
            <text x="125" y="120" textAnchor="middle" fill={muted} fontSize="10">O (2a)</text>
            {/* p vector */}
            <line x1="98" y1="138" x2="152" y2="138" stroke={green} strokeWidth="2" />
            <polygon points="152,134 160,138 152,142" fill={green} />
            <text x="125" y="153" textAnchor="middle" fill={green} fontSize="10" fontWeight="600">p̂</text>
            {/* Point P & fields */}
            <circle cx="265" cy="100" r="4" fill={ink} />
            <text x="265" y="120" textAnchor="middle" fill={ink} fontSize="11" fontWeight="600">P</text>
            <line x1="265" y1="100" x2="325" y2="100" stroke={hi('plus') || hi('result') ? green : line} strokeWidth={hi('plus') ? '3.2' : '2.2'} />
            <polygon points="323,96 333,100 323,104" fill={hi('plus') || hi('result') ? green : line} />
            <text x="305" y="88" textAnchor="middle" fill={green} fontSize="10" fontWeight="600">E₊q</text>
            <line x1="265" y1="100" x2="220" y2="100" stroke={hi('minus') ? ochre : line} strokeWidth={hi('minus') ? '3.2' : '2.2'} />
            <polygon points="222,96 212,100 222,104" fill={hi('minus') ? ochre : line} />
            <text x="234" y="88" textAnchor="middle" fill={ochre} fontSize="10" fontWeight="600">E₋q</text>
            {/* r span */}
            <line x1="125" y1="62" x2="265" y2="62" stroke={hi('dist') ? ochre : muted} strokeWidth="1.2" />
            <text x="195" y="55" textAnchor="middle" fill={muted} fontSize="10">r</text>
          </>
        );

      case 'gauss_wire':
      case 'solenoid_ampere':
        return (
          <>
            <rect x="110" y="34" width="140" height="122" rx="14" fill={surface} fillOpacity="0.55" stroke={hi('gauss') || hi('loop') ? ochre : green} strokeWidth="2" strokeDasharray="5 3" />
            <line x1="180" y1="14" x2="180" y2="176" stroke={green} strokeWidth="4" />
            {[40, 68, 96, 124, 152].map((y) => (
              <text key={y} x="190" y={y} fill={ochre} fontSize="11" fontWeight="700">+</text>
            ))}
            <line x1="180" y1="95" x2="295" y2="95" stroke={green} strokeWidth="2.2" />
            <polygon points="293,91 303,95 293,99" fill={green} />
            <text x="275" y="85" fill={green} fontSize="10" fontWeight="600">E⃗ ∥ dA⃗</text>
            <line x1="180" y1="34" x2="180" y2="10" stroke={ochre} strokeWidth="1.8" opacity="0.5" />
            <text x="18" y="28" fill={muted} fontSize="10" fontFamily="monospace">
              {diagramId === 'gauss_wire' ? 'Gaussian Cylinder (r, L)' : 'Amperian Loop (n turns/m)'}
            </text>
            <text x="118" y="172" fill={ink} fontSize="10">Φ = ∮ E·dA</text>
          </>
        );

      case 'capacitor_parallel':
        return (
          <>
            <rect x="105" y="32" width="12" height="128" rx="2" fill={green} />
            <rect x="243" y="32" width="12" height="128" rx="2" fill={ochre} />
            <rect x="155" y="42" width="50" height="108" rx="3" fill={surface} stroke={line} strokeDasharray="3 3" />
            <text x="180" y="100" textAnchor="middle" fill={muted} fontSize="10">K / ε₀</text>
            {[55, 80, 105, 130].map((y) => (
              <g key={y}>
                <line x1="120" y1={y} x2="238" y2={y} stroke={green} strokeWidth="1.4" opacity="0.7" />
                <polygon points={`234,${y - 3} 241,${y} 234,${y + 3}`} fill={green} opacity="0.7" />
              </g>
            ))}
            <text x="90" y="100" textAnchor="end" fill={green} fontSize="12" fontWeight="700">+Q</text>
            <text x="270" y="100" fill={ochre} fontSize="12" fontWeight="700">−Q</text>
            <line x1="111" y1="176" x2="249" y2="176" stroke={muted} strokeWidth="1.2" />
            <text x="180" y="190" textAnchor="middle" fill={ink} fontSize="10">separation d · area A</text>
          </>
        );

      case 'drift_velocity':
      case 'wheatstone_bridge':
        return diagramId === 'drift_velocity' ? (
          <>
            <rect x="50" y="55" width="260" height="80" rx="12" fill={surface} stroke={green} strokeWidth="2" />
            <line x1="90" y1="32" x2="270" y2="32" stroke={ochre} strokeWidth="2.2" />
            <polygon points="268,28 278,32 268,36" fill={ochre} />
            <text x="180" y="24" textAnchor="middle" fill={ochre} fontSize="10" fontWeight="600">Applied E⃗</text>
            {[110, 175, 240].map((x) => (
              <g key={x}>
                <circle cx={x} cy="95" r="7" fill={green} />
                <text x={x} y="98" textAnchor="middle" fill="#FFFFFF" fontSize="9">e⁻</text>
                <line x1={x - 9} y1="95" x2={x - 28} y2="95" stroke={green} strokeWidth="1.8" />
                <polygon points={`${x - 26},92 ${x - 33},95 ${x - 26},98`} fill={green} />
              </g>
            ))}
            <text x="180" y="156" textAnchor="middle" fill={ink} fontSize="10">I = n e A v_d · v_d opposite to E⃗</text>
          </>
        ) : (
          <>
            <polygon points="180,26 290,95 180,164 70,95" fill="none" stroke={green} strokeWidth="2.2" />
            <line x1="180" y1="26" x2="180" y2="164" stroke={ochre} strokeWidth="2" />
            <circle cx="180" cy="95" r="14" fill={surface} stroke={ochre} strokeWidth="2" />
            <text x="180" y="99" textAnchor="middle" fill={ink} fontSize="11" fontWeight="600">G</text>
            <text x="118" y="54" fill={ink} fontSize="11" fontWeight="600">R₁</text>
            <text x="234" y="54" fill={ink} fontSize="11" fontWeight="600">R₂</text>
            <text x="118" y="142" fill={ink} fontSize="11" fontWeight="600">R₃</text>
            <text x="234" y="142" fill={ink} fontSize="11" fontWeight="600">R₄</text>
            <text x="180" y="186" textAnchor="middle" fill={muted} fontSize="10">Balanced: I_g = 0 ⇒ R₁/R₂ = R₃/R₄</text>
          </>
        );

      case 'biot_savart_loop':
        return (
          <>
            <ellipse cx="120" cy="96" rx="34" ry="62" fill="none" stroke={green} strokeWidth="3" />
            <line x1="120" y1="96" x2="290" y2="96" stroke={line} strokeDasharray="4 4" strokeWidth="1.2" />
            <line x1="120" y1="34" x2="260" y2="96" stroke={ochre} strokeWidth="2" />
            <circle cx="260" cy="96" r="4" fill={ink} />
            <text x="260" y="114" textAnchor="middle" fill={ink} fontSize="11" fontWeight="600">P (x)</text>
            <text x="106" y="70" textAnchor="end" fill={green} fontSize="10" fontWeight="600">R</text>
            <text x="195" y="58" fill={ochre} fontSize="10">r = √(R² + x²)</text>
            <line x1="260" y1="96" x2="315" y2="96" stroke={green} strokeWidth="2.5" />
            <polygon points="313,92 323,96 313,100" fill={green} />
            <text x="295" y="84" fill={green} fontSize="10" fontWeight="600">B⃗_axis</text>
          </>
        );

      case 'lcr_resonance':
        return (
          <>
            <line x1="44" y1="158" x2="316" y2="158" stroke={line} strokeWidth="1.4" />
            <line x1="44" y1="158" x2="44" y2="28" stroke={line} strokeWidth="1.4" />
            <path d="M 55 150 Q 130 142 180 38 Q 230 142 305 150" fill="none" stroke={green} strokeWidth="2.6" />
            <line x1="180" y1="38" x2="180" y2="158" stroke={ochre} strokeDasharray="4 4" strokeWidth="1.8" />
            <circle cx="180" cy="38" r="4" fill={ochre} />
            <text x="180" y="176" textAnchor="middle" fill={ochre} fontSize="10" fontWeight="600">ω₀ = 1/√(LC)</text>
            <text x="26" y="42" fill={muted} fontSize="10">I</text>
            <text x="308" y="176" fill={muted} fontSize="10">ω</text>
            <text x="188" y="52" fill={green} fontSize="10">I_max = V/R</text>
          </>
        );

      case 'lens_maker':
      case 'prism_refraction':
      case 'ydse_optics':
        if (diagramId === 'prism_refraction') {
          return (
            <>
              <polygon points="180,32 108,158 252,158" fill={surface} stroke={green} strokeWidth="2.2" />
              <line x1="42" y1="126" x2="132" y2="112" stroke={green} strokeWidth="2.2" />
              <line x1="132" y1="112" x2="228" y2="112" stroke={ochre} strokeWidth="2.2" />
              <line x1="228" y1="112" x2="318" y2="134" stroke={green} strokeWidth="2.2" />
              <text x="180" y="56" textAnchor="middle" fill={ink} fontSize="11" fontWeight="600">A</text>
              <text x="80" y="108" fill={green} fontSize="10">i</text>
              <text x="276" y="114" fill={green} fontSize="10">e</text>
              <text x="180" y="178" textAnchor="middle" fill={muted} fontSize="10">A + δ = i + e</text>
            </>
          );
        }
        if (diagramId === 'ydse_optics') {
          return (
            <>
              <line x1="90" y1="24" x2="90" y2="62" stroke={ink} strokeWidth="4" />
              <line x1="90" y1="74" x2="90" y2="118" stroke={ink} strokeWidth="4" />
              <line x1="90" y1="130" x2="90" y2="168" stroke={ink} strokeWidth="4" />
              <line x1="292" y1="24" x2="292" y2="168" stroke={line} strokeWidth="3" />
              <line x1="90" y1="68" x2="292" y2="54" stroke={green} strokeWidth="2" />
              <line x1="90" y1="124" x2="292" y2="54" stroke={ochre} strokeWidth="2" />
              <circle cx="292" cy="54" r="3.5" fill={green} />
              <text x="74" y="72" textAnchor="end" fill={ink} fontSize="10">S₁</text>
              <text x="74" y="128" textAnchor="end" fill={ink} fontSize="10">S₂</text>
              <text x="304" y="58" fill={ink} fontSize="10">P (y)</text>
              <text x="192" y="182" textAnchor="middle" fill={muted} fontSize="10">β = λD / d · Path diff = d sin θ</text>
            </>
          );
        }
        return (
          <>
            <line x1="30" y1="96" x2="330" y2="96" stroke={line} strokeDasharray="4 4" strokeWidth="1.2" />
            <path d="M 180 28 Q 214 96 180 164 Q 146 96 180 28 Z" fill={surface} stroke={green} strokeWidth="2.2" />
            <circle cx="62" cy="96" r="4" fill={ochre} />
            <text x="62" y="114" textAnchor="middle" fill={ink} fontSize="10">O (u)</text>
            <line x1="62" y1="96" x2="180" y2="54" stroke={green} strokeWidth="2" />
            <line x1="180" y1="54" x2="300" y2="96" stroke={ochre} strokeWidth="2" />
            <circle cx="300" cy="96" r="4" fill={green} />
            <text x="300" y="114" textAnchor="middle" fill={ink} fontSize="10">I (v)</text>
            <text x="180" y="184" textAnchor="middle" fill={muted} fontSize="10">1/f = (n − 1)(1/R₁ − 1/R₂)</text>
          </>
        );

      case 'photoelectric_effect':
        return (
          <>
            <line x1="48" y1="156" x2="312" y2="156" stroke={line} strokeWidth="1.4" />
            <line x1="48" y1="156" x2="48" y2="26" stroke={line} strokeWidth="1.4" />
            <line x1="120" y1="156" x2="290" y2="38" stroke={green} strokeWidth="2.6" />
            <line x1="120" y1="156" x2="66" y2="192" stroke={ochre} strokeWidth="1.6" strokeDasharray="4 3" />
            <circle cx="120" cy="156" r="4" fill={ochre} />
            <text x="120" y="172" textAnchor="middle" fill={ochre} fontSize="10" fontWeight="600">ν₀</text>
            <text x="208" y="84" fill={green} fontSize="10" fontWeight="600">slope = h</text>
            <text x="18" y="38" fill={muted} fontSize="10">K_max</text>
            <text x="304" y="172" fill={muted} fontSize="10">ν</text>
          </>
        );

      case 'first_order_kinetics':
      case 'arrhenius_plot':
      case 'raoult_law':
        return (
          <>
            <line x1="48" y1="154" x2="312" y2="154" stroke={line} strokeWidth="1.4" />
            <line x1="48" y1="154" x2="48" y2="28" stroke={line} strokeWidth="1.4" />
            {diagramId === 'raoult_law' ? (
              <>
                <line x1="48" y1="154" x2="312" y2="68" stroke={green} strokeWidth="2.3" />
                <line x1="48" y1="88" x2="312" y2="154" stroke={ochre} strokeWidth="2.3" />
                <line x1="48" y1="88" x2="312" y2="68" stroke={ink} strokeWidth="2" strokeDasharray="5 3" />
                <text x="180" y="64" textAnchor="middle" fill={ink} fontSize="10">P_total = P₁°x₁ + P₂°x₂</text>
                <text x="48" y="172" fill={muted} fontSize="10">x₁=0</text>
                <text x="292" y="172" fill={muted} fontSize="10">x₁=1</text>
              </>
            ) : (
              <>
                <line x1="56" y1="42" x2="296" y2="146" stroke={green} strokeWidth="2.6" />
                <circle cx="56" cy="42" r="3.5" fill={ochre} />
                <text x="64" y="42" fill={ochre} fontSize="10">
                  {diagramId === 'arrhenius_plot' ? 'ln A' : 'ln[R]₀'}
                </text>
                <text x="210" y="92" fill={green} fontSize="10" fontWeight="600">
                  {diagramId === 'arrhenius_plot' ? 'slope = −Eₐ/R' : 'slope = −k'}
                </text>
                <text x="278" y="172" fill={muted} fontSize="10">
                  {diagramId === 'arrhenius_plot' ? '1/T' : 't'}
                </text>
              </>
            )}
          </>
        );

      case 'nernst_cell':
        return (
          <>
            <rect x="52" y="72" width="90" height="84" rx="8" fill={surface} stroke={green} strokeWidth="2" />
            <rect x="218" y="72" width="90" height="84" rx="8" fill={surface} stroke={ochre} strokeWidth="2" />
            <rect x="92" y="52" width="10" height="72" fill={green} />
            <rect x="258" y="52" width="10" height="72" fill={ochre} />
            <path d="M 122 108 L 122 60 L 238 60 L 238 108" fill="none" stroke={line} strokeWidth="6" />
            <path d="M 97 52 L 97 26 L 263 26 L 263 52" fill="none" stroke={ink} strokeWidth="1.8" />
            <circle cx="180" cy="26" r="12" fill={bg} stroke={green} strokeWidth="1.8" />
            <text x="180" y="30" textAnchor="middle" fill={green} fontSize="10" fontWeight="700">V</text>
            <text x="97" y="172" textAnchor="middle" fill={green} fontSize="10" fontWeight="600">Anode (−)</text>
            <text x="263" y="172" textAnchor="middle" fill={ochre} fontSize="10" fontWeight="600">Cathode (+)</text>
            <text x="180" y="80" textAnchor="middle" fill={muted} fontSize="9">Salt bridge</text>
          </>
        );

      case 'sn2_mechanism':
      default:
        return (
          <>
            <circle cx="180" cy="96" r="18" fill={surface} stroke={green} strokeWidth="2.2" />
            <text x="180" y="100" textAnchor="middle" fill={ink} fontSize="12" fontWeight="700">C</text>
            <circle cx="76" cy="96" r="14" fill={bg} stroke={green} strokeWidth="2" />
            <text x="76" y="100" textAnchor="middle" fill={green} fontSize="10" fontWeight="700">Nu⁻</text>
            <line x1="94" y1="96" x2="156" y2="96" stroke={green} strokeWidth="2" strokeDasharray="4 3" />
            <polygon points="154,92 162,96 154,100" fill={green} />
            <circle cx="284" cy="96" r="14" fill={bg} stroke={ochre} strokeWidth="2" />
            <text x="284" y="100" textAnchor="middle" fill={ochre} fontSize="10" fontWeight="700">X⁻</text>
            <line x1="202" y1="96" x2="262" y2="96" stroke={ochre} strokeWidth="2" strokeDasharray="4 3" />
            <polygon points="260,92 268,96 260,100" fill={ochre} />
            <text x="180" y="152" textAnchor="middle" fill={muted} fontSize="10">Backside attack → Walden inversion (1-step)</text>
          </>
        );
    }
  };

  return (
    <figure className="space-y-2">
      <svg
        viewBox="0 0 360 198"
        className="w-full h-56 sm:h-64 rounded-xl border border-[var(--border-soft)]"
        style={{ background: bg }}
        role="img"
        aria-label={caption || `Schematic diagram for ${diagramId.replace(/_/g, ' ')}`}
      >
        {renderGraphic()}
      </svg>
      {caption && <figcaption className="text-xs desk-text-muted leading-relaxed">{caption}</figcaption>}
    </figure>
  );
}
