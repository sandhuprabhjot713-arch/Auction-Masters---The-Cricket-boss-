import type { PlayableCharacter } from '../game/types';

export function CharacterAvatar({
  character,
  className = 'h-24 w-24',
}: {
  character: PlayableCharacter;
  className?: string;
}) {
  const { skinTone, hairColor, hairStyle, suitColor, accentColor, shirtColor, gender, glasses } =
    character;
  const gradId = `bg_${character.id}`;
  const skinShadow = '#9a6846';

  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      role="img"
      aria-label={character.name}
    >
      <defs>
        <radialGradient id={gradId} cx="50%" cy="32%" r="72%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.28" />
          <stop offset="65%" stopColor="#121a2d" />
          <stop offset="100%" stopColor="#070b14" />
        </radialGradient>
      </defs>

      <rect width="120" height="120" rx="14" fill={`url(#${gradId})`} />

      {/* Back Hair Layer for Female Long Styles */}
      {hairStyle === 'waves' && (
        <path
          d="M30 48 C26 78 30 98 38 104 L82 104 C90 98 94 78 90 48 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 'ponytail' && (
        <path
          d="M78 36 C96 42 98 76 92 94 L82 90 C86 74 84 52 74 44 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 'bun' && (
        <circle cx="60" cy="21" r="13" fill={hairColor} />
      )}
      {hairStyle === 'bob' && (
        <path
          d="M32 45 C30 72 34 80 42 82 L78 82 C86 80 90 72 88 45 Z"
          fill={hairColor}
        />
      )}

      {/* Tailored Shoulders / Suit */}
      <path
        d="M16 120 C18 92 34 84 60 84 C86 84 102 92 104 120 Z"
        fill={suitColor}
      />
      {/* Shirt V */}
      <path d="M47 84 L60 112 L73 84 Z" fill={shirtColor} />
      {/* Lapels */}
      <path d="M47 84 L55 110 L40 100 Z" fill={accentColor} opacity="0.24" />
      <path d="M73 84 L65 110 L80 100 Z" fill={accentColor} opacity="0.24" />
      {/* Tie / Collar Accent */}
      {gender === 'male' ? (
        <path d="M57 88 L63 88 L64 114 L60 118 L56 114 Z" fill={accentColor} />
      ) : (
        <path d="M51 86 L60 95 L69 86" fill="none" stroke={accentColor} strokeWidth="2.4" />
      )}

      {/* Neck */}
      <rect x="52" y="70" width="16" height="19" rx="5" fill={skinTone} />
      <path d="M52 74 Q60 81 68 74 L68 79 Q60 85 52 79 Z" fill={skinShadow} opacity="0.28" />

      {/* Ears */}
      <circle cx="38" cy="54" r="5.5" fill={skinTone} />
      <circle cx="82" cy="54" r="5.5" fill={skinTone} />

      {/* Face */}
      <ellipse cx="60" cy="53" rx={gender === 'female' ? 20.5 : 21.5} ry="24.5" fill={skinTone} />

      {/* Beard for Kabir */}
      {hairStyle === 'beard' && (
        <path
          d="M41 59 C41 72 49 78 60 78 C71 78 79 72 79 59 C76 68 68 72 60 72 C52 72 44 68 41 59 Z"
          fill={hairColor}
          opacity="0.88"
        />
      )}

      {/* Front Hair */}
      {(hairStyle === 'waves' || hairStyle === 'bob' || hairStyle === 'bun' || hairStyle === 'ponytail') && (
        <path
          d="M38 50 C38 30 48 24 60 24 C73 24 82 32 82 50 C76 38 68 35 60 36 C51 35 44 40 38 50 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 'quiff' && (
        <path
          d="M37 48 C37 26 48 18 65 20 C76 21 84 30 83 48 C77 36 69 34 60 34 C49 34 42 38 37 48 Z"
          fill={hairColor}
        />
      )}
      {hairStyle === 'slick' && (
        <path
          d="M38 48 C39 28 49 23 61 23 C73 23 82 29 82 48 C76 34 68 32 60 32 C50 32 44 36 38 48 Z"
          fill={hairColor}
        />
      )}
      {(hairStyle === 'short' || hairStyle === 'beard' || hairStyle === 'classic') && (
        <path
          d="M38 47 C39 27 49 22 60 22 C72 22 81 28 82 47 C77 36 70 33 60 33 C49 33 43 37 38 47 Z"
          fill={hairColor}
        />
      )}

      {/* Eyes & Brows */}
      <path d="M47 47 Q52 45 56 47" fill="none" stroke={hairColor} strokeWidth="2.1" strokeLinecap="round" />
      <path d="M64 47 Q68 45 73 47" fill="none" stroke={hairColor} strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="51.5" cy="52" r="2.2" fill="#171412" />
      <circle cx="68.5" cy="52" r="2.2" fill="#171412" />

      {/* Glasses */}
      {glasses && (
        <g fill="none" stroke={accentColor} strokeWidth="1.8">
          <rect x="44" y="47.5" width="14" height="9" rx="2.5" />
          <rect x="62" y="47.5" width="14" height="9" rx="2.5" />
          <line x1="58" y1="51.5" x2="62" y2="51.5" />
        </g>
      )}

      {/* Nose & Confident Smile */}
      <path d="M60 53 L58.5 60 L61.8 60" fill="none" stroke={skinShadow} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M53.5 65.5 Q60 69.5 66.5 65.5" fill="none" stroke="#6f3a2e" strokeWidth="1.9" strokeLinecap="round" />

      {/* Subtle gold frame border */}
      <rect x="1" y="1" width="118" height="118" rx="13" fill="none" stroke={accentColor} strokeOpacity="0.28" strokeWidth="1.5" />
    </svg>
  );
}
