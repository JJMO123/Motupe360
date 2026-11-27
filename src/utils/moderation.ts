import { Language } from '../i18n/translations';

export type ModerationReason = 'too_short' | 'too_long' | 'violence' | 'disrespect_cruz' | 'offensive';

export type ModerationResult =
  | { allowed: true; cleanText: string }
  | { allowed: false; reason: ModerationReason; message: string };

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};

function normalizeText(input: string): { normalized: string; compact: string } {
  const withoutAccents = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const deLeeted = withoutAccents
    .split('')
    .map((ch) => LEET_MAP[ch] ?? ch)
    .join('');

  // Collapse 3+ repeated letters (e.g. "miiiierda" -> "mierda")
  const collapsed = deLeeted.replace(/(.)\1{2,}/g, '$1$1');
  const normalized = collapsed.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const compact = normalized.replace(/\s+/g, '');
  return { normalized, compact };
}

const VIOLENCE_TERMS = [
  'matar',
  'maten',
  'matemos',
  'asesinar',
  'asesinato',
  'muerte',
  'mueran',
  'golpear',
  'golpeen',
  'linchar',
  'quemar',
  'quemen',
  'incendiar',
  'destruir',
  'destruyan',
  'destrozar',
  'vandalizar',
  'atacar',
  'ataquen',
  'bomba',
  'explosivo',
  'disparar',
  'balear',
  'pistola',
  'cuchillo',
  'machete',
  'sangre',
  'violencia',
  'agredir',
  'rompan la',
  'tumben la',
  'roben la',
  'robar la cruz',
  'quemar la cruz',
  'romper la cruz',
  'destruir la cruz',
  'kill',
  'murder',
  'burn',
  'destroy',
  'vandalize',
  'attack',
  'bomb',
  'shoot',
  'violence',
  'beat up',
];

const CRUZ_CONTEXT_TERMS = [
  'cruz',
  'santisima',
  'chalpon',
  'motupe',
  'fe',
  'devocion',
  'peregrin',
  'milagro',
  'iglesia',
  'religion',
  'madero',
  'dios',
  'cristo',
  'cross',
  'faith',
  'miracle',
  'church',
];

const CRUZ_DIRECT_DISRESPECT_PHRASES = [
  'cruz falsa',
  'falsa cruz',
  'cruz de mentira',
  'cruz mentira',
  'cruz estafa',
  'cruz basura',
  'cruz porqueria',
  'cruz tonta',
  'cruz estupida',
  'cruz ridicula',
  'cruz inventada',
  'maldita cruz',
  'odio la cruz',
  'abajo la cruz',
  'muera la cruz',
  'basura de cruz',
  'estafa de la cruz',
  'mentira de la cruz',
  'cuento de la cruz',
  'negocio de la cruz',
  'adoran un palo',
  'pedazo de palo',
  'palo viejo',
  'trozo de madera',
  'madero inutil',
  'fake cross',
  'stupid cross',
  'scam cross',
  'trash cross',
  'hate the cross',
];

const DISRESPECT_QUALIFIERS = [
  'falsa',
  'falso',
  'mentira',
  'mentiras',
  'mentiroso',
  'estafa',
  'estafadores',
  'fraude',
  'engano',
  'enganio',
  'basura',
  'porqueria',
  'asco',
  'ridiculo',
  'ridicula',
  'tonto',
  'tonta',
  'estupido',
  'estupida',
  'idiota',
  'imbecil',
  'ignorante',
  'ignorantes',
  'fanatico',
  'fanaticos',
  'borrego',
  'borregos',
  'cuento',
  'invento',
  'circo',
  'negocio',
  'burla',
  'payasada',
  'inservible',
  'inutil',
  'patrana',
  'brujeria',
  'diablo',
  'demonio',
  'satan',
  'maldito',
  'maldita',
  'horrible',
  'palo',
  'fake',
  'scam',
  'fraud',
  'lie',
  'lies',
  'trash',
  'garbage',
  'stupid',
  'ridiculous',
  'cult',
  'worthless',
  'hate',
  'crap',
];

const OFFENSIVE_TERMS = [
  'mierda',
  'puta',
  'puto',
  'putamadre',
  'conchatumare',
  'conchetumare',
  'ctm',
  'ptm',
  'hdp',
  'hijodeputa',
  'huevon',
  'weon',
  'webon',
  'cojudo',
  'cojuda',
  'imbecil',
  'idiota',
  'estupido',
  'estupida',
  'pendejo',
  'pendeja',
  'cabron',
  'maricon',
  'marica',
  'zorra',
  'perra',
  'malparido',
  'malnacido',
  'gonorrea',
  'verga',
  'picha',
  'chupapinga',
  'chupapija',
  'cagada',
  'cagar',
  'jodete',
  'joder',
  'chingar',
  'chingada',
  'tarado',
  'tarada',
  'baboso',
  'mongol',
  'retardado',
  'asqueroso',
  'asquerosa',
  'maldito',
  'maldita',
  'fuck',
  'fucking',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'whore',
  'slut',
  'faggot',
];

function containsWholeOrPhrase(normalized: string, compact: string, terms: string[]): boolean {
  for (const term of terms) {
    const cleanTerm = term.trim();
    if (cleanTerm.includes(' ')) {
      if (normalized.includes(cleanTerm) || compact.includes(cleanTerm.replace(/\s+/g, ''))) {
        return true;
      }
    } else {
      const regex = new RegExp(`\\b${cleanTerm}\\b`, 'i');
      if (regex.test(normalized)) {
        return true;
      }
      if (cleanTerm.length >= 5 && compact.includes(cleanTerm)) {
        return true;
      }
    }
  }
  return false;
}

export function moderateComment(rawText: string, lang: Language): ModerationResult {
  const cleanText = rawText.trim().replace(/\s+/g, ' ');

  if (cleanText.length < 3) {
    return {
      allowed: false,
      reason: 'too_short',
      message:
        lang === 'en'
          ? 'Please write at least 3 characters before posting.'
          : 'Escribe al menos 3 caracteres antes de publicar.',
    };
  }

  if (cleanText.length > 500) {
    return {
      allowed: false,
      reason: 'too_long',
      message:
        lang === 'en'
          ? 'Comments cannot exceed 500 characters.'
          : 'El comentario no puede superar los 500 caracteres.',
    };
  }

  const { normalized, compact } = normalizeText(cleanText);

  if (containsWholeOrPhrase(normalized, compact, VIOLENCE_TERMS)) {
    return {
      allowed: false,
      reason: 'violence',
      message:
        lang === 'en'
          ? 'Your comment was blocked because it contains violent language or incitement.'
          : 'Tu comentario no se publicó porque incita a la violencia o contiene amenazas.',
    };
  }

  const mentionsCruzOrHeritage = containsWholeOrPhrase(normalized, compact, CRUZ_CONTEXT_TERMS);
  const hasDirectCruzDisrespect = containsWholeOrPhrase(
    normalized,
    compact,
    CRUZ_DIRECT_DISRESPECT_PHRASES
  );
  const hasDisrespectQualifier = containsWholeOrPhrase(normalized, compact, DISRESPECT_QUALIFIERS);

  if (hasDirectCruzDisrespect || (mentionsCruzOrHeritage && hasDisrespectQualifier)) {
    return {
      allowed: false,
      reason: 'disrespect_cruz',
      message:
        lang === 'en'
          ? 'Comments with disrespectful or derogatory remarks about the Cross of Motupe or local heritage are not allowed.'
          : 'No se publican comentarios despectivos o ofensivos contra la Cruz de Motupe o el patrimonio local.',
    };
  }

  if (containsWholeOrPhrase(normalized, compact, OFFENSIVE_TERMS)) {
    return {
      allowed: false,
      reason: 'offensive',
      message:
        lang === 'en'
          ? 'Your comment contains offensive language and cannot be published.'
          : 'Tu comentario contiene lenguaje ofensivo y no puede ser publicado.',
    };
  }

  return { allowed: true, cleanText };
}
