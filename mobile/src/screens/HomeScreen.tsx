import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  Dimensions,
  Image,
  Platform,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useApi } from '../api';
import { setToken as storageSetToken } from '../utils/storage';
import { colors, spacing, radius, typography, shadows } from '../ui/theme';
import Card from '../components/Card';
import Button from '../components/Button';
import BottomTabNavigator from '../components/BottomTabNavigator';

const { width } = Dimensions.get('window');

export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const { client, setToken } = useApi();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ connections: 0, moods: 0, messages: 0 });
  const [recentMoods, setRecentMoods] = useState<any[]>([]);
  const [survivalStatus, setSurvivalStatus] = useState<any>(null);

  console.log('🎨 HomeScreen rendu, loading:', loading, 'user:', user ? 'présent' : 'absent');

  useEffect(() => {
    loadUserInfo();
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      // Recharger à chaque fois que l'écran revient au focus
      loadUserInfo();
      return () => {};
    }, [])
  );

  const loadUserInfo = async () => {
    try {
      console.log('📡 Chargement des informations utilisateur...');
      const { data } = await client.get('/auth/me');
      console.log('✅ Utilisateur chargé (objet complet):', JSON.stringify(data, null, 2));
      console.log('👤 display_name (raw):', data?.display_name);
      console.log('👤 display_name (type):', typeof data?.display_name);
      console.log('👤 display_name (trimmed):', data?.display_name?.trim());
      console.log('📧 email:', data?.email);
      console.log('🆔 id:', data?.id);
      console.log('📝 bio:', data?.bio);
      setUser(data);
      
      // Charger les statistiques
      try {
        const { data: moods = [] } = await client.get('/mood/').catch(() => ({ data: [] }));
        const { data: convs = [] } = await client.get('/chat/conversations').catch(() => ({ data: [] }));
        const convList = Array.isArray(convs) ? convs : [];
        const unreadTotal = convList.reduce((acc: number, c: { unread_count?: number }) => acc + (c.unread_count || 0), 0);
        setStats({
          connections: convList.length,
          moods: Array.isArray(moods) ? moods.length : 0,
          messages: unreadTotal,
        });
        // Garder les 5 dernières humeurs
        const sorted = Array.isArray(moods)
          ? [...moods].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          : [];
        setRecentMoods(sorted.slice(0, 5));
      } catch (statsError) {
        console.warn('⚠️ Erreur chargement statistiques:', statsError);
      }
      
      // Charger le statut de survie
      try {
        const { data: survival } = await client.get('/survival/status');
        setSurvivalStatus(survival);
        console.log('✅ Statut de survie chargé:', survival);
      } catch (survivalError) {
        console.log('ℹ️ Pas de statut de survie (normal si pas encore configuré)');
      }
    } catch (e: any) {
      console.error('❌ Erreur chargement utilisateur:', e);
      console.error('❌ Status:', e?.response?.status);
      console.error('❌ StatusText:', e?.response?.statusText);
      console.error('❌ Message:', e?.message);
      console.error('❌ Code:', e?.code);
      console.error('❌ Response data:', e?.response?.data);
      if (e?.response?.data?.detail) {
        console.error('❌ Détail de l\'erreur serveur:', e.response.data.detail);
      }
      if (e?.code === 'ERR_NETWORK' || e?.code === 'ECONNREFUSED') {
        console.error('❌ Erreur de connexion réseau - Vérifiez que le backend est démarré sur http://localhost:8000');
      }
      if (e?.response?.status === 401) {
        console.error('❌ Token invalide (401) - Déconnexion...');
        // Token invalide, rediriger vers login
        await storageSetToken(null);
        setToken(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      'Déconnexion',
      'Êtes-vous sûr de vouloir vous déconnecter ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Déconnexion',
          style: 'destructive',
          onPress: async () => {
            await storageSetToken(null);
            setToken(null);
            // La navigation vers Login sera gérée automatiquement par App.tsx
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const quickActions = [
    {
      id: 'mood',
      emoji: '😊',
      title: 'Partager mon humeur',
      description: "Exprimez votre état d'esprit et connectez-vous avec des personnes similaires",
      color: colors.emotion.joy,
      bgColor: '#FFF9E6',
      onPress: () => navigation.navigate('Mood'),
    },
    {
      id: 'survival',
      emoji: '🛡️',
      title: 'Système de survie',
      description: 'Tenez vos proches informés de votre sécurité',
      color: '#DC2626',
      bgColor: '#FEE2E2',
      onPress: () => navigation.navigate('Survival'),
    },
    {
      id: 'suggestions',
      emoji: '👥',
      title: 'Découvrir des personnes',
      description: 'Trouvez des personnes avec des humeurs similaires près de chez vous',
      color: colors.primary,
      bgColor: '#E6F2FF',
      onPress: () => navigation.navigate('Suggestions'),
    },
    {
      id: 'feed',
      emoji: '📰',
      title: 'Fil d\'actualités',
      description: 'Découvrez ce que partage la communauté',
      color: '#8B5CF6',
      bgColor: '#F3E8FF',
      onPress: () => navigation.navigate('Feed'),
    },
    {
      id: 'places',
      emoji: '📍',
      title: 'Lieux recommandés',
      description: 'Trouvez des endroits adaptés à votre humeur actuelle',
      color: colors.secondary,
      bgColor: colors.secondaryLight,
      onPress: () => navigation.navigate('Place'),
    },
    {
      id: 'feedback',
      emoji: '📝',
      title: 'Donner mon avis',
      description: 'Votre retour aide à améliorer HumanLink',
      color: colors.accent,
      bgColor: colors.accentLight,
      onPress: () => navigation.navigate('Feedback'),
    },
    {
      id: 'chat',
      emoji: '💬',
      title: 'Messagerie',
      description: 'Communiquez avec les membres de la communauté',
      color: colors.info,
      bgColor: colors.infoLight,
      onPress: () => navigation.navigate('Chat'),
    },
    {
      id: 'profile',
      emoji: '👤',
      title: 'Mon profil',
      description: 'Gérez vos informations et préférences',
      color: colors.textSecondary,
      bgColor: colors.bgSecondary,
      onPress: () => navigation.navigate('Profile'),
    },
  ];

  console.log('🎨 HomeScreen - Rendu du contenu, user:', user?.display_name || 'chargement...');
  
  return (
    <View style={styles.wrapper}>
      <ScrollView 
        style={styles.container} 
        contentContainerStyle={styles.content} 
        showsVerticalScrollIndicator={false}
      >
      {/* Hero Image Section */}
      <View style={styles.heroSection}>
        <Image 
          source={require('../../assets/images/home/acceuil.jpeg')}
          style={styles.heroImage}
          resizeMode="cover"
        />
        <View style={styles.heroOverlay}>
          <Text style={styles.heroTitle}>HumanLink</Text>
          <Text style={styles.heroSubtitle}>Connectons les cœurs, unifions les esprits</Text>
        </View>
      </View>

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>Bonjour 👋</Text>
            <Text style={styles.userName}>
              {user?.display_name?.trim() || user?.email?.split('@')[0] || 'Utilisateur'}
            </Text>
          </View>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
            <Text style={styles.logoutIcon}>🚪</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.tagline}>Connectons les cœurs, unifions les esprits</Text>
      </View>

      {/* Statistiques rapides */}
      <View style={styles.statsContainer}>
        <Card style={styles.statCard} elevated>
          <Text style={styles.statEmoji}>🤝</Text>
          <Text style={styles.statNumber}>{stats.connections}</Text>
          <Text style={styles.statLabel}>Discussions</Text>
        </Card>
        <Card style={styles.statCard} elevated>
          <Text style={styles.statEmoji}>😊</Text>
          <Text style={styles.statNumber}>{stats.moods}</Text>
          <Text style={styles.statLabel}>Humeurs</Text>
        </Card>
        <Card style={styles.statCard} elevated>
          <Text style={styles.statEmoji}>💬</Text>
          <Text style={styles.statNumber}>{stats.messages}</Text>
          <Text style={styles.statLabel}>Non lus</Text>
        </Card>
      </View>

      {/* Statut de Survie */}
      {survivalStatus && survivalStatus.is_active && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Surveillance</Text>
          <TouchableOpacity 
            style={[
              styles.survivalCard,
              survivalStatus.missed_checkins >= 1 ? styles.survivalCardWarning :
              survivalStatus.hours_since_last_checkin > survivalStatus.check_interval_hours * 0.8 ? styles.survivalCardWarning :
              styles.survivalCardSuccess
            ]}
            onPress={() => navigation.navigate('Survival')}
            activeOpacity={0.8}
          >
            <View style={styles.survivalHeader}>
              <View style={styles.survivalIconContainer}>
                <Text style={styles.survivalIcon}>🛡️</Text>
              </View>
              <View style={styles.survivalBadge}>
                <Text style={styles.survivalBadgeText}>
                  {survivalStatus.missed_checkins >= 1 ? '⚠️ Alerte' : '✅ Actif'}
                </Text>
              </View>
            </View>
            
            <Text style={styles.survivalStatusText}>
              {survivalStatus.missed_checkins >= 1 ? 'Check-in manqué' : 'Tout va bien'}
            </Text>
            
            <View style={styles.survivalDetails}>
              <View style={styles.survivalDetailItem}>
                <Text style={styles.survivalDetailLabel}>Dernier check</Text>
                <Text style={styles.survivalDetailValue}>
                  {new Date(survivalStatus.last_check_in).toLocaleDateString('fr-FR', { 
                    day: 'numeric', 
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </Text>
              </View>
              <View style={styles.survivalDetailDivider} />
              <View style={styles.survivalDetailItem}>
                <Text style={styles.survivalDetailLabel}>Prochain</Text>
                <Text style={styles.survivalDetailValue}>
                  {new Date(survivalStatus.next_check_due).toLocaleDateString('fr-FR', { 
                    day: 'numeric', 
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </Text>
              </View>
            </View>
            
            <View style={styles.survivalFooter}>
              <Text style={styles.survivalFooterText}>
                {survivalStatus.emergency_contact_configured ? '✅ Contact configuré' : '❌ Pas de contact'}
              </Text>
              <Text style={styles.survivalArrow}>→</Text>
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Actions rapides */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Actions rapides</Text>
        <View style={styles.actionsGrid}>
          {quickActions.map((action) => (
            <TouchableOpacity
              key={action.id}
              style={[styles.actionCard, { backgroundColor: action.bgColor }]}
              onPress={action.onPress}
              activeOpacity={0.7}
            >
              <View style={[styles.actionIcon, { backgroundColor: action.color + '20' }]}>
                <Text style={styles.actionEmoji}>{action.emoji}</Text>
              </View>
              <Text style={styles.actionTitle}>{action.title}</Text>
              <Text style={styles.actionDescription} numberOfLines={2}>
                {action.description}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Dernières humeurs */}
      {!!recentMoods.length && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Dernières humeurs</Text>
          {recentMoods.map((m) => (
            <Card key={m.id} style={{ marginBottom: spacing.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ ...typography.captionBold, color: colors.text }}>{m.mood_label}</Text>
                <Text style={{ ...typography.small, color: colors.textSecondary }}>
                  {new Date(m.created_at).toLocaleString()}
                </Text>
              </View>
              {!!m.text && (
                <Text style={{ ...typography.body, color: colors.text, marginTop: spacing.xs }} numberOfLines={2}>
                  {m.text}
                </Text>
              )}
            </Card>
          ))}
        </View>
      )}

      {/* À propos */}
      <Card style={styles.aboutCard} elevated>
        <View style={styles.aboutHeader}>
          <Text style={styles.aboutEmoji}>💙</Text>
          <Text style={styles.aboutTitle}>À propos de HumanLink</Text>
        </View>
        <Text style={styles.aboutText}>
          HumanLink est une plateforme solidaire qui connecte les personnes pour lutter contre la solitude,
          la dépression et créer un réseau d'entraide mutuelle. Ensemble, nous construisons une communauté
          bienveillante et solidaire.
        </Text>
      </Card>
      </ScrollView>
      <BottomTabNavigator />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  container: {
    flex: 1,
    backgroundColor: '#E8F4FD', // Bleu ciel très doux
    width: '100%',
    minHeight: '100%',
  },
  content: {
    padding: spacing.lg,
    paddingTop: spacing.xl,
  },
  heroSection: {
    width: '100%',
    height: 200,
    marginBottom: spacing.lg,
    borderRadius: radius.lg,
    overflow: 'hidden',
    ...shadows.md,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    padding: spacing.lg,
  },
  heroTitle: {
    ...typography.h2,
    color: '#FFFFFF',
    marginBottom: spacing.xs,
    fontWeight: '700',
  },
  heroSubtitle: {
    ...typography.body,
    color: '#FFFFFF',
    fontSize: 14,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.bg,
  },
  header: {
    marginBottom: spacing.xl,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  greeting: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  userName: {
    ...typography.h1,
    color: colors.text,
  },
  logoutButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  logoutIcon: {
    fontSize: 20,
  },
  tagline: {
    ...typography.body,
    color: colors.textSecondary,
    fontStyle: 'italic',
  },
  statsContainer: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    padding: spacing.md,
  },
  statEmoji: {
    fontSize: 24,
    marginBottom: spacing.xs,
  },
  statNumber: {
    ...typography.h3,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  statLabel: {
    ...typography.small,
    color: colors.textSecondary,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
    marginBottom: spacing.md,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  actionCard: {
    width: (width - spacing.lg * 2 - spacing.md) / 2,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.sm,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  actionEmoji: {
    fontSize: 24,
  },
  actionTitle: {
    ...typography.captionBold,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  actionDescription: {
    ...typography.small,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  survivalCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.xl,
    borderWidth: 2,
    ...shadows.md,
  },
  survivalCardSuccess: {
    borderColor: '#10B981',
  },
  survivalCardWarning: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFF7ED',
  },
  survivalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  survivalIconContainer: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  survivalIcon: {
    fontSize: 28,
  },
  survivalBadge: {
    backgroundColor: '#10B98120',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  survivalBadgeText: {
    ...typography.small,
    color: '#10B981',
    fontWeight: '600',
  },
  survivalStatusText: {
    ...typography.h3,
    color: colors.text,
    marginBottom: spacing.md,
  },
  survivalDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  survivalDetailItem: {
    flex: 1,
    alignItems: 'center',
  },
  survivalDetailLabel: {
    ...typography.small,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  survivalDetailValue: {
    ...typography.captionBold,
    color: colors.text,
  },
  survivalDetailDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#E5E7EB',
  },
  survivalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  survivalFooterText: {
    ...typography.small,
    color: colors.textSecondary,
  },
  survivalArrow: {
    fontSize: 20,
    color: colors.textSecondary,
  },
  aboutCard: {
    marginBottom: spacing.xl,
  },
  aboutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  aboutEmoji: {
    fontSize: 24,
    marginRight: spacing.sm,
  },
  aboutTitle: {
    ...typography.h4,
    color: colors.text,
  },
  aboutText: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 22,
  },
});
