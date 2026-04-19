import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, ViewStyle, TextStyle } from 'react-native';
import { colors, spacing, radius, typography, shadows } from '../ui/theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'small' | 'medium' | 'large';
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
}

export default function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'medium',
  loading = false,
  disabled = false,
  fullWidth = false,
  icon,
  style,
}: ButtonProps) {
  const sizeStyles = {
    small: { paddingVertical: spacing.xs, paddingHorizontal: spacing.md, minHeight: 36 },
    medium: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, minHeight: 48 },
    large: { paddingVertical: spacing.md, paddingHorizontal: spacing.xl, minHeight: 56 },
  };

  const variantStyles: Record<string, { container: ViewStyle; text: TextStyle }> = {
    primary: {
      container: {
        backgroundColor: colors.primary || '#4A90E2', // Couleur de fallback explicite
        ...shadows.sm,
        minHeight: 48, // Hauteur minimale
      },
      text: { 
        color: '#FFFFFF', // Blanc explicite pour être visible sur fond bleu
        fontSize: 16,
        fontWeight: '600',
      },
    },
    secondary: {
      container: {
        backgroundColor: colors.secondary,
        ...shadows.sm,
      },
      text: { color: colors.textInverse },
    },
    outline: {
      container: {
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderColor: colors.primary,
      },
      text: { color: colors.primary },
    },
    ghost: {
      container: {
        backgroundColor: 'transparent',
      },
      text: { color: colors.primary },
    },
    danger: {
      container: {
        backgroundColor: colors.error,
        ...shadows.sm,
      },
      text: { color: colors.textInverse },
    },
  };

  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      style={[
        styles.button,
        sizeStyles[size],
        variantStyles[variant].container,
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        // S'assurer que le backgroundColor du variant n'est pas écrasé
        variant === 'primary' && { backgroundColor: colors.primary || '#4A90E2' },
        style,
      ]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.7}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === 'primary' || variant === 'secondary' || variant === 'danger' ? colors.textInverse : colors.primary}
          size="small"
        />
      ) : (
        <Text 
          style={[
            styles.text, 
            variantStyles[variant].text,
            // Force la couleur du texte pour garantir la visibilité
            { color: variantStyles[variant].text.color || (variant === 'primary' ? '#FFFFFF' : colors.text) }
          ]}
        >
          {icon && <>{icon} </>}
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    minHeight: 48, // Hauteur minimale garantie
    minWidth: 120, // Largeur minimale garantie
  },
  fullWidth: {
    width: '100%',
    minWidth: '100%', // Force la largeur complète
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    ...typography.bodyBold,
    textAlign: 'center',
    fontSize: 16, // Taille de police explicite
    fontWeight: '600', // Poids de police explicite
  },
});

