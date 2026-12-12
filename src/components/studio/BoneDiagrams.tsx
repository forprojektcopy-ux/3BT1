import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { DiagramLabelTask } from '../../types';

interface BoneDiagramsProps {
  task: DiagramLabelTask;
  answers: Record<string, string>;
  activePinId: string | null;
  hoveredPinId?: string | null;
  onSelectPin: (pinId: string) => void;
  showResults: boolean;
}

export function BoneDiagramCanvas({
  task,
  answers,
  activePinId,
  hoveredPinId = null,
  onSelectPin,
  showResults,
}: BoneDiagramsProps) {
  const isLongSection =
    task.diagram === 'long_bone' || task.diagram === 'bone_layers';
  const isClassification = task.diagram === 'connective_classification';
  const isCartilage = task.diagram === 'cartilage_types';
  const isConnectiveFibers = task.diagram === 'connective_fibers';

  return (
    <div className="relative w-full bg-[#f8fafc] border border-slate-200 rounded-2xl overflow-hidden select-none">
      {isLongSection ? (
        <svg
          viewBox="0 0 400 500"
          className="w-full max-h-[430px] mx-auto block"
          role="img"
          aria-label={
            task.diagram === 'bone_layers'
              ? 'Feinbau und Schichten des Röhrenknochens'
              : 'Längsschnitt und Zonen eines Röhrenknochens'
          }
        >
          <defs>
            <linearGradient id="boneOuterGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#e2d9c8" />
              <stop offset="50%" stopColor="#f5efe2" />
              <stop offset="100%" stopColor="#dcd2be" />
            </linearGradient>
            <linearGradient id="yellowMarrowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#eab308" stopOpacity="0.72" />
            </linearGradient>
            <linearGradient id="redMarrowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#dc2626" stopOpacity="0.78" />
              <stop offset="100%" stopColor="#b91c1c" stopOpacity="0.58" />
            </linearGradient>
            <pattern
              id="spongiosaMesh"
              width="10"
              height="10"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 0 5 Q 2.5 0 5 5 T 10 5 M 5 0 Q 10 2.5 5 5 T 5 10"
                fill="none"
                stroke="#b49a78"
                strokeWidth="1.2"
                strokeOpacity="0.7"
              />
            </pattern>
          </defs>

          {/* Subtle medical coordinate grid */}
          <g stroke="#e2e8f0" strokeWidth="0.6" opacity="0.55">
            <line x1="80" y1="0" x2="80" y2="500" />
            <line x1="200" y1="0" x2="200" y2="500" />
            <line x1="320" y1="0" x2="320" y2="500" />
            <line x1="0" y1="125" x2="400" y2="125" />
            <line x1="0" y1="250" x2="400" y2="250" />
            <line x1="0" y1="375" x2="400" y2="375" />
          </g>

          {/* Outer Periost highlight when in bone_layers mode */}
          {task.diagram === 'bone_layers' && (
            <path
              d="M 148 162 L 148 342"
              stroke="#0d9488"
              strokeWidth="4.5"
              strokeLinecap="round"
              opacity="0.85"
            />
          )}

          {/* Outer bone silhouette */}
          <path
            d="M 150 42
               C 122 42, 108 64, 114 92
               C 120 116, 146 132, 152 162
               L 152 342
               C 146 372, 120 388, 115 412
               C 110 440, 128 462, 160 462
               C 178 462, 188 450, 200 450
               C 212 450, 222 462, 240 462
               C 272 462, 290 440, 285 412
               C 280 388, 254 372, 248 342
               L 248 162
               C 254 132, 280 116, 286 92
               C 292 64, 278 42, 250 42
               C 230 42, 218 52, 200 52
               C 182 52, 170 42, 150 42 Z"
            fill="url(#boneOuterGrad)"
            stroke="#64748b"
            strokeWidth="2.4"
          />

          {/* Hyaliner Knorpel top & bottom */}
          <path
            d="M 136 45 C 154 34, 174 34, 200 42 C 226 34, 246 34, 264 45 C 246 53, 226 57, 200 56 C 174 57, 154 53, 136 45 Z"
            fill="#bae6fd"
            stroke="#0284c7"
            strokeWidth="1.6"
          />
          <path
            d="M 142 460 C 160 467, 180 467, 200 458 C 220 467, 240 467, 258 460 C 242 453, 222 450, 200 451 C 178 450, 158 453, 142 460 Z"
            fill="#bae6fd"
            stroke="#0284c7"
            strokeWidth="1.4"
          />

          {/* Spongiosa top & bottom */}
          <path
            d="M 128 70 C 138 56, 172 56, 200 60 C 228 56, 262 56, 272 70 C 274 96, 252 120, 240 144 L 160 144 C 148 120, 126 96, 128 70 Z"
            fill="url(#redMarrowGrad)"
            opacity="0.25"
          />
          <path
            d="M 128 70 C 138 56, 172 56, 200 60 C 228 56, 262 56, 272 70 C 274 96, 252 120, 240 144 L 160 144 C 148 120, 126 96, 128 70 Z"
            fill="url(#spongiosaMesh)"
            stroke="#c2a986"
            strokeWidth="1"
          />
          <path
            d="M 160 360 L 240 360 C 252 384, 274 406, 270 432 C 260 448, 226 448, 200 443 C 174 448, 140 448, 130 432 C 126 406, 148 384, 160 360 Z"
            fill="url(#spongiosaMesh)"
            stroke="#c2a986"
            strokeWidth="1"
          />

          {/* Epiphysenfuge */}
          <path
            d="M 146 138 Q 200 146 254 138"
            fill="none"
            stroke="#0d9488"
            strokeWidth="4"
            strokeDasharray="6 3"
            strokeLinecap="round"
          />

          {/* Kompakta cortical walls */}
          <path
            d="M 154 152 L 176 156 L 176 350 L 154 354 Z"
            fill="#d6ccb8"
            stroke="#8b7e6a"
            strokeWidth="1.2"
          />
          <path
            d="M 246 152 L 224 156 L 224 350 L 246 354 Z"
            fill="#d6ccb8"
            stroke="#8b7e6a"
            strokeWidth="1.2"
          />

          {/* Markhöhle mit Gelbem Knochenmark */}
          <rect
            x="178"
            y="162"
            width="44"
            height="184"
            rx="16"
            fill="url(#yellowMarrowGrad)"
            stroke="#b45309"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />

          {/* Endost inner lining */}
          <rect
            x="176"
            y="160"
            width="48"
            height="188"
            rx="17"
            fill="none"
            stroke={task.diagram === 'bone_layers' ? '#0b2545' : '#94a3b8'}
            strokeWidth={task.diagram === 'bone_layers' ? '2' : '1'}
            strokeDasharray={task.diagram === 'bone_layers' ? '4 2' : undefined}
          />

          {/* Arterie entering shaft */}
          <path
            d="M 278 308 Q 252 308 232 292 T 206 270 M 232 292 Q 218 320 202 332"
            fill="none"
            stroke="#dc2626"
            strokeWidth="2.8"
            strokeLinecap="round"
          />

          {task.diagram === 'long_bone' ? (
            <>
              {/* Proximal Epiphyse bracket on left top */}
              <path
                d="M 102 44 L 86 44 L 86 122 L 102 122"
                fill="none"
                stroke="#0b2545"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* Metaphyse bracket on right upper */}
              <path
                d="M 272 114 L 288 114 L 288 148 L 272 148"
                fill="none"
                stroke="#0d9488"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* Diaphyse bracket on right shaft */}
              <path
                d="M 288 158 L 304 158 L 304 348 L 288 348"
                fill="none"
                stroke="#0b2545"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <line x1="304" y1="253" x2="314" y2="253" stroke="#0b2545" strokeWidth="2.2" />
              {/* Leader lines to Kompakta & Spongiosa */}
              <line x1="162" y1="260" x2="112" y2="260" stroke="#0b2545" strokeWidth="1.5" strokeDasharray="3 2" />
              <line x1="168" y1="95" x2="138" y2="95" stroke="#0b2545" strokeWidth="1.5" strokeDasharray="3 2" />
            </>
          ) : (
            <>
              {/* Distal Epiphyse bracket on left bottom */}
              <path
                d="M 102 380 L 86 380 L 86 460 L 102 460"
                fill="none"
                stroke="#0b2545"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* Leader lines for Periost, Endost, Arterie */}
              <line x1="148" y1="280" x2="108" y2="280" stroke="#0d9488" strokeWidth="1.8" strokeDasharray="3 2" />
              <line x1="176" y1="220" x2="166" y2="220" stroke="#0b2545" strokeWidth="1.8" />
            </>
          )}
        </svg>
      ) : isClassification ? (
        <svg
          viewBox="0 0 600 340"
          className="w-full h-auto block"
          role="img"
          aria-label="Schematische Einteilung des Binde-, Fett- und Stützgewebes"
        >
          {/* Header pill */}
          <rect x="170" y="12" width="260" height="30" rx="10" fill="#0b2545" />
          <text x="300" y="31" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#ffffff">
            EINTEILUNG BINDE- &amp; STÜTZGEWEBE
          </text>

          {/* Branch lines */}
          <path d="M 300 42 L 300 54 M 108 54 L 492 54 M 108 54 L 108 62 M 300 54 L 300 62 M 492 54 L 492 62" stroke="#94a3b8" strokeWidth="2" fill="none" />
          <line x1="108" y1="118" x2="108" y2="244" stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 3" />
          <line x1="492" y1="118" x2="492" y2="244" stroke="#0d9488" strokeWidth="2" strokeDasharray="4 3" />

          {/* Left Column: Fettgewebe (Ast A) */}
          <rect x="28" y="62" width="160" height="56" rx="12" fill="#fef3c7" stroke="#d97706" strokeWidth="1.8" />
          <circle cx="52" cy="90" r="10" fill="#fde047" stroke="#b45309" strokeWidth="1.4" />
          <circle cx="70" cy="84" r="7.5" fill="#fef08a" stroke="#b45309" strokeWidth="1.4" />
          <text x="158" y="94" textAnchor="middle" fontSize="10" fontWeight="700" fill="#92400e">Ast A</text>

          <rect x="28" y="156" width="160" height="58" rx="12" fill="#fffbeb" stroke="#f59e0b" strokeWidth="1.6" />
          <circle cx="54" cy="185" r="11" fill="#ffffff" stroke="#d97706" strokeWidth="1.5" />
          <circle cx="54" cy="185" r="7" fill="#fef08a" />
          <text x="158" y="189" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#b45309">Typ 1</text>

          <rect x="28" y="244" width="160" height="58" rx="12" fill="#ffedd5" stroke="#ea580c" strokeWidth="1.6" />
          <circle cx="54" cy="273" r="11" fill="#fed7aa" stroke="#c2410c" strokeWidth="1.5" />
          <circle cx="50" cy="269" r="2.2" fill="#9a3412" />
          <circle cx="58" cy="276" r="2.2" fill="#9a3412" />
          <circle cx="50" cy="277" r="2" fill="#9a3412" />
          <text x="158" y="277" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#c2410c">Typ 2</text>

          {/* Center Column: Stützgewebe + Interzellularsubstanz (Ast B) */}
          <rect x="216" y="62" width="168" height="56" rx="12" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.8" />
          <rect x="238" y="79" width="24" height="22" rx="6" fill="#bae6fd" stroke="#0369a1" strokeWidth="1.4" />
          <text x="352" y="94" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0369a1">Ast B</text>

          <rect x="206" y="168" width="188" height="134" rx="14" fill="#f1f5f9" stroke="#475569" strokeWidth="1.8" />
          <text x="300" y="190" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0b2545">Interzellularsubstanz</text>
          {/* Steel-concrete bar graphic centered around (300, 238) */}
          <rect x="224" y="210" width="152" height="56" rx="10" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.2" />
          <line x1="234" y1="224" x2="366" y2="224" stroke="#0f172a" strokeWidth="2.4" strokeDasharray="8 4" />
          <line x1="234" y1="252" x2="366" y2="252" stroke="#0f172a" strokeWidth="2.4" strokeDasharray="8 4" />
          <text x="300" y="286" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#475569">Stahlbeton-Prinzip (Abb. 1)</text>

          {/* Right Column: Bindegewebe (Ast C) */}
          <rect x="412" y="62" width="160" height="56" rx="12" fill="#ccfbf1" stroke="#0d9488" strokeWidth="1.8" />
          <line x1="432" y1="84" x2="466" y2="79" stroke="#0f766e" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="432" y1="95" x2="466" y2="91" stroke="#0f766e" strokeWidth="2.2" strokeLinecap="round" />
          <text x="544" y="94" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f766e">Ast C</text>

          <rect x="412" y="156" width="160" height="58" rx="12" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.6" />
          <path d="M 430 180 Q 448 174 464 182 M 430 190 Q 448 184 464 192" stroke="#047857" strokeWidth="1.8" fill="none" />
          <text x="542" y="189" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#065f46">Unterast 1</text>

          <rect x="412" y="244" width="160" height="58" rx="12" fill="#eef2ff" stroke="#4f46e5" strokeWidth="1.6" />
          <path d="M 432 266 L 456 280 M 456 266 L 432 280 M 444 263 L 444 283" stroke="#4338ca" strokeWidth="1.5" />
          <text x="542" y="277" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#312e81">Unterast 2</text>
        </svg>
      ) : isCartilage ? (
        <svg
          viewBox="0 0 600 280"
          className="w-full h-auto block"
          role="img"
          aria-label="Vergleich der 3 Knorpeltypen und Regenerationsregel"
        >
          {/* Column dividers */}
          <rect x="18" y="18" width="180" height="184" rx="14" fill="#fff1f2" stroke="#e11d48" strokeWidth="1.6" />
          <rect x="210" y="18" width="180" height="184" rx="14" fill="#fefce8" stroke="#ca8a04" strokeWidth="1.6" />
          <rect x="402" y="18" width="180" height="184" rx="14" fill="#eff6ff" stroke="#0284c7" strokeWidth="1.6" />

          {/* Histology patterns top */}
          {/* 1. Faserknorpel: dense thick collagen waves */}
          <g stroke="#fb7185" strokeWidth="2.6" fill="none" opacity="0.8">
            <path d="M 34 52 Q 108 40 182 54" />
            <path d="M 34 64 Q 108 52 182 66" />
            <path d="M 34 76 Q 108 64 182 78" />
            <path d="M 34 88 Q 108 76 182 90" />
          </g>
          <circle cx="80" cy="68" r="7" fill="#ffffff" stroke="#be123c" strokeWidth="1.6" />
          <circle cx="136" cy="74" r="7" fill="#ffffff" stroke="#be123c" strokeWidth="1.6" />

          {/* 2. Elastischer Knorpel: dark branching elastic mesh */}
          <g stroke="#475569" strokeWidth="1.5" fill="none" opacity="0.75">
            <path d="M 228 48 Q 270 84 370 50" />
            <path d="M 228 84 Q 300 44 372 86" />
            <path d="M 250 42 L 340 94" />
            <path d="M 350 42 L 250 94" />
          </g>
          <circle cx="272" cy="68" r="8" fill="#ffffff" stroke="#a16207" strokeWidth="1.6" />
          <circle cx="330" cy="70" r="8" fill="#ffffff" stroke="#a16207" strokeWidth="1.6" />

          {/* 3. Hyaliner Knorpel: smooth sparse-fiber matrix with cell pairs */}
          <rect x="418" y="40" width="148" height="58" rx="10" fill="#dbeafe" stroke="#93c5fd" strokeWidth="1" />
          <g fill="#ffffff" stroke="#0369a1" strokeWidth="1.5">
            <circle cx="456" cy="66" r="6" />
            <circle cx="468" cy="68" r="6" />
            <circle cx="522" cy="66" r="6" />
            <circle cx="534" cy="72" r="6" />
          </g>

          {/* Bottom anatomical icons (labels sit well above/below pin center y=162) */}
          <text x="108" y="122" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#9f1239">Knorpeltyp A</text>
          <path d="M 68 162 Q 108 144 148 162 Q 108 178 68 162 Z" fill="#fda4af" stroke="#be123c" strokeWidth="1.4" />

          <text x="300" y="122" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#854d0e">Knorpeltyp B</text>
          <path d="M 262 146 C 250 146, 250 180, 268 180 C 280 180, 278 160, 278 160" fill="none" stroke="#a16207" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="328" y="148" width="16" height="30" rx="4" fill="#fef08a" stroke="#a16207" strokeWidth="1.5" />

          <text x="492" y="122" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#075985">Knorpeltyp C</text>
          <path d="M 468 150 L 492 146 L 516 150 L 510 182 L 474 182 Z" fill="#bfdbfe" stroke="#0284c7" strokeWidth="1.5" />

          {/* Very Important To Know Bottom Banner */}
          <rect x="24" y="216" width="552" height="48" rx="12" fill="#0b2545" />
          <text x="128" y="244" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#5eead4">
            VERY IMPORTANT TO KNOW:
          </text>
          <text x="464" y="244" textAnchor="middle" fontSize="10" fontWeight="600" fill="#e2e8f0">
            Diffusion statt Durchblutung
          </text>
        </svg>
      ) : isConnectiveFibers ? (
        <svg
          viewBox="0 0 600 280"
          className="w-full h-auto block"
          role="img"
          aria-label="Histologischer Vergleich der 4 Bindegewebsarten"
        >
          {/* 4 Quadrants */}
          <rect x="18" y="16" width="268" height="114" rx="14" fill="#fdf2f8" stroke="#db2777" strokeWidth="1.6" />
          <rect x="314" y="16" width="268" height="114" rx="14" fill="#fdf2f8" stroke="#be185d" strokeWidth="1.6" />
          <rect x="18" y="150" width="268" height="114" rx="14" fill="#f8fafc" stroke="#0d9488" strokeWidth="1.6" />
          <rect x="314" y="150" width="268" height="114" rx="14" fill="#eef2ff" stroke="#4f46e5" strokeWidth="1.6" />

          {/* Q1: Parallelfaserig (parallel wavy lines + flat nuclei) */}
          <g stroke="#f472b6" strokeWidth="3" fill="none">
            <path d="M 36 42 Q 150 34 268 44" />
            <path d="M 36 58 Q 150 50 268 60" />
            <path d="M 36 74 Q 150 66 268 76" />
            <path d="M 36 90 Q 150 82 268 92" />
            <path d="M 36 106 Q 150 98 268 108" />
          </g>
          <ellipse cx="90" cy="54" rx="9" ry="2.5" fill="#4c1d95" />
          <ellipse cx="205" cy="86" rx="9" ry="2.5" fill="#4c1d95" />

          {/* Q2: Geflechtartig (criss-crossing bundles) */}
          <g stroke="#ec4899" strokeWidth="4.2" strokeLinecap="round" opacity="0.7" fill="none">
            <path d="M 332 42 L 420 108" />
            <path d="M 470 36 L 560 110" />
            <path d="M 340 106 L 448 40" />
            <path d="M 450 112 L 566 44" />
            <path d="M 380 74 L 520 74" />
          </g>

          {/* Q3: Lockeres Bindegewebe (sparse fibers, lots of light ground substance) */}
          <g stroke="#f472b6" strokeWidth="1.5" opacity="0.7" fill="none">
            <path d="M 38 176 Q 90 198 140 172" />
            <path d="M 160 220 Q 210 185 262 232" />
            <path d="M 48 242 Q 112 215 190 245" />
          </g>
          <circle cx="84" cy="196" r="4" fill="#6b21a8" />
          <circle cx="212" cy="186" r="4" fill="#6b21a8" />
          <circle cx="110" cy="236" r="4" fill="#6b21a8" />

          {/* Q4: Retikuläres Bindegewebe (fine honeycomb/reticulum mesh) */}
          <g stroke="#818cf8" strokeWidth="1.4" fill="none">
            <path d="M 340 180 L 400 205 L 460 178 L 530 205 L 560 178" />
            <path d="M 335 235 L 400 205 L 465 240 L 530 205 L 565 240" />
            <path d="M 400 165 L 400 250 M 460 165 L 465 250 M 530 165 L 530 250" />
          </g>
          <circle cx="400" cy="205" r="4.5" fill="#312e81" />
          <circle cx="530" cy="205" r="4.5" fill="#312e81" />

          {/* Center Matrix Hub */}
          <rect x="220" y="124" width="160" height="32" rx="16" fill="#0b2545" stroke="#0d9488" strokeWidth="2" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 600 260"
          className="w-full max-h-[300px] mx-auto block"
          role="img"
          aria-label="Schematische Darstellung der fünf Knochentypen"
        >
          {[120, 240, 360, 480].map((x) => (
            <line
              key={x}
              x1={x}
              y1="20"
              x2={x}
              y2="240"
              stroke="#e2e8f0"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
          ))}

          {/* 1. Röhrenknochen */}
          <g transform="translate(65, 130)">
            <path
              d="M -14 -72 C -26 -72, -30 -56, -20 -46 L -10 -34 L -10 42 L -22 56 C -30 66, -22 78, -8 76 C -2 75, 2 75, 8 76 C 22 78, 30 66, 22 56 L 10 42 L 10 -34 L 20 -46 C 30 -56, 26 -72, 14 -72 C 6 -72, 2 -65, -4 -66 C -8 -68, -10 -72, -14 -72 Z"
              fill="#f1e9d8"
              stroke="#475569"
              strokeWidth="2.2"
            />
          </g>

          {/* 2. Kurze Knochen */}
          <g transform="translate(180, 130)">
            <rect x="-32" y="-34" width="28" height="24" rx="7" fill="#f1e9d8" stroke="#475569" strokeWidth="2" />
            <rect x="2" y="-36" width="28" height="26" rx="7" fill="#e8dec9" stroke="#475569" strokeWidth="2" />
            <rect x="-34" y="-4" width="30" height="26" rx="7" fill="#e8dec9" stroke="#475569" strokeWidth="2" />
            <rect x="2" y="-2" width="30" height="28" rx="7" fill="#f1e9d8" stroke="#475569" strokeWidth="2" />
          </g>

          {/* 3. Flacher Knochen (Sternum) */}
          <g transform="translate(300, 130)">
            <path
              d="M -24 -64 L 24 -64 L 30 -34 L 15 -24 L 18 46 L 0 74 L -18 46 L -15 -24 L -30 -34 Z"
              fill="#f1e9d8"
              stroke="#475569"
              strokeWidth="2.2"
            />
            <line x1="-15" y1="-24" x2="15" y2="-24" stroke="#94a3b8" strokeWidth="1.5" />
          </g>

          {/* 4. Irregulärer Knochen (Wirbel) */}
          <g transform="translate(420, 130)">
            <path
              d="M -26 -24 C -26 -42, 26 -42, 26 -24 C 26 -10, 18 0, 28 8 L 50 10 L 46 24 L 20 18 L 8 64 L -8 64 L -20 18 L -46 24 L -50 10 L -28 8 C -18 0, -26 -10, -26 -24 Z"
              fill="#f1e9d8"
              stroke="#475569"
              strokeWidth="2.2"
            />
            <ellipse cx="0" cy="4" rx="11" ry="9" fill="#ffffff" stroke="#64748b" strokeWidth="1.8" />
          </g>

          {/* 5. Sesambein (Patella in Sehne) */}
          <g transform="translate(534, 130)">
            <path
              d="M -14 -72 Q 0 -30 -18 0 Q -20 35 -12 72 L 12 72 Q 20 35 18 0 Q 0 -30 14 -72 Z"
              fill="#cbd5e1"
              fillOpacity="0.55"
              stroke="#64748b"
              strokeWidth="1.8"
              strokeDasharray="4 3"
            />
            <path
              d="M -22 -14 C -22 -30, 22 -30, 22 -14 C 22 6, 10 26, 0 28 C -10 26, -22 6, -22 -14 Z"
              fill="#f1e9d8"
              stroke="#0b2545"
              strokeWidth="2.4"
            />
          </g>
        </svg>
      )}

      {/* Interactive Pin Markers */}
      {task.pins.map((pin) => {
        const assigned = answers[pin.id];
        const isActive = activePinId === pin.id;
        const isHoveredDrop = hoveredPinId === pin.id;
        const isCorrect = assigned === pin.correctLabel;

        let markerStyle =
          'bg-[#0b2545] text-white border-white hover:scale-110';
        if (showResults) {
          markerStyle = isCorrect
            ? 'bg-emerald-600 text-white border-white'
            : 'bg-red-600 text-white border-white';
        } else if (isHoveredDrop) {
          markerStyle =
            'bg-[#0d9488] text-white border-white ring-4 ring-emerald-400/60 scale-125 shadow-lg';
        } else if (isActive) {
          markerStyle =
            'bg-[#0d9488] text-white border-white ring-4 ring-[#0d9488]/30 scale-110';
        } else if (assigned) {
          markerStyle = 'bg-emerald-700 text-white border-white';
        }

        return (
          <motion.button
            key={`${pin.id}-${assigned || 'empty'}`}
            type="button"
            data-drop-task={task.id}
            data-drop-pin={pin.id}
            onClick={() => onSelectPin(pin.id)}
            initial={assigned && !showResults ? { scale: 1.25 } : false}
            animate={{ scale: isHoveredDrop ? 1.25 : isActive ? 1.1 : 1 }}
            whileTap={{ scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
            aria-label={`Punkt ${pin.number}${assigned ? `: ${assigned}` : ''}`}
            className={`absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 font-mono text-xs sm:text-sm font-bold shadow-md flex items-center justify-center cursor-pointer transition-colors ${markerStyle}`}
          >
            {showResults ? (
              isCorrect ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <XCircle className="w-4 h-4" />
              )
            ) : (
              pin.number
            )}
          </motion.button>
        );
      })}
    </div>
  );
}
