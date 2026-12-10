import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

/** Haptic feedback, silenced by the settings. Fire-and-forget: never blocks the frame. */
export const haptics = {
  enabled: true,
  tap(): void {
    if (this.enabled) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
  },
  medium(): void {
    if (this.enabled) Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
  },
  success(): void {
    if (this.enabled) Haptics.notification({ type: NotificationType.Success }).catch(() => {});
  },
  error(): void {
    if (this.enabled) Haptics.notification({ type: NotificationType.Error }).catch(() => {});
  },
  /** Refused action ("no"): a short double buzz. */
  no(): void {
    if (this.enabled) Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
  },
};
