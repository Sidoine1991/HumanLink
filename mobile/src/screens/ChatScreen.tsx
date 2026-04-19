import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import BottomTabNavigator from '../components/BottomTabNavigator';
import { colors, spacing, radius, typography, shadows } from '../ui/theme';
import { useApi } from '../api';

interface Message {
  id: string;
  text: string;
  sender: 'me' | 'other';
  timestamp: Date;
}

interface InboxRow {
  id: string;
  otherUserId: number;
  name: string;
  lastMessage: string;
  timestamp: Date;
  unread: number;
}

type ComposeParams = { userId: number; displayName?: string | null };

export default function ChatScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { client } = useApi();

  const [chats, setChats] = useState<InboxRow[]>([]);
  const [selectedChat, setSelectedChat] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [userId, setUserId] = useState<number | null>(null);
  const [inboxLoading, setInboxLoading] = useState(true);
  const [composeDraft, setComposeDraft] = useState('');
  const [composeSending, setComposeSending] = useState(false);

  const conversationToRecipient = React.useMemo(() => {
    const m: Record<string, number> = {};
    chats.forEach((c) => {
      m[c.id] = c.otherUserId;
    });
    return m;
  }, [chats]);

  const composeWith = route.params?.composeWith as ComposeParams | undefined;

  const loadConversations = useCallback(
    async (meId: number) => {
      try {
        const res = await client.get('/chat/conversations');
        const data = res.data as Array<{
          id: number;
          other_user_id: number;
          other_display_name?: string | null;
          last_message_preview?: string | null;
          last_message_at?: string | null;
          created_at: string;
          unread_count?: number;
        }>;
        const mapped: InboxRow[] = (data || []).map((c) => {
          const lastAt = c.last_message_at ? new Date(c.last_message_at) : new Date(c.created_at);
          return {
            id: String(c.id),
            otherUserId: c.other_user_id,
            name: (c.other_display_name && String(c.other_display_name).trim()) || `Utilisateur #${c.other_user_id}`,
            lastMessage: c.last_message_preview || '',
            timestamp: lastAt,
            unread: typeof c.unread_count === 'number' ? c.unread_count : 0,
          };
        });
        setChats(mapped);
      } catch (e) {
        console.error('Erreur de chargement des conversations', e);
        setChats([]);
      } finally {
        setInboxLoading(false);
      }
    },
    [client],
  );

  const bootstrap = useCallback(async () => {
    setInboxLoading(true);
    try {
      const me = await client.get('/auth/me');
      const id = me.data.id as number;
      setUserId(id);
      await loadConversations(id);
    } catch (e) {
      console.error('Impossible de récupérer le profil', e);
      setInboxLoading(false);
    }
  }, [client, loadConversations]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useFocusEffect(
    useCallback(() => {
      if (userId != null) {
        void loadConversations(userId);
      }
    }, [userId, loadConversations]),
  );

  useEffect(() => {
    if (!selectedChat || userId == null) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setMessagesLoading(true);
    (async () => {
      try {
        await client.post(`/chat/conversations/${selectedChat}/read`).catch(() => {});
        const res = await client.get(`/chat/messages/${selectedChat}`);
        const data = res.data as Array<{ id: number; text: string; sender_id: number; created_at: string }>;
        if (cancelled) return;
        const mapped: Message[] = data.map((m) => ({
          id: String(m.id),
          text: m.text,
          sender: m.sender_id === userId ? 'me' : 'other',
          timestamp: new Date(m.created_at),
        }));
        setMessages(mapped);
        if (userId != null) await loadConversations(userId);
      } catch (e) {
        console.error('Erreur de chargement des messages', e);
        if (!cancelled) setMessages([]);
      } finally {
        if (!cancelled) setMessagesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedChat, userId, client, loadConversations]);

  const handleSendMessage = () => {
    if (!messageText.trim()) return;
    void sendMessage(messageText);
  };

  const sendMessage = async (text: string) => {
    if (!selectedChat || userId == null) return;
    const recipientId = conversationToRecipient[selectedChat];
    if (recipientId == null) return;
    try {
      const res = await client.post('/chat/send', {
        conversation_id: Number(selectedChat),
        recipient_id: recipientId,
        text,
      });
      const m = res.data as { id: number; text: string; created_at: string };
      setMessages((prev) => [
        ...prev,
        {
          id: String(m.id),
          text: m.text,
          sender: 'me',
          timestamp: new Date(m.created_at),
        },
      ]);
      setMessageText('');
      await loadConversations(userId);
    } catch (e) {
      console.error("Erreur d'envoi du message", e);
    }
  };

  const sendFirstMessageToUser = async () => {
    if (!composeDraft.trim() || composeWith == null || userId == null) return;
    if (composeWith.userId === userId) return;
    setComposeSending(true);
    try {
      const res = await client.post('/chat/send', {
        recipient_id: composeWith.userId,
        text: composeDraft.trim(),
      });
      const m = res.data as { conversation_id: number };
      navigation.setParams({ composeWith: undefined });
      setComposeDraft('');
      await loadConversations(userId);
      setSelectedChat(String(m.conversation_id));
    } catch (e) {
      console.error('Erreur envoi premier message', e);
    } finally {
      setComposeSending(false);
    }
  };

  if (selectedChat) {
    const chat = chats.find((c) => c.id === selectedChat);
    return (
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <View style={styles.chatHeader}>
          <TouchableOpacity
            onPress={() => {
              setSelectedChat(null);
              setMessages([]);
            }}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Text style={styles.backButton}>← Retour</Text>
          </TouchableOpacity>
          <Text style={styles.chatHeaderTitle} numberOfLines={1}>
            {chat?.name ?? 'Conversation'}
          </Text>
          <View style={styles.placeholder} />
        </View>

        {messagesLoading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            renderItem={({ item }) => (
              <View
                style={[
                  styles.messageBubble,
                  item.sender === 'me' ? styles.myMessage : styles.otherMessage,
                ]}
              >
                <Text
                  style={[
                    styles.messageText,
                    item.sender === 'me' ? styles.myMessageText : styles.otherMessageText,
                  ]}
                >
                  {item.text}
                </Text>
                <Text
                  style={[
                    styles.messageTime,
                    item.sender === 'me' ? styles.messageTimeMine : undefined,
                  ]}
                >
                  {item.timestamp.toLocaleTimeString('fr-FR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            )}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={styles.emptyEmoji}>💬</Text>
                <Text style={styles.emptyText}>Aucun message pour le moment</Text>
                <Text style={styles.emptySubtext}>Écrivez ci-dessous pour commencer.</Text>
              </View>
            }
          />
        )}

        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="Tapez votre message…"
            value={messageText}
            onChangeText={setMessageText}
            multiline
            placeholderTextColor={colors.textTertiary}
          />
          <TouchableOpacity
            style={[styles.sendButton, !messageText.trim() && styles.sendButtonDisabled]}
            onPress={handleSendMessage}
            disabled={!messageText.trim()}
          >
            <Text style={styles.sendIcon}>📤</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Messagerie</Text>
        <Text style={styles.subtitle}>Communiquez avec la communauté</Text>
      </View>

      {composeWith != null && (
        <View style={styles.composeBanner}>
          <Text style={styles.composeTitle}>
            Message à {(composeWith.displayName && String(composeWith.displayName).trim()) || `utilisateur #${composeWith.userId}`}
          </Text>
          <TextInput
            style={styles.composeInput}
            placeholder="Votre premier message…"
            value={composeDraft}
            onChangeText={setComposeDraft}
            multiline
            placeholderTextColor={colors.textTertiary}
          />
          <View style={styles.composeActions}>
            <TouchableOpacity
              style={styles.composeSecondary}
              onPress={() => {
                navigation.setParams({ composeWith: undefined });
                setComposeDraft('');
              }}
            >
              <Text style={styles.composeSecondaryText}>Annuler</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.composePrimary,
                styles.composePrimarySpacer,
                (!composeDraft.trim() || composeSending) && styles.sendButtonDisabled,
              ]}
              onPress={() => void sendFirstMessageToUser()}
              disabled={!composeDraft.trim() || composeSending}
            >
              <Text style={styles.composePrimaryText}>{composeSending ? 'Envoi…' : 'Envoyer'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {inboxLoading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loaderLabel}>Chargement des conversations…</Text>
        </View>
      ) : (
        <FlatList
          data={chats}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.chatItem}
              onPress={() => setSelectedChat(item.id)}
              activeOpacity={0.7}
            >
              <View style={styles.chatAvatar}>
                <Text style={styles.chatAvatarText}>{item.name.charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.chatContent}>
                <View style={styles.chatHeaderRow}>
                  <Text style={styles.chatName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.chatTime}>
                    {item.timestamp.toLocaleString('fr-FR', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
                <Text style={styles.chatLastMessage} numberOfLines={2}>
                  {item.lastMessage || '—'}
                </Text>
              </View>
              {item.unread > 0 && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadText}>{item.unread > 9 ? '9+' : item.unread}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyEmoji}>💬</Text>
              <Text style={styles.emptyText}>Aucune conversation</Text>
              <Text style={styles.emptySubtext}>
                Découvrez des personnes proches avec une humeur compatible, puis envoyez un message.
              </Text>
              <TouchableOpacity
                style={styles.primaryCta}
                onPress={() => navigation.navigate('Suggestions')}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryCtaText}>Découvrir des personnes</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryCta}
                onPress={() => navigation.navigate('Mood')}
                activeOpacity={0.85}
              >
                <Text style={styles.secondaryCtaText}>Partager mon humeur</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryCta}
                onPress={() => navigation.navigate('Place')}
                activeOpacity={0.85}
              >
                <Text style={styles.secondaryCtaText}>Lieux & carte</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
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
    padding: spacing.lg,
    paddingTop: spacing.xl,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    ...typography.h2,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: 100,
  },
  composeBanner: {
    margin: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    ...shadows.sm,
  },
  composeTitle: {
    ...typography.bodyBold,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  composeInput: {
    backgroundColor: colors.bgSecondary,
    borderRadius: radius.md,
    padding: spacing.md,
    minHeight: 72,
    maxHeight: 120,
    ...typography.body,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  composeActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  composePrimarySpacer: {
    marginLeft: spacing.sm,
  },
  composeSecondary: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  composeSecondaryText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  composePrimary: {
    backgroundColor: colors.primary,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  composePrimaryText: {
    ...typography.bodyBold,
    color: colors.textInverse,
  },
  chatItem: {
    flexDirection: 'row',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
  },
  chatAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  chatAvatarText: {
    ...typography.h4,
    color: colors.textInverse,
  },
  chatContent: {
    flex: 1,
    minWidth: 0,
  },
  chatHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  chatName: {
    ...typography.bodyBold,
    color: colors.text,
    flex: 1,
  },
  chatHeaderTitle: {
    ...typography.bodyBold,
    color: colors.text,
    flex: 1,
    textAlign: 'center',
  },
  chatTime: {
    ...typography.small,
    color: colors.textTertiary,
  },
  chatLastMessage: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  unreadBadge: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  unreadText: {
    ...typography.smallBold,
    color: colors.textInverse,
    fontSize: 11,
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    paddingTop: spacing.lg,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    ...typography.bodyBold,
    color: colors.primary,
    marginRight: spacing.md,
  },
  placeholder: {
    width: 72,
  },
  messagesList: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
    flexGrow: 1,
  },
  messageBubble: {
    maxWidth: '80%',
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  myMessage: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
  },
  otherMessage: {
    alignSelf: 'flex-start',
    backgroundColor: colors.bgSecondary,
  },
  messageText: {
    ...typography.body,
    marginBottom: spacing.xs,
  },
  myMessageText: {
    color: colors.textInverse,
  },
  otherMessageText: {
    color: colors.text,
  },
  messageTime: {
    ...typography.small,
    color: colors.textTertiary,
    alignSelf: 'flex-end',
  },
  messageTimeMine: {
    color: 'rgba(255,255,255,0.85)',
  },
  inputContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    backgroundColor: colors.bgSecondary,
    borderRadius: radius.md,
    padding: spacing.md,
    maxHeight: 120,
    ...typography.body,
    color: colors.text,
    marginRight: spacing.sm,
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
  sendIcon: {
    fontSize: 20,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl * 2,
    paddingHorizontal: spacing.lg,
  },
  emptyEmoji: {
    fontSize: 56,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h4,
    color: colors.text,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  emptySubtext: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
    lineHeight: 22,
  },
  primaryCta: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    minWidth: '88%',
    alignItems: 'center',
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  primaryCtaText: {
    ...typography.bodyBold,
    color: colors.textInverse,
  },
  secondaryCta: {
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    minWidth: '88%',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  secondaryCtaText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  loaderWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl * 2,
  },
  loaderLabel: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
});
