import React, { useState } from 'react';
import { BookOpenCheck, Bone, Lightbulb } from 'lucide-react';
import type { SummarySection } from '../../types';

interface SummaryModuleProps {
  intro: string;
  sections: SummarySection[];
  sourceNote: string;
  summaryKind?: 'bone' | 'connective_tissue' | 'vascular';
  summaryTitle?: string;
  summaryBadge?: string;
  heroImageUrl?: string;
  heroImageAlt?: string;
  slideCount?: number;
}

const IMG_BONE_HERO = '/src/assets/images/anatomy_bone_hero_1797007995497.jpg';
const IMG_SKELETON_TYPES = '/src/assets/images/anatomy_skeleton_types_1797007995714.jpg';
const IMG_XRAY_EPIPHYSIS = '/src/assets/images/anatomy_xray_epiphysis_1797007996412.jpg';

const BONE_TYPE_MATRIX = [
  {
    type: 'Röhrenknochen',
    features: 'Hohl · 2 verdickte Enden · außen dicht (Kompakta) · innen locker (Spongiosa)',
    examples: 'Humerus (Oberarm), Ulna (Elle), Radius (Speiche), Femur (Oberschenkel), Tibia (Schienbein), Fibula (Wadenbein)',
  },
  {
    type: 'Kurze Knochen',
    features: 'Würfel- bis quaderförmig · dünnere Außenschicht · keine scharfe Grenze zu Spongiosa',
    examples: 'Karpalknochen (Handwurzelknochen), Tarsalknochen (Fußwurzelknochen)',
  },
  {
    type: 'Platte Knochen',
    features: 'Flach, kompakt · feste Außenschicht · schmale Innenschicht',
    examples: 'Sternum (Brustbein), Scapula (Schulterblätter), Costae (Rippen), Os ilium (Darmbeinschaufel)',
  },
  {
    type: 'Irreguläre Knochen',
    features: 'Unregelmäßig geformt · passen in kein Schema',
    examples: 'Wirbel der Wirbelsäule',
  },
  {
    type: 'Sesambeine',
    features: 'Klein, in Muskelsehnen eingebettet · Anzahl variabel (Ausnahme: Kniescheiben)',
    examples: 'Patella (Kniescheibe)',
  },
];

const CONNECTIVE_TISSUE_MATRIX = [
  {
    type: 'Hyaliner Knorpel',
    features: 'Bläulich-weiß, glatt, druckelastisch, durchscheinend · keine Blutgefäße (Perichondrium ernährt)',
    examples: 'Gelenkflächen, Rippenknorpel, Luftröhre (Trachea), Bronchien, Nasenscheidewand, kindliches Skelett',
  },
  {
    type: 'Elastischer Knorpel',
    features: 'Gelblich, reich an elastischen Fasern · flexibel & biegeelastisch · kehrt in Ausgangsform zurück',
    examples: 'Ohrmuschel, äußerer Gehörgang, Kehldeckel (Epiglottis)',
  },
  {
    type: 'Faserknorpel',
    features: 'Dichte Kollagenfaserbündel · extrem zug-, scher- und druckbelastbar',
    examples: 'Bandscheiben (Anulus fibrosus), Menisken im Kniegelenk, Schambeinfuge (Symphyse)',
  },
  {
    type: 'Lockeres Bindegewebe',
    features: 'Zellreich, viel Grundsubstanz, lockeres Netz aus Fasern · Verschiebe-, Polster- & Wasserspeicherfunktion',
    examples: 'Zwischen Organen, unter der Haut (Subcutis-Übergang), um Blutgefäße & Nerven',
  },
  {
    type: 'Straffes parallelfaseriges BG',
    features: 'Extrem faserreich, zellarm · Kollagenfasern verlaufen parallel in Hauptzugrichtung',
    examples: 'Sehnen (Muskel → Knochen), Bänder (Knochen ↔ Knochen)',
  },
  {
    type: 'Straffes geflechtartiges BG',
    features: 'Dichte, geflechtartig gekreuzte Kollagenfasern · hält Zugkräften aus verschiedenen Richtungen stand',
    examples: 'Lederhaut (Dermis), Organkapseln, harte Hirnhaut (Dura mater), Sklera',
  },
  {
    type: 'Retikuläres Bindegewebe',
    features: 'Dreidimensionales Netzwerk aus Retikulumzellen & Gitterfasern · Bildungs- & Aufenthaltsort von Abwehrzellen',
    examples: 'Rotes Knochenmark, Lymphknoten, Milz, Mandeln',
  },
];

const VASCULAR_TYPE_MATRIX = [
  {
    type: 'Arterien (z. B. Aorta, A. pulmonalis)',
    features: 'Führen vom Herzen weg · sehr dicke Tunica media (glatte Muskulatur + elastische Fasern) · Windkesselfunktion',
    examples: 'Aorta (O₂-reich, Körperkreislauf) · A. pulmonalis (O₂-arm, Lungenkreislauf)',
  },
  {
    type: 'Venen (z. B. V. cava, Beinvenen)',
    features: 'Führen zum Herzen hin · dünnere Tunica media · Venenklappen in der Intima · Muskelpumpe (Insuffizienz → Varikosis)',
    examples: 'V. cava superior/inferior (O₂-arm) · V. pulmonalis (O₂-reich)',
  },
  {
    type: 'Kontinuierliche Kapillaren (Typ A)',
    features: 'Geschlossenes Endothel (tight & adherens junctions) · enger Interzellularspalt · durchgehende Basalmembran',
    examples: 'Skelettmuskel, Herzmuskel, Lunge, Gehirn (Blut-Hirn-Schranke)',
  },
  {
    type: 'Fenestrierte Kapillaren (Typ B)',
    features: 'Endothel mit großen Poren (Fenestrae) + Interzellularspalten · durchgehende Basalmembran',
    examples: 'Nierenglomeruli, Darmschleimhaut, endokrine Drüsen',
  },
  {
    type: 'Diskontinuierliche Kapillaren (Typ C)',
    features: 'Lückenhafte Basalmembran · große inter- und intrazelluläre Lücken & breite Spalten',
    examples: 'Leber, Milz, rotes Knochenmark',
  },
  {
    type: 'Sonderschaltungen & Vasa Vasorum',
    features: 'Pfortadersystem (2 Kapillarnetze) · AV-, arterielle & venöse Anastomosen · Wandversorgung über VVI, VVE & VVV',
    examples: 'Darm→Leber (Pfortader) · Haut-AV-Anastomose · Wand großer Arterien/Venen',
  },
];

export function SummaryModule({
  intro,
  sections,
  sourceNote,
  summaryKind = 'bone',
  summaryTitle = 'Aufbau & Funktion unserer Knochen',
  summaryBadge,
  heroImageUrl,
  heroImageAlt,
  slideCount = 12,
}: SummaryModuleProps) {
  const [heroErr, setHeroErr] = useState(false);
  const [xrayErr, setXrayErr] = useState(false);
  const [typesErr, setTypesErr] = useState(false);

  const isConnective = summaryKind === 'connective_tissue';
  const isVascular = summaryKind === 'vascular';
  const resolvedHeroUrl = heroImageUrl || IMG_BONE_HERO;
  const resolvedHeroAlt =
    heroImageAlt || 'Anatomischer Längsschnitt eines Röhrenknochens';
  const resolvedBadge =
    summaryBadge || `Prüfungs-Synthese · Alle ${slideCount} PowerPoint-Folien`;

  const scrollToSection = (id: string) => {
    const el = document.getElementById(`summary-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Visual Intro Split Hero */}
      <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-5 sm:p-8 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0d9488] mb-2">
                <BookOpenCheck className="w-4 h-4 shrink-0" />
                <span>{resolvedBadge}</span>
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#0b2545] text-balance leading-tight">
                {summaryTitle}
              </h3>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed mt-3 max-w-2xl">
                {intro}
              </p>
            </div>

            {/* Mobile-Friendly Quick Chapter Navigation */}
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-2">
                Direkt zum Kapitel springen:
              </p>
              <div className="flex flex-wrap gap-2">
                {sections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => scrollToSection(sec.id)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-[#0d9488] text-xs font-semibold text-[#0b2545] cursor-pointer transition-colors"
                  >
                    <span className="font-mono text-[#0d9488]">{sec.number}</span>
                    <span className="truncate max-w-[180px]">{sec.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#f4f7f6] border-t lg:border-t-0 lg:border-l border-slate-200 relative min-h-[200px] sm:min-h-[260px]">
            {!heroErr ? (
              <img
                src={resolvedHeroUrl}
                alt={resolvedHeroAlt}
                referrerPolicy="no-referrer"
                onError={() => setHeroErr(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center p-6 text-[#0b2545]">
                <Bone className="w-12 h-12 text-[#0d9488] mb-2" />
                <span className="font-display font-bold text-sm">
                  {summaryTitle}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Visual Comparison & Mnemonics Section */}
      {isVascular ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {/* Card 1: Arterie vs. Vene & Windkessel / Muskelpumpe */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#0d9488]">Folien 3–6 · Kernmechanismen</p>
              <h4 className="font-display text-lg font-bold text-[#0b2545] mt-0.5">
                Windkesselfunktion &amp; Venen-Muskelpumpe
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5 space-y-1">
                <div className="text-xs sm:text-sm font-bold text-rose-950">
                  Arterien · Windkessel
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  <strong>Systole:</strong> Elastische Tunica media dehnt sich und speichert Druck. <strong>Diastole:</strong> Aortenklappe schließt, Wand zieht sich elastisch zusammen → <strong>kontinuierlicher Fluss</strong>.
                </p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-1">
                <div className="text-xs sm:text-sm font-bold text-sky-950">
                  Venen · Muskelpumpe &amp; Varikosis
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  <strong>Kontraktion:</strong> Obere Klappe auf, untere zu. <strong>Entspannung:</strong> Obere zu gegen Rückfluss. Sinkt die <strong>Wandspannung ↓</strong> → Insuffizienz / schwere Varikosis.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 leading-relaxed">
              <strong className="text-[#0b2545]">Prüfungsfalle Kreislauf (Folie 1):</strong>{' '}
              Die <strong>A. pulmonalis</strong> transportiert Blut VOM Herzen weg (daher Arterie), obwohl es sauerstoffarm ist. Die <strong>V. pulmonalis</strong> bringt sauerstoffreiches Blut ZUM linken Vorhof!
            </div>
          </div>

          {/* Card 2: 3 Kapillartypen & Vasa Vasorum */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#0d9488]">Folien 7–9 · Mikrozirkulation &amp; Wandversorgung</p>
              <h4 className="font-display text-lg font-bold text-[#0b2545] mt-0.5">
                3 Kapillartypen &amp; Vasa Vasorum
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="text-xs font-bold text-emerald-950">A · Kontinuierlich</div>
                <p className="text-[11px] text-slate-700 mt-1 leading-relaxed">
                  Tight &amp; adherens junctions, <strong>durchgehende Basalmembran</strong>.
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <div className="text-xs font-bold text-amber-950">B · Fenestriert</div>
                <p className="text-[11px] text-slate-700 mt-1 leading-relaxed">
                  <strong>Fenestrae (Poren)</strong> + weiterhin durchgehende Basalmembran.
                </p>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
                <div className="text-xs font-bold text-indigo-950">C · Diskontinuierlich</div>
                <p className="text-[11px] text-slate-700 mt-1 leading-relaxed">
                  <strong>Lückenhafte Basalmembran</strong> + große Endothel-Lücken.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 leading-relaxed">
              <strong className="text-[#0b2545]">Vasa Vasorum („Gefäße der Gefäße“):</strong>{' '}
              <strong>VVI</strong> (vom Arterienlumen) · <strong>VVE</strong> (von außen) · <strong>VVV</strong> (Abfluss in Begleitvene).
            </div>
          </div>
        </div>
      ) : isConnective ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {/* Card 1: Stahlbeton-Prinzip (Folie 4) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#0d9488]">Folie 4 · Aufbau-Prinzip</p>
              <h4 className="font-display text-lg font-bold text-[#0b2545] mt-0.5">
                Interzellularsubstanz: Das Stahlbeton-Prinzip
              </h4>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <svg
                viewBox="0 0 360 72"
                className="w-full h-16"
                role="img"
                aria-label="Schema Grundsubstanz als Beton plus Fasern als Zugstahl"
              >
                <rect x="6" y="10" width="136" height="52" rx="10" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.6" />
                <text x="74" y="32" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0c4a6e">Grundsubstanz</text>
                <text x="74" y="48" textAnchor="middle" fontSize="9.5" fill="#0369a1">Gel („Beton“) · Druckfest</text>

                <text x="157" y="41" textAnchor="middle" fontSize="16" fontWeight="800" fill="#0b2545">+</text>

                <rect x="172" y="10" width="182" height="52" rx="10" fill="#d1fae5" stroke="#0d9488" strokeWidth="1.6" />
                <line x1="184" y1="22" x2="342" y2="22" stroke="#0d9488" strokeWidth="2.5" strokeDasharray="5 3" />
                <text x="263" y="39" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065f46">3 Faser-Arten („Stahl“)</text>
                <text x="263" y="53" textAnchor="middle" fontSize="9.5" fill="#047857">Kollagen · Elastisch · Retikulär</text>
              </svg>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="font-display text-sm font-bold text-[#0b2545]">
                  Grundsubstanz
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  <strong>Wasser, Glykoproteine &amp; Proteoglykane</strong> machen sie zähflüssig → sorgt für den <strong>Stoffaustausch</strong> zwischen Zellen &amp; Blut.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="font-display text-sm font-bold text-[#0b2545]">
                  Fasern &amp; Zellen
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  <strong>Kollagen</strong> (Sehnen), <strong>Elastisch</strong> (Arterien/Pulsschlag), <strong>Retikulär</strong> (Fett-/Lymphnetz). Ortsständige Zellen vs. Makrophagen.
                </p>
              </div>
            </div>
          </div>

          {/* Card 2: Fettgewebe & Knorpel-Merksatz (Folien 7-8 & 15) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#0d9488]">Folien 7–8 &amp; 15 · Prüfungs-Merksätze</p>
              <h4 className="font-display text-lg font-bold text-[#0b2545] mt-0.5">
                Fettgewebe &amp; Knorpel-Regeneration
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                <div className="text-xs sm:text-sm font-bold text-amber-950">
                  Weißes Fett (stoffwechselaktiv)
                </div>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  <strong>Speicherfett</strong> (Energie &amp; Wärme) vs. <strong>Baufett</strong> (Niere, Augenhöhle). Bildet <strong>Östrogen, Leptin &amp; Zytokine</strong>.
                </p>
              </div>
              <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-3.5">
                <div className="text-xs sm:text-sm font-bold text-orange-950">
                  Braunes Fettgewebe
                </div>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  Erzeugt direkt <strong>Wärme statt ATP</strong> („Babyspeck“ bei Säuglingen) — schützt vor Auskühlung.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-1">
              <div className="text-xs sm:text-sm font-bold text-rose-950">
                Schwamm-Prinzip &amp; Regel: KEINE Blutgefäße!
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                Knorpel presst bei Belastung Wasser aus und saugt es bei Entlastung ein (<strong>Diffusion</strong>) → da <strong>keine Blutgefäße</strong> existieren, erfolgt kaum Regeneration.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {/* B-K-B & K-S-M-S-K with Clean Schematic Diagrams */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#0d9488]">Folie 6 · Merksätze</p>
              <h4 className="font-display text-lg font-bold text-[#0b2545] mt-0.5">
                Bänder &amp; Sehnen sicher unterscheiden
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <svg
                  viewBox="0 0 180 48"
                  className="w-full h-11"
                  role="img"
                  aria-label="Schema Knochen Band Knochen"
                >
                  <rect x="6" y="10" width="44" height="28" rx="8" fill="#e2d9c8" stroke="#0b2545" strokeWidth="1.8" />
                  <line x1="50" y1="24" x2="130" y2="24" stroke="#0d9488" strokeWidth="5" strokeLinecap="round" />
                  <rect x="130" y="10" width="44" height="28" rx="8" fill="#e2d9c8" stroke="#0b2545" strokeWidth="1.8" />
                  <text x="28" y="28" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0b2545">K</text>
                  <text x="90" y="15" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0d9488">BAND</text>
                  <text x="152" y="28" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0b2545">K</text>
                </svg>
                <div className="font-mono text-base font-extrabold text-[#0b2545] tracking-wider">
                  B-K-B
                </div>
                <div className="text-xs font-semibold text-[#0d9488]">
                  Knochen – Band – Knochen
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Bindegewebsartige Strukturen, die zwei Knochen verbinden und Gelenke stabilisieren.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <svg
                  viewBox="0 0 180 48"
                  className="w-full h-11"
                  role="img"
                  aria-label="Schema Knochen Sehne Muskel Sehne Knochen"
                >
                  <rect x="4" y="12" width="30" height="24" rx="6" fill="#e2d9c8" stroke="#0b2545" strokeWidth="1.6" />
                  <line x1="34" y1="24" x2="58" y2="24" stroke="#0d9488" strokeWidth="3.5" />
                  <ellipse cx="90" cy="24" rx="32" ry="13" fill="#fca5a5" stroke="#b91c1c" strokeWidth="1.6" />
                  <line x1="122" y1="24" x2="146" y2="24" stroke="#0d9488" strokeWidth="3.5" />
                  <rect x="146" y="12" width="30" height="24" rx="6" fill="#e2d9c8" stroke="#0b2545" strokeWidth="1.6" />
                  <text x="90" y="28" textAnchor="middle" fontSize="10" fontWeight="700" fill="#7f1d1d">MUSKEL</text>
                </svg>
                <div className="font-mono text-base font-extrabold text-[#0b2545] tracking-wider">
                  K-S-M-S-K
                </div>
                <div className="text-xs font-semibold text-[#0d9488]">
                  Knochen–Sehne–Muskel–Sehne–Knochen
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Übertragen Muskelkraft direkt auf Knochen (z. B. Quadrizepssehne mit Patella).
                </p>
              </div>
            </div>
          </div>

          {/* Visual Epiphysenfuge X-ray Comparison */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#0d9488]">Folie 5 · Röntgen-Check</p>
              <h4 className="font-display text-lg font-bold text-[#0b2545] mt-0.5">
                Epiphysenfuge offen oder geschlossen?
              </h4>
            </div>

            {!xrayErr && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900 aspect-[16/9]">
                <img
                  src={IMG_XRAY_EPIPHYSIS}
                  alt="Vergleich offene Epiphysenfuge links und geschlossene Fuge rechts"
                  referrerPolicy="no-referrer"
                  onError={() => setXrayErr(true)}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                <div className="text-xs sm:text-sm font-bold text-emerald-900">
                  Links: Offene Fuge
                </div>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  Dunkle Knorpellinie im Röntgenbild → <strong>Knochen wächst noch.</strong>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-xs sm:text-sm font-bold text-[#0b2545]">
                  Rechts: „Epiphyseal scar“
                </div>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  Komplett verknöcherte Linie → <strong>Wachstum abgeschlossen.</strong>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Editorial Numbered Sections */}
      <div className="space-y-5 sm:space-y-6">
        {sections.map((section) => (
          <article
            id={`summary-${section.id}`}
            key={section.id}
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-4 sm:space-y-5 scroll-mt-24"
          >
            <div className="border-b border-slate-100 pb-3.5 sm:pb-4">
              <div className="text-xs font-mono font-bold text-[#0d9488] tabular-nums mb-1">
                Kapitel {section.number}
              </div>
              <h4 className="font-display text-lg sm:text-xl font-bold text-[#0b2545]">
                {section.title}
              </h4>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                {section.lead}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {section.keyPoints.map((kp, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-4"
                >
                  <h5 className="font-display text-sm font-bold text-[#0b2545]">
                    {kp.term}
                  </h5>
                  <p className="text-sm text-slate-700 leading-relaxed mt-1">
                    {kp.detail}
                  </p>
                </div>
              ))}
            </div>

            {section.examTip && (
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-950">
                <Lightbulb className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold">Prüfungstipp: </strong>
                  <span>{section.examTip}</span>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>

      {/* Visual Type Atlas (Cards on Mobile, Clean Table on Desktop) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-5">
        {isVascular ? (
          <div>
            <p className="text-xs font-semibold text-[#0d9488]">Folien 1–9 · Prüfungsmatrix</p>
            <h4 className="font-display text-xl font-bold text-[#0b2545] mt-0.5">
              Alle Blutgefäße, Kapillartypen &amp; Schaltungen im Überblick
            </h4>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Direkter Struktur-, Funktions- und Ortsvergleich für Arterien, Venen, alle drei Kapillartypen, Pfortader/Anastomosen und Vasa vasorum.
            </p>
          </div>
        ) : isConnective ? (
          <div>
            <p className="text-xs font-semibold text-[#0d9488]">Folien 9–22 · Prüfungsmatrix</p>
            <h4 className="font-display text-xl font-bold text-[#0b2545] mt-0.5">
              Alle 3 Knorpeltypen &amp; 4 Bindegewebsarten im Überblick
            </h4>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Hyaliner, elastischer und Faserknorpel sowie lockeres, straffes parallelfaseriges, straffes geflechtartiges und retikuläres Bindegewebe.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold text-[#0d9488]">Folien 7–12 · Prüfungsmatrix</p>
              <h4 className="font-display text-xl font-bold text-[#0b2545] mt-0.5">
                Alle 5 Knochentypen im Überblick
              </h4>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Röhrenknochen, kurze Knochen, platte Knochen, irreguläre Knochen und
                Sesambeine mit ihren lateinischen Fachbegriffen.
              </p>
            </div>

            {!typesErr && (
              <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 bg-[#f8fafc]">
                <img
                  src={IMG_SKELETON_TYPES}
                  alt="Übersicht der fünf menschlichen Knochentypen: Femur, Karpalknochen, Scapula, Wirbel, Patella"
                  referrerPolicy="no-referrer"
                  onError={() => setTypesErr(true)}
                  className="w-full max-h-[240px] object-contain mx-auto"
                />
              </div>
            )}
          </div>
        )}

        {/* Mobile Card Stack (no horizontal scroll on phones) */}
        <div className="grid grid-cols-1 gap-3 md:hidden">
          {(isVascular
            ? VASCULAR_TYPE_MATRIX
            : isConnective
            ? CONNECTIVE_TISSUE_MATRIX
            : BONE_TYPE_MATRIX
          ).map((row, idx) => (
            <div
              key={row.type}
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-base text-[#0b2545]">
                  {row.type}
                </span>
                <span className="font-mono text-xs font-bold text-[#0d9488] tabular-nums">
                  0{idx + 1}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {row.features}
              </p>
              <p className="text-xs font-semibold text-[#0b2545] pt-1 border-t border-slate-200/70">
                Vorkommen / Beispiele: {row.examples}
              </p>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 pr-4">
                  {isVascular ? 'Gefäß / Typ' : isConnective ? 'Gewebeart' : 'Knochentyp'}
                </th>
                <th className="py-3 px-4">Merkmale aus der PowerPoint</th>
                <th className="py-3 pl-4">
                  {isVascular
                    ? 'Beispiele / Organvorkommen'
                    : isConnective
                    ? 'Typisches Vorkommen im Körper'
                    : 'Lateinische & deutsche Beispiele'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {(isVascular
                ? VASCULAR_TYPE_MATRIX
                : isConnective
                ? CONNECTIVE_TISSUE_MATRIX
                : BONE_TYPE_MATRIX
              ).map((row) => (
                <tr key={row.type} className="align-top">
                  <td className="py-3.5 pr-4 font-display font-bold text-[#0b2545] whitespace-nowrap">
                    {row.type}
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 leading-relaxed">
                    {row.features}
                  </td>
                  <td className="py-3.5 pl-4 text-slate-800 font-medium leading-relaxed">
                    {row.examples}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
          {sourceNote}
        </p>
      </div>
    </div>
  );
}
