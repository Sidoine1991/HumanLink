import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  Dimensions,
  Animated,
  TouchableOpacity,
} from 'react-native';
import { useApi } from '../api';
import { setToken as storageSetToken } from '../utils/storage';
import { colors, spacing, radius, typography, shadows } from '../ui/theme';
import Logo from '../components/Logo';
import Button from '../components/Button';
import Input from '../components/Input';
import Card from '../components/Card';
import { Alert } from 'react-native';

const { width } = Dimensions.get('window');

interface LoginScreenProps {
  navigation: any;
}

export default function LoginScreen({ navigation }: LoginScreenProps) {
  const { client, setToken } = useApi();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  
  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const logoAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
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
  }, [logoAnim, fadeAnim, slideAnim, formAnim]);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Erreur', 'Veuillez remplir tous les champs');
      return;
    }

    setLoading(true);
    try {
      const body = new URLSearchParams();
      body.set('username', email.trim());
      body.set('password', password);
      body.set('grant_type', 'password');
      
      const { data } = await client.post('/auth/token', body.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      
      console.log('✅ Connexion réussie, sauvegarde du token...');
      await storageSetToken(data.access_token);
      console.log('✅ Token sauvegardé dans le storage');
      setToken(data.access_token);
      console.log('✅ Token mis à jour dans le contexte, navigation automatique vers Home...');
      
      // La navigation sera gérée automatiquement par App.tsx via useEffect
      // qui détecte le changement de token
    } catch (e: any) {
      const errorMessage = e?.response?.data?.detail || 'Erreur de connexion';
      Alert.alert('Erreur', errorMessage);
    } finally {
      setLoading(false);
    }
  };

  console.log('🎨 LoginScreen rendu');
  
  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={{ flex: 1, width: '100%' }}
      >
        {/* Header animé avec logo et illustration */}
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
            <Animated.View 
              style={[
                styles.logoCircle,
                {
                  transform: [{
                    scale: logoAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.5, 1]
                    })
                  }]
                }
              ]}
            >
              <Text style={styles.logoEmoji}>🤝</Text>
            </Animated.View>
            <Logo size="large" showEmoji={false} />
          </View>
          <Animated.Text 
            style={[
              styles.tagline,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }]
              }
            ]}
          >
            Connecter les cœurs, unifier les esprits
          </Animated.Text>
        </Animated.View>

        {/* Formulaire de connexion animé */}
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
            <Text style={styles.cardTitle}>Connexion</Text>
            <Text style={styles.cardSubtitle}>Bienvenue de retour !</Text>

            <Input
              label="Adresse email"
              placeholder="votre@email.com"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              leftIcon={<Text style={styles.icon}>📧</Text>}
            />

            <Input
              label="Mot de passe"
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              leftIcon={<Text style={styles.icon}>🔒</Text>}
              rightIcon={
                <Text style={styles.icon} onPress={() => setShowPassword(!showPassword)}>
                  {showPassword ? '👁️' : '👁️‍🗨️'}
                </Text>
              }
            />

            <View style={styles.buttonContainer}>
              <Button
                title="Se connecter"
                onPress={handleLogin}
                loading={loading}
                fullWidth
                size="large"
                style={styles.loginButton}
              />
            </View>

            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>ou</Text>
              <View style={styles.dividerLine} />
            </View>

            <TouchableOpacity
              style={styles.outlineButton}
              onPress={() => navigation.navigate('Register')}
              activeOpacity={0.8}
            >
              <Text style={styles.outlineButtonText}>Créer un compte</Text>
            </TouchableOpacity>
          </Card>
        </Animated.View>

        {/* Footer animé */}
        <Animated.View 
          style={[
            styles.footer,
            {
              opacity: formAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Text style={styles.footerText}>
            En vous connectant, vous acceptez nos conditions d'utilisation et notre politique de confidentialité
          </Text>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E8F4FD', // Bleu ciel très doux
    minHeight: '100%',
    width: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.lg,
    paddingTop: spacing.xl * 2,
    paddingBottom: spacing.xl * 2,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  logoCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    ...shadows.md,
  },
  logoEmoji: {
    fontSize: 50,
  },
  tagline: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    fontStyle: 'italic',
    marginTop: spacing.sm,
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
  icon: {
    fontSize: 20,
  },
  buttonContainer: {
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    width: '100%',
    minHeight: 56, // Hauteur minimale pour le conteneur
    zIndex: 10, // Assure que le bouton est au-dessus
    position: 'relative', // Position relative pour le z-index
  },
  loginButton: {
    width: '100%',
    minHeight: 56, // Hauteur minimale explicite
    // Ne pas écraser backgroundColor ici, laisser le variant primary le gérer
    zIndex: 10, // Assure que le bouton est au-dessus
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
  footer: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  footerText: {
    ...typography.small,
    color: colors.textTertiary,
    textAlign: 'center',
    lineHeight: 18,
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
