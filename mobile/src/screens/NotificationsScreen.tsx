import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { colors, spacing, radius, typography, shadows } from '../ui/theme';
import BottomTabNavigator from '../components/BottomTabNavigator';
import { useApi } from '../api';

interface Notification {
  id: string;
  type: 'message' | 'like' | 'comment' | 'match' | 'mission';
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  icon: string;
}

export default function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const { client } = useApi();

  const loadNotifications = React.useCallback(async () => {
    try {
      const res = await client.get('/notifications');
      const data = res.data as any[];
      const mapped: Notification[] = data.map((n) => ({
        id: String(n.id),
        type: n.type,
        title: n.title,
        message: n.message,
        timestamp: new Date(n.created_at),
        read: Boolean(n.read_at),
        icon: n.icon ?? '🔔',
      }));
      setNotifications(mapped);
    } catch (e) {
      console.error('Erreur de chargement des notifications', e);
      setNotifications([]);
    }
  }, [client]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useFocusEffect(
    React.useCallback(() => {
      void loadNotifications();
    }, [loadNotifications]),
  );

  const markAsRead = async (id: string) => {
    try {
      await client.post(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    } catch (e) {
      console.error('Erreur lors du marquage lu', e);
    }
  };

  const renderNotification = ({ item }: { item: Notification }) => (
    <TouchableOpacity
      style={[styles.notificationItem, !item.read && styles.unread]}
      onPress={() => markAsRead(item.id)}
      activeOpacity={0.7}
    >
      <View style={styles.notificationIcon}>
        <Text style={styles.iconEmoji}>{item.icon}</Text>
      </View>
      <View style={styles.notificationContent}>
        <Text style={styles.notificationTitle}>{item.title}</Text>
        <Text style={styles.notificationMessage}>{item.message}</Text>
        <Text style={styles.notificationTime}>
          {item.timestamp.toLocaleString('fr-FR', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
      </View>
      {!item.read && <View style={styles.unreadDot} />}
    </TouchableOpacity>
  );

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTextBlock}>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.subtitle}>Messages, rappels et alertes</Text>
        </View>
        {unreadCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
          </View>
        )}
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={renderNotification}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          unreadCount > 0 ? (
            <TouchableOpacity
              style={styles.markAllRow}
              onPress={async () => {
                const unread = notifications.filter((n) => !n.read);
                try {
                  await Promise.all(unread.map((n) => client.post(`/notifications/${n.id}/read`)));
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                } catch (e) {
                  console.error(e);
                }
              }}
            >
              <Text style={styles.markAllText}>Tout marquer comme lu</Text>
            </TouchableOpacity>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>🔔</Text>
            <Text style={styles.emptyText}>Aucune notification</Text>
            <Text style={styles.emptySubtext}>
              Les nouveaux messages et rappels apparaîtront ici. Explorez la communauté pour commencer.
            </Text>
            <TouchableOpacity style={styles.emptyCta} onPress={() => navigation.navigate('Chat')} activeOpacity={0.85}>
              <Text style={styles.emptyCtaText}>Ouvrir la messagerie</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.emptyCtaOutline} onPress={() => navigation.navigate('Suggestions')} activeOpacity={0.85}>
              <Text style={styles.emptyCtaOutlineText}>Découvrir des personnes</Text>
            </TouchableOpacity>
          </View>
        }
      />
      <BottomTabNavigator />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.lg,
    paddingTop: spacing.xl,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTextBlock: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  markAllRow: {
    alignSelf: 'flex-end',
    marginBottom: spacing.md,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  markAllText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...typography.smallBold,
    color: colors.textInverse,
    fontSize: 10,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: 100,
    flexGrow: 1,
  },
  notificationItem: {
    flexDirection: 'row',
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
    alignItems: 'flex-start',
  },
  unread: {
    backgroundColor: colors.primaryLight,
  },
  notificationIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.bgSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  iconEmoji: {
    fontSize: 24,
  },
  notificationContent: {
    flex: 1,
  },
  notificationTitle: {
    ...typography.bodyBold,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  notificationMessage: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  notificationTime: {
    ...typography.small,
    color: colors.textTertiary,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginLeft: spacing.sm,
    marginTop: spacing.xs,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl * 2,
  },
  emptyEmoji: {
    fontSize: 64,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h4,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  emptySubtext: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.lg,
    lineHeight: 22,
  },
  emptyCta: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    minWidth: '88%',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  emptyCtaText: {
    ...typography.bodyBold,
    color: colors.textInverse,
  },
  emptyCtaOutline: {
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    minWidth: '88%',
    alignItems: 'center',
  },
  emptyCtaOutlineText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
});

