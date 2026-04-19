import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Alert,
  Switch,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useApi } from '../api';
import { colors, spacing, radius, typography, shadows } from '../ui/theme';
import Button from '../components/Button';
import Input from '../components/Input';
import Card from '../components/Card';
import BottomTabNavigator from '../components/BottomTabNavigator';

interface SurvivalConfig {
  id: number;
  user_id: number;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_email?: string;
  check_interval_hours: number;
  is_active: boolean;
  last_check_in: string;
  missed_checkins: number;
  last_alert_sent?: string;
  created_at: string;
  updated_at: string;
  hours_since_last_checkin?: number;
  needs_checkin?: boolean;
}

interface SurvivalStatus {
  is_active: boolean;
  last_check_in: string;
  hours_since_last_checkin: number;
  next_check_due: string;
  missed_checkins: number;
  emergency_contact_configured: boolean;
  check_interval_hours: number;
}

export default function SurvivalScreen() {
  const { client } = useApi();
  const navigation = useNavigation<any>();
  
  // États
  const [loading, setLoading] = useState(true);
  const [checkInLoading, setCheckInLoading] = useState(false);
  const [configLoading, setConfigLoading] = useState(false);
  const [status, setStatus] = useState<SurvivalStatus | null>(null);
  const [config, setConfig] = useState<SurvivalConfig | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  
  // Formulaire de configuration
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [checkInterval, setCheckInterval] = useState(48);
  const [isActive, setIsActive] = useState(true);
  
  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  
  useEffect(() => {
    loadData();
    
    // Démarrer les animations
    Animated.sequence([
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
    ]).start();
    
    // Animation de pulsation pour le bouton de check-in
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    
    return () => pulse.stop();
  }, []);
  
  // Rafraîchir quand l'écran revient au focus
  useFocusEffect(
    React.useCallback(() => {
      console.log('👁️ SurvivalScreen en focus - rechargement...');
      loadData();
      return () => {};
    }, [])
  );
  
  const loadData = async () => {
    try {
      setLoading(true);
      console.log('📡 Chargement des données de survie...');
      
      // Charger le statut
      const statusResponse = await client.get('/survival/status');
      console.log('📦 Statut reçu:', statusResponse.data);
      console.log('   - last_check_in:', statusResponse.data.last_check_in);
      console.log('   - next_check_due:', statusResponse.data.next_check_due);
      console.log('   - hours_since:', statusResponse.data.hours_since_last_checkin);
      setStatus(statusResponse.data);
      
      // Charger la configuration
      try {
        const configResponse = await client.get('/survival/config');
        console.log('📦 Config reçue:', configResponse.data);
        setConfig(configResponse.data);
        setContactName(configResponse.data.emergency_contact_name || '');
        setContactPhone(configResponse.data.emergency_contact_phone || '');
        setContactEmail(configResponse.data.emergency_contact_email || '');
        setCheckInterval(configResponse.data.check_interval_hours);
        setIsActive(configResponse.data.is_active);
      } catch (error) {
        // Pas encore de configuration, c'est normal
        console.log('No survival config yet');
      }
      
    } catch (error) {
      console.error('Error loading survival data:', error);
      Alert.alert('Erreur', 'Impossible de charger les données de survie');
    } finally {
      setLoading(false);
    }
  };
  
  const handleCheckIn = async () => {
    try {
      setCheckInLoading(true);
      console.log('🚀 Check-in en cours...');
      
      const response = await client.post('/survival/checkin');
      console.log('✅ Check-in réponse:', response.data);
      
      // Recharger les données IMMÉDIATEMENT avant d'afficher l'alerte
      console.log('🔄 Rechargement des données après check-in...');
      await loadData();
      console.log('✅ Données rechargées');
      
      // Petit délai pour s'assurer que l'UI se met à jour avant l'alerte
      await new Promise(resolve => setTimeout(resolve, 500));
      
      Alert.alert(
        '✅ Check-in réussi',
        `Dernier check-in: Maintenant\nProchain check-in: ${new Date(response.data.next_check_due).toLocaleString()}`,
        [{ text: 'OK' }]
      );
      
    } catch (error: any) {
      console.error('❌ Check-in error:', error);
      Alert.alert('Erreur', error?.response?.data?.detail || 'Impossible de faire le check-in');
    } finally {
      setCheckInLoading(false);
    }
  };
  
  const handleSaveConfig = async () => {
    try {
      setConfigLoading(true);
      
      const configData = {
        emergency_contact_name: contactName || undefined,
        emergency_contact_phone: contactPhone || undefined,
        emergency_contact_email: contactEmail || undefined,
        check_interval_hours: checkInterval,
        is_active: isActive,
      };
      
      if (config) {
        // Mettre à jour la configuration existante
        await client.put('/survival/config', configData);
      } else {
        // Créer une nouvelle configuration
        await client.post('/survival/setup', configData);
      }
      
      Alert.alert('✅ Succès', 'Configuration enregistrée avec succès');
      setShowConfig(false);
      await loadData();
      
    } catch (error: any) {
      console.error('Config save error:', error);
      Alert.alert('Erreur', error?.response?.data?.detail || 'Impossible de sauvegarder la configuration');
    } finally {
      setConfigLoading(false);
    }
  };
  
  const getStatusColor = () => {
    if (!status) return colors.textSecondary;
    
    if (status.missed_checkins >= 3) return '#DC2626'; // Rouge urgent
    if (status.missed_checkins >= 1) return '#F59E0B'; // Orange alerte
    if (status.hours_since_last_checkin > status.check_interval_hours * 0.8) return '#F59E0B'; // Orange attention
    return '#10B981'; // Vert OK
  };
  
  const getStatusText = () => {
    if (!status) return 'Chargement...';
    
    if (status.missed_checkins >= 3) return '🚨 URGENT - Plusieurs check-ins manqués';
    if (status.missed_checkins >= 1) return '⚠️ Alerte - Check-in manqué';
    if (status.hours_since_last_checkin > status.check_interval_hours * 0.8) return '⏰ Bientôt nécessaire';
    return '✅ Tout va bien';
  };
  
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }
  
  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Animated.View
          style={[
            styles.header,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <View style={styles.iconContainer}>
            <Text style={styles.iconEmoji}>🛡️</Text>
          </View>
          <Text style={styles.title}>Système de Survie</Text>
          <Text style={styles.subtitle}>
            Restez connecté avec vos proches en tout temps
          </Text>
        </Animated.View>
        
        {/* Statut actuel */}
        <Animated.View
          style={[
            styles.statusCard,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
              borderLeftColor: getStatusColor(),
            },
          ]}
        >
          <Text style={styles.statusText}>{getStatusText()}</Text>
          
          {status && (
            <View style={styles.statusDetails}>
              <Text style={styles.statusDetail}>
                Dernier check-in: {new Date(status.last_check_in).toLocaleDateString()}
              </Text>
              <Text style={styles.statusDetail}>
                Prochain check-in: {new Date(status.next_check_due).toLocaleString()}
              </Text>
              <Text style={styles.statusDetail}>
                Check-ins manqués: {status.missed_checkins}
              </Text>
              <Text style={styles.statusDetail}>
                Contact d'urgence: {status.emergency_contact_configured ? '✅ Configuré' : '❌ Non configuré'}
              </Text>
            </View>
          )}
        </Animated.View>
        
        {/* Bouton de check-in principal */}
        <Animated.View
          style={[
            styles.checkInContainer,
            {
              opacity: fadeAnim,
              transform: [{ scale: pulseAnim }],
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.checkInButton,
              (status?.missed_checkins ?? 0) >= 1 && styles.checkInButtonUrgent,
            ]}
            onPress={handleCheckIn}
            disabled={checkInLoading}
            activeOpacity={0.8}
          >
            {checkInLoading ? (
              <ActivityIndicator color="#FFFFFF" size="large" />
            ) : (
              <>
                <Text style={styles.checkInIcon}>✋</Text>
                <Text style={styles.checkInText}>
                  {(status?.missed_checkins ?? 0) >= 1 ? 'CHECK-IN URGENT' : 'JE SUIS EN VIE'}
                </Text>
                <Text style={styles.checkInSubtext}>
                  Appuyez pour confirmer que vous allez bien
                </Text>
              </>
            )}
          </TouchableOpacity>
        </Animated.View>
        
        {/* Configuration */}
        <Animated.View
          style={[
            styles.configContainer,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <Card style={styles.configCard} elevated>
            <View style={styles.configHeader}>
              <Text style={styles.configTitle}>Configuration</Text>
              <TouchableOpacity
                style={styles.toggleButton}
                onPress={() => setShowConfig(!showConfig)}
              >
                <Text style={styles.toggleButtonText}>
                  {showConfig ? 'Masquer' : 'Afficher'}
                </Text>
              </TouchableOpacity>
            </View>
            
            {showConfig && (
              <View style={styles.configForm}>
                <Input
                  label="Nom du contact d'urgence"
                  placeholder="Nom complet"
                  value={contactName}
                  onChangeText={setContactName}
                />
                
                <Input
                  label="Téléphone du contact"
                  placeholder="+33 6 12 34 56 78"
                  value={contactPhone}
                  onChangeText={setContactPhone}
                  keyboardType="phone-pad"
                />
                
                <Input
                  label="Email du contact"
                  placeholder="contact@email.com"
                  value={contactEmail}
                  onChangeText={setContactEmail}
                  keyboardType="email-address"
                />
                
                <View style={styles.intervalContainer}>
                  <Text style={styles.intervalLabel}>
                    Intervalle de check-in: {checkInterval} heures
                  </Text>
                  <View style={styles.intervalButtons}>
                    {[24, 48, 72].map((hours) => (
                      <TouchableOpacity
                        key={hours}
                        style={[
                          styles.intervalButton,
                          checkInterval === hours && styles.intervalButtonActive,
                        ]}
                        onPress={() => setCheckInterval(hours)}
                      >
                        <Text
                          style={[
                            styles.intervalButtonText,
                            checkInterval === hours && styles.intervalButtonTextActive,
                          ]}
                        >
                          {hours}h
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                
                <View style={styles.switchContainer}>
                  <Text style={styles.switchLabel}>Système actif</Text>
                  <Switch
                    value={isActive}
                    onValueChange={setIsActive}
                    trackColor={{ false: '#767577', true: colors.primary }}
                    thumbColor={isActive ? '#f4f3f4' : '#f4f3f4'}
                  />
                </View>
                
                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={handleSaveConfig}
                  disabled={configLoading}
                  activeOpacity={0.8}
                >
                  {configLoading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.saveButtonText}>Enregistrer</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </Card>
        </Animated.View>
      </ScrollView>
      <BottomTabNavigator />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E8F4FD', // Bleu ciel très doux
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingTop: spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.primary + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    ...shadows.md,
  },
  iconEmoji: {
    fontSize: 50,
  },
  title: {
    ...typography.h1,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  statusCard: {
    backgroundColor: colors.card,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderLeftWidth: 4,
    marginBottom: spacing.xl,
    ...shadows.sm,
  },
  statusText: {
    ...typography.h3,
    color: colors.text,
    marginBottom: spacing.md,
    fontWeight: '600',
  },
  statusDetails: {
    gap: spacing.xs,
  },
  statusDetail: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  checkInContainer: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  checkInButton: {
    backgroundColor: '#2563EB', // Bleu vif très visible
    borderRadius: 20,
    padding: spacing.xl,
    alignItems: 'center',
    width: '100%',
    maxWidth: 300,
    minHeight: 120,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  checkInButtonUrgent: {
    backgroundColor: '#DC2626',
    shadowColor: '#DC2626',
  },
  checkInIcon: {
    fontSize: 60,
    marginBottom: spacing.md,
  },
  checkInText: {
    ...typography.h2,
    color: '#FFFFFF',
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  checkInSubtext: {
    ...typography.caption,
    color: '#FFFFFF',
    opacity: 0.9,
  },
  configContainer: {
    marginBottom: spacing.xl,
  },
  configCard: {
    padding: spacing.lg,
  },
  configHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  configTitle: {
    ...typography.h3,
    color: colors.text,
  },
  toggleButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: '#3B82F6',
    borderRadius: radius.md,
    minWidth: 80,
    alignItems: 'center',
  },
  toggleButtonText: {
    ...typography.caption,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  configForm: {
    gap: spacing.md,
  },
  intervalContainer: {
    gap: spacing.sm,
  },
  intervalLabel: {
    ...typography.body,
    color: colors.text,
  },
  intervalButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  intervalButton: {
    flex: 1,
    padding: spacing.sm,
    backgroundColor: '#E5E7EB',
    borderRadius: radius.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    minHeight: 40,
    justifyContent: 'center',
  },
  intervalButtonActive: {
    backgroundColor: '#059669', // Vert visible
    borderColor: '#047857',
  },
  intervalButtonText: {
    ...typography.caption,
    color: '#374151',
    fontWeight: '600',
  },
  intervalButtonTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  switchContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  switchLabel: {
    ...typography.body,
    color: colors.text,
  },
  saveButton: {
    backgroundColor: '#059669', // Vert visible
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
    marginTop: spacing.md,
    minHeight: 50,
    borderWidth: 2,
    borderColor: '#047857',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  saveButtonText: {
    ...typography.body,
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },
});
