export type Language = 'es' | 'en';

const LANG_STORAGE_KEY = 'motupe360_lang';

export function getInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'es') return saved;
    const browserLang = navigator.language?.toLowerCase() ?? 'es';
    return browserLang.startsWith('en') ? 'en' : 'es';
  } catch {
    return 'es';
  }
}

export function saveLanguage(lang: Language): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export const uiText = {
  es: {
    welcomeTitle: '¡Bienvenido!',
    welcomeSubtitle: 'Descubre la maravilla de Motupe en 360°',
    galleryButton: 'Galería 360',
    tabExplore: 'Explorar',
    tabSaved: 'Guardados',
    searchPlaceholder: 'Buscar lugar en Motupe...',
    allCategories: 'Todos',
    catCulture: 'Cultura e Historia',
    catNature: 'Naturaleza',
    catReligious: 'Religioso',
    noSearchResults: 'No se encontraron lugares con ese filtro.',
    savedEmptyTitle: 'No has guardado nada aún',
    savedEmptySubtitle: 'Tus lugares favoritos aparecerán aquí.',
    removeAriaPrefix: 'Eliminar',
    removeAriaSuffix: 'de guardados',
    placeNotFound: 'Lugar no encontrado.',
    back: 'Volver',
    loading360: 'Cargando vista 360°...',
    save: 'Guardar',
    saved: 'Guardado',
    share: 'Compartir',
    listenGuide: 'Escuchar historia',
    stopGuide: 'Detener audio',
    description: 'Descripción',
    visitorInfo: 'Información para tu visita',
    bestTime: 'Mejor horario',
    duration: 'Tiempo estimado',
    access: 'Acceso',
    distance: 'Desde la plaza',
    location: 'Ubicación',
    directions: 'Cómo llegar en Google Maps',
    myNotes: 'Mis Notas',
    notesPlaceholder: 'Escribe tus notas personales aquí...',
    saveNote: 'Guardar Nota',
    prevPlace: 'Anterior',
    nextPlace: 'Siguiente',
    hotspotHint: 'Toca los puntos naranjas en el 360° para ver datos históricos',
    toastSaved: '¡Este lugar ha sido guardado en tus favoritos!',
    toastRemoved: 'Este lugar ha sido eliminado de tus favoritos.',
    toastLinkCopied: 'Enlace directo copiado al portapapeles.',
    toastShareError: 'No se pudo compartir el lugar.',
    toastNoteSaved: 'Tus notas personales han sido guardadas.',
    shareMessagePrefix: '¡Mira este increíble lugar en Motupe',
    menuSave: 'Guardar lugar',
    menuUnsave: 'Quitar de guardados',
    menuShare: 'Compartir lugar',
    offlineBanner: 'Sin conexión — usando datos guardados',
    installApp: 'Instalar App',
    installIOS: 'Instalar en iPhone',
    iosModalTitle: 'Instalar Motupe360 en iPhone / iPad',
    iosStep1: 'Toca el botón Compartir en la barra inferior de Safari.',
    iosStep2: 'Desliza hacia abajo y elige Agregar a inicio.',
    gotIt: 'Entendido',
  },
  en: {
    welcomeTitle: 'Welcome!',
    welcomeSubtitle: 'Discover the wonder of Motupe in 360°',
    galleryButton: '360° Gallery',
    tabExplore: 'Explore',
    tabSaved: 'Saved',
    searchPlaceholder: 'Search places in Motupe...',
    allCategories: 'All',
    catCulture: 'Culture & History',
    catNature: 'Nature',
    catReligious: 'Religious',
    noSearchResults: 'No places matched your filter.',
    savedEmptyTitle: 'Nothing saved yet',
    savedEmptySubtitle: 'Your favorite places will appear here.',
    removeAriaPrefix: 'Remove',
    removeAriaSuffix: 'from saved',
    placeNotFound: 'Place not found.',
    back: 'Go back',
    loading360: 'Loading 360° view...',
    save: 'Save',
    saved: 'Saved',
    share: 'Share',
    listenGuide: 'Audio guide',
    stopGuide: 'Stop audio',
    description: 'Description',
    visitorInfo: 'Visitor information',
    bestTime: 'Best time',
    duration: 'Estimated time',
    access: 'Access',
    distance: 'From main square',
    location: 'Location',
    directions: 'Get directions in Google Maps',
    myNotes: 'My Notes',
    notesPlaceholder: 'Write your personal notes here...',
    saveNote: 'Save Note',
    prevPlace: 'Previous',
    nextPlace: 'Next',
    hotspotHint: 'Tap the orange dots inside 360° for historical highlights',
    toastSaved: 'This place has been saved to your favorites!',
    toastRemoved: 'This place has been removed from your favorites.',
    toastLinkCopied: 'Direct link copied to clipboard.',
    toastShareError: 'Could not share this place.',
    toastNoteSaved: 'Your personal notes have been saved.',
    shareMessagePrefix: 'Check out this amazing place in Motupe',
    menuSave: 'Save place',
    menuUnsave: 'Remove from saved',
    menuShare: 'Share place',
    offlineBanner: 'Offline — using cached data',
    installApp: 'Install App',
    installIOS: 'Install on iPhone',
    iosModalTitle: 'Install Motupe360 on iPhone / iPad',
    iosStep1: 'Tap the Share button in the bottom Safari toolbar.',
    iosStep2: 'Scroll down and choose Add to Home Screen.',
    gotIt: 'Got it',
  },
} as const;
