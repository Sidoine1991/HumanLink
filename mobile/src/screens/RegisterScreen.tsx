import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Dimensions,
} from 'react-native';
import { useApi } from '../api';
import { colors, spacing, radius, typography, shadows } from '../ui/theme';
import Button from '../components/Button';
import Input from '../components/Input';
import Card from '../components/Card';

const { width, height } = Dimensions.get('window');

interface RegisterScreenProps {
  navigation: any;
}

export default function RegisterScreen({ navigation }: RegisterScreenProps) {
  const { client } = useApi();
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  
  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const logoAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    console.log('📱 RegisterScreen monté');
    console.log('🔗 Client API disponible:', !!client);
    if (client) {
      console.log('🔗 Base URL du client:', (client as any).defaults?.baseURL);
    }
    
    // Démarrer les animations d'entrée
    Animated.sequence([
      Animated.timing(logoAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(formAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, [client, logoAnim, fadeAnim, slideAnim, formAnim]);

  const validateForm = () => {
    console.log('🔍 Validation du formulaire en cours...');
    
    if (!email.trim()) {
      console.log('❌ Erreur: Email vide');
      const errorMsg = 'Veuillez entrer votre email';
      Alert.alert('Erreur', errorMsg);
      console.error('❌', errorMsg);
      return false;
    }
    if (!email.includes('@')) {
      console.log('❌ Erreur: Email invalide (pas de @)');
      const errorMsg = 'Veuillez entrer un email valide';
      Alert.alert('Erreur', errorMsg);
      console.error('❌', errorMsg);
      return false;
    }
    if (!displayName.trim()) {
      console.log('❌ Erreur: Nom vide');
      const errorMsg = 'Veuillez entrer votre nom';
      Alert.alert('Erreur', errorMsg);
      console.error('❌', errorMsg);
      return false;
    }
    if (password.length < 6) {
      console.log(`❌ Erreur: Mot de passe trop court (${password.length} caractères, minimum 6)`);
      const errorMsg = 'Le mot de passe doit contenir au moins 6 caractères';
      Alert.alert('Erreur', errorMsg);
      console.error('❌', errorMsg);
      return false;
    }
    if (password !== confirmPassword) {
      console.log(`❌ Erreur: Mots de passe ne correspondent pas (password: ${password.length} chars, confirm: ${confirmPassword.length} chars)`);
      console.log(`   Password: "${password}"`);
      console.log(`   Confirm:  "${confirmPassword}"`);
      const errorMsg = 'Les mots de passe ne correspondent pas';
      Alert.alert('Erreur', errorMsg);
      console.error('❌', errorMsg);
      return false;
    }
    console.log('✅ Validation réussie !');
    return true;
  };

  const handleRegister = async () => {
    console.log('🔘 Bouton "Créer mon compte" cliqué');
    console.log('📋 État actuel:', {
      email: email,
      displayName: displayName,
      passwordLength: password.length,
      confirmPasswordLength: confirmPassword.length,
      loading,
    });
    
    const isValid = validateForm();
    console.log('✅ Validation du formulaire:', isValid);
    if (!isValid) {
      console.log('❌ Formulaire invalide, arrêt de la fonction');
      return;
    }

    console.log('🔄 Début de la création du compte...');
    setLoading(true);
    console.log('📧 Email:', email.trim());
    console.log('👤 Nom:', displayName.trim());
    console.log('🔗 Client API disponible:', !!client);
    
    try {
      console.log('📡 Envoi de la requête au backend...');
      console.log('📦 Données envoyées:', {
        email: email.trim(),
        display_name: displayName.trim(),
        passwordLength: password.length,
      });
      
      const response = await client.post('/auth/register', {
        email: email.trim(),
        password,
        display_name: displayName.trim(),
      });
      
      console.log('✅ Réponse reçue du serveur:', response.status);
      console.log('✅ Compte créé avec succès:', response.data);
      console.log('🧭 Navigation vers VerifyEmail...');
      
      // Rediriger immédiatement vers la page de vérification
      // L'utilisateur pourra entrer le code de vérification immédiatement
      navigation.navigate('VerifyEmail', { 
        email: email.trim(),
        password: password, // Garder le mot de passe pour connexion auto après vérification
      });
      console.log('✅ Navigation réussie vers VerifyEmail');
    } catch (e: any) {
      console.error('❌ Erreur lors de la création du compte:', e);
      console.error('❌ Type d\'erreur:', e?.constructor?.name);
      console.error('❌ Détails de l\'erreur:', {
        message: e?.message,
        response: e?.response?.data,
        status: e?.response?.status,
        statusText: e?.response?.statusText,
        code: e?.code,
      });
      
      let errorMessage = 'Erreur lors de la création du compte';
      
      // Gestion des différents types d'erreurs
      if (e?.code === 'ECONNABORTED' || e?.message?.includes('timeout')) {
        errorMessage = 'Le serveur ne répond pas (timeout). Vérifiez que le backend est démarré et que les tables existent dans Supabase.';
      } else if (e?.code === 'ERR_NETWORK' || e?.code === 'ECONNREFUSED') {
        errorMessage = 'Impossible de se connecter au serveur. Vérifiez que le backend est démarré sur http://localhost:8000';
      } else if (e?.response?.data?.detail) {
        errorMessage = e.response.data.detail;
        // Message spécial pour les erreurs de base de données
        const errorLower = errorMessage.toLowerCase();
        if (errorLower.includes('table') || errorLower.includes('database') || errorLower.includes('connexion')) {
          errorMessage += '\n\n💡 Les tables n\'existent peut-être pas dans Supabase. Voir VERIFIER_TABLES.md';
        }
      } else if (e?.message) {
        errorMessage = e.message;
      }
      
      console.error('❌ Message d\'erreur final:', errorMessage);
      Alert.alert('Erreur', errorMessage);
    } finally {
      setLoading(false);
      console.log('🏁 Fin de la création du compte');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header animé avec logo */}
        <Animated.View 
          style={[
            styles.header,
            {
              opacity: logoAnim,
              transform: [
                { translateY: slideAnim },
                { scale: logoAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.8, 1]
                })}
              ]
            }
          ]}
        >
          <View style={styles.logoContainer}>
            <Text style={styles.logoEmoji}>🤝</Text>
            <Text style={styles.logo}>HumanLink</Text>
          </View>
          <Text style={styles.subtitle}>Rejoignez la communauté</Text>
        </Animated.View>

        {/* Bouton Se connecter en haut */}
        <Animated.View style={{ opacity: formAnim }}>
          <TouchableOpacity
            style={styles.ghostButton}
            onPress={() => navigation.navigate('Login')}
            activeOpacity={0.8}
          >
            <Text style={styles.ghostButtonText}>Vous avez déjà un compte ? Se connecter</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Formulaire animé */}
        <Animated.View 
          style={[
            styles.cardContainer,
            {
              opacity: formAnim,
              transform: [{ 
                translateY: formAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [30, 0]
                })
              }]
            }
          ]}
        >
          <Card style={styles.card} elevated>
            <Text style={styles.cardTitle}>Créer un compte</Text>
            <Text style={styles.cardSubtitle}>Commencez votre voyage</Text>

            <Input
              label="Nom complet"
              placeholder="Jean Dupont"
              value={displayName}
              onChangeText={setDisplayName}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
            />

            <Input
              label="Email"
              placeholder="votre@email.com"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
            />

            <Input
              label="Mot de passe"
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password-new"
              textContentType="newPassword"
              helperText="Au moins 6 caractères"
            />

            <Input
              label="Confirmer le mot de passe"
              placeholder="••••••••"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password-new"
              textContentType="newPassword"
            />

            <TouchableOpacity
              style={[
                styles.primaryButton,
                loading && styles.primaryButtonDisabled
              ]}
              onPress={handleRegister}
              disabled={loading}
              activeOpacity={0.8}
            >
              <Animated.View 
                style={{
                  transform: [{
                    scale: loading ? 1 : 1
                  }]
                }}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.primaryButtonText}>Créer mon compte</Text>
                )}
              </Animated.View>
            </TouchableOpacity>

            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>ou</Text>
              <View style={styles.dividerLine} />
            </View>

            <TouchableOpacity
              style={styles.outlineButton}
              onPress={() => navigation.navigate('Login')}
              activeOpacity={0.8}
            >
              <Text style={styles.outlineButtonText}>J'ai déjà un compte</Text>
            </TouchableOpacity>
          </Card>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E8F4FD', // Bleu ciel très doux
  },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.lg,
    paddingTop: spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  logoEmoji: {
    fontSize: 60,
    marginBottom: spacing.sm,
  },
  logo: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.primary,
    marginBottom: spacing.sm,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  cardContainer: {
    marginBottom: spacing.lg,
  },
  card: {
    marginBottom: spacing.lg,
  },
  cardTitle: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  cardSubtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  primaryButton: {
    backgroundColor: '#4A90E2', // Bleu très visible
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    marginBottom: 16,
    minHeight: 56,
    width: '100%',
    ...shadows.md,
  },
  primaryButtonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: '#FFFFFF', // Texte blanc pour contraste
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginHorizontal: spacing.md,
  },
  ghostButton: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  ghostButtonText: {
    ...typography.body,
    color: '#2563EB',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  outlineButton: {
    backgroundColor: 'transparent',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#2563EB',
    minHeight: 56,
    width: '100%',
  },
  outlineButtonText: {
    color: '#2563EB',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});

