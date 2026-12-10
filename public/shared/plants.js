(function (global) {
  const PLANT_CATALOG = {
    tomate: { id: 'tomate', name: 'Tomatera', emoji: '🍅', leaf: '#22c55e', leafDark: '#15803d', accent: '#ef4444' },
    fresa: { id: 'fresa', name: 'Fresal', emoji: '🍓', leaf: '#4ade80', leafDark: '#16a34a', accent: '#f43f5e' },
    girasol: { id: 'girasol', name: 'Girasol', emoji: '🌻', leaf: '#65a30d', leafDark: '#3f6212', accent: '#facc15' },
    limon: { id: 'limon', name: 'Limonero', emoji: '🍋', leaf: '#16a34a', leafDark: '#14532d', accent: '#fde047' },
    pimiento: { id: 'pimiento', name: 'Pimiento', emoji: '🫑', leaf: '#22c55e', leafDark: '#166534', accent: '#f97316' },
    arandano: { id: 'arandano', name: 'Arándano', emoji: '🫐', leaf: '#10b981', leafDark: '#047857', accent: '#3b82f6' }
  };

  const POT_CATALOG = {
    terracota: { id: 'terracota', name: 'Terracota', hex: '#d97746', rim: '#b85627', darkFace: '#5a2610' },
    cielo: { id: 'cielo', name: 'Azul Cielo', hex: '#38bdf8', rim: '#0284c7', darkFace: '#0c4a6e' },
    menta: { id: 'menta', name: 'Verde Menta', hex: '#34d399', rim: '#059669', darkFace: '#064e3b' },
    sol: { id: 'sol', name: 'Amarillo Sol', hex: '#fbbf24', rim: '#d97706', darkFace: '#78350f' },
    coral: { id: 'coral', name: 'Rosa Coral', hex: '#fb7185', rim: '#e11d48', darkFace: '#881337' },
    lavanda: { id: 'lavanda', name: 'Lavanda', hex: '#a78bfa', rim: '#7c3aed', darkFace: '#4c1d95' },
    crema: { id: 'crema', name: 'Crema', hex: '#f5ebd6', rim: '#d6c3a5', darkFace: '#574635' },
    bosque: { id: 'bosque', name: 'Verde Bosque', hex: '#228b4e', rim: '#166534', darkFace: '#052e16' }
  };

  function renderPotFace(mood, faceColor) {
    if (mood === 'happy' || mood === 'leader') {
      return `
        <path d="M43 221 Q47 216 51 221" fill="none" stroke="${faceColor}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M69 221 Q73 216 77 221" fill="none" stroke="${faceColor}" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="40" cy="226" r="3.5" fill="#fb7185" opacity="0.45"/>
        <circle cx="80" cy="226" r="3.5" fill="#fb7185" opacity="0.45"/>
        <path d="M51 227 Q60 236 69 227" fill="none" stroke="${faceColor}" stroke-width="2.8" stroke-linecap="round"/>
      `;
    }
    if (mood === 'miss') {
      return `
        <circle cx="47" cy="220" r="2.6" fill="${faceColor}"/>
        <circle cx="73" cy="220" r="2.6" fill="${faceColor}"/>
        <path d="M53 231 Q60 226 67 231" fill="none" stroke="${faceColor}" stroke-width="2.5" stroke-linecap="round"/>
      `;
    }
    if (mood === 'thinking') {
      return `
        <circle cx="47" cy="220" r="2.8" fill="${faceColor}"/>
        <circle cx="73" cy="220" r="2.8" fill="${faceColor}"/>
        <circle cx="48" cy="219" r="0.9" fill="#ffffff"/>
        <circle cx="74" cy="219" r="0.9" fill="#ffffff"/>
        <line x1="55" y1="229" x2="65" y2="229" stroke="${faceColor}" stroke-width="2.5" stroke-linecap="round"/>
      `;
    }
    return `
      <circle cx="47" cy="220" r="2.7" fill="${faceColor}"/>
      <circle cx="73" cy="220" r="2.7" fill="${faceColor}"/>
      <circle cx="48" cy="219" r="0.9" fill="#ffffff"/>
      <circle cx="74" cy="219" r="0.9" fill="#ffffff"/>
      <circle cx="40" cy="225" r="3" fill="#fb7185" opacity="0.35"/>
      <circle cx="80" cy="225" r="3" fill="#fb7185" opacity="0.35"/>
      <path d="M53 227 Q60 233 67 227" fill="none" stroke="${faceColor}" stroke-width="2.5" stroke-linecap="round"/>
    `;
  }

  function renderSpeciesFruits(plantType, tipY, spread) {
    const p = PLANT_CATALOG[plantType] || PLANT_CATALOG.tomate;
    if (plantType === 'girasol') {
      const cy = tipY + 6;
      let petals = '';
      for (let i = 0; i < 12; i++) {
        const angle = i * 30;
        petals += `<ellipse cx="60" cy="${cy - 17}" rx="4.5" ry="10" fill="#facc15" stroke="#eab308" stroke-width="0.7" transform="rotate(${angle} 60 ${cy})"/>`;
      }
      return `
        <g>
          ${petals}
          <circle cx="60" cy="${cy}" r="11" fill="#78350f"/>
          <circle cx="60" cy="${cy}" r="7.5" fill="#92400e" stroke="#fbbf24" stroke-width="1" stroke-dasharray="2 2"/>
        </g>
      `;
    }

    if (plantType === 'fresa') {
      return `
        <g>
          <path d="M40 ${tipY + 34} C35 ${tipY + 34}, 34 ${tipY + 44}, 40 ${tipY + 48} C46 ${tipY + 44}, 45 ${tipY + 34}, 40 ${tipY + 34} Z" fill="#f43f5e"/>
          <circle cx="39" cy="${tipY + 39}" r="0.8" fill="#fef08a"/><circle cx="41.5" cy="${tipY + 42}" r="0.8" fill="#fef08a"/>
          <path d="M80 ${tipY + 26} C75 ${tipY + 26}, 74 ${tipY + 36}, 80 ${tipY + 40} C86 ${tipY + 36}, 85 ${tipY + 26}, 80 ${tipY + 26} Z" fill="#e11d48"/>
          <circle cx="79" cy="${tipY + 31}" r="0.8" fill="#fef08a"/><circle cx="81.5" cy="${tipY + 34}" r="0.8" fill="#fef08a"/>
          <path d="M58 ${tipY + 14} C53 ${tipY + 14}, 52 ${tipY + 24}, 58 ${tipY + 28} C64 ${tipY + 24}, 63 ${tipY + 14}, 58 ${tipY + 14} Z" fill="#f43f5e"/>
          <circle cx="57" cy="${tipY + 19}" r="0.8" fill="#fef08a"/>
          <circle cx="47" cy="${tipY + 16}" r="4.5" fill="#ffffff"/>
          <circle cx="47" cy="${tipY + 16}" r="1.8" fill="#facc15"/>
        </g>
      `;
    }

    if (plantType === 'limon') {
      return `
        <g>
          <ellipse cx="41" cy="${tipY + 36}" rx="6.5" ry="8" fill="#fde047" stroke="#eab308" stroke-width="1"/>
          <ellipse cx="78" cy="${tipY + 28}" rx="6.5" ry="8" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
          <ellipse cx="59" cy="${tipY + 15}" rx="6" ry="7.5" fill="#fde047" stroke="#eab308" stroke-width="1"/>
          <circle cx="48" cy="${tipY + 20}" r="4" fill="#ffffff"/>
          <circle cx="48" cy="${tipY + 20}" r="1.5" fill="#facc15"/>
        </g>
      `;
    }

    if (plantType === 'pimiento') {
      return `
        <g>
          <rect x="35" y="${tipY + 32}" width="11" height="14" rx="4.5" fill="#ef4444" stroke="#b91c1c" stroke-width="1"/>
          <rect x="74" y="${tipY + 25}" width="11" height="14" rx="4.5" fill="#f97316" stroke="#c2410c" stroke-width="1"/>
          <rect x="54" y="${tipY + 13}" width="11" height="13" rx="4.5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
        </g>
      `;
    }

    if (plantType === 'arandano') {
      return `
        <g>
          <circle cx="38" cy="${tipY + 36}" r="4.8" fill="#3b82f6" stroke="#1d4ed8" stroke-width="1"/>
          <circle cx="44" cy="${tipY + 41}" r="4.4" fill="#2563eb" stroke="#1d4ed8" stroke-width="1"/>
          <circle cx="77" cy="${tipY + 28}" r="4.8" fill="#3b82f6" stroke="#1d4ed8" stroke-width="1"/>
          <circle cx="82" cy="${tipY + 34}" r="4.2" fill="#60a5fa" stroke="#1d4ed8" stroke-width="1"/>
          <circle cx="57" cy="${tipY + 14}" r="4.8" fill="#2563eb" stroke="#1d4ed8" stroke-width="1"/>
          <circle cx="63" cy="${tipY + 18}" r="4.4" fill="#3b82f6" stroke="#1d4ed8" stroke-width="1"/>
        </g>
      `;
    }

    // Default: tomate
    return `
      <g>
        <circle cx="40" cy="${tipY + 38}" r="7" fill="${p.accent}" stroke="#b91c1c" stroke-width="1"/>
        <circle cx="38" cy="${tipY + 35}" r="2" fill="#fca5a5" opacity="0.7"/>
        <circle cx="79" cy="${tipY + 28}" r="7.5" fill="${p.accent}" stroke="#b91c1c" stroke-width="1"/>
        <circle cx="77" cy="${tipY + 25}" r="2" fill="#fca5a5" opacity="0.7"/>
        <circle cx="58" cy="${tipY + 15}" r="6.5" fill="${p.accent}" stroke="#b91c1c" stroke-width="1"/>
        <circle cx="56" cy="${tipY + 12}" r="1.8" fill="#fca5a5" opacity="0.7"/>
      </g>
    `;
  }

  function renderPlantGrowth(plantType, stage, heightPct) {
    const p = PLANT_CATALOG[plantType] || PLANT_CATALOG.tomate;
    const soilY = 199;

    if (stage === 'seed') {
      return `
        <g>
          <path d="M44 ${soilY} Q60 185 76 ${soilY} Z" fill="#5c3a21"/>
          <ellipse cx="60" cy="189" rx="5.5" ry="7.5" fill="#d9a05b" stroke="#925e28" stroke-width="1.3" transform="rotate(-14 60 189)"/>
          <path d="M58 184 Q60 181 62 184" fill="none" stroke="#84cc16" stroke-width="1.8" stroke-linecap="round"/>
        </g>
      `;
    }

    // Continuous tipY driven by heightPct (0..100) so higher score = visibly taller stem
    const pct = Math.max(8, Math.min(100, Number(heightPct) || 15));
    const tipY = Math.round(176 - (pct / 100) * 142);

    if (stage === 'sprout') {
      const stemTop = Math.min(168, Math.max(132, tipY + 10));
      return `
        <g>
          <path d="M60 ${soilY} Q58 ${(soilY + stemTop) / 2} 60 ${stemTop}" fill="none" stroke="${p.leafDark}" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M60 ${stemTop + 4} C48 ${stemTop - 8}, 36 ${stemTop + 2}, 44 ${stemTop + 11} C51 ${stemTop + 15}, 58 ${stemTop + 9}, 60 ${stemTop + 4} Z" fill="${p.leaf}"/>
          <path d="M60 ${stemTop + 4} C72 ${stemTop - 8}, 84 ${stemTop + 2}, 76 ${stemTop + 11} C69 ${stemTop + 15}, 62 ${stemTop + 9}, 60 ${stemTop + 4} Z" fill="${p.leaf}"/>
        </g>
      `;
    }

    if (stage === 'seedling') {
      const stemTop = Math.min(130, Math.max(82, tipY));
      const midY = Math.round((soilY + stemTop) / 2);
      return `
        <g>
          <path d="M60 ${soilY} Q56 ${midY + 15} 60 ${midY} Q64 ${stemTop + 15} 60 ${stemTop}" fill="none" stroke="${p.leafDark}" stroke-width="5.2" stroke-linecap="round"/>
          <!-- Lower leaves -->
          <path d="M59 ${midY + 16} C40 ${midY + 4}, 30 ${midY + 16}, 40 ${midY + 26} C49 ${midY + 30}, 56 ${midY + 22}, 59 ${midY + 16} Z" fill="${p.leafDark}"/>
          <path d="M61 ${midY + 10} C80 ${midY - 2}, 90 ${midY + 10}, 80 ${midY + 20} C71 ${midY + 24}, 64 ${midY + 16}, 61 ${midY + 10} Z" fill="${p.leaf}"/>
          <!-- Upper leaves -->
          <path d="M60 ${stemTop + 18} C41 ${stemTop + 5}, 32 ${stemTop + 17}, 42 ${stemTop + 27} C51 ${stemTop + 31}, 57 ${stemTop + 23}, 60 ${stemTop + 18} Z" fill="${p.leaf}"/>
          <path d="M60 ${stemTop + 14} C79 ${stemTop + 1}, 88 ${stemTop + 13}, 78 ${stemTop + 23} C69 ${stemTop + 27}, 63 ${stemTop + 19}, 60 ${stemTop + 14} Z" fill="${p.leaf}"/>
          <!-- Top bud -->
          <circle cx="60" cy="${stemTop}" r="5" fill="${p.accent}" opacity="0.88"/>
          <path d="M56 ${stemTop + 3} Q60 ${stemTop - 3} 64 ${stemTop + 3}" fill="none" stroke="${p.leafDark}" stroke-width="2"/>
        </g>
      `;
    }

    // stage === 'fruiting'
    const stemTop = Math.min(82, Math.max(26, tipY));
    const span = soilY - stemTop;
    const y1 = Math.round(stemTop + span * 0.28);
    const y2 = Math.round(stemTop + span * 0.56);
    const y3 = Math.round(stemTop + span * 0.78);

    return `
      <g>
        <!-- Main stem and branches -->
        <path d="M60 ${soilY} Q55 ${y2} 60 ${y1} Q63 ${(y1 + stemTop) / 2} 60 ${stemTop + 12}" fill="none" stroke="${p.leafDark}" stroke-width="6" stroke-linecap="round"/>
        <path d="M58 ${y1 + 14} Q44 ${y1 + 4} 38 ${y1 + 12}" fill="none" stroke="${p.leafDark}" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M62 ${y1 + 4} Q75 ${y1 - 6} 82 ${y1 + 4}" fill="none" stroke="${p.leafDark}" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M58 ${y2 + 6} Q43 ${y2 - 2} 36 ${y2 + 8}" fill="none" stroke="${p.leafDark}" stroke-width="3" stroke-linecap="round"/>
        <!-- Lush canopy leaves -->
        <ellipse cx="42" cy="${y3}" rx="15" ry="8.5" fill="${p.leafDark}" transform="rotate(-18 42 ${y3})"/>
        <ellipse cx="78" cy="${y3 - 4}" rx="15" ry="8.5" fill="${p.leaf}" transform="rotate(18 78 ${y3 - 4})"/>
        <ellipse cx="40" cy="${y2}" rx="17" ry="9.5" fill="${p.leaf}" transform="rotate(-14 40 ${y2})"/>
        <ellipse cx="80" cy="${y2 - 6}" rx="17" ry="9.5" fill="${p.leafDark}" transform="rotate(14 80 ${y2 - 6})"/>
        <ellipse cx="45" cy="${y1}" rx="16" ry="9" fill="${p.leaf}"/>
        <ellipse cx="75" cy="${y1 - 3}" rx="16" ry="9" fill="${p.leaf}"/>
        <ellipse cx="60" cy="${stemTop + 16}" rx="15" ry="10" fill="${p.leaf}"/>
        ${renderSpeciesFruits(plantType, stemTop, span)}
      </g>
    `;
  }

  function renderPlantPotSVG(opts) {
    const {
      plantType = 'tomate',
      potColor = 'terracota',
      stage = 'seed',
      heightPct = 0,
      mood = 'idle',
      isLeader = false,
      lastMedal = null
    } = opts || {};

    const pot = POT_CATALOG[potColor] || POT_CATALOG.terracota;
    const crownSvg = isLeader
      ? `<g class="leader-crown" transform="translate(46, 3)">
           <path d="M2 16 L0 5 L8 10 L14 1 L20 10 L28 5 L26 16 Z" fill="#facc15" stroke="#b45309" stroke-width="1.3" stroke-linejoin="round"/>
           <circle cx="14" cy="11" r="1.8" fill="#ef4444"/>
         </g>`
      : '';

    const medalRibbon = lastMedal
      ? `<circle cx="90" cy="240" r="8.5" fill="${
          lastMedal === 'gold' ? '#facc15' : lastMedal === 'silver' ? '#e2e8f0' : '#f59e0b'
        }" stroke="#ffffff" stroke-width="1.5"/>`
      : '';

    return `
      <svg viewBox="0 0 120 260" class="plant-pot-svg" aria-hidden="true">
        <ellipse cx="60" cy="252" rx="34" ry="5.5" fill="rgba(20, 45, 25, 0.22)"/>
        ${crownSvg}
        ${renderPlantGrowth(plantType, stage, heightPct)}
        <!-- Soil inside rim -->
        <ellipse cx="60" cy="199" rx="34" ry="6" fill="#5c3a21"/>
        <!-- Pot body -->
        <path d="M27 202 L93 202 L83 249 Q60 254 37 249 Z" fill="${pot.hex}"/>
        <path d="M72 202 L93 202 L83 249 Q73 252 67 252 Z" fill="#000000" opacity="0.08"/>
        <!-- Pot rim -->
        <rect x="21" y="195" width="78" height="12" rx="5.5" fill="${pot.rim}"/>
        <rect x="25" y="197" width="32" height="3" rx="1.5" fill="#ffffff" opacity="0.26"/>
        <!-- Cute carita -->
        ${renderPotFace(mood, pot.darkFace)}
        ${medalRibbon}
      </svg>
    `;
  }

  function renderWateringCanSVG(medal) {
    const colors =
      medal === 'gold'
        ? { body: '#facc15', shade: '#ca8a04', shine: '#fef9c3', drop: '#fde047' }
        : medal === 'silver'
        ? { body: '#e2e8f0', shade: '#64748b', shine: '#ffffff', drop: '#bae6fd' }
        : { body: '#d97706', shade: '#92400e', shine: '#fed7aa', drop: '#fdba74' };

    return `
      <svg viewBox="0 0 96 80" class="watering-can-svg">
        <!-- Handle -->
        <path d="M56 20 C76 16, 82 44, 62 48" fill="none" stroke="${colors.shade}" stroke-width="5.5" stroke-linecap="round"/>
        <!-- Spout -->
        <path d="M32 42 L10 24 L14 19 L36 34 Z" fill="${colors.body}" stroke="${colors.shade}" stroke-width="1.5"/>
        <ellipse cx="10" cy="21" rx="4" ry="7" fill="${colors.shade}" transform="rotate(-40 10 21)"/>
        <!-- Body -->
        <rect x="30" y="24" width="34" height="30" rx="8" fill="${colors.body}" stroke="${colors.shade}" stroke-width="2"/>
        <rect x="34" y="28" width="12" height="5" rx="2.5" fill="${colors.shine}" opacity="0.7"/>
        <!-- Water drops -->
        <path d="M8 31 Q5 36 8 39 Q11 36 8 31 Z" fill="${colors.drop}" class="can-drop d1"/>
        <path d="M14 38 Q11 43 14 46 Q17 43 14 38 Z" fill="${colors.drop}" class="can-drop d2"/>
        <path d="M6 43 Q3 48 6 51 Q9 48 6 43 Z" fill="${colors.drop}" class="can-drop d3"/>
      </svg>
    `;
  }

  global.GardenPlants = {
    PLANT_CATALOG,
    POT_CATALOG,
    renderPlantPotSVG,
    renderWateringCanSVG
  };
})(window);
