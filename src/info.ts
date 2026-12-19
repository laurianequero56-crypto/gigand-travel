/**
 * Informations pratiques consultables hors ligne.
 * Sources vérifiées le 19 décembre 2026 : diplomatie.gouv.fr, protection consulaire UE,
 * gov.uk, smartraveller.gov.au, thailand.go.th, ambassades de Thaïlande (TDAC).
 * À revérifier avant chaque nouveau voyage.
 */
export const INFO_CHECKED = '19 décembre 2026';

export interface Contact { label: string; tel?: string; note?: string }
export interface CountryInfo { country: string; match: RegExp; emergency: Contact[]; embassy: { name: string; address: string; contacts: Contact[] } }

export const COUNTRIES: CountryInfo[] = [
  {
    country: 'Thaïlande', match: /tha[iï]lande|thailand/i,
    emergency: [
      { label: 'Police touristique (anglais, 24 h/24)', tel: '1155', note: 'À appeler en premier : vol, arnaque, accident, aide à la traduction.' },
      { label: 'Urgences médicales / ambulance', tel: '1669' },
      { label: 'Police', tel: '191', note: 'L’opérateur peut ne pas parler anglais.' },
      { label: 'Pompiers', tel: '199' }
    ],
    embassy: {
      name: 'Ambassade de France en Thaïlande', address: '35 Charoenkrung Soi 36 (Rue de Brest), Bangrak, Bangkok 10500',
      contacts: [
        { label: 'Urgence pour les Français', tel: '+66819944901', note: 'Uniquement en cas d’urgence réelle.' },
        { label: 'Standard', tel: '+6626575100' },
        { label: 'Service consulaire (France Consulaire)', tel: '+6628447005' }
      ]
    }
  },
  {
    country: 'Qatar', match: /qatar|doha/i,
    emergency: [
      { label: 'Urgences (police, ambulance, pompiers)', tel: '999' }
    ],
    embassy: {
      name: 'Ambassade de France au Qatar', address: 'West Bay, Diplomatic Area, PO Box 2669, Doha',
      contacts: [
        { label: 'Numéro d’urgence', tel: '+97444021755' },
        { label: 'Standard (local)', tel: '+97477816281' },
        { label: 'Depuis la France', tel: '+33359397162' }
      ]
    }
  }
];

export const TDAC = {
  url: 'https://tdac.immigration.go.th',
  text: 'Déclaration d’arrivée en Thaïlande (TDAC) : obligatoire, gratuite, à remplir en ligne dans les 3 jours précédant l’arrivée (jour d’arrivée compris). Vous recevez un QR code à montrer à l’immigration. Utilisez uniquement le site officiel.'
};

export interface Phrase { fr: string; local: string; say: string }
export const LEXIQUE: { title: string; lang: string; note?: string; phrases: Phrase[] }[] = [
  {
    title: 'Politesse', lang: 'th',
    note: 'En thaï, on termine les phrases par « kha » (pour une femme) ou « khrap » (pour un homme).',
    phrases: [
      { fr: 'Bonjour / au revoir', local: 'สวัสดีค่ะ / ครับ', say: 'sawatdee kha / khrap' },
      { fr: 'Merci', local: 'ขอบคุณค่ะ / ครับ', say: 'khop khun kha / khrap' },
      { fr: 'Pardon, excusez-moi', local: 'ขอโทษค่ะ / ครับ', say: 'kho thot kha / khrap' },
      { fr: 'Oui, c’est ça', local: 'ใช่', say: 'chai' },
      { fr: 'Non', local: 'ไม่ใช่', say: 'mai chai' },
      { fr: 'Je ne comprends pas', local: 'ไม่เข้าใจ', say: 'mai khao jai' }
    ]
  },
  {
    title: 'Au restaurant', lang: 'th',
    phrases: [
      { fr: 'C’est halal ?', local: 'ฮาลาลไหม', say: 'halal mai ?' },
      { fr: 'Avez-vous de la nourriture halal ?', local: 'มีอาหารฮาลาลไหม', say: 'mi ahan halal mai ?' },
      { fr: 'Je ne mange pas de porc', local: 'ไม่กินหมู', say: 'mai kin mu' },
      { fr: 'Sans porc, s’il vous plaît', local: 'ไม่ใส่หมู', say: 'mai sai mu' },
      { fr: 'Sans alcool dans le plat', local: 'ไม่ใส่เหล้า', say: 'mai sai lao' },
      { fr: 'Pas épicé', local: 'ไม่เผ็ด', say: 'mai phet' },
      { fr: 'Un peu épicé', local: 'เผ็ดนิดหน่อย', say: 'phet nit noi' },
      { fr: 'De l’eau (plate)', local: 'น้ำเปล่า', say: 'nam plao' },
      { fr: 'C’est délicieux', local: 'อร่อย', say: 'aroi' },
      { fr: 'L’addition, s’il vous plaît', local: 'เช็คบิล', say: 'chek bin' }
    ]
  },
  {
    title: 'Pratique', lang: 'th',
    phrases: [
      { fr: 'Combien ça coûte ?', local: 'เท่าไหร่', say: 'tao rai ?' },
      { fr: 'C’est trop cher', local: 'แพงไป', say: 'phaeng pai' },
      { fr: 'Où sont les toilettes ?', local: 'ห้องน้ำอยู่ที่ไหน', say: 'hong nam yu thi nai ?' },
      { fr: 'Où est la mosquée ?', local: 'มัสยิดอยู่ที่ไหน', say: 'matsayit yu thi nai ?' },
      { fr: 'Au secours !', local: 'ช่วยด้วย', say: 'chuay duay !' }
    ]
  },
  {
    title: 'À Doha (arabe)', lang: 'ar', note: 'L’anglais est très utilisé à Doha.',
    phrases: [
      { fr: 'Bonjour (salutation)', local: 'السلام عليكم', say: 'as-salamou alaykoum' },
      { fr: 'Merci', local: 'شكرا', say: 'choukran' },
      { fr: 'Combien ?', local: 'بكم؟', say: 'bikam ?' }
    ]
  }
];

export const THAI_MISSIONS = [
  { family: 'culture', title: 'Goûter le mango sticky rice', description: 'Le dessert thaï au riz gluant et à la mangue.', difficulty: 'facile' },
  { family: 'culture', title: 'Dire « sawatdee » et « khop khun » à un habitant', description: 'Avec le bon « kha » ou « khrap » !', difficulty: 'facile' },
  { family: 'exploration', title: 'Faire un tour en bateau longtail', description: 'Le bateau à longue queue typique des côtes et des canaux.', difficulty: 'moyen' },
  { family: 'exploration', title: 'Découvrir un marché de nuit', description: 'Street food, artisanat et ambiance.', difficulty: 'facile' },
  { family: 'culture', title: 'Visiter un temple dans une tenue respectueuse', description: 'Épaules et genoux couverts, chaussures retirées.', difficulty: 'facile' },
  { family: 'complicite', title: 'Admirer un coucher de soleil sur la plage', description: 'À Koh Samui ou à Phuket, rien que tous les deux.', difficulty: 'facile' },
  { family: 'delire', title: 'Prendre un tuk-tuk', description: 'Négocier le prix avant de monter !', difficulty: 'facile' },
  { family: 'depassement', title: 'Snorkeling avec les poissons tropicaux', description: 'Avec une sortie encadrée et un équipement adapté.', difficulty: 'moyen' },
  { family: 'spiritualite', title: 'Découvrir une mosquée en Thaïlande', description: 'Facultatif, en respectant les horaires de prière.', difficulty: 'facile' },
  { family: 'exploration', title: 'Admirer l’architecture de Doha', description: 'Corniche, souq Waqif ou musée d’Art islamique.', difficulty: 'facile' }
] as const;
