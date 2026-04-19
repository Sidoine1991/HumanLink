import { Platform } from 'react-native';
import { View } from 'react-native';

// Wrapper pour react-native-maps qui évite les imports sur web
// Sur web, on exporte des composants mockés (View)
// Sur mobile natif, on importe react-native-maps

// Utiliser un import conditionnel basé sur la plateforme
// Metro/Expo résoudra automatiquement vers le mock sur web grâce à metro.config.js
let MapViewComp: any = View;
let MarkerComp: any = View;

if (Platform.OS !== 'web') {
  // Import uniquement sur mobile natif
  // Le require() sera ignoré par Metro sur web grâce au resolver
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const MapModule = require('react-native-maps');
    if (MapModule) {
      MapViewComp = MapModule.default || MapModule.MapView || MapModule;
      MarkerComp = MapModule.Marker || View;
    }
  } catch (e) {
    // Si react-native-maps n'est pas disponible, utiliser View
    console.warn('react-native-maps non disponible, utilisation de View:', e);
  }
}

export { MapViewComp, MarkerComp };

