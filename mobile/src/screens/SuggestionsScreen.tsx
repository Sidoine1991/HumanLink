import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, Switch, Platform, ActivityIndicator, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useApi } from '../api';
import { saveContact, getContacts, ContactHistory } from '../utils/history';
import Chip from '../ui/Chip';
import Button from '../components/Button';
import * as Haptics from 'expo-haptics';
import { CardLines } from '../ui/Skeleton';
import BottomTabNavigator from '../components/BottomTabNavigator';
import { MapViewComp, MarkerComp } from '../utils/maps';
import { colors, spacing, radius } from '../ui/theme';

type S = { user_id: number; distance_m?: number; mood_label: string; display_name?: string; lat?: number; lng?: number };

export default function SuggestionsScreen() {
  const { client } = useApi();
  const nav = useNavigation<any>();
  const [items, setItems] = useState<S[]>([]);
  const [anonymous, setAnonymous] = useState(true);
  const [radiusM, setRadiusM] = useState<number>(1500);
  const [recent, setRecent] = useState<ContactHistory[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      console.log('📡 Chargement des suggestions de match...', { anonymous, radius_m: radiusM });
      const { data } = await client.get('/match/suggestions', { params: { anonymous, radius_m: radiusM } });
      console.log('✅ Suggestions chargées:', data?.length || 0, 'personnes');
      setItems(data || []);
    } catch (e: any) {
      console.error('❌ Erreur chargement suggestions:', e);
      if (e?.response?.status === 400) {
        // L'utilisateur n'a pas encore partagé d'humeur avec localisation
        setItems([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [anonymous, radiusM]);

  useEffect(() => {
    (async () => setRecent(await getContacts()))();
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: 260 }}>
        {Platform.OS === 'web' ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F7F7' }}>
            <Text>Carte indisponible sur web (préversion)</Text>
          </View>
        ) : (
          MapViewComp ? (
            <MapViewComp style={{ flex: 1 }}
              initialRegion={{ latitude: items.find(i=>i.lat)?.lat ?? 48.8566, longitude: items.find(i=>i.lng)?.lng ?? 2.3522, latitudeDelta: 0.02, longitudeDelta: 0.02 }}>
              {items.filter(i=>i.lat && i.lng).map((i: S, idx: number) => (
                <MarkerComp key={idx} coordinate={{ latitude: i.lat!, longitude: i.lng! }} title={i.display_name ?? 'Anonyme'} description={`${i.mood_label}${i.distance_m?` • ${i.distance_m} m`:''}`} />
              ))}
            </MapViewComp>
          ) : null
        )}
      </View>
      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <Text>Mode anonyme</Text>
          <Switch value={anonymous} onValueChange={setAnonymous} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ fontWeight: '600', marginRight: 8 }}>Rayon</Text>
          {[300, 800, 1500, 3000].map((v) => (
            <Chip key={v} label={`${v} m`} active={v===radiusM} onPress={() => { setRadiusM(v); Haptics.selectionAsync(); }} />
          ))}
        </View>
        <Text style={{ fontSize: 20, fontWeight: '600', marginBottom: 8 }}>Personnes compatibles</Text>
        {loading ? (
          <>
            <CardLines />
            <CardLines />
            <CardLines />
          </>
        ) : (
        <FlatList<S>
        data={items}
        keyExtractor={(i: S, idx: number) => String(i.user_id) + String(idx)}
        renderItem={({ item }: { item: S }) => (
          <View style={styles.personRow}>
            <TouchableOpacity
              style={styles.personMain}
              onPress={async () => {
                await saveContact({
                  ts: Date.now(),
                  name: item.display_name,
                  mood: item.mood_label,
                  lat: item.lat,
                  lng: item.lng,
                });
                setRecent(await getContacts());
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                nav.navigate('Place', {
                  candidate: {
                    lat: item.lat,
                    lng: item.lng,
                    name: item.display_name,
                    mood: item.mood_label,
                  },
                });
              }}
              activeOpacity={0.75}
            >
              <Text style={styles.personTitle}>{item.display_name ?? 'Anonyme'}</Text>
              <Text style={styles.personMeta}>
                {item.mood_label}
                {item.distance_m != null ? ` · ${Math.round(item.distance_m)} m` : ''}
              </Text>
              <Text style={styles.personHint}>Voir sur la carte & lieux →</Text>
            </TouchableOpacity>
            <View style={styles.personActions}>
              <TouchableOpacity
                style={styles.msgButton}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  nav.navigate('Chat', {
                    composeWith: { userId: item.user_id, displayName: item.display_name ?? undefined },
                  });
                }}
              >
                <Text style={styles.msgButtonText}>Message</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={async () => {
                  await saveContact({
                    ts: Date.now(),
                    name: item.display_name,
                    mood: item.mood_label,
                    lat: item.lat,
                    lng: item.lng,
                  });
                  setRecent(await getContacts());
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  nav.navigate('Place', {
                    candidate: {
                      lat: item.lat,
                      lng: item.lng,
                      name: item.display_name,
                      mood: item.mood_label,
                    },
                  });
                }}
              >
                <Text style={styles.secondaryButtonText}>Lieu</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View style={{ padding: 20, alignItems: 'center' }}>
            <Text style={{ fontSize: 48, marginBottom: 16 }}>🔍</Text>
            <Text style={{ fontSize: 18, fontWeight: '600', marginBottom: 8, textAlign: 'center' }}>
              Aucune suggestion pour le moment
            </Text>
            <Text style={{ fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 16 }}>
              Partagez d'abord votre humeur avec votre localisation pour découvrir des personnes compatibles
            </Text>
            <TouchableOpacity style={styles.primaryButton} onPress={() => nav.navigate('Mood')}>
              <Text style={styles.primaryButtonText}>Partager mon humeur</Text>
            </TouchableOpacity>
          </View>
        }
        />)}
        {recent.length > 0 && (
          <View style={{ marginTop: 16 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', marginBottom: 6 }}>Récemment contactés</Text>
            {recent.slice(0,5).map((r, idx) => (
              <Text key={idx} style={{ color: '#555' }}>{r.name ?? 'Anonyme'} • {r.mood ?? ''}</Text>
            ))}
          </View>
        )}
        <TouchableOpacity style={styles.secondaryButton} onPress={load}>
              <Text style={styles.secondaryButtonText}>Actualiser</Text>
            </TouchableOpacity>
      </View>
      <BottomTabNavigator />
    </View>
  );
}

const styles = StyleSheet.create({
  personRow: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  personMain: {
    marginBottom: 10,
  },
  personTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  personMeta: {
    fontSize: 14,
    color: '#4B5563',
    marginTop: 4,
  },
  personHint: {
    fontSize: 12,
    color: '#4A90E2',
    marginTop: 6,
    fontWeight: '600',
  },
  personActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  msgButton: {
    backgroundColor: '#4A90E2',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 18,
    minWidth: 120,
    alignItems: 'center',
    marginRight: 8,
    marginBottom: 4,
  },
  msgButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  primaryButton: {
    backgroundColor: '#4A90E2',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  secondaryButton: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  secondaryButtonText: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
});


