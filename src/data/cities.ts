import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  CityEvent,
  CityGuideConfig,
  CityList,
  CityPreviewSpot,
  CustomCityInput,
  CustomCityRecord,
  Language,
  PeruLandmarkPreset,
} from '../types/app';
import {
  loadCustomCitiesCache,
  saveCustomCitiesCache,
} from '../utils/offlineCache';

export type {
  CityEvent,
  CityGuideConfig,
  CityList,
  CityPreviewSpot,
  CustomCityInput,
  CustomCityRecord,
  PeruLandmarkPreset,
};

export const DEFAULT_CITY_ID = 'motupe';
export const ACTIVE_CITY_STORAGE_KEY = 'peru360_active_city';

export const PERU_CITIES: CityList = [
  {
    id: 'motupe',
    name: 'Motupe',
    shortName: 'Motupe',
    department: 'Lambayeque',
    country: 'Perú',
    regionLabel: 'Lambayeque · Perú',
    center: { latitude: -6.1546, longitude: -79.7169 },
    radiusKm: 18,
    defaultZoom: 12,
    heroImage: '/assets/thumbnails/plaza_frontis_iglesia.png',
    tagline: {
      es: 'Tierra de la Santísima Cruz',
      en: 'Land of the Holy Cross',
    },
    heroSubtitle: {
      es: 'Tierra de la Santísima Cruz, arqueología Lambayeque y bosques secos',
      en: 'Land of the Holy Cross, Lambayeque heritage & tropical dry forests',
    },
    intro: {
      es: 'Ubicado al norte del departamento de Lambayeque, Perú, Motupe combina devoción religiosa, complejos arqueológicos monumentales y paisajes rurales llenos de algarrobos y frutales.',
      en: 'Located in northern Lambayeque, Peru, Motupe brings together deep religious tradition, monumental pre-Hispanic adobe architecture, and sunlit rural valleys.',
    },
    statPlacesFallback: { es: '11 vistas 360°', en: '11 360° views' },
    statRoutes: { es: '3 rutas', en: '3 routes' },
    statDistance: { es: '~1h 15m Chiclayo', en: '~1h 15m Chiclayo' },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: 'Desde Chiclayo se llega en aproximadamente 1 hora y 15 minutos (79 km) por la carretera Panamericana Norte. Dentro de la ciudad, puedes desplazarte a pie por el centro o tomar mototaxis y colectivos hacia Chalpón, Apurlec, el Árbol Milenario y Cerro Rajado.',
      en: 'From Chiclayo it takes about 1 hour 15 minutes (79 km) north along the Pan-American Highway. Within town you can walk the center or take local mototaxis and buses to Chalpón, Apurlec, the Millennial Tree, and Cerro Rajado.',
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: 'Las celebraciones centrales en honor a la Santísima Cruz de Motupe se realizan en febrero (medio año) y agosto (día central: 5 de agosto), con ferias gastronómicas, bandas típicas y peregrinación al cerro Chalpón.',
      en: 'Major celebrations honoring the Cross of Motupe take place in February and August (main feast day: August 5), featuring traditional music, local fairs, and pilgrimages up Chalpón Hill.',
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: 'Clima cálido y soleado casi todo el año (22 °C – 32 °C). Para disfrutar mejor los recorridos al aire libre, lleva agua, gorra o sombrero, bloqueador solar y calzado cómodo.',
      en: 'Warm and sunny year-round (22 °C – 32 °C / 72 °F – 90 °F). For outdoor visits, bring water, a hat, sunscreen, and comfortable walking shoes.',
    },
    foodTitle: {
      es: 'Gastronomía y productos del valle',
      en: 'Local Cuisine & Valley Produce',
    },
    foodText: {
      es: 'Prueba el cabrito a la norteña, el arroz con pato, el ceviche lambayecano y los dulces artesanales, además de las frutas frescas del valle como mango, limón y ciruela.',
      en: 'Try northern cabrito, arroz con pato, Lambayeque ceviche, traditional sweets, and fresh valley fruits including mango, lime, and plum.',
    },
    events: [
      {
        id: 'feb-cruz',
        month: 2,
        day: 5,
        dateLabel: { es: '2 – 14 de febrero · Central: 5 feb', en: 'Feb 2 – 14 · Main: Feb 5' },
        title: {
          es: 'Festividad de Medio Año – Cruz de Motupe',
          en: 'Mid-Year Feast – Cross of Motupe',
        },
        detail: {
          es: 'Peregrinación al cerro Chalpón, misas, ferias y música tradicional.',
          en: 'Pilgrimage up Chalpón Hill, masses, local fairs, and traditional bands.',
        },
      },
      {
        id: 'semana-santa',
        month: 4,
        day: 5,
        dateLabel: { es: 'Marzo / Abril · Semana Santa', en: 'March / April · Holy Week' },
        title: {
          es: 'Semana Santa y Vía Crucis en Chalpón',
          en: 'Holy Week & Chalpón Pilgrimage',
        },
        detail: {
          es: 'Recorridos religiosos desde la Iglesia San Julián hacia los miradores.',
          en: 'Religious processions from San Julián Church toward surrounding viewpoints.',
        },
      },
      {
        id: 'aug-cruz',
        month: 8,
        day: 5,
        dateLabel: { es: '2 – 14 de agosto · Central: 5 ago', en: 'Aug 2 – 14 · Main: Aug 5' },
        title: {
          es: 'Festividad Central de la Santísima Cruz de Motupe',
          en: 'Main Feast of the Holy Cross of Motupe',
        },
        detail: {
          es: 'La celebración más importante del año: bajada desde Chalpón, procesiones y feria patronal.',
          en: 'The biggest annual celebration: descent from Chalpón, processions, and town fair.',
        },
      },
      {
        id: 'oct-aniv',
        month: 10,
        day: 11,
        dateLabel: { es: 'Septiembre / Octubre', en: 'September / October' },
        title: {
          es: 'Aniversario y Feria Cultural del Valle',
          en: 'Anniversary & Valley Cultural Fair',
        },
        detail: {
          es: 'Actividades cívicas, danza marinera, gastronomía y turismo rural.',
          en: 'Civic festivities, marinera dance, local food, and valley tourism.',
        },
      },
    ],
    previewSpots: [],
  },
  {
    id: 'tucume',
    name: 'Túcume',
    shortName: 'Túcume',
    department: 'Lambayeque',
    country: 'Perú',
    regionLabel: 'Lambayeque · Perú',
    center: { latitude: -6.5096, longitude: -79.8586 },
    radiusKm: 14,
    defaultZoom: 13,
    heroImage: '/assets/cities/tucume.jpg',
    heroCredit: 'Wikimedia Commons',
    tagline: {
      es: 'Valle de las Pirámides',
      en: 'Valley of the Pyramids',
    },
    heroSubtitle: {
      es: 'Valle de las 26 pirámides mochicas, arte vivo y cultura lambayecana',
      en: 'Valley of 26 pre-Hispanic pyramids, living crafts, and Lambayeque culture',
    },
    intro: {
      es: 'Conocido mundialmente como el Valle de las Pirámides, Túcume resguarda uno de los complejos monumentales de adobe más extensos de América, además de un ecomuseo comunitario premiado internacionalmente.',
      en: 'Known as the Valley of the Pyramids, Túcume protects one of the largest adobe ceremonial complexes in the Americas alongside an acclaimed community museum.',
    },
    statPlacesFallback: { es: 'Próximamente 360°', en: '360° Coming Soon' },
    statRoutes: { es: 'Zona arqueológica', en: 'Archaeological zone' },
    statDistance: { es: '~35 min Chiclayo', en: '~35 min Chiclayo' },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: 'A solo 33 km al norte de Chiclayo (35 min) y a unos 40 minutos al sur de Motupe por la Panamericana Norte. Desde la plaza de Túcume salen mototaxis directos al Museo de Sitio y Huaca Larga en 5 minutos.',
      en: 'Located 33 km north of Chiclayo (35 min) and about 40 minutes south of Motupe along the Pan-American Highway. Mototaxis reach the Site Museum in 5 minutes.',
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: 'Destacan las fiestas en honor a la Virgen Purísima Concepción (febrero y septiembre), con danzas tradicionales como los Diablicos de Túcume y ferias de textilería en algodón nativo.',
      en: 'Famous for feasts honoring the Immaculate Conception (February & September), featuring traditional Diablicos dances and native cotton weaving fairs.',
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: 'Clima seco y cálido (21 °C – 31 °C). Se recomienda subir al mirador Cerro Purgatorio por la mañana o al atardecer con sombrero, agua y zapatillas cómodas.',
      en: 'Dry warm weather (21 °C – 31 °C). Best to climb Cerro Purgatorio overlook in the morning or late afternoon with sun protection and water.',
    },
    foodTitle: {
      es: 'Gastronomía y gastronomía rural',
      en: 'Local Cuisine & Valley Flavors',
    },
    foodText: {
      es: 'Disfruta del espesado lambayecano de los lunes, cabrito con frejoles, causa ferreñafana, chicha de jora en poto y miel de bosque seco.',
      en: 'Enjoy traditional Monday espesado soup, slow-cooked cabrito, chicha de jora corn drink, and local dry-forest honey.',
    },
    events: [
      {
        id: 'tucume-virgen-feb',
        month: 2,
        day: 12,
        dateLabel: { es: 'Febrero · Fiesta Patronal', en: 'February · Patron Feast' },
        title: {
          es: 'Virgen Purísima Concepción y Diablicos de Túcume',
          en: 'Virgin Purísima Concepción & Diablicos Dance',
        },
        detail: {
          es: 'Danzas tradicionales declaradas Patrimonio Cultural, procesiones y feria artesanal.',
          en: 'Traditional cultural-heritage dances, processions, and craft fairs.',
        },
      },
      {
        id: 'tucume-museo',
        month: 8,
        day: 20,
        dateLabel: { es: 'Agosto · Aniversario del Museo', en: 'August · Museum Anniversary' },
        title: {
          es: 'Festival Cultural Valle de las Pirámides',
          en: 'Valley of the Pyramids Cultural Festival',
        },
        detail: {
          es: 'Talleres de barro, algodón nativo, gastronomía tradicional y recorridos guiados.',
          en: 'Adobe workshops, native cotton crafts, regional cuisine, and guided tours.',
        },
      },
    ],
    previewSpots: [
      {
        id: 'tucume-piramides',
        name: { es: 'Complejo Arqueológico y Huaca Las Balsas', en: 'Túcume Pyramids & Huaca Las Balsas' },
        category: { es: 'Cultura e Historia', en: 'Culture & Heritage' },
        summary: {
          es: '26 pirámides monumentales de adobe edificadas por la cultura Lambayeque e Inca.',
          en: '26 monumental adobe pyramids built by the Lambayeque and Inca civilizations.',
        },
        latitude: -6.5161,
        longitude: -79.8442,
      },
      {
        id: 'tucume-mirador',
        name: { es: 'Mirador Cerro Purgatorio', en: 'Cerro Purgatorio Overlook' },
        category: { es: 'Naturaleza y Mirador', en: 'Nature & Overlook' },
        summary: {
          es: 'Vista panorámica de 360° sobre todo el conjunto arqueológico y los bosques de La Raya.',
          en: 'Full 360° overlook facing the pyramids and surrounding dry forests.',
        },
        latitude: -6.5152,
        longitude: -79.8458,
      },
      {
        id: 'tucume-plaza',
        name: { es: 'Plaza Principal de Túcume', en: 'Túcume Main Square' },
        category: { es: 'Centro Urbano', en: 'Town Center' },
        summary: {
          es: 'Punto de encuentro frente al templo local con picanterías y talleres artesanales.',
          en: 'Central square facing the parish church, traditional eateries, and artisan shops.',
        },
        latitude: -6.5096,
        longitude: -79.8586,
      },
    ],
  },
  {
    id: 'lambayeque',
    name: 'Lambayeque',
    shortName: 'Lambayeque',
    department: 'Lambayeque',
    country: 'Perú',
    regionLabel: 'Lambayeque · Perú',
    center: { latitude: -6.7011, longitude: -79.9061 },
    radiusKm: 12,
    defaultZoom: 13,
    heroImage: '/assets/cities/lambayeque.jpg',
    heroCredit: 'Wikimedia Commons',
    tagline: {
      es: 'Ciudad Evocadora y Cuna de Sipán',
      en: 'Evocative City & Home of Sipán',
    },
    heroSubtitle: {
      es: 'Museos de talla mundial, casonas coloniales y tradición del dulce King Kong',
      en: 'World-class museums, colonial mansions, and traditional King Kong sweets',
    },
    intro: {
      es: 'La histórica Ciudad Evocadora alberga el Museo Tumbas Reales de Sipán, el Museo Nacional Brüning y casonas virreinales con balcones emblemáticos como la Casa Montjoy.',
      en: 'Historic Lambayeque houses the Royal Tombs of Sipán Museum, the Brüning National Museum, and landmark colonial balconies.',
    },
    statPlacesFallback: { es: 'Próximamente 360°', en: '360° Coming Soon' },
    statRoutes: { es: 'Ruta Museos', en: 'Museum Route' },
    statDistance: { es: '~15 min Chiclayo', en: '~15 min Chiclayo' },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: 'A solo 11 km al norte de Chiclayo por la Panamericana Norte (15 min en combi o taxi). El centro histórico y sus principales museos se recorren fácilmente a pie o en mototaxi.',
      en: 'Just 11 km north of Chiclayo along the Pan-American Highway (15 min). The historic core and museums are easily walkable.',
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: 'La Feria Tradicional del King Kong y el aniversario de proclamación de la Independencia en Lambayeque (27 de diciembre) reúnen historia, música criolla y dulces típicos.',
      en: 'Known for the Traditional King Kong Pastry Fair and historic Independence celebrations in late December.',
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: 'Clima templado-cálido todo el año (20 °C – 29 °C). Lleva calzado cómodo para recorrer sus museos y calles históricas.',
      en: 'Mild to warm weather year-round (20 °C – 29 °C). Bring comfortable walking shoes for museum and historic-district visits.',
    },
    foodTitle: { es: 'Gastronomía y dulces típicos', en: 'Cuisine & Traditional Sweets' },
    foodText: {
      es: 'Capital nacional del King Kong de manjarblanco y frutas, arroz con pato a la chiclayana, chinguirito y tortitas de choclo.',
      en: 'Home to Peru’s famous King Kong layered pastry, arroz con pato, dried-fish ceviche, and fresh corn pancakes.',
    },
    events: [
      {
        id: 'lamb-kingkong',
        month: 7,
        day: 25,
        dateLabel: { es: 'Julio · Fiestas Patrias', en: 'July · National Holidays' },
        title: {
          es: 'Feria Tradicional del King Kong',
          en: 'Traditional King Kong Pastry Fair',
        },
        detail: {
          es: 'Degustación de dulces norteños, música tradicional y presentaciones culturales.',
          en: 'Northern sweet tastings, live folk music, and cultural showcases.',
        },
      },
      {
        id: 'lamb-indep',
        month: 12,
        day: 27,
        dateLabel: { es: '27 de diciembre', en: 'December 27' },
        title: {
          es: 'Grito Libertario de Lambayeque',
          en: 'Lambayeque Historic Independence Day',
        },
        detail: {
          es: 'Actos cívicos y culturales en la Plaza 27 de Diciembre y Casa Montjoy.',
          en: 'Civic and cultural ceremonies across Plaza 27 de Diciembre.',
        },
      },
    ],
    previewSpots: [
      {
        id: 'lamb-sipan',
        name: { es: 'Museo Tumbas Reales de Sipán', en: 'Royal Tombs of Sipán Museum' },
        category: { es: 'Museo Internacional', en: 'World Museum' },
        summary: {
          es: 'Sede del impresionante ajuar de oro y turquesa del Señor de Sipán.',
          en: 'Houses the gold and turquoise funerary treasures of the Lord of Sipán.',
        },
        latitude: -6.7077,
        longitude: -79.8989,
      },
      {
        id: 'lamb-plaza',
        name: { es: 'Plaza 27 de Diciembre y Casa Montjoy', en: 'Plaza 27 de Diciembre & Montjoy House' },
        category: { es: 'Patrimonio Colonial', en: 'Colonial Heritage' },
        summary: {
          es: 'Centro monumental con la Iglesia San Pedro y el balcón más largo del Perú.',
          en: 'Monumental historic square featuring San Pedro Church and Peru’s longest balcony.',
        },
        latitude: -6.7011,
        longitude: -79.9061,
      },
    ],
  },
  {
    id: 'ferrenafe',
    name: 'Ferreñafe',
    shortName: 'Ferreñafe',
    department: 'Lambayeque',
    country: 'Perú',
    regionLabel: 'Lambayeque · Perú',
    center: { latitude: -6.6389, longitude: -79.7908 },
    radiusKm: 15,
    defaultZoom: 13,
    heroImage: '/assets/cities/ferrenafe.jpg',
    heroCredit: 'Wikimedia Commons',
    tagline: {
      es: 'Tierra de la Doble Fe y Bosque de Pómac',
      en: 'Land of Double Faith & Pómac Forest',
    },
    heroSubtitle: {
      es: 'Puerta al Santuario Histórico Bosque de Pómac y al Museo Nacional Sicán',
      en: 'Gateway to Pómac Historical Sanctuary & Sicán National Museum',
    },
    intro: {
      es: 'Ferreñafe une tradición viva, arquitectura republicana y naturaleza protegida. A pocos minutos en Pítipo espera el Santuario Histórico Bosque de Pómac con más de 20 pirámides Sicán entre algarrobos centenarios.',
      en: 'Ferreñafe pairs living tradition with the protected Pómac Historical Sanctuary and the Sicán National Museum.',
    },
    statPlacesFallback: { es: 'Próximamente 360°', en: '360° Coming Soon' },
    statRoutes: { es: 'Ruta Sicán', en: 'Sicán Route' },
    statDistance: { es: '~25 min Chiclayo', en: '~25 min Chiclayo' },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: 'A 18 km al noreste de Chiclayo (25 minutos por carretera asfaltada). Desde Ferreñafe puedes visitar el Museo Sicán y continuar hacia Batán Grande y el Bosque de Pómac.',
      en: '18 km northeast of Chiclayo (25-minute drive). Continue easily to Sicán Museum and the Pómac dry-forest reserve.',
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: 'Famosa por la festividad del Señor de la Justicia, la Feria de Santa Lucía en diciembre y el encuentro folclórico de Inkawasi en la sierra cercana.',
      en: 'Known for the Lord of Justice celebration and December’s Santa Lucía Fair.',
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: 'Cálido y soleado en el valle (21 °C – 31 °C). Ideal para avistamiento de aves en Pómac muy temprano por la mañana.',
      en: 'Warm sunny valley weather (21 °C – 31 °C), ideal for early-morning birdwatching in Pómac.',
    },
    foodTitle: { es: 'Gastronomía ferreñafana', en: 'Local Cuisine' },
    foodText: {
      es: 'Cuna de la auténtica causa ferreñafana con pescado salpreso, camote y aceitunas, además de chirimpico y pan artesanal.',
      en: 'Birthplace of causa ferreñafana with cured fish and sweet potato, plus traditional stews.',
    },
    events: [
      {
        id: 'ferr-justicia',
        month: 4,
        day: 25,
        dateLabel: { es: 'Abril / Octubre · Señor de la Justicia', en: 'Apr / Oct · Lord of Justice' },
        title: {
          es: 'Feria del Señor de la Justicia',
          en: 'Feast of the Lord of Justice',
        },
        detail: {
          es: 'Celebración religiosa y feria gastronómica tradicional de Ferreñafe.',
          en: 'Iconic religious procession and local gastronomic fair.',
        },
      },
      {
        id: 'ferr-aniv',
        month: 12,
        day: 13,
        dateLabel: { es: '13 de diciembre', en: 'December 13' },
        title: {
          es: 'Santa Lucía y Aniversario de Ferreñafe',
          en: 'Santa Lucía & City Anniversary',
        },
        detail: {
          es: 'Festividades cívicas y culturales en la Plaza de Armas.',
          en: 'Civic parades, music, and cultural activities at the main plaza.',
        },
      },
    ],
    previewSpots: [
      {
        id: 'ferr-pomac',
        name: { es: 'Santuario Histórico Bosque de Pómac', en: 'Pómac Historical Sanctuary' },
        category: { es: 'Naturaleza y Arqueología', en: 'Nature & Archaeology' },
        summary: {
          es: 'Algarrobales milenarios, Huaca Las Ventanas y el famoso Árbol Milenario de Pómac.',
          en: 'Ancient carob forest, Huaca Las Ventanas, and the iconic Millennial Tree of Pómac.',
        },
        latitude: -6.4739,
        longitude: -79.7711,
      },
      {
        id: 'ferr-sican',
        name: { es: 'Museo Nacional Sicán', en: 'Sicán National Museum' },
        category: { es: 'Museo', en: 'Museum' },
        summary: {
          es: 'Exhibición de máscaras funerarias doradas y metalurgia de la cultura Sicán.',
          en: 'Showcases golden funerary masks and advanced Sicán metallurgy.',
        },
        latitude: -6.6343,
        longitude: -79.7764,
      },
    ],
  },
  {
    id: 'chiclayo',
    name: 'Chiclayo',
    shortName: 'Chiclayo',
    department: 'Lambayeque',
    country: 'Perú',
    regionLabel: 'Lambayeque · Perú',
    center: { latitude: -6.7714, longitude: -79.8409 },
    radiusKm: 15,
    defaultZoom: 13,
    heroImage: '/assets/cities/chiclayo.jpg',
    heroCredit: 'Wikimedia Commons',
    tagline: {
      es: 'Capital de la Amistad y Gastronomía',
      en: 'Capital of Friendship & Gastronomy',
    },
    heroSubtitle: {
      es: 'Centro comercial, gastronómico y puerta aérea hacia toda la ruta norteña',
      en: 'Vibrant gastronomic capital and gateway to northern Peru’s cultural circuit',
    },
    intro: {
      es: 'Chiclayo es el punto neurálgico de Lambayeque: punto de partida hacia Motupe, Túcume, Sipán y las playas de Pimentel y Santa Rosa, reconocido en todo el Perú por su cocina regional.',
      en: 'Chiclayo is Lambayeque’s energetic hub connecting Motupe, Túcume, Sipán, and Pacific beaches, celebrated nationwide for its regional cuisine.',
    },
    statPlacesFallback: { es: 'Próximamente 360°', en: '360° Coming Soon' },
    statRoutes: { es: 'Circuito Urbano', en: 'City Circuit' },
    statDistance: { es: 'Punto central norte', en: 'Regional hub' },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: 'Cuenta con aeropuerto internacional (FAP Cap. José A. Quiñones) y terminales terrestres hacia todo el Perú. Desde aquí parten colectivos diarios a Motupe (1h 15m), Lambayeque, Pimentel y Túcume.',
      en: 'Served by an international airport and interprovincial terminals connecting Motupe, Pimentel, Túcume, and coastal Peru.',
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: 'El aniversario de Chiclayo (18 de abril) y el Festival Gastronómico Norteño reúnen conciertos, concursos de marinera y los mejores platos de la región.',
      en: 'Chiclayo’s anniversary (April 18) and the Northern Food Festival celebrate marinera dance and regional gastronomy.',
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: 'Clima primaveral seco la mayor parte del año (19 °C – 28 °C), con brisa marina hacia el atardecer.',
      en: 'Dry coastal sunshine most of the year (19 °C – 28 °C) with a pleasant evening ocean breeze.',
    },
    foodTitle: { es: 'Paraíso gastronómico del norte', en: 'Northern Culinary Paradise' },
    foodText: {
      es: 'Arroz con pato, ceviche con tortita de choclo, seco de cabrito, chirimpico y picanterías tradicionales con historia.',
      en: 'Signature dishes include arroz con pato, ceviche with corn fritters, cabrito stew, and historic picanterías.',
    },
    events: [
      {
        id: 'cix-aniv',
        month: 4,
        day: 18,
        dateLabel: { es: '18 de abril', en: 'April 18' },
        title: {
          es: 'Aniversario de la Ciudad de Chiclayo',
          en: 'Chiclayo City Anniversary',
        },
        detail: {
          es: 'Festivales gastronómicos, pasacalles y actividades en el Parque Principal.',
          en: 'Food festivals, parades, and live cultural events at the Main Park.',
        },
      },
    ],
    previewSpots: [
      {
        id: 'cix-parque',
        name: { es: 'Parque Principal y Catedral de Chiclayo', en: 'Main Park & Chiclayo Cathedral' },
        category: { es: 'Centro Histórico', en: 'Historic Center' },
        summary: {
          es: 'Catedral neoclásica de Santa María y corazón urbano de la ciudad.',
          en: 'Neoclassical Cathedral of Santa María and bustling city center.',
        },
        latitude: -6.7714,
        longitude: -79.8388,
      },
      {
        id: 'cix-pimentel',
        name: { es: 'Muelle y Malecón de Pimentel', en: 'Pimentel Pier & Boardwalk' },
        category: { es: 'Playa y Tradición', en: 'Coast & Heritage' },
        summary: {
          es: 'Balneario tradicional a 15 minutos con caballitos de totora y atardeceres.',
          en: 'Historic ocean pier 15 minutes from downtown with reed fishing boats.',
        },
        latitude: -6.8367,
        longitude: -79.9347,
      },
    ],
  },
  {
    id: 'trujillo',
    name: 'Trujillo',
    shortName: 'Trujillo',
    department: 'La Libertad',
    country: 'Perú',
    regionLabel: 'La Libertad · Perú',
    center: { latitude: -8.1116, longitude: -79.0288 },
    radiusKm: 22,
    defaultZoom: 13,
    heroImage: '/assets/cities/trujillo.jpg',
    heroCredit: 'Wikimedia Commons',
    tagline: {
      es: 'Ciudad de la Eterna Primavera',
      en: 'City of Eternal Spring',
    },
    heroSubtitle: {
      es: 'Capital de la Marinera, Chan Chan, Huacas Moche y Balneario de Huanchaco',
      en: 'Capital of Marinera dance, Chan Chan adobe city, Moche pyramids & Huanchaco',
    },
    intro: {
      es: 'Trujillo destaca por su centro histórico colorido, el complejo arqueológico de adobe más grande del mundo en Chan Chan, las Huacas del Sol y la Luna y las olas de Huanchaco.',
      en: 'Trujillo shines with its colorful colonial center, the ancient adobe metropolis of Chan Chan, the Moche pyramids, and Huanchaco beach.',
    },
    statPlacesFallback: { es: 'Próximamente 360°', en: '360° Coming Soon' },
    statRoutes: { es: 'Ruta Moche', en: 'Moche Route' },
    statDistance: { es: '~3h de Chiclayo', en: '~3h from Chiclayo' },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: 'A 3 horas al sur de Chiclayo por la Panamericana Norte o por vía aérea. El centro monumental se recorre caminando y Chan Chan / Huanchaco están a 15–20 minutos en movilidad.',
      en: 'About 3 hours south of Chiclayo along the Pan-American Highway or by direct flight.',
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: 'Sede del Concurso Nacional de Marinera en enero y del Festival Internacional de la Primavera en septiembre.',
      en: 'Hosts the National Marinera Contest in January and the International Spring Festival in September.',
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: 'Templado primaveral (18 °C – 26 °C). Lleva cortaviento ligero para la tarde frente al mar en Huanchaco.',
      en: 'Spring-like coastal climate (18 °C – 26 °C); bring a light jacket for the ocean breeze at Huanchaco.',
    },
    foodTitle: { es: 'Gastronomía liberteña', en: 'La Libertad Gastronomy' },
    foodText: {
      es: 'Prueba el shambar de los lunes, frito trujillano, ceviche con yuyo y el clásico cabrito a la norteña.',
      en: 'Try Monday shambar soup, northern ceviche, cabrito, and traditional Trujillo breakfasts.',
    },
    events: [
      {
        id: 'tru-marinera',
        month: 1,
        day: 25,
        dateLabel: { es: 'Enero · Gran Concurso', en: 'January · National Finals' },
        title: {
          es: 'Concurso Nacional de Marinera Norteña',
          en: 'National Marinera Dance Competition',
        },
        detail: {
          es: 'El evento de danza tradicional más emblemático del norte del Perú.',
          en: 'Northern Peru’s signature celebration of elegance, rhythm, and heritage.',
        },
      },
    ],
    previewSpots: [
      {
        id: 'tru-chanchan',
        name: { es: 'Ciudadela de Chan Chan', en: 'Chan Chan Archaeological Complex' },
        category: { es: 'Patrimonio Mundial UNESCO', en: 'UNESCO World Heritage' },
        summary: {
          es: 'Antigua capital del reino Chimú construida en barro con frisos marinos.',
          en: 'Ancient Chimú capital built of carved adobe mud bricks.',
        },
        latitude: -8.1069,
        longitude: -79.0749,
      },
      {
        id: 'tru-huanchaco',
        name: { es: 'Balneario de Huanchaco', en: 'Huanchaco Beach' },
        category: { es: 'Costa Histórica', en: 'Historic Coastline' },
        summary: {
          es: 'Muelle artesanal, surf y caballitos de totora milenarios.',
          en: 'Iconic reed fishing boats, ocean pier, and northern surf culture.',
        },
        latitude: -8.0804,
        longitude: -79.1205,
      },
    ],
  },
  {
    id: 'cusco',
    name: 'Cusco',
    shortName: 'Cusco',
    department: 'Cusco',
    country: 'Perú',
    regionLabel: 'Cusco · Perú',
    center: { latitude: -13.5168, longitude: -71.9785 },
    radiusKm: 22,
    defaultZoom: 13,
    heroImage: '/assets/cities/cusco.jpg',
    heroCredit: 'Wikimedia Commons',
    tagline: {
      es: 'Capital Histórica del Perú',
      en: 'Historic Capital of Peru',
    },
    heroSubtitle: {
      es: 'Arquitectura inca y colonial, Sacsayhuamán, San Blas y Valle Sagrado',
      en: 'Inca & colonial stone architecture, Sacsayhuamán, San Blas & Sacred Valley',
    },
    intro: {
      es: 'Cusco combina muros incas perfectamente ensamblados con plazuelas andinas, miradores de altura y la ruta hacia el Valle Sagrado y Machu Picchu.',
      en: 'Cusco blends precision Inca stonework, vibrant Andean plazas, hillside overlooks, and the gateway to the Sacred Valley.',
    },
    statPlacesFallback: { es: 'Próximamente 360°', en: '360° Coming Soon' },
    statRoutes: { es: 'Ciudad Imperial', en: 'Imperial City' },
    statDistance: { es: '3,399 m s. n. m.', en: '3,399 m elevation' },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: 'Conexión aérea diaria desde Lima y varias ciudades del país. El centro histórico y barrios como San Blas o San Cristóbal se disfrutan caminando con calma por la altura.',
      en: 'Daily flights from Lima; its historic center, San Blas, and plazas are best explored at an unhurried walking pace.',
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: 'Inti Raymi cada 24 de junio en Sacsayhuamán, Corpus Christi cusqueño y la feria tradicional de Santurantikuy en diciembre.',
      en: 'Highlights include Inti Raymi on June 24, Corpus Christi, and December’s Santurantikuy artisan fair.',
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: 'Días soleados y noches frescas (5 °C – 20 °C). Vestirse en capas, hidratarse bien y usar bloqueador solar por la altitud.',
      en: 'Crisp sunny days and chilly nights (5 °C – 20 °C). Layer up, stay hydrated, and wear high-altitude sunscreen.',
    },
    foodTitle: { es: 'Gastronomía andina', en: 'Andean Cuisine' },
    foodText: {
      es: 'Chiri uchu, choclo con queso del Valle Sagrado, trucha serrana, kapchi de setas y mate de coca o muña.',
      en: 'Savor chiri uchu, giant Sacred Valley corn with cheese, Andean trout, and herbal muña infusions.',
    },
    events: [
      {
        id: 'cusco-intiraymi',
        month: 6,
        day: 24,
        dateLabel: { es: '24 de junio', en: 'June 24' },
        title: {
          es: 'Inti Raymi – Fiesta del Sol',
          en: 'Inti Raymi – Festival of the Sun',
        },
        detail: {
          es: 'Ceremonia ancestral en el Qorikancha, Plaza Mayor y explanada de Sacsayhuamán.',
          en: 'Ancestral ceremony held across Qorikancha, the Main Square, and Sacsayhuamán.',
        },
      },
    ],
    previewSpots: [
      {
        id: 'cusco-plaza',
        name: { es: 'Plaza Mayor y Catedral del Cusco', en: 'Cusco Main Square & Cathedral' },
        category: { es: 'Patrimonio Mundial UNESCO', en: 'UNESCO Heritage' },
        summary: {
          es: 'Corazón monumental rodeado de portales coloniales y bases incas.',
          en: 'Monumental heart surrounded by colonial arcades and Inca stone foundations.',
        },
        latitude: -13.5168,
        longitude: -71.9785,
      },
      {
        id: 'cusco-sacsayhuaman',
        name: { es: 'Parque Arqueológico Sacsayhuamán', en: 'Sacsayhuamán Archaeological Park' },
        category: { es: 'Fortaleza Inca', en: 'Inca Monument' },
        summary: {
          es: 'Enormes murallas megalíticas con vista panorámica sobre toda la ciudad.',
          en: 'Colossal megalithic walls overlooking the entire city of Cusco.',
        },
        latitude: -13.5097,
        longitude: -71.9817,
      },
    ],
  },
  {
    id: 'arequipa',
    name: 'Arequipa',
    shortName: 'Arequipa',
    department: 'Arequipa',
    country: 'Perú',
    regionLabel: 'Arequipa · Perú',
    center: { latitude: -16.3988, longitude: -71.5369 },
    radiusKm: 22,
    defaultZoom: 13,
    heroImage: '/assets/cities/arequipa.jpg',
    tagline: {
      es: 'La Ciudad Blanca y Volcán Misti',
      en: 'The White City & Misti Volcano',
    },
    heroSubtitle: {
      es: 'Arquitectura en sillar volcánico, monasterios históricos y miradores andinos',
      en: 'Volcanic sillar architecture, historic monasteries, and Andean viewpoints',
    },
    intro: {
      es: 'Construida con sillar blanco volcánico al pie del volcán Misti, Arequipa destaca por su centro histórico Patrimonio Mundial, el Monasterio de Santa Catalina, miradores como Yanahuara y su reconocida cocina tradicional.',
      en: 'Built with white volcanic sillar stone beneath Mount Misti, Arequipa is celebrated for its UNESCO Historic Center, Santa Catalina Monastery, scenic Yanahuara viewpoints, and iconic picantería cuisine.',
    },
    statPlacesFallback: { es: 'Próximamente 360°', en: '360° Coming Soon' },
    statRoutes: { es: 'Ruta Sillar', en: 'Sillar Route' },
    statDistance: { es: '2,335 m s. n. m.', en: '2,335 m elev.' },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: 'Cuenta con aeropuerto nacional e interconexión terrestre desde Lima y Cusco. El centro monumental, Santa Catalina y el barrio de Yanahuara se recorren a pie o en taxi corto.',
      en: 'Served by domestic flights and highways from Lima and Cusco. The historic center, Santa Catalina, and Yanahuara are easily explored on foot or by short taxi ride.',
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: 'Cada 15 de agosto celebra el aniversario de Arequipa con el Corso de la Amistad, danzas típicas y serenatas. También destacan la Fiesta de la Virgen de Chapi en mayo y Semana Santa.',
      en: 'August 15 marks Arequipa’s Anniversary with the Corso de la Amistad parade, traditional dances, and civic festivities, alongside May’s Virgin of Chapi pilgrimage.',
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: 'Cielo despejado y sol intenso casi todo el año (10 °C – 22 °C). Lleva bloqueador solar, lentes oscuros durante el día y abrigo ligero para las noches andinas.',
      en: 'Crisp sunny skies almost year-round (10 °C – 22 °C). Pack sunscreen and sunglasses for daytime plus a warm jacket for cool evenings.',
    },
    foodTitle: { es: 'Gastronomía arequipeña', en: 'Arequipa Cuisine' },
    foodText: {
      es: 'Saborea el rocoto relleno, chupe de camarones, adobo dominical, solterito de queso y queso helado artesanal en sus picanterías tradicionales.',
      en: 'Enjoy stuffed rocoto pepper, shrimp chupe chowder, Sunday pork adobo, and artisanal queso helado ice cream at traditional picanterías.',
    },
    events: [
      {
        id: 'aqp-aniv',
        month: 8,
        day: 15,
        dateLabel: { es: '15 de agosto', en: 'August 15' },
        title: { es: 'Aniversario de Arequipa y Corso', en: 'Arequipa Anniversary & Corso' },
        detail: {
          es: 'Pasacalles folclóricos, festivales gastronómicos y música tradicional en la Ciudad Blanca.',
          en: 'Traditional folk parades, food festivals, and live music across the White City.',
        },
      },
      {
        id: 'aqp-chapi',
        month: 5,
        day: 1,
        dateLabel: { es: '1 de mayo', en: 'May 1' },
        title: { es: 'Festividad de la Virgen de Chapi', en: 'Virgin of Chapi Feast' },
        detail: {
          es: 'Peregrinación y celebraciones religiosas tradicionales en Arequipa.',
          en: 'Historic pilgrimage and religious celebrations in the Arequipa region.',
        },
      },
    ],
    previewSpots: [
      {
        id: 'aqp-plaza',
        name: { es: 'Plaza de Armas y Catedral de Arequipa', en: 'Arequipa Main Square & Cathedral' },
        category: { es: 'Patrimonio Mundial', en: 'World Heritage' },
        summary: {
          es: 'Portales de sillar blanco con la imponente vista del volcán Misti al fondo.',
          en: 'White sillar arcades framed by the towering Misti Volcano.',
        },
        latitude: -16.3988,
        longitude: -71.5369,
      },
      {
        id: 'aqp-yanahuara',
        name: { es: 'Mirador de Yanahuara', en: 'Yanahuara Scenic Overlook' },
        category: { es: 'Miradores', en: 'Viewpoint' },
        summary: {
          es: 'Arcos históricos de sillar con vista panorámica hacia los volcanes Misti, Chachani y Pichu Pichu.',
          en: 'Historic stone arches overlooking Misti, Chachani, and Pichu Pichu volcanoes.',
        },
        latitude: -16.3877,
        longitude: -71.5418,
      },
    ],
  },
  {
    id: 'lima',
    name: 'Lima',
    shortName: 'Lima',
    department: 'Lima',
    country: 'Perú',
    regionLabel: 'Lima · Perú',
    center: { latitude: -12.0464, longitude: -77.0428 },
    radiusKm: 32,
    defaultZoom: 12,
    heroImage: '/assets/cities/lima.jpg',
    tagline: {
      es: 'Centro Histórico, Costa Verde y Barranco',
      en: 'Historic Center, Pacific Cliffs & Barranco',
    },
    heroSubtitle: {
      es: 'Balcones virreinales, malecones frente al Pacífico y capital gastronómica',
      en: 'Colonial balconies, Pacific oceanfront boardwalks, and culinary capital',
    },
    intro: {
      es: 'La capital del Perú reúne balcones coloniales en su Plaza Mayor, huacas milenarias en medio de la ciudad, los acantilados y miradores de Miraflores y la bohemia artística de Barranco.',
      en: 'Peru’s capital blends colonial balconies around Plaza Mayor, ancient adobe pyramids in the city, Miraflores oceanfront cliff parks, and bohemian Barranco.',
    },
    statPlacesFallback: { es: 'Próximamente 360°', en: '360° Coming Soon' },
    statRoutes: { es: 'Costa & Centro', en: 'Coast & Historic Core' },
    statDistance: { es: 'Capital del Perú', en: 'Capital of Peru' },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: 'Principal puerta de entrada internacional al Perú. Puedes conectar el Centro Histórico, Miraflores y Barranco mediante el Metropolitano, corredores viales o taxis autorizados.',
      en: 'Peru’s main international gateway. Connect the Historic Center, Miraflores, and Barranco via Metropolitano rapid bus corridors or authorized taxis.',
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: 'Octubre viste a la ciudad de morado por el Señor de los Milagros, además de las celebraciones de Fiestas Patrias en julio, ferias gastronómicas y el Día de la Canción Criolla.',
      en: 'October brings the Lord of Miracles processions, alongside July Independence celebrations, culinary fairs, and Creole Music Day.',
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: 'Verano soleado (22 °C – 29 °C) de diciembre a abril e invierno húmedo y templado frente al mar (14 °C – 19 °C) con neblina costera.',
      en: 'Sunny summers (22 °C – 29 °C) from December to April and mild misty coastal winters (14 °C – 19 °C).',
    },
    foodTitle: { es: 'Capital gastronómica', en: 'Culinary Capital' },
    foodText: {
      es: 'Disfruta de ceviche clásico limeño, lomo saltado, causa rellena, anticuchos, suspiro a la limeña y turrón de Doña Pepa.',
      en: 'Savor classic ceviche, lomo saltado, causa limeña, anticuchos skewers, and traditional Lima desserts.',
    },
    events: [
      {
        id: 'lima-milagros',
        month: 10,
        day: 18,
        dateLabel: { es: 'Octubre · Mes Morado', en: 'October · Purple Month' },
        title: { es: 'Procesión del Señor de los Milagros', en: 'Lord of Miracles Procession' },
        detail: {
          es: 'Tradición religiosa emblemática en el Centro Histórico de Lima con turrones y ferias.',
          en: 'Iconic historic procession through Downtown Lima accompanied by traditional sweets.',
        },
      },
      {
        id: 'lima-aniv',
        month: 1,
        day: 18,
        dateLabel: { es: '18 de enero', en: 'January 18' },
        title: { es: 'Aniversario de Fundación de Lima', en: 'Lima Founding Anniversary' },
        detail: {
          es: 'Pasacalles, conciertos criollos y actividades culturales en la Plaza Mayor.',
          en: 'Parades, live criollo music, and cultural events at Plaza Mayor.',
        },
      },
    ],
    previewSpots: [
      {
        id: 'lima-plaza-mayor',
        name: { es: 'Plaza Mayor y Catedral de Lima', en: 'Lima Plaza Mayor & Cathedral' },
        category: { es: 'Historia y Cultura', en: 'History & Culture' },
        summary: {
          es: 'Núcleo fundacional con balcones coloniales, Palacio de Gobierno y pileta histórica.',
          en: 'Founding historic square featuring colonial balconies and the Cathedral.',
        },
        latitude: -12.0464,
        longitude: -77.0305,
      },
      {
        id: 'lima-miraflores-parque-amor',
        name: { es: 'Malecón de Miraflores y Parque del Amor', en: 'Miraflores Boardwalk & Love Park' },
        category: { es: 'Miradores al Pacífico', en: 'Oceanfront Overlook' },
        summary: {
          es: 'Acantilados frente al océano Pacífico ideales para caminatas al atardecer y parapente.',
          en: 'Pacific cliffside boardwalk famous for sunset views and paragliding.',
        },
        latitude: -12.1268,
        longitude: -77.0365,
      },
    ],
  },
];

export function mapCustomCityRecordToConfig(record: CustomCityRecord): CityGuideConfig {
  const distEs = record.statDistanceEs?.trim() || `${record.department}, Perú`;
  const distEn = record.statDistanceEn?.trim() || `${record.department}, Peru`;
  return {
    id: record.slug || record.id,
    name: record.name,
    shortName: record.shortName || record.name,
    department: record.department,
    country: record.country || 'Perú',
    regionLabel: record.regionLabel || `${record.department} · Perú`,
    center: record.center,
    radiusKm: record.radiusKm || 15,
    defaultZoom: record.defaultZoom || 13,
    heroImage: record.heroImage || '/assets/thumbnails/plaza_frontis_iglesia.png',
    ...(record.heroCredit ? { heroCredit: record.heroCredit } : {}),
    tagline: {
      es: record.taglineEs,
      en: record.taglineEn || record.taglineEs,
    },
    heroSubtitle: {
      es: record.heroSubtitleEs || record.taglineEs,
      en: record.heroSubtitleEn || record.taglineEn || record.taglineEs,
    },
    intro: {
      es: record.introEs,
      en: record.introEn || record.introEs,
    },
    statPlacesFallback: { es: 'Destino 360°', en: '360° Destination' },
    statRoutes: { es: 'Guía regional', en: 'Regional Guide' },
    statDistance: { es: distEs, en: distEn },
    transitTitle: { es: 'Cómo llegar y moverse', en: 'Getting there & around' },
    transitText: {
      es: record.transitEs,
      en: record.transitEn || record.transitEs,
    },
    festivitiesTitle: { es: 'Festividades y tradición', en: 'Festivities & Tradition' },
    festivitiesText: {
      es: record.festivitiesEs,
      en: record.festivitiesEn || record.festivitiesEs,
    },
    climateTitle: { es: 'Clima y qué llevar', en: 'Climate & What to Bring' },
    climateText: {
      es: record.climateEs,
      en: record.climateEn || record.climateEs,
    },
    foodTitle: { es: 'Gastronomía y productos típicos', en: 'Local Cuisine & Specialties' },
    foodText: {
      es: record.foodEs,
      en: record.foodEn || record.foodEs,
    },
    events: Array.isArray(record.events) ? record.events : [],
    previewSpots: Array.isArray(record.previewSpots) ? record.previewSpots : [],
  };
}

export function cityConfigToCustomCityRecord(cfg: CityGuideConfig): CustomCityRecord {
  return {
    id: cfg.id,
    slug: cfg.id,
    name: cfg.name,
    shortName: cfg.shortName,
    department: cfg.department,
    country: cfg.country,
    regionLabel: cfg.regionLabel,
    center: cfg.center,
    radiusKm: cfg.radiusKm,
    defaultZoom: cfg.defaultZoom,
    heroImage: cfg.heroImage,
    heroCredit: cfg.heroCredit,
    taglineEs: cfg.tagline.es,
    taglineEn: cfg.tagline.en,
    heroSubtitleEs: cfg.heroSubtitle.es,
    heroSubtitleEn: cfg.heroSubtitle.en,
    introEs: cfg.intro.es,
    introEn: cfg.intro.en,
    statDistanceEs: cfg.statDistance.es,
    statDistanceEn: cfg.statDistance.en,
    transitEs: cfg.transitText.es,
    transitEn: cfg.transitText.en,
    festivitiesEs: cfg.festivitiesText.es,
    festivitiesEn: cfg.festivitiesText.en,
    climateEs: cfg.climateText.es,
    climateEn: cfg.climateText.en,
    foodEs: cfg.foodText.es,
    foodEn: cfg.foodText.en,
    events: cfg.events,
    previewSpots: cfg.previewSpots,
    status: 'active',
  };
}

function normalizeEvents(raw: unknown): CityEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 12)
    .map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const dl = (obj.dateLabel && typeof obj.dateLabel === 'object' ? obj.dateLabel : {}) as Record<string, unknown>;
      const tt = (obj.title && typeof obj.title === 'object' ? obj.title : {}) as Record<string, unknown>;
      const dt = (obj.detail && typeof obj.detail === 'object' ? obj.detail : {}) as Record<string, unknown>;
      return {
        id: String(obj.id || `evt-${idx + 1}`).slice(0, 60),
        month: Math.min(12, Math.max(1, Math.round(Number(obj.month) || 1))),
        day: Math.min(31, Math.max(1, Math.round(Number(obj.day) || 1))),
        dateLabel: {
          es: String(dl.es || '').slice(0, 80),
          en: String(dl.en || dl.es || '').slice(0, 80),
        },
        title: {
          es: String(tt.es || '').slice(0, 120),
          en: String(tt.en || tt.es || '').slice(0, 120),
        },
        detail: {
          es: String(dt.es || '').slice(0, 320),
          en: String(dt.en || dt.es || '').slice(0, 320),
        },
      };
    })
    .filter((e) => e.title.es.trim().length > 0);
}

function normalizePreviewSpots(raw: unknown): CityPreviewSpot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 12)
    .map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const nm = (obj.name && typeof obj.name === 'object' ? obj.name : {}) as Record<string, unknown>;
      const ct = (obj.category && typeof obj.category === 'object' ? obj.category : {}) as Record<string, unknown>;
      const sm = (obj.summary && typeof obj.summary === 'object' ? obj.summary : {}) as Record<string, unknown>;
      return {
        id: String(obj.id || `spot-${idx + 1}`).slice(0, 60),
        name: {
          es: String(nm.es || '').slice(0, 120),
          en: String(nm.en || nm.es || '').slice(0, 120),
        },
        category: {
          es: String(ct.es || 'Atractivo').slice(0, 80),
          en: String(ct.en || ct.es || 'Landmark').slice(0, 80),
        },
        summary: {
          es: String(sm.es || '').slice(0, 320),
          en: String(sm.en || sm.es || '').slice(0, 320),
        },
        latitude: Number(obj.latitude) || 0,
        longitude: Number(obj.longitude) || 0,
      };
    })
    .filter((s) => s.name.es.trim().length > 0);
}

function parseCustomCityDoc(id: string, data: Record<string, unknown>): CustomCityRecord {
  const centerObj = (data.center && typeof data.center === 'object' ? data.center : {}) as Record<string, unknown>;
  const createdAt = data.createdAt as { toMillis?: () => number } | undefined;
  return {
    id,
    slug: String(data.slug || id),
    name: String(data.name || ''),
    shortName: String(data.shortName || data.name || ''),
    department: String(data.department || 'Perú'),
    country: String(data.country || 'Perú'),
    regionLabel: String(data.regionLabel || `${data.department || 'Perú'} · Perú`),
    center: {
      latitude: Number(data.latitude ?? centerObj.latitude) || -6.1546,
      longitude: Number(data.longitude ?? centerObj.longitude) || -79.7169,
    },
    radiusKm: Number(data.radiusKm) || 15,
    defaultZoom: Number(data.defaultZoom) || 13,
    heroImage: String(data.heroImage || '/assets/thumbnails/plaza_frontis_iglesia.png'),
    heroCredit: typeof data.heroCredit === 'string' && data.heroCredit ? data.heroCredit : undefined,
    taglineEs: String(data.taglineEs || ''),
    taglineEn: String(data.taglineEn || data.taglineEs || ''),
    heroSubtitleEs: String(data.heroSubtitleEs || data.taglineEs || ''),
    heroSubtitleEn: String(data.heroSubtitleEn || data.taglineEn || data.taglineEs || ''),
    introEs: String(data.introEs || ''),
    introEn: String(data.introEn || data.introEs || ''),
    statDistanceEs: typeof data.statDistanceEs === 'string' ? data.statDistanceEs : undefined,
    statDistanceEn: typeof data.statDistanceEn === 'string' ? data.statDistanceEn : undefined,
    transitEs: String(data.transitEs || ''),
    transitEn: String(data.transitEn || data.transitEs || ''),
    festivitiesEs: String(data.festivitiesEs || ''),
    festivitiesEn: String(data.festivitiesEn || data.festivitiesEs || ''),
    climateEs: String(data.climateEs || ''),
    climateEn: String(data.climateEn || data.climateEs || ''),
    foodEs: String(data.foodEs || ''),
    foodEn: String(data.foodEn || data.foodEs || ''),
    events: normalizeEvents(data.events),
    previewSpots: normalizePreviewSpots(data.previewSpots),
    status: data.status === 'paused' ? 'paused' : 'active',
    createdAtMs: typeof createdAt?.toMillis === 'function' ? createdAt.toMillis() : Date.now(),
  };
}

let _customCities: CustomCityRecord[] = [];
let _mergedCities: CityGuideConfig[] = [...PERU_CITIES];
const _cityListeners = new Set<() => void>();
let _citySyncStarted = false;

function rebuildMergedCities() {
  const merged = [...PERU_CITIES];
  for (const custom of _customCities) {
    if (custom.status !== 'active') continue;
    const cfg = mapCustomCityRecordToConfig(custom);
    const existingIdx = merged.findIndex((c) => c.id === cfg.id);
    if (existingIdx >= 0) {
      merged[existingIdx] = {
        ...cfg,
        statPlacesFallback: merged[existingIdx].statPlacesFallback,
        statRoutes: merged[existingIdx].statRoutes,
      };
    } else {
      merged.push(cfg);
    }
  }
  _mergedCities = merged;
  _cityListeners.forEach((listener) => listener());
}

export function startCustomCitiesSync() {
  if (_citySyncStarted || typeof window === 'undefined') return;
  _citySyncStarted = true;

  void loadCustomCitiesCache<CustomCityRecord>().then((cached) => {
    if (cached.length > 0 && _customCities.length === 0) {
      _customCities = cached;
      rebuildMergedCities();
    }
  });

  try {
    const q = query(collection(db, 'custom_cities'), where('status', '==', 'active'));
    onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) =>
          parseCustomCityDoc(d.id, d.data() as Record<string, unknown>)
        );
        items.sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));
        _customCities = items;
        rebuildMergedCities();
        void saveCustomCitiesCache(items);
      },
      (err) => {
        console.warn('Custom cities sync error:', err);
      }
    );
  } catch {
    // ignore listener initialization failures
  }
}

export function getAllCities(): CityGuideConfig[] {
  return _mergedCities;
}

export function useAllCities(): CityGuideConfig[] {
  const [cities, setCities] = useState<CityGuideConfig[]>(() => _mergedCities);

  useEffect(() => {
    startCustomCitiesSync();
    setCities(_mergedCities);
    const listener = () => setCities([..._mergedCities]);
    _cityListeners.add(listener);
    return () => {
      _cityListeners.delete(listener);
    };
  }, []);

  return cities;
}

export function getCityById(cityId: string | undefined | null): CityGuideConfig {
  const matched = _mergedCities.find((c) => c.id === cityId);
  return matched ?? _mergedCities[0];
}

export function getCitySubtitle(city: CityGuideConfig, lang: Language): string {
  return lang === 'en'
    ? `${city.department} · Peru`
    : city.regionLabel;
}

export function getSavedActiveCityId(): string {
  try {
    const saved = window.localStorage.getItem(ACTIVE_CITY_STORAGE_KEY);
    if (saved && _mergedCities.some((c) => c.id === saved)) {
      return saved;
    }
    if (saved && /^[a-z0-9_-]{2,40}$/.test(saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_CITY_ID;
}

export function saveActiveCityId(cityId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_CITY_STORAGE_KEY, cityId);
  } catch {
    // ignore storage errors
  }
}

export function daysUntilNextOccurrence(month: number, day: number): number {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), month - 1, day);
  if (target < todayMidnight) {
    target = new Date(now.getFullYear() + 1, month - 1, day);
  }
  const diffMs = target.getTime() - todayMidnight.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function getNextUpcomingCityEvent(
  events: CityEvent[]
): (CityEvent & { daysUntil: number }) | null {
  if (!events.length) return null;
  const sorted = events
    .map((ev) => ({
      ...ev,
      daysUntil: daysUntilNextOccurrence(ev.month, ev.day),
    }))
    .sort((a, b) => a.daysUntil - b.daysUntil);
  return sorted[0] ?? null;
}

export function getPeruLandmarkPresets(): PeruLandmarkPreset[] {
  const cities = getAllCities();
  return [
    ...cities.map((city) => ({
      id: `city-${city.id}`,
      name: `${city.name}, ${city.department}`,
      subtitle: `${city.tagline.es} · ${city.country}`,
      cityId: city.id,
      latitude: city.center.latitude,
      longitude: city.center.longitude,
    })),
    ...cities.flatMap((city) =>
      city.previewSpots.map((spot) => ({
        id: `spot-${spot.id}`,
        name: `${spot.name.es}, ${city.name}`,
        subtitle: `${spot.category.es} · ${city.department}`,
        cityId: city.id,
        latitude: spot.latitude,
        longitude: spot.longitude,
      }))
    ),
    {
      id: 'peru-lima-centro',
      name: 'Centro Histórico de Lima',
      subtitle: 'Plaza Mayor y Catedral · Lima',
      cityId: cities.find((c) => c.id === 'lima')?.id ?? 'motupe',
      latitude: -12.0464,
      longitude: -77.0428,
    },
    {
      id: 'peru-arequipa',
      name: 'Plaza de Armas de Arequipa',
      subtitle: 'Ciudad Blanca · Arequipa',
      cityId: cities.find((c) => c.id === 'arequipa')?.id ?? 'motupe',
      latitude: -16.3988,
      longitude: -71.5369,
    },
    {
      id: 'peru-machupicchu',
      name: 'Santuario Histórico Machu Picchu',
      subtitle: 'Maravilla del Mundo · Cusco',
      cityId: 'cusco',
      latitude: -13.1631,
      longitude: -72.545,
    },
  ];
}

export const PERU_LANDMARK_PRESETS: PeruLandmarkPreset[] = getPeruLandmarkPresets();

export function subscribeAllCustomCitiesAdmin(
  onUpdate: (items: CustomCityRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'custom_cities'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        parseCustomCityDoc(d.id, d.data() as Record<string, unknown>)
      );
      items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onUpdate(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

function buildCustomCityFirestorePayload(input: CustomCityInput) {
  const cleanSlug = input.slug
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  const payload: Record<string, unknown> = {
    slug: cleanSlug,
    name: input.name.trim().slice(0, 80),
    shortName: (input.shortName || input.name).trim().slice(0, 50),
    department: input.department.trim().slice(0, 80),
    country: (input.country || 'Perú').trim().slice(0, 50),
    latitude: Number(input.latitude),
    longitude: Number(input.longitude),
    radiusKm: Math.min(150, Math.max(1, Number(input.radiusKm) || 15)),
    defaultZoom: Math.min(18, Math.max(5, Math.round(Number(input.defaultZoom) || 13))),
    heroImage: input.heroImage.trim(),
    taglineEs: input.taglineEs.trim().slice(0, 140),
    taglineEn: (input.taglineEn || input.taglineEs).trim().slice(0, 140),
    heroSubtitleEs: (input.heroSubtitleEs || input.taglineEs).trim().slice(0, 220),
    heroSubtitleEn: (input.heroSubtitleEn || input.taglineEn || input.taglineEs).trim().slice(0, 220),
    introEs: input.introEs.trim().slice(0, 800),
    introEn: (input.introEn || input.introEs).trim().slice(0, 800),
    transitEs: input.transitEs.trim().slice(0, 800),
    transitEn: (input.transitEn || input.transitEs).trim().slice(0, 800),
    festivitiesEs: input.festivitiesEs.trim().slice(0, 800),
    festivitiesEn: (input.festivitiesEn || input.festivitiesEs).trim().slice(0, 800),
    climateEs: input.climateEs.trim().slice(0, 600),
    climateEn: (input.climateEn || input.climateEs).trim().slice(0, 600),
    foodEs: input.foodEs.trim().slice(0, 600),
    foodEn: (input.foodEn || input.foodEs).trim().slice(0, 600),
    events: normalizeEvents(input.events),
    previewSpots: normalizePreviewSpots(input.previewSpots),
    status: input.status === 'paused' ? 'paused' : 'active',
  };

  if (input.heroCredit?.trim()) {
    payload.heroCredit = input.heroCredit.trim().slice(0, 100);
  }
  if (input.statDistanceEs?.trim()) {
    payload.statDistanceEs = input.statDistanceEs.trim().slice(0, 60);
  }
  if (input.statDistanceEn?.trim()) {
    payload.statDistanceEn = input.statDistanceEn.trim().slice(0, 60);
  }

  return { cleanSlug, payload };
}

export async function createCustomCity(input: CustomCityInput): Promise<string> {
  const { cleanSlug, payload } = buildCustomCityFirestorePayload(input);
  if (!cleanSlug || cleanSlug.length < 2) {
    throw new Error('Ingresa un identificador válido para la ciudad.');
  }
  await setDoc(doc(db, 'custom_cities', cleanSlug), {
    ...payload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return cleanSlug;
}

export async function updateCustomCity(cityId: string, input: CustomCityInput): Promise<void> {
  const { payload } = buildCustomCityFirestorePayload({ ...input, slug: cityId });
  const { slug: _slug, ...updatePayload } = payload;
  void _slug;
  await updateDoc(doc(db, 'custom_cities', cityId), {
    ...updatePayload,
    updatedAt: serverTimestamp(),
  });
}

export async function setCustomCityStatus(
  cityId: string,
  status: 'active' | 'paused'
): Promise<void> {
  await updateDoc(doc(db, 'custom_cities', cityId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteCustomCity(cityId: string): Promise<void> {
  await deleteDoc(doc(db, 'custom_cities', cityId));
}
