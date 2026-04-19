import React, { createContext, useContext, useMemo } from 'react';
import axios, { AxiosInstance } from 'axios';
import { Platform } from 'react-native';
import { setToken as storageSetToken } from './utils/storage';

type Ctx = {
  client: AxiosInstance;
  setToken: (t: string | null) => void;
};

const ApiContext = createContext<Ctx>({} as Ctx);

export const ApiProvider: React.FC<{ token: string | null; setToken: (t: string | null) => void; children: React.ReactNode }> = ({ token, setToken, children }) => {
  const client = useMemo(() => {
    // Détection de l'environnement pour choisir la bonne baseURL
    // En web avec webpack dev server, on utilise des URLs relatives pour bénéficier du proxy
    // En production ou avec Expo, on utilise l'URL complète
    const isWeb = Platform.OS === 'web';
    const isWebpackDevServer = isWeb && 
                                typeof (global as any).window !== 'undefined' && 
                                (global as any).window.location.hostname === 'localhost' && 
                                ((global as any).window.location.port === '3000' || (global as any).window.location.port === '');
    
    // Détection d'Expo Web
    const isExpoWeb = isWeb && 
                      typeof (global as any).window !== 'undefined' && 
                      (global as any).window.location.hostname === 'localhost' && 
                      ((global as any).window.location.port === '8081' || 
                       (global as any).window.location.port === '8083' ||
                       (global as any).window.location.port === '19006' ||
                       (global as any).window.location.port === '19000' ||
                       (global as any).window.location.port === '19001');
    
    // Si on est sur webpack dev server, utiliser des URLs relatives (le proxy s'en occupe)
    // Sinon, utiliser l'URL complète du backend
    const baseURL = isWebpackDevServer ? '' : 'http://localhost:8000';
    const envName = isWebpackDevServer ? 'Webpack Dev Server' : 
                    isExpoWeb ? 'Expo Web' : 
                    (isWeb ? 'Web (autre)' : 'Mobile');
    console.log('🔗 Configuration API avec baseURL:', baseURL || '(relative - proxy webpack)');
    console.log('🌐 Environnement détecté:', envName);
    if (isExpoWeb) {
      console.log('📱 Expo Web détecté - Assurez-vous que le serveur backend est démarré sur http://localhost:8000');
    }
    
    const instance = axios.create({ 
      baseURL,
      timeout: 30000, // 30 secondes de timeout
    });
    instance.interceptors.request.use((config) => {
      console.log(`📤 ${config.method?.toUpperCase()} ${config.url}`);
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
        console.log(`🔑 Token envoyé: ${token.substring(0, 20)}...`);
      } else {
        console.warn(`⚠️ Aucun token disponible pour la requête ${config.url}`);
      }
      return config;
    });
    instance.interceptors.response.use(
      (r) => {
        console.log(`✅ ${r.config.method?.toUpperCase()} ${r.config.url} - Status: ${r.status}`);
        if (r.data) {
          console.log(`📦 Réponse data:`, r.data);
        }
        return r;
      },
      async (err) => {
        const method = err.config?.method?.toUpperCase() || 'UNKNOWN';
        const url = err.config?.url || 'unknown';
        console.error(`❌ ${method} ${url} - Erreur détectée`);
        console.error(`   Status:`, err.response?.status);
        console.error(`   StatusText:`, err.response?.statusText);
        console.error(`   Message:`, err.message);
        console.error(`   Code:`, err.code);
        console.error(`   Response data:`, err.response?.data);
        
        // Gestion spécifique des erreurs CORS
        if (err.message?.includes('CORS') || err.code === 'ERR_NETWORK') {
          let origin = 'unknown';
          if (Platform.OS === 'web' && typeof (global as any).window !== 'undefined') {
            origin = (global as any).window.location.origin;
          }
          console.error(`❌ Erreur CORS détectée depuis l'origine: ${origin}`);
          console.error(`   Vérifiez que le backend autorise les requêtes depuis cette origine`);
          console.error(`   Backend URL: ${err.config?.baseURL || 'http://localhost:8000'}`);
          console.error(`   Assurez-vous que le serveur backend est démarré et que CORS est configuré`);
        }
        
        if (err.response?.data?.detail) {
          console.error(`❌ Détail de l'erreur serveur:`, err.response.data.detail);
        }
        
        // Gestion des erreurs réseau
        if (err.code === 'ERR_NETWORK' || err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT') {
          const backendUrl = err.config?.baseURL || 'http://localhost:8000';
          console.error(`❌ Erreur de connexion réseau`);
          console.error(`   Code: ${err.code}`);
          console.error(`   Backend URL: ${backendUrl}`);
          console.error(`   Vérifiez que:`);
          console.error(`   1. Le serveur backend est démarré sur ${backendUrl}`);
          console.error(`   2. Le serveur backend écoute bien sur le port 8000`);
          console.error(`   3. Aucun pare-feu ne bloque la connexion`);
          console.error(`   4. La configuration CORS est correcte`);
        }
        
        // Gestion des erreurs 401 (non autorisé)
        if (err.response?.status === 401) {
          console.error(`❌ Token invalide (401) - Déconnexion...`);
          await storageSetToken(null);
          setToken(null);
        }
        
        // Gestion des erreurs 403 (interdit)
        if (err.response?.status === 403) {
          console.error(`❌ Accès interdit (403):`, err.response?.data?.detail || 'Accès refusé');
        }
        
        // Gestion des erreurs 500 (erreur serveur)
        if (err.response?.status === 500) {
          console.error(`❌ Erreur serveur (500):`, err.response?.data?.detail || 'Erreur interne du serveur');
          console.error(`   Vérifiez les logs du serveur backend pour plus de détails`);
        }
        
        return Promise.reject(err);
      },
    );
    return instance;
  }, [token, setToken]);

  const value = useMemo(() => ({ client, setToken }), [client, setToken]);
  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>;
};

export const useApi = () => useContext(ApiContext);


