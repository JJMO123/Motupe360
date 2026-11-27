export type Place = {
  id: string;
  name: string;
  description: string;
  description_long: string;
  thumbnail: string;
  link: string;
  panoramaImage: string;
  previewImage: string;
  author?: string;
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

export const places: Place[] = [
  {
    id: '1',
    name: 'Plaza Principal',
    description: 'Centro histórico y social de la ciudad.',
    description_long:
      'La Plaza Principal de Motupe es el corazón de la vida social y cultural de la ciudad. Rodeada de edificios históricos y una vibrante actividad comercial, es el punto de encuentro para locales y visitantes.',
    thumbnail: '/assets/thumbnails/plaza_principal.png',
    panoramaImage: '/assets/thumbnails/plaza_principal.png',
    previewImage: '/assets/thumbnails/plaza_principal.png',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760148984232!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJQ2UwZE9iclFF!2m2!1d-6.15463512873284!2d-79.7169200326327!3f350!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '2',
    name: 'Plaza principal con frontis de la iglesia',
    description: 'Plaza con vista al frontis de la Iglesia San Julián.',
    description_long:
      'Esta vista de la plaza ofrece una perspectiva única del frontis de la imponente Iglesia San Julián, un ícono arquitectónico de Motupe.',
    thumbnail: '/assets/thumbnails/plaza_frontis_iglesia.png',
    panoramaImage: '/assets/images/plazaprincipalconfrontisdelaiglesia.jpg',
    previewImage: '/assets/images/plazaprincipalconfrontisdelaiglesia.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149005627!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJRHEtYlBqVnc.!2m2!1d-6.154196679951248!2d-79.71705827196143!3f180!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '3',
    name: 'Iglesia San Julián Motupe',
    description: 'Iglesia principal y monumento histórico.',
    description_long:
      'La Iglesia San Julián no es solo el centro de la fe en Motupe, sino también un monumento de gran valor histórico y arquitectónico que data de la época colonial.',
    thumbnail: '/assets/thumbnails/iglesia_san_julian.png',
    panoramaImage: '/assets/images/iglesiasanjulianmotupe.jpg',
    previewImage: '/assets/images/iglesiasanjulianmotupe.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149216303!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJRE8zNmpXMVFF!2m2!1d-6.153962676706434!2d-79.71696120486378!3f82!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '4',
    name: 'Capilla de la Cruz de Motupe',
    description: 'Capilla emblemática en Motupe.',
    description_long:
      'Ubicada en el cerro Chalpón, esta capilla alberga la famosa Cruz de Motupe y es un importante centro de peregrinación y devoción en la región.',
    thumbnail: '/assets/thumbnails/capilla_cruz.png',
    panoramaImage: '/assets/images/capilladelacruzdemotupe.jpg',
    previewImage: '/assets/images/capilladelacruzdemotupe.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149237806!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJQ3UwZTNGSUE.!2m2!1d-6.084732893402806!2d-79.73751833125596!3f154!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '5',
    name: 'Cerro la Vieja',
    description: 'Mirador natural con excelentes vistas.',
    description_long:
      'El Cerro la Vieja ofrece un mirador natural desde donde se pueden apreciar vistas panorámicas espectaculares del valle de Motupe y sus alrededores.',
    thumbnail: '/assets/thumbnails/cerro_la_vieja.png',
    panoramaImage: '/assets/images/cerrolavieja.jpg',
    previewImage: '/assets/images/cerrolavieja.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149251548!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJQ2VtdFh4Z3dF!2m2!1d-6.209837632109119!2d-79.70388819819036!3f337!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '6',
    name: 'Camino al Árbol Milenario',
    description: 'Ruta de acceso al Árbol Milenario.',
    description_long:
      'Este es el sendero que conduce al famoso Árbol Milenario, una caminata que te sumerge en la flora y fauna típica de la región.',
    thumbnail: '/assets/thumbnails/camino_arbol_milenario.png',
    panoramaImage: '/assets/images/caminoalarbolmilenario.jpg',
    previewImage: '/assets/images/caminoalarbolmilenario.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149273848!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJQ3VvNlBQLVFF!2m2!1d-6.104791514900906!2d-79.77127823323778!3f210!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '7',
    name: 'Árbol Milenario',
    description: 'Árbol centenario y símbolo local.',
    description_long:
      'Este majestuoso algarrobo, con cientos de años de antigüedad, es un verdadero monumento natural y un símbolo de la historia y resistencia de Motupe.',
    thumbnail: '/assets/thumbnails/arbol_milenario.png',
    panoramaImage: '/assets/images/arbolmilenario.jpg',
    previewImage: '/assets/images/arbolmilenario.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149284069!6m8!1m7!1sCAoSF0NJSE0wb2dLRUlDQWdJQ3VvLU90aGdF!2m2!1d-6.104769498632379!2d-79.7713526573884!3f59!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '8',
    name: 'Vista aérea Ruinas de Apurlec',
    description: 'Vista aérea del complejo arqueológico Apurlec.',
    description_long:
      'Desde el aire, el complejo arqueológico de Apurlec revela su impresionante escala y la complejidad de sus estructuras, un testimonio de la cultura Lambayeque.',
    thumbnail: '/assets/thumbnails/vista_area_apurlec.png',
    panoramaImage: '/assets/images/vistaaerearuinasdeapurlec.jpg',
    previewImage: '/assets/images/vistaaerearuinasdeapurlec.jpg',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149293998!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJQ3UwWldLY0E.!2m2!1d-6.262466805138859!2d-79.72481747837402!3f281!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '9',
    name: 'Ruinas de Apurlec',
    description: 'Vestigios arqueológicos de la región.',
    description_long:
      'Apurlec es uno de los complejos arqueológicos más importantes del norte de Perú, un extenso centro administrativo y religioso de la cultura Lambayeque.',
    thumbnail: '/assets/thumbnails/ruinas_apurlec.png',
    panoramaImage: '/assets/thumbnails/ruinas_apurlec.png',
    previewImage: '/assets/thumbnails/ruinas_apurlec.png',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760149301389!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJQ3UwWldKUGc.!2m2!1d-6.26199398322467!2d-79.72566404124473!3f284!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '10',
    name: 'Ruinas de Apurlec desde dentro',
    description: 'Perspectiva interior de las ruinas.',
    description_long:
      'Caminar por el interior de las ruinas de Apurlec permite apreciar de cerca los detalles de su construcción y sentir la historia que emana de sus muros de adobe.',
    thumbnail: '/assets/thumbnails/ruinas_apurlec_dentro.png',
    panoramaImage: '/assets/thumbnails/ruinas_apurlec_dentro.png',
    previewImage: '/assets/thumbnails/ruinas_apurlec_dentro.png',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760199642993!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJQ3UwWld1ZlE.!2m2!1d-6.261982524273964!2d-79.72582914189545!3f279!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
  {
    id: '11',
    name: 'Petroglifos Cerro Rajado',
    description: 'Grabados en piedra de antiguas culturas.',
    description_long:
      'Los petroglifos de Cerro Rajado son un enigmático testimonio de las antiguas culturas que habitaron la región, con grabados que representan figuras y símbolos ancestrales.',
    thumbnail: '/assets/thumbnails/petroglifos_cerro_rajado.png',
    panoramaImage: '/assets/thumbnails/petroglifos_cerro_rajado.png',
    previewImage: '/assets/thumbnails/petroglifos_cerro_rajado.png',
    link: '<iframe src="https://www.google.com/maps/embed?pb=!4v1760199605503!6m8!1m7!1sCAoSFkNJSE0wb2dLRUlDQWdJRE8zNUMxZXc.!2m2!1d-6.155397612638253!2d-79.81551615726147!3f9!4f0!5f0.7820865974627469" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>',
  },
];
