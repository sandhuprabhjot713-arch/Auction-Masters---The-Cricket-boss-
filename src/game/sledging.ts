import type { SledgeLine } from './types';

/** Exact 7 requested Hindi sledge lines (clean, witty, zero abusive language) */
export const SLEDGE_LINES: SledgeLine[] = [
  {
    id: 's1',
    text: 'Tumse nahi ho payega, tum rehne do!',
    hindiSpeech: 'तुमसे नहीं हो पाएगा, तुम रहने दो!',
  },
  {
    id: 's2',
    text: 'Purse khali, sapne bade!',
    hindiSpeech: 'पर्स खाली, सपने बड़े!',
  },
  {
    id: 's3',
    text: 'Paddle neeche rakho, chai piyo.',
    hindiSpeech: 'पैडल नीचे रखो, चाय पियो।',
  },
  {
    id: 's4',
    text: 'Itne mein toh sirf samosa milega!',
    hindiSpeech: 'इतने में तो सिर्फ समोसा मिलेगा!',
  },
  {
    id: 's5',
    text: 'Calculator laaye ho ya udhaar chahiye?',
    hindiSpeech: 'कैलकुलेटर लाए हो या उधार चाहिए?',
  },
  {
    id: 's6',
    text: 'Yeh player tumhare budget se bahar hai, beta.',
    hindiSpeech: 'ये प्लेयर तुम्हारे बजट से बाहर है, बेटा।',
  },
  {
    id: 's7',
    text: 'Bid karne aaye ho ya nashta karne?',
    hindiSpeech: 'बिड करने आए हो या नाश्ता करने?',
  },
];

export function pickRivalCounterSledge(excludeText?: string): SledgeLine {
  const pool = SLEDGE_LINES.filter((l) => l.text !== excludeText);
  return pool[Math.floor(Math.random() * pool.length)] ?? SLEDGE_LINES[0];
}
