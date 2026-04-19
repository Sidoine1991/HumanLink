import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { Alert } from 'react-native';
import { useApi } from '../api';
import { setToken as storageSetToken } from '../utils/storage';
import { colors, spacing, radius, typography, shadows } from '../ui/theme';
import Button from '../components/Button';
import Card from '../components/Card';

interface VerifyEmailScreenProps {
  navigation: any;
  route: any;
}

export default function VerifyEmailScreen({ navigation, route }: VerifyEmailScreenProps) {
  const { client, setToken } = useApi();
  const email = route?.params?.email || '';
  const password = route?.params?.password || '';
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const inputRefs = useRef<(TextInput | null)[]>([]);
  
  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    console.log('VerifyEmailScreen - Email reçu:', email);
    if (!email) {
      Alert.alert(
        'Email manquant',
        'Aucun email trouvé. Veuillez vous inscrire à nouveau.',
        [{ text: 'OK', onPress: () => navigation.navigate('Register') }]
      );
      return;
    }
    
    // Démarrer les animations d'entrée
    Animated.parallel([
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
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
    
    // Focus automatique sur le premier champ après un court délai
    const focusTimer = setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 100);
    
    return () => {
      clearTimeout(focusTimer);
    };
  }, [email, navigation, fadeAnim, slideAnim, scaleAnim]);

  const handleCodeChange = (text: string, index: number) => {
    const numericText = text.replace(/[^0-9]/g, '');
    
    if (numericText.length > 1) {
      const digits = numericText.slice(0, 6).split('');
      const newCode = [...code];
      digits.forEach((digit, i) => {
        if (index + i < 6) {
          newCode[index + i] = digit;
        }
      });
      setCode(newCode);
      const nextIndex = Math.min(index + digits.length, 5);
      inputRefs.current[nextIndex]?.focus();
    } else {
      const newCode = [...code];
      newCode[index] = numericText;
      setCode(newCode);
      if (numericText && index < 5) {
        inputRefs.current[index + 1]?.focus();
      }
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    const verificationCode = code.join('');
    
    if (verificationCode.length !== 6) {
      Alert.alert('Erreur', 'Veuillez entrer le code complet à 6 chiffres');
      return;
    }

    if (!email) {
      Alert.alert('Erreur', 'Email manquant. Veuillez vous inscrire à nouveau.');
      navigation.navigate('Register');
      return;
    }

    setLoading(true);
    try {
      console.log('📡 Vérification du code pour:', email);
      console.log('🔐 Code saisi:', verificationCode);
      const verifyResponse = await client.post('/auth/verify-email', {
        email,
        code: verificationCode,
      });
      console.log('✅ Email vérifié avec succès:', verifyResponse.data);
      
      if (password) {
        try {
          console.log('🔐 Connexion automatique après vérification...');
          const body = new URLSearchParams();
          body.set('username', email);
          body.set('password', password);
          body.set('grant_type', 'password');
          
          const { data } = await client.post('/auth/token', body.toString(), {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          });
          
          console.log('✅ Token reçu, sauvegarde...');
          await storageSetToken(data.access_token);
          setToken(data.access_token);
          console.log('✅ Token sauvegardé, navigation automatique vers Home...');
          
          // La navigation sera gérée automatiquement par App.tsx via useEffect
          // qui détecte le changement de token
        } catch (loginError: any) {
          console.error('❌ Erreur lors de la connexion automatique:', loginError);
          Alert.alert(
            'Email vérifié',
            'Votre compte a été vérifié. Veuillez vous connecter.',
            [{ text: 'OK', onPress: () => navigation.navigate('Login') }]
          );
        }
      } else {
        Alert.alert(
          'Email vérifié',
          'Votre compte a été vérifié avec succès. Vous pouvez maintenant vous connecter.',
          [{ text: 'Se connecter', onPress: () => navigation.navigate('Login') }]
        );
      }
    } catch (e: any) {
      const errorMessage = e?.response?.data?.detail || 'Code invalide';
      Alert.alert('Erreur', errorMessage);
      setCode(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email) {
      Alert.alert('Erreur', 'Email manquant. Veuillez vous inscrire à nouveau.');
      navigation.navigate('Register');
      return;
    }

    setResending(true);
    try {
      console.log('Renvoyer le code pour:', email);
      await client.post('/auth/resend-verification', { email });
      Alert.alert('Succès', 'Un nouveau code de vérification a été envoyé à votre email');
    } catch (e: any) {
      console.error('Erreur lors de l\'envoi du code:', e);
      const errorMessage = e?.response?.data?.detail || 'Erreur lors de l\'envoi';
      Alert.alert('Erreur', errorMessage);
    } finally {
      setResending(false);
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
        <Animated.View 
          style={[
            styles.header,
            {
              opacity: fadeAnim,
              transform: [
                { translateY: slideAnim },
                { scale: scaleAnim }
              ]
            }
          ]}
        >
          <Animated.View style={styles.iconContainer}>
            <Text style={styles.iconEmoji}>📬</Text>
          </Animated.View>
          <Text style={styles.title}>Vérifiez votre email</Text>
          {email ? (
            <Text style={styles.subtitle}>
              Nous avons envoyé un code à 6 chiffres à{'\n'}
              <Text style={styles.email}>{email}</Text>
            </Text>
          ) : (
            <Text style={styles.subtitle}>
              Veuillez entrer le code de vérification reçu par email
            </Text>
          )}
        </Animated.View>

        <Animated.View 
          style={[
            styles.cardContainer,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }]
            }
          ]}
        >
          <Card style={styles.card} elevated>
            <View style={styles.codeContainer}>
              {code.map((digit, index) => (
                <Animated.View
                  key={index}
                  style={[
                    styles.codeInputWrapper,
                    digit && styles.codeInputWrapperFilled,
                    {
                      transform: [{
                        scale: digit ? 1.05 : 1
                      }]
                    }
                  ]}
                >
                  <TextInput
                    ref={(ref) => {
                      inputRefs.current[index] = ref;
                    }}
                    style={[
                      styles.codeInput,
                      digit && styles.codeInputFilled,
                    ]}
                    value={digit}
                    onChangeText={(text) => handleCodeChange(text, index)}
                    onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
                    keyboardType="number-pad"
                    maxLength={1}
                    selectTextOnFocus
                  />
                </Animated.View>
              ))}
            </View>

            <TouchableOpacity
              style={[
                styles.verifyButton,
                code.join('').length === 6 && styles.verifyButtonActive,
                loading && styles.verifyButtonDisabled
              ]}
              onPress={handleVerify}
              disabled={loading || code.join('').length !== 6}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.verifyButtonText}>Vérifier</Text>
              )}
            </TouchableOpacity>

            <View style={styles.resendContainer}>
              <Text style={styles.resendText}>Vous n'avez pas reçu le code ?</Text>
              <TouchableOpacity
                onPress={handleResend}
                disabled={resending}
                style={styles.resendButton}
              >
                {resending ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : (
                  <Text style={styles.resendButtonText}>Renvoyer le code</Text>
                )}
              </TouchableOpacity>
            </View>
          </Card>
        </Animated.View>

        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.navigate('Login')}
        >
          <Text style={styles.backButtonText}>Retour à la connexion</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl * 2,
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.infoLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    ...shadows.md,
  },
  iconEmoji: {
    fontSize: 50,
  },
  title: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
  },
  email: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  cardContainer: {
    marginBottom: spacing.lg,
  },
  card: {
    marginBottom: spacing.lg,
  },
  codeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  codeInputWrapper: {
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  codeInputWrapperFilled: {
    ...shadows.sm,
  },
  codeInput: {
    width: 50,
    height: 64,
    backgroundColor: colors.bgSecondary,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.md,
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  codeInputFilled: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  verifyButton: {
    backgroundColor: '#E5E7EB', // Gris clair quand désactivé
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    marginBottom: 16,
    minHeight: 56,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  verifyButtonActive: {
    backgroundColor: '#4A90E2', // Bleu visible quand activé
    shadowColor: '#4A90E2',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  verifyButtonDisabled: {
    opacity: 0.6,
  },
  verifyButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  resendContainer: {
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  resendText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  resendButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  resendButtonText: {
    ...typography.captionBold,
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  backButton: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  backButtonText: {
    ...typography.body,
    color: colors.textSecondary,
    textDecorationLine: 'underline',
  },
});
