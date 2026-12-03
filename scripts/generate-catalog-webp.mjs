import fs from "fs/promises";
import path from "path";
import sharp from "sharp";

const outDir = path.join(process.cwd(), "public", "images", "webp");

const ASSETS = [
  {
    name: "acc-bows-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FFF5F7"/>
          <stop offset="100%" stop-color="#FCE7F3"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="1200" fill="url(#bg1)"/>
      <circle cx="980" cy="200" r="180" fill="#FF4053" opacity="0.08"/>
      <circle cx="180" cy="980" r="220" fill="#00AAFF" opacity="0.08"/>
      <rect x="130" y="150" width="940" height="820" rx="48" fill="#FFFFFF" stroke="#F3D1DC" stroke-width="6"/>
      ${[
        { x: 310, y: 320, c: "#FF4053" },
        { x: 600, y: 320, c: "#00AAFF" },
        { x: 890, y: 320, c: "#FFB800" },
        { x: 310, y: 560, c: "#04E061" },
        { x: 600, y: 560, c: "#965EEB" },
        { x: 890, y: 560, c: "#FF6B9D" },
        { x: 310, y: 800, c: "#00B4D8" },
        { x: 600, y: 800, c: "#FB8500" },
        { x: 890, y: 800, c: "#E63946" },
      ]
        .map(
          (b) => `<g transform="translate(${b.x},${b.y})">
            <path d="M-95,-55 C-45,-85 -15,-25 0,0 C-15,25 -45,85 -95,55 C-115,20 -115,-20 -95,-55 Z" fill="${b.c}"/>
            <path d="M95,-55 C45,-85 15,-25 0,0 C15,25 45,85 95,55 C115,20 115,-20 95,-55 Z" fill="${b.c}"/>
            <path d="M-25,20 L-55,95 L-15,82 L0,30 Z" fill="${b.c}" opacity="0.88"/>
            <path d="M25,20 L55,95 L15,82 L0,30 Z" fill="${b.c}" opacity="0.88"/>
            <rect x="-20" y="-22" width="40" height="44" rx="12" fill="#FFFFFF" opacity="0.35"/>
            <rect x="-16" y="-18" width="32" height="36" rx="10" fill="${b.c}" stroke="#FFFFFF" stroke-width="3"/>
          </g>`
        )
        .join("")}
      <rect x="180" y="1010" width="840" height="84" rx="42" fill="#1A1A1A"/>
      <text x="600" y="1063" font-family="Arial, sans-serif" font-size="34" font-weight="bold" fill="#FFFFFF" text-anchor="middle">24-PC GROSGRAIN RIBBON BOW GIFT SET</text>
    </svg>`,
  },
  {
    name: "acc-bows-2.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="#FFF9EC"/>
      <rect x="140" y="140" width="920" height="920" rx="56" fill="#FFFFFF" stroke="#FDE68A" stroke-width="8"/>
      <g transform="translate(600,530) scale(2.3)">
        <path d="M-110,-65 C-50,-95 -18,-28 0,0 C-18,28 -50,95 -110,65 C-132,25 -132,-25 -110,-65 Z" fill="#FF4053"/>
        <path d="M110,-65 C50,-95 18,-28 0,0 C18,28 50,95 110,65 C132,25 132,-25 110,-65 Z" fill="#FF4053"/>
        <rect x="-24" y="-26" width="48" height="52" rx="14" fill="#E02E40" stroke="#FFF" stroke-width="4"/>
      </g>
      <text x="600" y="920" font-family="Arial, sans-serif" font-size="38" font-weight="bold" fill="#222" text-anchor="middle">Soft Lined Non-Slip Alligator Clip Detail</text>
      <text x="600" y="975" font-family="Arial, sans-serif" font-size="28" fill="#666" text-anchor="middle">Gentle on baby curls, braids &amp; natural hair</text>
    </svg>`,
  },
  {
    name: "wp-safari-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <pattern id="linen" width="24" height="24" patternUnits="userSpaceOnUse">
          <rect width="24" height="24" fill="#F7F3E8"/>
          <path d="M0 12 H24 M12 0 V24" stroke="#EDE6D3" stroke-width="1"/>
        </pattern>
        <pattern id="safariTile" width="600" height="600" patternUnits="userSpaceOnUse">
          <rect width="600" height="600" fill="url(#linen)"/>
          <!-- Acacia Tree -->
          <path d="M130 240 L130 165 L95 135 M130 175 L168 140" stroke="#8C6239" stroke-width="8" stroke-linecap="round" fill="none"/>
          <ellipse cx="130" cy="128" rx="78" ry="24" fill="#6B8E6E"/>
          <ellipse cx="95" cy="142" rx="48" ry="16" fill="#81A684"/>
          <ellipse cx="168" cy="138" rx="52" ry="16" fill="#587B5B"/>
          <!-- Friendly Giraffe -->
          <path d="M400 340 L422 175 L452 175 L442 340 Z" fill="#E3A857"/>
          <ellipse cx="445" cy="168" rx="28" ry="18" fill="#E3A857"/>
          <ellipse cx="402" cy="355" rx="52" ry="30" fill="#E3A857"/>
          <line x1="368" y1="380" x2="364" y2="455" stroke="#C98A3B" stroke-width="9" stroke-linecap="round"/>
          <line x1="392" y1="382" x2="392" y2="455" stroke="#E3A857" stroke-width="9" stroke-linecap="round"/>
          <line x1="425" y1="382" x2="425" y2="455" stroke="#E3A857" stroke-width="9" stroke-linecap="round"/>
          <line x1="444" y1="378" x2="450" y2="455" stroke="#C98A3B" stroke-width="9" stroke-linecap="round"/>
          <circle cx="426" cy="220" r="8" fill="#A86820"/>
          <circle cx="436" cy="265" r="10" fill="#A86820"/>
          <circle cx="422" cy="308" r="9" fill="#A86820"/>
          <circle cx="395" cy="352" r="11" fill="#A86820"/>
          <circle cx="456" cy="164" r="3.5" fill="#222"/>
          <!-- Baby Elephant -->
          <ellipse cx="195" cy="450" rx="68" ry="48" fill="#8E9AAF"/>
          <circle cx="255" cy="428" r="36" fill="#8E9AAF"/>
          <ellipse cx="232" cy="428" rx="22" ry="28" fill="#7A869B"/>
          <path d="M285 435 Q312 455 298 480" stroke="#8E9AAF" stroke-width="14" stroke-linecap="round" fill="none"/>
          <circle cx="268" cy="420" r="4" fill="#1D2432"/>
          <rect x="148" y="485" width="16" height="38" rx="7" fill="#7A869B"/>
          <rect x="178" y="488" width="16" height="38" rx="7" fill="#8E9AAF"/>
          <rect x="212" y="488" width="16" height="38" rx="7" fill="#8E9AAF"/>
          <rect x="238" y="485" width="16" height="38" rx="7" fill="#7A869B"/>
          <!-- Botanical tufts & sun -->
          <circle cx="515" cy="95" r="32" fill="#F4C95D" opacity="0.55"/>
          <path d="M70 540 Q80 512 90 540 Q100 508 110 540" stroke="#6B8E6E" stroke-width="5" fill="none" stroke-linecap="round"/>
          <path d="M475 535 Q485 507 495 535 Q505 505 515 535" stroke="#6B8E6E" stroke-width="5" fill="none" stroke-linecap="round"/>
        </pattern>
      </defs>
      <rect width="1200" height="1200" fill="url(#safariTile)"/>
    </svg>`,
  },
  {
    name: "wp-safari-2.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="900" fill="#F7F3E8"/>
      <!-- Wall Safari Preview -->
      <circle cx="280" cy="260" r="70" fill="#F4C95D" opacity="0.45"/>
      <ellipse cx="860" cy="310" rx="150" ry="44" fill="#6B8E6E"/>
      <line x1="860" y1="350" x2="860" y2="510" stroke="#8C6239" stroke-width="14"/>
      <ellipse cx="420" cy="520" rx="110" ry="78" fill="#8E9AAF"/>
      <circle cx="515" cy="485" r="58" fill="#8E9AAF"/>
      <!-- Kids Crib / Wood Floor Room Mockup -->
      <rect y="860" width="1200" height="40" fill="#FFFFFF"/>
      <rect y="900" width="1200" height="300" fill="#D9B382"/>
      <rect x="240" y="590" width="560" height="300" rx="20" fill="#FFFFFF" stroke="#D4A373" stroke-width="14"/>
      ${Array.from({ length: 9 }, (_, i) => `<line x1="${290 + i * 56}" y1="600" x2="${290 + i * 56}" y2="830" stroke="#D4A373" stroke-width="10"/>`).join("")}
      <rect x="250" y="790" width="540" height="55" rx="12" fill="#A8DADC"/>
    </svg>`,
  },
  {
    name: "acc-backpack-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="#EBF8FF"/>
      <circle cx="600" cy="560" r="440" fill="#FFFFFF"/>
      <!-- Backpack -->
      <path d="M300 320 C300 190 660 190 660 320 L690 830 C690 890 640 930 580 930 L380 930 C320 930 270 890 270 830 Z" fill="#00AAFF"/>
      <!-- Dino Spikes -->
      <polygon points="480,145 450,225 510,225" fill="#04E061"/>
      <polygon points="390,175 370,245 425,235" fill="#04E061"/>
      <polygon points="570,175 535,235 590,245" fill="#04E061"/>
      <!-- Front Pocket -->
      <rect x="330" y="540" width="300" height="310" rx="46" fill="#0088CC"/>
      <path d="M350 640 H610" stroke="#FFB800" stroke-width="10" stroke-dasharray="16 10"/>
      <circle cx="420" cy="400" r="26" fill="#FFFFFF"/>
      <circle cx="426" cy="400" r="13" fill="#111"/>
      <circle cx="540" cy="400" r="26" fill="#FFFFFF"/>
      <circle cx="546" cy="400" r="13" fill="#111"/>
      <!-- Matching Insulated Lunch Bag -->
      <rect x="740" y="560" width="250" height="290" rx="38" fill="#04E061" stroke="#03B84F" stroke-width="8"/>
      <path d="M805 560 C805 495 925 495 925 560" stroke="#1A1A1A" stroke-width="16" fill="none"/>
      <rect x="780" y="640" width="170" height="140" rx="24" fill="#FFFFFF" opacity="0.9"/>
      <text x="865" y="725" font-family="Arial, sans-serif" font-size="34" font-weight="bold" fill="#039840" text-anchor="middle">LUNCH</text>
      <rect x="200" y="1010" width="800" height="82" rx="41" fill="#0F172A"/>
      <text x="600" y="1062" font-family="Arial, sans-serif" font-size="33" font-weight="bold" fill="#FFFFFF" text-anchor="middle">WATERPROOF BACKPACK + THERMAL LUNCH BAG</text>
    </svg>`,
  },
  {
    name: "acc-backpack-2.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="#F0FDF4"/>
      <rect x="180" y="160" width="840" height="860" rx="48" fill="#FFFFFF" stroke="#BBF7D0" stroke-width="8"/>
      <path d="M430 280 C390 450 390 680 440 850" stroke="#00AAFF" stroke-width="64" stroke-linecap="round" fill="none"/>
      <path d="M770 280 C810 450 810 680 760 850" stroke="#00AAFF" stroke-width="64" stroke-linecap="round" fill="none"/>
      <rect x="405" y="530" width="390" height="36" rx="18" fill="#FF4053"/>
      <text x="600" y="965" font-family="Arial, sans-serif" font-size="36" font-weight="bold" fill="#1E293B" text-anchor="middle">Breathable S-Curve Padded Chest Buckle Straps</text>
    </svg>`,
  },
  {
    name: "wp-clouds-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <pattern id="cloudTile" width="600" height="600" patternUnits="userSpaceOnUse">
          <rect width="600" height="600" fill="#EAF4FB"/>
          <!-- Fluffy Clouds -->
          <g fill="#FFFFFF">
            <path d="M70 190 Q70 150 112 150 Q130 118 170 128 Q208 118 225 152 Q258 156 258 190 Z"/>
            <path d="M360 460 Q360 420 402 420 Q420 388 460 398 Q498 388 515 422 Q548 426 548 460 Z"/>
            <path d="M60 510 Q60 480 92 480 Q108 458 138 466 Q168 460 180 485 Q205 488 205 510 Z" opacity="0.85"/>
          </g>
          <!-- Hot Air Balloon 1 -->
          <g transform="translate(430,195)">
            <ellipse cx="0" cy="0" rx="64" ry="76" fill="#F5B7B1"/>
            <path d="M-28,-70 Q0,0 -16,74 M28,-70 Q0,0 16,74" stroke="#FFF" stroke-width="8" fill="none"/>
            <line x1="-18" y1="74" x2="-12" y2="104" stroke="#8C6239" stroke-width="3"/>
            <line x1="18" y1="74" x2="12" y2="104" stroke="#8C6239" stroke-width="3"/>
            <rect x="-18" y="104" width="36" height="26" rx="6" fill="#D4A373"/>
          </g>
          <!-- Hot Air Balloon 2 -->
          <g transform="translate(215,355) scale(0.82)">
            <ellipse cx="0" cy="0" rx="64" ry="76" fill="#F9E2AE"/>
            <path d="M-30,-68 Q0,0 -16,74 M30,-68 Q0,0 16,74" stroke="#7FB3D5" stroke-width="10" fill="none"/>
            <line x1="-18" y1="74" x2="-12" y2="104" stroke="#8C6239" stroke-width="3"/>
            <line x1="18" y1="74" x2="12" y2="104" stroke="#8C6239" stroke-width="3"/>
            <rect x="-18" y="104" width="36" height="26" rx="6" fill="#C68B59"/>
          </g>
          <!-- Golden Stars -->
          <circle cx="310" cy="95" r="7" fill="#F4D03F"/>
          <circle cx="535" cy="335" r="6" fill="#F4D03F"/>
          <circle cx="95" cy="310" r="8" fill="#F4D03F"/>
          <circle cx="315" cy="545" r="6" fill="#F4D03F"/>
        </pattern>
      </defs>
      <rect width="1200" height="1200" fill="url(#cloudTile)"/>
    </svg>`,
  },
  {
    name: "wp-clouds-2.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="#EAF4FB"/>
      <path d="M0 0 L860 0 L860 1200 L0 1200 Z" fill="#EAF4FB"/>
      <path d="M860 0 L1200 340 L860 340 Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="6"/>
      <circle cx="450" cy="430" r="150" fill="#F5B7B1"/>
      <rect x="415" y="620" width="70" height="52" rx="12" fill="#D4A373"/>
      <text x="600" y="1040" font-family="Arial, sans-serif" font-size="38" font-weight="bold" fill="#1E3A5F" text-anchor="middle">Self-Adhesive Peel &amp; Stick Backing — Zero Glue Mess</text>
    </svg>`,
  },
  {
    name: "acc-baby-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="#FDF8F3"/>
      <rect x="140" y="150" width="920" height="840" rx="52" fill="#FFFFFF" stroke="#EEDFD0" stroke-width="8"/>
      <!-- Folded Muslin Swaddle -->
      <rect x="220" y="290" width="380" height="480" rx="36" fill="#E8D5C4"/>
      <path d="M220 430 H600 M220 610 H600" stroke="#D5B9A1" stroke-width="6" stroke-dasharray="10 10"/>
      <!-- Knotted Beanie -->
      <path d="M680 450 C680 310 920 310 920 450 Z" fill="#A3B18A"/>
      <circle cx="800" cy="310" r="28" fill="#849669"/>
      <rect x="670" y="435" width="260" height="42" rx="20" fill="#849669"/>
      <!-- Anti-scratch Mittens & Wooden Teether -->
      <ellipse cx="730" cy="640" rx="55" ry="70" fill="#F4ACB7"/>
      <ellipse cx="875" cy="640" rx="55" ry="70" fill="#F4ACB7"/>
      <circle cx="805" cy="810" r="56" fill="none" stroke="#C68B59" stroke-width="22"/>
      <rect x="210" y="1025" width="780" height="80" rx="40" fill="#3D405B"/>
      <text x="600" y="1076" font-family="Arial, sans-serif" font-size="33" font-weight="bold" fill="#FFFFFF" text-anchor="middle">5-PC BAMBOO MUSLIN NEWBORN WELCOME SET</text>
    </svg>`,
  },
  {
    name: "wp-space-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <pattern id="spaceTile" width="600" height="600" patternUnits="userSpaceOnUse">
          <rect width="600" height="600" fill="#162447"/>
          <!-- Constellations -->
          <polyline points="80,90 145,65 205,115 170,175" fill="none" stroke="#3B5998" stroke-width="2" stroke-dasharray="6 6"/>
          <circle cx="80" cy="90" r="5" fill="#FFF"/>
          <circle cx="145" cy="65" r="6" fill="#F7B731"/>
          <circle cx="205" cy="115" r="5" fill="#FFF"/>
          <circle cx="170" cy="175" r="4" fill="#FFF"/>
          <!-- Ringed Saturn -->
          <g transform="translate(445,165) rotate(-18)">
            <circle cx="0" cy="0" r="54" fill="#F7B731"/>
            <ellipse cx="0" cy="4" rx="105" ry="22" fill="none" stroke="#E8EEF1" stroke-width="10"/>
          </g>
          <!-- Space Rocket -->
          <g transform="translate(195,395) rotate(28)">
            <path d="M0,-90 C38,-40 42,35 34,75 L-34,75 C-42,35 -38,-40 0,-90 Z" fill="#FFFFFF"/>
            <path d="M0,-90 C22,-60 26,-35 28,-25 L-28,-25 C-26,-35 -22,-60 0,-90 Z" fill="#FF4053"/>
            <circle cx="0" cy="12" r="19" fill="#00AAFF" stroke="#1F4068" stroke-width="6"/>
            <polygon points="-34,42 -62,86 -32,75" fill="#FF4053"/>
            <polygon points="34,42 62,86 32,75" fill="#FF4053"/>
            <path d="M-18,76 L0,122 L18,76 Z" fill="#FFB800"/>
          </g>
          <!-- Teal Planet -->
          <circle cx="455" cy="455" r="44" fill="#00B4D8"/>
          <path d="M416 445 Q455 470 494 445" stroke="#90E0EF" stroke-width="8" fill="none"/>
          <circle cx="320" cy="295" r="5" fill="#F7B731"/>
          <circle cx="545" cy="545" r="6" fill="#FFFFFF"/>
          <circle cx="65" cy="535" r="5" fill="#F7B731"/>
        </pattern>
      </defs>
      <rect width="1200" height="1200" fill="url(#spaceTile)"/>
    </svg>`,
  },
  {
    name: "wp-space-2.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="880" fill="#162447"/>
      <circle cx="320" cy="280" r="82" fill="#F7B731"/>
      <ellipse cx="320" cy="285" rx="155" ry="30" fill="none" stroke="#FFF" stroke-width="12"/>
      <circle cx="850" cy="230" r="56" fill="#00B4D8"/>
      <rect y="880" width="1200" height="320" fill="#E2E8F0"/>
      <rect x="260" y="660" width="680" height="240" rx="28" fill="#FFFFFF" stroke="#94A3B8" stroke-width="10"/>
      <rect x="280" y="740" width="640" height="150" rx="18" fill="#3B82F6"/>
    </svg>`,
  },
  {
    name: "acc-watch-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="#F0F9FF"/>
      <!-- Sport Watch -->
      <rect x="290" y="190" width="150" height="800" rx="46" fill="#00AAFF"/>
      <circle cx="365" cy="570" r="145" fill="#0F172A" stroke="#38BDF8" stroke-width="16"/>
      <text x="365" y="590" font-family="monospace" font-size="68" font-weight="bold" fill="#04E061" text-anchor="middle">10:45</text>
      <!-- Polarized Sunglasses -->
      <g transform="translate(550,490)">
        <rect x="0" y="0" width="220" height="160" rx="48" fill="#1E293B" stroke="#FF4053" stroke-width="20"/>
        <rect x="275" y="0" width="220" height="160" rx="48" fill="#1E293B" stroke="#FF4053" stroke-width="20"/>
        <path d="M220 55 Q248 30 275 55" stroke="#FF4053" stroke-width="22" fill="none"/>
      </g>
      <rect x="200" y="1025" width="800" height="80" rx="40" fill="#0F172A"/>
      <text x="600" y="1076" font-family="Arial, sans-serif" font-size="33" font-weight="bold" fill="#FFFFFF" text-anchor="middle">LED SPORT WATCH + UV400 FLEXIBLE SUNGLASSES</text>
    </svg>`,
  },
  {
    name: "wp-dino-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <pattern id="dinoTile" width="600" height="600" patternUnits="userSpaceOnUse">
          <rect width="600" height="600" fill="#EEF5EE"/>
          <!-- Tropical Monstera Leaves -->
          <ellipse cx="115" cy="145" rx="68" ry="42" transform="rotate(-30 115 145)" fill="#90A955" opacity="0.75"/>
          <ellipse cx="490" cy="465" rx="74" ry="44" transform="rotate(25 490 465)" fill="#4F772D" opacity="0.7"/>
          <!-- Friendly Brontosaurus -->
          <path d="M165 445 Q175 360 260 365 Q325 370 345 225 Q352 185 392 190 Q415 194 410 218 Q382 225 376 265 Q368 415 320 455 L165 455 Z" fill="#6A994E"/>
          <rect x="195" y="450" width="24" height="58" rx="10" fill="#4F772D"/>
          <rect x="285" y="450" width="24" height="58" rx="10" fill="#4F772D"/>
          <circle cx="392" cy="202" r="4.5" fill="#1B2A13"/>
          <!-- Triceratops Accent -->
          <ellipse cx="445" cy="195" rx="62" ry="40" fill="#D4A373"/>
          <circle cx="385" cy="188" r="32" fill="#D4A373"/>
          <polygon points="355,172 332,156 364,185" fill="#FFF"/>
          <rect x="405" y="225" width="18" height="36" rx="8" fill="#BC8A5F"/>
          <rect x="468" y="225" width="18" height="36" rx="8" fill="#BC8A5F"/>
        </pattern>
      </defs>
      <rect width="1200" height="1200" fill="url(#dinoTile)"/>
    </svg>`,
  },
  {
    name: "acc-ankara-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="#FFFBEB"/>
      <circle cx="600" cy="540" r="340" fill="none" stroke="#D97706" stroke-width="58"/>
      <circle cx="600" cy="540" r="340" fill="none" stroke="#965EEB" stroke-width="36" stroke-dasharray="42 28"/>
      ${Array.from({ length: 14 }, (_, i) => {
        const ang = (Math.PI * 1.15 * i) / 13 - Math.PI * 1.07;
        const cx = 600 + Math.cos(ang) * 340;
        const cy = 540 + Math.sin(ang) * 340;
        return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="22" fill="#FFFDF9" stroke="#E2E8F0" stroke-width="4"/>`;
      }).join("")}
      <circle cx="600" cy="600" r="145" fill="none" stroke="#FFFDF9" stroke-width="32" stroke-dasharray="28 8"/>
      <rect x="190" y="1020" width="820" height="80" rx="40" fill="#7C2D12"/>
      <text x="600" y="1071" font-family="Arial, sans-serif" font-size="33" font-weight="bold" fill="#FFFFFF" text-anchor="middle">UGANDAN KITENGE &amp; PEARL HEADBAND + BRACELET</text>
    </svg>`,
  },
  {
    name: "wp-terrazzo-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <pattern id="terrazzoTile" width="400" height="400" patternUnits="userSpaceOnUse">
          <rect width="400" height="400" fill="#FAF9F6"/>
          <polygon points="45,55 95,38 112,88 58,102" fill="#FF6B6B"/>
          <polygon points="230,48 288,65 268,118 215,96" fill="#4ECDC4"/>
          <polygon points="145,175 198,158 212,212 155,222" fill="#FFE66D"/>
          <polygon points="325,185 375,165 385,220 335,232" fill="#965EEB"/>
          <polygon points="65,285 118,268 132,328 72,338" fill="#00AAFF"/>
          <polygon points="248,305 308,288 320,348 258,356" fill="#FF9F1C"/>
          <circle cx="170" cy="82" r="11" fill="#965EEB"/>
          <circle cx="72" cy="195" r="13" fill="#4ECDC4"/>
          <circle cx="348" cy="88" r="12" fill="#FF6B6B"/>
          <circle cx="188" cy="345" r="12" fill="#2EC4B6"/>
          <circle cx="355" cy="342" r="10" fill="#FFE66D"/>
        </pattern>
      </defs>
      <rect width="1200" height="1200" fill="url(#terrazzoTile)"/>
    </svg>`,
  },
  {
    name: "acc-socks-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <rect width="1200" height="1200" fill="#FDF2F8"/>
      <!-- Cute Bunny Crossbody Mini Bag -->
      <ellipse cx="420" cy="310" rx="38" ry="125" fill="#F9A8D4"/>
      <ellipse cx="560" cy="310" rx="38" ry="125" fill="#F9A8D4"/>
      <circle cx="490" cy="560" r="210" fill="#F472B6"/>
      <circle cx="430" cy="530" r="16" fill="#1F2937"/>
      <circle cx="550" cy="530" r="16" fill="#1F2937"/>
      <polygon points="490,565 472,548 508,548" fill="#FFF"/>
      <!-- Anti-Slip Socks Stack -->
      <rect x="740" y="360" width="240" height="110" rx="45" fill="#38BDF8"/>
      <rect x="740" y="490" width="240" height="110" rx="45" fill="#FBBF24"/>
      <rect x="740" y="620" width="240" height="110" rx="45" fill="#34D399"/>
      <rect x="200" y="1020" width="800" height="80" rx="40" fill="#1F2937"/>
      <text x="600" y="1071" font-family="Arial, sans-serif" font-size="33" font-weight="bold" fill="#FFFFFF" text-anchor="middle">6-PAIR GRIP SOCKS + BUNNY CROSSBODY BAG</text>
    </svg>`,
  },
  {
    name: "wp-alphabet-1.webp",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <pattern id="alphaTile" width="600" height="600" patternUnits="userSpaceOnUse">
          <rect width="600" height="600" fill="#F2F5EF"/>
          <text x="85" y="155" font-family="Georgia, serif" font-size="96" font-weight="bold" fill="#7D9D85">A</text>
          <text x="165" y="150" font-family="Arial, sans-serif" font-size="26" fill="#3B4D43">Antelope</text>
          <text x="355" y="155" font-family="Georgia, serif" font-size="96" font-weight="bold" fill="#C89F7B">B</text>
          <text x="435" y="150" font-family="Arial, sans-serif" font-size="26" fill="#3B4D43">Butterfly</text>
          <text x="85" y="355" font-family="Georgia, serif" font-size="96" font-weight="bold" fill="#C89F7B">C</text>
          <text x="165" y="350" font-family="Arial, sans-serif" font-size="26" fill="#3B4D43">Crowned Crane</text>
          <text x="395" y="355" font-family="Georgia, serif" font-size="96" font-weight="bold" fill="#7D9D85">D</text>
          <text x="475" y="350" font-family="Arial, sans-serif" font-size="26" fill="#3B4D43">Dove</text>
          <text x="85" y="545" font-family="Georgia, serif" font-size="96" font-weight="bold" fill="#7D9D85">E</text>
          <text x="165" y="540" font-family="Arial, sans-serif" font-size="26" fill="#3B4D43">Elephant</text>
          <text x="365" y="545" font-family="Georgia, serif" font-size="96" font-weight="bold" fill="#C89F7B">F</text>
          <text x="435" y="540" font-family="Arial, sans-serif" font-size="26" fill="#3B4D43">Flamingo</text>
        </pattern>
      </defs>
      <rect width="1200" height="1200" fill="url(#alphaTile)"/>
    </svg>`,
  },
];

await fs.mkdir(outDir, { recursive: true });

for (const asset of ASSETS) {
  const outPath = path.join(outDir, asset.name);
  const info = await sharp(Buffer.from(asset.svg))
    .webp({ quality: 80, effort: 4 })
    .toFile(outPath);
  console.log(`Generated ${asset.name} (${(info.size / 1024).toFixed(1)} KB)`);
}
