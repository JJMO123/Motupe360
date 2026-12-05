import type { Language } from '../i18n/translations';

export type PlaceCategory = 'culture' | 'nature' | 'religious';

export type PlaceHotspot = {
  id: string;
  pitch: number;
  yaw: number;
  title: string;
  titleEn: string;
  detail: string;
  detailEn: string;
};

export type PracticalInfo = {
  bestTime: { es: string; en: string };
  duration: { es: string; en: string };
  access: { es: string; en: string };
  distance: { es: string; en: string };
};

export type Place = {
  id: string;
  cityId?: string;
  name: string;
  nameEn: string;
  category: PlaceCategory;
  description: string;
  descriptionEn: string;
  description_long: string;
  description_longEn: string;
  thumbnail: string;
  link: string;
  panoramaImage: string;
  originalPanoramaImage: string;
  previewImage: string;
  sourceType?: 'local' | 'google_maps';
  googleMapsEmbedUrl?: string;
  author?: string;
  authorUrl?: string;
  practicalInfo: PracticalInfo;
  hotspots: PlaceHotspot[];
};

export function extractGoogleMapsEmbedSrc(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const iframeMatch = trimmed.match(/src=["']([^"']+)["']/i);
  const candidate = (iframeMatch?.[1] ?? trimmed).trim();
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') &&
      parsed.pathname.startsWith('/maps/embed')
    ) {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

export type SuggestedRoute = {
  id: string;
  title: { es: string; en: string };
  duration: { es: string; en: string };
  placeIds: string[];
};

export type Coordinates = {
  latitude: number;
  longitude: number;
};

export const getCoordinates = (iframe: string | undefined): Coordinates | null => {
  if (!iframe) return null;
  const match = iframe.match(/!1d(-?\d+\.\d+)!2d(-?\d+\.\d+)/);
  if (match && match[1] && match[2]) {
    return {
      latitude: parseFloat(match[1]),
      longitude: parseFloat(match[2]),
    };
  }
  return null;
};

export const extractCoordinatesFromMapsUrl = (raw: string | undefined): Coordinates | null => {
  if (!raw) return null;
  const embedMatch = getCoordinates(raw);
  if (embedMatch) return embedMatch;

  // Match Street View / Maps URLs like !3d-6.7714!4d-79.8409
  const bang3d4d = raw.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bang3d4d && bang3d4d[1] && bang3d4d[2]) {
    const lat = parseFloat(bang3d4d[1]);
    const lng = parseFloat(bang3d4d[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { latitude: lat, longitude: lng };
    }
  }

  // Match @lat,lng in Google Maps URLs
  const atMatch = raw.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch && atMatch[1] && atMatch[2]) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { latitude: lat, longitude: lng };
    }
  }

  // Match ?q=lat,lng or destination=lat,lng or raw "lat, lng"
  const pairMatch = raw.match(/(?:[?&](?:q|ll|destination)=|^\s*)(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (pairMatch && pairMatch[1] && pairMatch[2]) {
    const lat = parseFloat(pairMatch[1]);
    const lng = parseFloat(pairMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { latitude: lat, longitude: lng };
    }
  }

  return null;
};

export const getPlaceText = (place: Place, lang: Language) => ({
  name: lang === 'en' ? place.nameEn : place.name,
  description: lang === 'en' ? place.descriptionEn : place.description,
  descriptionLong: lang === 'en' ? place.description_longEn : place.description_long,
  bestTime: place.practicalInfo.bestTime[lang],
  duration: place.practicalInfo.duration[lang],
  access: place.practicalInfo.access[lang],
  distance: place.practicalInfo.distance[lang],
});

export const suggestedRoutes: SuggestedRoute[] = [
  {
    id: 'faith-center',
    title: { es: 'Ruta Fe y Centro', en: 'Faith & Center' },
    duration: { es: '~2.5 horas', en: '~2.5 hours' },
    placeIds: ['1', '2', '3', '4'],
  },
  {
    id: 'nature',
    title: { es: 'Ruta Naturaleza', en: 'Nature Trail' },
    duration: { es: '~2 horas', en: '~2 hours' },
    placeIds: ['5', '6', '7'],
  },
  {
    id: 'archaeology',
    title: { es: 'Ruta Arqueológica', en: 'Archaeology' },
    duration: { es: '~3 horas', en: '~3 hours' },
    placeIds: ['8', '9', '10', '11'],
  },
];

export const places: Place[] = [
  {
    id: '1',
    name: 'Plaza Principal',
    nameEn: 'Main Square',
    category: 'culture',
    description: 'Centro histórico y social de la ciudad.',
    descriptionEn: 'Historic and social heart of the city.',
    description_long:
      'La Plaza Principal de Motupe es el corazón de la vida social y cultural de la ciudad. Rodeada de edificios históricos y una vibrante actividad comercial, es el punto de encuentro para locales y visitantes.',
    description_longEn:
      'Motupe Main Square is the heart of the city’s social and cultural life. Surrounded by historic buildings and lively local commerce, it is the main gathering spot for residents and visitors alike.',
    thumbnail: '/assets/thumbnails/plaza_principal.png',
    panoramaImage: '/assets/images-opt/plazaprincipal.jpg',
    originalPanoramaImage: '/assets/images/plazaprincipal.jpg',
    previewImage: '/assets/images-preview/plazaprincipal.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760148984232!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJQ2UwZE9iclFF!2m2!1d-6.15463512873284!2d-79.7169200326327!3f350!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: 'Tarde / Noche', en: 'Late afternoon / Evening' },
      duration: { es: '20 - 30 min', en: '20 - 30 min' },
      access: { es: 'Libre y peatonal', en: 'Free pedestrian access' },
      distance: { es: 'Centro de Motupe', en: 'Motupe town center' },
    },
    hotspots: [
      {
        id: '1-h1',
        pitch: 4,
        yaw: 0,
        title: 'Pileta de la Cruz',
        titleEn: 'Cross Fountain',
        detail: 'Monumental fuente central en forma de cruz que rinde homenaje a la devoción de Motupe.',
        detailEn: 'Central cross-shaped fountain honoring Motupe’s iconic religious devotion.',
      },
      {
        id: '1-h2',
        pitch: 2,
        yaw: 180,
        title: 'Entorno Cívico',
        titleEn: 'Civic Surroundings',
        detail: 'Alrededor de la plaza se ubican la municipalidad, comercios tradicionales y paradas hacia los atractivos.',
        detailEn: 'Surrounded by town hall, local shops, and transport toward nearby landmarks.',
      },
    ],
  },
  {
    id: '2',
    name: 'Plaza principal con frontis de la iglesia',
    nameEn: 'Main Square & Church Facade',
    category: 'religious',
    description: 'Plaza con vista al frontis de la Iglesia San Julián.',
    descriptionEn: 'Square overlooking the San Julián Church facade.',
    description_long:
      'Esta vista de la plaza ofrece una perspectiva única del frontis de la imponente Iglesia San Julián, un ícono arquitectónico de Motupe.',
    description_longEn:
      'This view from the square offers a unique perspective of the imposing facade of San Julián Church, an architectural landmark of Motupe.',
    thumbnail: '/assets/thumbnails/plaza_frontis_iglesia.png',
    panoramaImage: '/assets/images-opt/plazaprincipalconfrontisdelaiglesia.jpg',
    originalPanoramaImage: '/assets/images/plazaprincipalconfrontisdelaiglesia.jpg',
    previewImage: '/assets/images-preview/plazaprincipalconfrontisdelaiglesia.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149005627!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJRHEtYlBqVnc.!2m2!1d-6.154196679951248!2d-79.71705827196143!3f180!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: 'Mañana o atardecer', en: 'Morning or sunset' },
      duration: { es: '15 - 25 min', en: '15 - 25 min' },
      access: { es: 'Libre y peatonal', en: 'Free pedestrian access' },
      distance: { es: 'A pasos de la plaza', en: 'Steps from main square' },
    },
    hotspots: [
      {
        id: '2-h1',
        pitch: 10,
        yaw: 0,
        title: 'Frontis San Julián',
        titleEn: 'San Julián Facade',
        detail: 'Fachada principal donde se congregan fieles y visitantes durante las festividades de febrero y agosto.',
        detailEn: 'Main facade where pilgrims gather during the February and August festivities.',
      },
      {
        id: '2-h2',
        pitch: -2,
        yaw: 175,
        title: 'Explanada de la Plaza',
        titleEn: 'Square Esplanade',
        detail: 'Punto ideal para fotografías panorámicas hacia el templo y las palmeras de la plaza.',
        detailEn: 'Ideal viewpoint for panoramic photos facing the church and plaza palms.',
      },
    ],
  },
  {
    id: '3',
    name: 'Iglesia San Julián Motupe',
    nameEn: 'San Julián Church of Motupe',
    category: 'religious',
    description: 'Iglesia principal y monumento histórico.',
    descriptionEn: 'Main parish church and historic monument.',
    description_long:
      'La Iglesia San Julián no es solo el centro de la fe en Motupe, sino también un monumento de gran valor histórico y arquitectónico que data de la época colonial.',
    description_longEn:
      'San Julián Church is not only the center of faith in Motupe, but also a monument of great historical and architectural value dating back to the colonial era.',
    thumbnail: '/assets/thumbnails/iglesia_san_julian.png',
    panoramaImage: '/assets/images-opt/iglesiasanjulianmotupe.jpg',
    originalPanoramaImage: '/assets/images/iglesiasanjulianmotupe.jpg',
    previewImage: '/assets/images-preview/iglesiasanjulianmotupe.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149216303!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJRE8zNmpXMVFF!2m2!1d-6.153962676706434!2d-79.71696120486378!3f82!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: '07:00 - 12:00 / 17:00 - 20:00', en: '7:00 AM - 12:00 PM / 5:00 - 8:00 PM' },
      duration: { es: '20 - 30 min', en: '20 - 30 min' },
      access: { es: 'Ingreso libre', en: 'Free entry' },
      distance: { es: 'Frente a la Plaza Principal', en: 'Facing the Main Square' },
    },
    hotspots: [
      {
        id: '3-h1',
        pitch: 6,
        yaw: 15,
        title: 'Altar Mayor',
        titleEn: 'Main Altar',
        detail: 'Espacio central de veneración donde descansan imágenes religiosas muy queridas por la comunidad.',
        detailEn: 'Central sanctuary hosting sacred images deeply revered by the community.',
      },
      {
        id: '3-h2',
        pitch: 14,
        yaw: -165,
        title: 'Nave Principal',
        titleEn: 'Central Nave',
        detail: 'Recinto amplio de estilo tradicional norteño utilizado en las celebraciones patronales.',
        detailEn: 'Spacious traditional nave used during Motupe’s patron saint celebrations.',
      },
    ],
  },
  {
    id: '4',
    name: 'Capilla de la Cruz de Motupe',
    nameEn: 'Chapel of the Cross of Motupe',
    category: 'religious',
    description: 'Capilla emblemática en Motupe.',
    descriptionEn: 'Iconic pilgrimage chapel in Chalpón Hill.',
    description_long:
      'Ubicada en el cerro Chalpón, esta capilla alberga la famosa Cruz de Motupe y es un importante centro de peregrinación y devoción en la región.',
    description_longEn:
      'Located on Chalpón Hill, this chapel houses the famous Cross of Motupe and is one of the most important pilgrimage and devotion centers in northern Peru.',
    thumbnail: '/assets/thumbnails/capilla_cruz.png',
    panoramaImage: '/assets/images-opt/capilladelacruzdemotupe.jpg',
    originalPanoramaImage: '/assets/images/capilladelacruzdemotupe.jpg',
    previewImage: '/assets/images-preview/capilladelacruzdemotupe.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149237806!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJQ3UwZTNGSUE.!2m2!1d-6.084732893402806!2d-79.73751833125596!3f154!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: '06:00 - 11:00 (menos calor)', en: '6:00 - 11:00 AM (cooler climb)' },
      duration: { es: '1 - 2 horas', en: '1 - 2 hours' },
      access: { es: 'Auto hasta base + escalinata', en: 'Drive to base + stairway climb' },
      distance: { es: 'A 10 km aprox. (15 min)', en: 'Approx. 10 km (15 min drive)' },
    },
    hotspots: [
      {
        id: '4-h1',
        pitch: 5,
        yaw: 0,
        title: 'Gruta de la Santísima Cruz',
        titleEn: 'Grotto of the Holy Cross',
        detail: 'Santuario en lo alto del cerro Chalpón visitado durante todo el año por peregrinos de todo el país.',
        detailEn: 'Hilltop sanctuary on Chalpón visited year-round by pilgrims from across Peru.',
      },
      {
        id: '4-h2',
        pitch: -4,
        yaw: 140,
        title: 'Mirador del Valle',
        titleEn: 'Valley Overlook',
        detail: 'Desde el atrio se observa parte del paisaje agrícola y las montañas de Lambayeque.',
        detailEn: 'The terrace overlooks the surrounding agricultural valley and hills.',
      },
    ],
  },
  {
    id: '5',
    name: 'Cerro la Vieja',
    nameEn: 'Cerro La Vieja Viewpoint',
    category: 'nature',
    description: 'Mirador natural con excelentes vistas.',
    descriptionEn: 'Natural viewpoint with panoramic valley vistas.',
    description_long:
      'El Cerro la Vieja ofrece un mirador natural desde donde se pueden apreciar vistas panorámicas espectaculares del valle de Motupe y sus alrededores.',
    description_longEn:
      'Cerro La Vieja offers a natural overlook with spectacular panoramic views of the Motupe valley and its surrounding dry-forest landscapes.',
    thumbnail: '/assets/thumbnails/cerro_la_vieja.png',
    panoramaImage: '/assets/images-opt/cerrolavieja.jpg',
    originalPanoramaImage: '/assets/images/cerrolavieja.jpg',
    previewImage: '/assets/images-preview/cerrolavieja.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149251548!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJQ2VtdFh4Z3dF!2m2!1d-6.209837632109119!2d-79.70388819819036!3f337!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: 'Amanecer o 16:30 - 18:00', en: 'Sunrise or 4:30 - 6:00 PM' },
      duration: { es: '45 - 60 min', en: '45 - 60 min' },
      access: { es: 'Caminata ligera / trocha', en: 'Light hike / dirt trail' },
      distance: { es: 'A 7 km al sur de Motupe', en: '7 km south of Motupe' },
    },
    hotspots: [
      {
        id: '5-h1',
        pitch: -2,
        yaw: 10,
        title: 'Horizonte del Valle',
        titleEn: 'Valley Horizon',
        detail: 'Vista abierta de 360° sobre campos de cultivo, bosques secos y cordillera costera.',
        detailEn: 'Wide 360° vista over farmlands, tropical dry forest, and coastal hills.',
      },
      {
        id: '5-h2',
        pitch: 4,
        yaw: -120,
        title: 'Formaciones Rocosas',
        titleEn: 'Rock Formations',
        detail: 'El cerro destaca por sus afloramientos graníticos y leyendas locales tradicionales.',
        detailEn: 'Known for its granite outcrops and traditional local folklore.',
      },
    ],
  },
  {
    id: '6',
    name: 'Camino al Árbol Milenario',
    nameEn: 'Trail to the Millennial Tree',
    category: 'nature',
    description: 'Ruta de acceso al Árbol Milenario.',
    descriptionEn: 'Scenic nature trail leading to the Millennial Tree.',
    description_long:
      'Este es el sendero que conduce al famoso Árbol Milenario, una caminata que te sumerge en la flora y fauna típica de la región.',
    description_longEn:
      'This scenic pathway leads to the famous Millennial Tree, offering a peaceful walk immersed in the native dry-forest flora and birdlife of the region.',
    thumbnail: '/assets/thumbnails/camino_arbol_milenario.png',
    panoramaImage: '/assets/images-opt/caminoalarbolmilenario.jpg',
    originalPanoramaImage: '/assets/images/caminoalarbolmilenario.jpg',
    previewImage: '/assets/images-preview/caminoalarbolmilenario.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149273848!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJQ3VvNlBQLVFF!2m2!1d-6.104791514900906!2d-79.77127823323778!3f210!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: '07:00 - 10:30 / 16:00 - 17:30', en: '7:00 - 10:30 AM / 4:00 - 5:30 PM' },
      duration: { es: '20 - 30 min', en: '20 - 30 min' },
      access: { es: 'Sendero plano accesible', en: 'Flat accessible trail' },
      distance: { es: 'A 9 km al noroeste', en: '9 km northwest of town' },
    },
    hotspots: [
      {
        id: '6-h1',
        pitch: 0,
        yaw: 0,
        title: 'Bosque Seco Norteño',
        titleEn: 'Northern Dry Forest',
        detail: 'Algarrobos, zapotes y aves típicas del ecosistema lambayecano acompañan todo el recorrido.',
        detailEn: 'Carob trees, sapotes, and native birds line this peaceful forest trail.',
      },
    ],
  },
  {
    id: '7',
    name: 'Árbol Milenario',
    nameEn: 'Millennial Carob Tree',
    category: 'nature',
    description: 'Árbol centenario y símbolo local.',
    descriptionEn: 'Ancient carob tree and natural symbol of Motupe.',
    description_long:
      'Este majestuoso algarrobo, con cientos de años de antigüedad, es un verdadero monumento natural y un símbolo de la historia y resistencia de Motupe.',
    description_longEn:
      'This majestic centuries-old carob tree (algarrobo) stands as a living natural monument and a symbol of Motupe’s heritage and resilience.',
    thumbnail: '/assets/thumbnails/arbol_milenario.png',
    panoramaImage: '/assets/images-opt/arbolmilenario.jpg',
    originalPanoramaImage: '/assets/images/arbolmilenario.jpg',
    previewImage: '/assets/images-preview/arbolmilenario.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149284069!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJQ3VvLU90aGdF!2m2!1d-6.104769498632379!2d-79.7713526573884!3f59!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: 'Mañana o tarde', en: 'Morning or afternoon' },
      duration: { es: '30 min', en: '30 min' },
      access: { es: 'Fácil acceso rural', en: 'Easy rural access' },
      distance: { es: 'A 9.5 km aprox. (20 min)', en: 'Approx. 9.5 km (20 min drive)' },
    },
    hotspots: [
      {
        id: '7-h1',
        pitch: 8,
        yaw: 15,
        title: 'Tronco Centenario',
        titleEn: 'Ancient Trunk',
        detail: 'Sus gruesas ramas retorcidas brindan sombra amplia y cuentan siglos de historia natural en el valle.',
        detailEn: 'Its massive twisting branches cast wide shade and preserve centuries of natural history.',
      },
    ],
  },
  {
    id: '8',
    name: 'Vista aérea Ruinas de Apurlec',
    nameEn: 'Aerial View – Apurlec Ruins',
    category: 'culture',
    description: 'Vista aérea del complejo arqueológico Apurlec.',
    descriptionEn: 'Aerial panorama of the Apurlec archaeological complex.',
    description_long:
      'Desde el aire, el complejo arqueológico de Apurlec revela su impresionante escala y la complejidad de sus estructuras, un testimonio de la cultura Lambayeque.',
    description_longEn:
      'From above, the Apurlec archaeological complex reveals its impressive scale and intricate urban layout, a grand testament to the Lambayeque culture.',
    thumbnail: '/assets/thumbnails/vista_area_apurlec.png',
    panoramaImage: '/assets/images-opt/vistaaerearuinasdeapurlec.jpg',
    originalPanoramaImage: '/assets/images/vistaaerearuinasdeapurlec.jpg',
    previewImage: '/assets/images-preview/vistaaerearuinasdeapurlec.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149293998!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJQ3UwWldLY0E.!2m2!1d-6.262466805138859!2d-79.72481747837402!3f281!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: '08:00 - 11:00', en: '8:00 - 11:00 AM' },
      duration: { es: '1 - 1.5 horas', en: '1 - 1.5 hours' },
      access: { es: 'Vehículo por carretera sur', en: 'Vehicle via southern road' },
      distance: { es: 'A 13 km al sur de Motupe', en: '13 km south of Motupe' },
    },
    hotspots: [
      {
        id: '8-h1',
        pitch: -15,
        yaw: 0,
        title: 'Complejo Monumental',
        titleEn: 'Monumental Complex',
        detail: 'Se observan pirámides truncas, plataformas ceremoniales y antiguos canales hidráulicos prehispánicos.',
        detailEn: 'Truncated adobe pyramids, ceremonial platforms, and ancient pre-Hispanic canals are visible below.',
      },
    ],
  },
  {
    id: '9',
    name: 'Ruinas de Apurlec',
    nameEn: 'Apurlec Ruins',
    category: 'culture',
    description: 'Vestigios arqueológicos de la región.',
    descriptionEn: 'Major pre-Hispanic adobe complex of Lambayeque.',
    description_long:
      'Apurlec es uno de los complejos arqueológicos más importantes del norte de Perú, un extenso centro administrativo y religioso de la cultura Lambayeque.',
    description_longEn:
      'Apurlec is one of the most important archaeological complexes in northern Peru—an extensive administrative and religious center of the Lambayeque culture.',
    thumbnail: '/assets/thumbnails/ruinas_apurlec.png',
    panoramaImage: '/assets/images-opt/ruinasdeapurlec.jpg',
    originalPanoramaImage: '/assets/images/ruinasdeapurlec.jpg',
    previewImage: '/assets/images-preview/ruinasdeapurlec.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149301389!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJQ3UwWldKUGc.!2m2!1d-6.26199398322467!2d-79.72566404124473!3f284!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: '08:00 - 11:00 (llevar sombrero)', en: '8:00 - 11:00 AM (bring sun hat)' },
      duration: { es: '45 - 60 min', en: '45 - 60 min' },
      access: { es: 'Libre, camino afirmado', en: 'Open access via dirt road' },
      distance: { es: 'A 13 km al sur de Motupe', en: '13 km south of Motupe' },
    },
    hotspots: [
      {
        id: '9-h1',
        pitch: 4,
        yaw: 10,
        title: 'Pirámide Principal',
        titleEn: 'Main Pyramid',
        detail: 'Construcción de adobe perteneciente al período Lambayeque (aprox. 700 - 1350 d. C.).',
        detailEn: 'Monumental adobe structure dating from the Lambayeque period (c. AD 700–1350).',
      },
    ],
  },
  {
    id: '10',
    name: 'Ruinas de Apurlec desde dentro',
    nameEn: 'Inside the Apurlec Ruins',
    category: 'culture',
    description: 'Perspectiva interior de las ruinas.',
    descriptionEn: 'Interior walkthrough of the ancient adobe walls.',
    description_long:
      'Caminar por el interior de las ruinas de Apurlec permite apreciar de cerca los detalles de su construcción y sentir la historia que emana de sus muros de adobe.',
    description_longEn:
      'Walking inside the Apurlec ruins lets you closely admire the construction techniques and feel the history preserved in its ancient adobe walls.',
    thumbnail: '/assets/thumbnails/ruinas_apurlec_dentro.png',
    panoramaImage: '/assets/images-opt/ruinasdeapurlecdesdedentro.jpg',
    originalPanoramaImage: '/assets/images/ruinasdeapurlecdesdedentro.jpg',
    previewImage: '/assets/images-preview/ruinasdeapurlecdesdedentro.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760199642993!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJQ3UwWld1ZlE.!2m2!1d-6.261982524273964!2d-79.72582914189545!3f279!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: '08:00 - 11:00', en: '8:00 - 11:00 AM' },
      duration: { es: '30 - 45 min', en: '30 - 45 min' },
      access: { es: 'Calzado cómodo recomendado', en: 'Comfortable walking shoes' },
      distance: { es: 'Dentro del complejo Apurlec', en: 'Inside the Apurlec complex' },
    },
    hotspots: [
      {
        id: '10-h1',
        pitch: 2,
        yaw: -20,
        title: 'Muros de Adobe',
        titleEn: 'Adobe Masonry',
        detail: 'Bloques de barro moldeados a mano que han resistido siglos de clima árido y lluvias estacionales.',
        detailEn: 'Hand-molded mud bricks that have endured centuries of arid climate.',
      },
    ],
  },
  {
    id: '11',
    name: 'Petroglifos Cerro Rajado',
    nameEn: 'Cerro Rajado Petroglyphs',
    category: 'culture',
    description: 'Grabados en piedra de antiguas culturas.',
    descriptionEn: 'Ancient rock carvings from pre-Columbian cultures.',
    description_long:
      'Los petroglifos de Cerro Rajado son un enigmático testimonio de las antiguas culturas que habitaron la región, con grabados que representan figuras y símbolos ancestrales.',
    description_longEn:
      'The Cerro Rajado petroglyphs are an enigmatic testimony to the ancient peoples who inhabited the valley, featuring carved figures and ancestral symbols.',
    thumbnail: '/assets/thumbnails/petroglifos_cerro_rajado.png',
    panoramaImage: '/assets/images-opt/petroglifoscerrorajado.jpg',
    originalPanoramaImage: '/assets/images/petroglifoscerrorajado.jpg',
    previewImage: '/assets/images-preview/petroglifoscerrorajado.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760199605503!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJRE8zNUMxZXc.!2m2!1d-6.155397612638253!2d-79.81551615726147!3f9!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
    practicalInfo: {
      bestTime: { es: '07:30 - 11:00', en: '7:30 - 11:00 AM' },
      duration: { es: '45 - 60 min', en: '45 - 60 min' },
      access: { es: 'Trocha + caminata corta', en: 'Dirt road + short walk' },
      distance: { es: 'A 12 km al oeste de Motupe', en: '12 km west of Motupe' },
    },
    hotspots: [
      {
        id: '11-h1',
        pitch: 0,
        yaw: 0,
        title: 'Arte Rupestre Ancestral',
        titleEn: 'Ancestral Rock Art',
        detail: 'Panel rocoso con espirales, figuras antropomorfas y símbolos grabados mediante percusión en piedra.',
        detailEn: 'Rock panel featuring spirals, anthropomorphic figures, and symbols pecked into stone.',
      },
    ],
  },
];
